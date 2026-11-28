#!/usr/bin/env python3
"""Find functions that load an IL2CPP metadata-usage slot (string literal / MethodDef / TypeInfo ...).

usage:
  usage_xrefs.py str:<substring>          every string literal containing <substring> (case-insensitive) + the functions loading it
  usage_xrefs.py strid:<N>                string literal #N
  usage_xrefs.py method:<substring>       every method whose 'Type::Name' contains <substring> (MethodDef usage: interface/virtual/generic refs)
  usage_xrefs.py raw:<usage>:<idx>        usage 1 TypeInfo, 2 Il2CppType, 3 MethodDef, 4 FieldInfo, 5 StringLiteral, 6 MethodRef
How it works: IL2CPP code loads a lazily-initialised global slot with  adrp xN,#page ; add/ldr xM,[xN,#off]; in the binary the slot's
initial 8-byte value is a token  (usage<<29 | index).  We locate all slots (tokens in __DATA/__DATA_CONST) and every adrp+add / adrp+ldr
pair in __TEXT that resolves to one of them, then name the containing function from work/method_seeds.txt.
Limits: only functions with a seed (i.e. metadata methods) are named; helper/shared code shows as 'sub'. Runtime-resolved calls are not seen.
"""
import sys, bisect, mmap, json
import numpy as np

ROOT = "/home/longvv/.t3/projects/crystalfill/private/blockreveal"
BIN, SEEDS, STRS, INDEX = (ROOT + "/work/UnityFramework.unchained", ROOT + "/work/method_seeds_g.txt",
                           ROOT + "/work/il2cpp_strings_desc.tsv", ROOT + "/work/il2cpp_index.jsonl")
TEXT_END, DATA_START, DATA_END = 0x7FEC000, 0x7FEC000, 0x92F8000

seeds = []
for line in open(SEEDS):
    p = line.rstrip("\n").split("\t")
    if len(p) == 3 and p[0].startswith("0x"):
        seeds.append((int(p[0], 16), p[2]))
seeds.sort()
saddrs = [a for a, _ in seeds]

strings = {}
for line in open(STRS, encoding="utf-8"):
    i, _, s = line.rstrip("\n").partition("\t")
    strings[int(i)] = s
mnames = {}
for line in open(INDEX, encoding="utf-8"):
    t = json.loads(line)
    full = (t["ns"] + "." + t["name"]).strip(".")
    for m in t["methods"]:
        if "g" in m:
            mnames[m["g"]] = f"{full}::{m['n']}"

spec = sys.argv[1]
wanted = {}  # token -> label
if spec.startswith("str:"):
    q = spec[4:].lower()
    for i, s in strings.items():
        if q in s.lower():
            wanted[(5 << 29) | (i << 1) | 1] = f'StringLiteral#{i} = "{s[:100]}"'
elif spec.startswith("strid:"):
    i = int(spec[6:]); wanted[(5 << 29) | (i << 1) | 1] = f'StringLiteral#{i} = "{strings.get(i,"?")[:100]}"'
elif spec.startswith("method:"):
    q = spec[7:].lower()
    for i, n in mnames.items():
        if q in n.lower():
            wanted[(3 << 29) | i] = f"MethodDef#{i} = {n}"
elif spec.startswith("raw:"):
    _, u, i = spec.split(":"); wanted[(int(u) << 29) | int(i)] = f"usage{u}#{i}"
else:
    raise SystemExit(__doc__)
if not wanted:
    raise SystemExit("nothing matches")
print(f"# {len(wanted)} token(s) wanted", file=sys.stderr)
# string literal token = (5<<29) | (descriptorIndex<<1) | 1 ; strings come from il2cpp_strings_desc.tsv (descriptor order)

f = open(BIN, "rb")
m = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
# 1) slots holding wanted tokens
q64 = np.frombuffer(m, dtype="<u8", count=(DATA_END - DATA_START) // 8, offset=DATA_START)
tok_set = np.array(sorted(wanted), dtype=np.uint64)
mask = np.isin(q64, tok_set)
slot_addr = (np.nonzero(mask)[0].astype(np.int64) * 8 + DATA_START)
slot_tok = q64[mask]
slot_of = {int(a): int(t) for a, t in zip(slot_addr, slot_tok)}
print(f"# {len(slot_of)} slot(s) found", file=sys.stderr)
if not slot_of:
    raise SystemExit

# 2) code refs: adrp + (add|ldr) within the next 4 insns
w = np.frombuffer(m, dtype="<u4", count=TEXT_END // 4)
adrp_i = np.nonzero((w & 0x9F000000) == 0x90000000)[0]
aw = w[adrp_i].astype(np.int64)
immlo, immhi = (aw >> 29) & 3, (aw >> 5) & 0x7FFFF
imm = (immhi << 2) | immlo
imm = np.where(imm & (1 << 20), imm - (1 << 21), imm)
page = ((adrp_i.astype(np.int64) * 4) & ~0xFFF) + (imm << 12)
rd = aw & 31
slots = np.array(sorted(slot_of), dtype=np.int64)
hits = set()
for k in range(1, 5):
    j = adrp_i + k
    ok = j < w.size
    nw = np.zeros_like(aw); nw[ok] = w[j[ok]]
    is_add = (nw & 0xFFC00000) == 0x91000000          # add xd, xn, #imm12 (no shift)
    is_ldr = (nw & 0xFFC00000) == 0xF9400000          # ldr xd, [xn, #imm12*8]
    rn = (nw >> 5) & 31
    i12 = (nw >> 10) & 0xFFF
    final = page + np.where(is_add, i12, i12 << 3)
    sel = (is_add | is_ldr) & (rn == rd) & np.isin(final, slots)
    for ai, fa in zip(adrp_i[sel], final[sel]):
        hits.add((int(ai) * 4, int(fa)))
out = {}
for site, fa in sorted(hits):
    i = bisect.bisect_right(saddrs, site) - 1
    fn = seeds[i][1] if i >= 0 else "?"
    out.setdefault((wanted[slot_of[fa]], fn), []).append(site)
for (label, fn), sites in sorted(out.items()):
    print(f"{label}\n    {fn}   @ {', '.join(hex(s) for s in sites[:4])}{' ...' if len(sites) > 4 else ''}")
print(f"# {len(out)} (token, function) pairs", file=sys.stderr)
