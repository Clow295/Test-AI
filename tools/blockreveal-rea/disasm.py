#!/usr/bin/env python3
"""ARM64 disassembler for IL2CPP methods of the unchained UnityFramework, with IL2CPP-aware annotations.

usage:  /tmp/rea_venv/bin/python -I disasm.py <spec> [--max N] [--all]
  <spec>  0x<addr>  |  substring of Namespace.Type$$Method (e.g. AdManager$$CheckInterDisplayConditions)
Annotations:
  bl/b <target>            -> Type$$Method of the callee (from work/method_seeds.txt) or 'sub_<addr>'
  adrp+add/ldr slot        -> if the 8-byte slot in __DATA holds an IL2CPP metadata-usage token
                              (usage<<29 | index): StringLiteral -> the literal text, MethodDef -> method name,
                              TypeInfo/Il2CppType/FieldInfo/MethodRef -> raw index
  mov/fmov immediates      -> left as-is (thresholds / constants show up here)
The function end is the next seed address (or --max instructions, default 1500). Addresses == file offsets (unchained, base 0).
Requires work/il2cpp_index.jsonl rebuilt with "g" (global method index) -- re-run il2cpp_index.py if missing.
"""
import sys, os, re, bisect, json, struct
from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM

ROOT = "/home/longvv/.t3/projects/crystalfill/private/blockreveal"
BIN = ROOT + "/work/UnityFramework.unchained"
SEEDS = ROOT + "/work/method_seeds_g.txt"
STRS = ROOT + "/work/il2cpp_strings_desc.tsv"   # TRUE descriptor order (REA lists literals alphabetically)
INDEX = ROOT + "/work/il2cpp_index.jsonl"

_seeds = []   # (addr, name)
for line in open(SEEDS):
    parts = line.rstrip("\n").split("\t")
    if len(parts) != 3 or not parts[0].startswith("0x"):
        continue
    _seeds.append((int(parts[0], 16), parts[2]))
_seeds.sort()
_addrs = [a for a, _ in _seeds]
_name = {a: n for a, n in _seeds}

_strings = {}
for line in open(STRS, encoding="utf-8"):
    i, _, s = line.rstrip("\n").partition("\t")
    _strings[int(i)] = s

_mname = {}
for line in open(INDEX, encoding="utf-8"):
    t = json.loads(line)
    full = (t["ns"] + "." + t["name"]).strip(".")
    for m in t["methods"]:
        if "g" in m:
            _mname[m["g"]] = f"{full}::{m['n']}"

f = open(BIN, "rb")
import mmap
M = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
USAGE = {1: "TypeInfo", 2: "Il2CppType", 3: "MethodDef", 4: "FieldInfo", 5: "StringLiteral", 6: "MethodRef"}


def slot_note(addr):
    if addr + 8 > len(M):
        return ""
    v = struct.unpack_from("<Q", M, addr)[0]
    if v >> 32 == 0 and (v >> 29) in USAGE:
        u, idx = v >> 29, v & 0x1FFFFFFF
        if u == 5:
            li = idx >> 1   # token = (literalIndex<<1)|1
            s = _strings.get(li, "?")
            return f'; slot[{addr:#x}] StringLiteral#{li} = "{s[:120]}"'
        if u == 3:
            return f"; slot[{addr:#x}] MethodDef#{idx} = {_mname.get(idx, '?')}"
        return f"; slot[{addr:#x}] {USAGE[u]}#{idx}"
    if 0x1000 < v < len(M):
        n = _name.get(v)
        if n:
            return f"; slot[{addr:#x}] -> {n}"
    return ""


def resolve(spec):
    if spec.startswith("0x"):
        return int(spec, 16)
    hits = [(a, n) for a, n in _seeds if spec in n]
    if not hits:
        raise SystemExit("no method matches " + spec)
    if len(hits) > 1:
        print("# %d matches, using the first; others:" % len(hits), file=sys.stderr)
        for a, n in hits[:15]:
            print(f"#   {a:#x} {n}", file=sys.stderr)
    return hits[0][0]


def main():
    spec = sys.argv[1]
    maxn = 1500
    if "--max" in sys.argv:
        maxn = int(sys.argv[sys.argv.index("--max") + 1])
    start = resolve(spec)
    i = bisect.bisect_right(_addrs, start)
    end = _addrs[i] if i < len(_addrs) else start + 0x2000
    end = min(end, start + maxn * 4)
    cs = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    cs.detail = False
    print(f"# {_name.get(start, 'sub_%x' % start)} @ {start:#x}..{end:#x} ({(end-start)//4} insns)")
    adrp = {}
    for ins in cs.disasm(M[start:end], start):
        mn, ops = ins.mnemonic, ins.op_str
        note = ""
        if mn in ("bl", "b") and ops.startswith("#"):
            t = int(ops[1:], 16)
            note = "; " + _name.get(t, "sub_%x" % t)
        elif mn == "adrp":
            reg, tgt = ops.split(", #")
            adrp[reg] = int(tgt, 16)
        elif mn == "add" and "#0x" in ops:
            m = re.match(r"(\w+), (\w+), #(0x[0-9a-f]+)$", ops)
            if m and m.group(2) in adrp:
                a = adrp[m.group(2)] + int(m.group(3), 16)
                adrp[m.group(1)] = a
                note = slot_note(a)
        elif mn in ("ldr", "ldrb", "ldrh", "ldrsw") and "[" in ops:
            m = re.search(r"\[(\w+), #(0x[0-9a-f]+)\]", ops)
            if m and m.group(1) in adrp:
                note = slot_note(adrp[m.group(1)] + int(m.group(2), 16))
        print(f"{ins.address:#x}: {mn:<7} {ops:<34} {note}")
        if not (mn == "adrp" or (mn == "add" and note)) and not mn.startswith(("st", "cmp", "cmn", "tst", "b", "cb", "tb", "ret", "nop", "dmb", "prf")):
            adrp.pop(ops.split(",")[0].strip(), None)


if __name__ == "__main__":
    main()
