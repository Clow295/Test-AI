#!/usr/bin/env python3
"""Find direct callers (bl / b) of an IL2CPP method in the unchained UnityFramework.

usage:  /tmp/rea_venv/bin/python -I xrefs.py <spec> [--tail]
  <spec>  0x<addr>  |  substring of Namespace.Type$$Method   (all matching methods are searched)
Prints  <call site addr>  <caller Type$$Method>  for every `bl` (and with --tail also plain `b`) whose target is the method.
Only direct calls are found: virtual/interface calls (blr via vtable), delegates and generic-shared calls are NOT visible here
-> also grep il2cpp_index.jsonl for who declares/implements the callee name, and read the caller's disassembly (disasm.py).
"""
import sys, bisect, mmap
import numpy as np

ROOT = "/home/longvv/.t3/projects/crystalfill/private/blockreveal"
BIN = ROOT + "/work/UnityFramework.unchained"
SEEDS = ROOT + "/work/method_seeds_g.txt"
TEXT_END = 0x7FEC000  # start of __DATA_CONST == end of __TEXT

seeds = []
for line in open(SEEDS):
    p = line.rstrip("\n").split("\t")
    if len(p) == 3 and p[0].startswith("0x"):
        seeds.append((int(p[0], 16), p[2]))
seeds.sort()
addrs = [a for a, _ in seeds]

spec = sys.argv[1]
tail = "--tail" in sys.argv
targets = {}
if spec.startswith("0x"):
    t = int(spec, 16)
    targets[t] = dict(seeds).get(t, "sub_%x" % t)
else:
    for a, n in seeds:
        if spec in n:
            targets[a] = n
if not targets:
    raise SystemExit("no match")

f = open(BIN, "rb")
m = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
words = np.frombuffer(m, dtype="<u4", count=TEXT_END // 4)
idx = np.arange(words.size, dtype=np.int64)
ops = [0x94000000] + ([0x14000000] if tail else [])
hits = []
for op in ops:
    sel = np.nonzero((words & 0xFC000000) == op)[0]
    imm = (words[sel] & 0x03FFFFFF).astype(np.int64)
    imm = np.where(imm & 0x02000000, imm - 0x04000000, imm)
    tgt = (sel.astype(np.int64) + imm) * 4
    for t, name in targets.items():
        for site in sel[tgt == t]:
            hits.append((int(site) * 4, name, "bl" if op == 0x94000000 else "b"))
hits.sort()
for site, tname, kind in hits:
    i = bisect.bisect_right(addrs, site) - 1
    caller = seeds[i][1] if i >= 0 else "?"
    print(f"{site:#x}  {kind:<2}  {caller}   -> {tname}")
print(f"# {len(hits)} call sites to {len(targets)} target(s)", file=sys.stderr)
