#!/usr/bin/env python3
"""Dump string literals in true descriptor order (the order code tokens refer to).
usage: il2cpp_strings_desc.py <global-metadata.dat> <out.tsv>
REA's inspect_il2cpp_metadata lists literals sorted alphabetically; code tokens index the DESCRIPTOR table
(8-byte entries {length,dataIndex} at section stringLiterals). Token in a metadata-usage slot = (index<<1)|1 (low tag bit 1) | 5<<29.
"""
import struct, sys
md = open(sys.argv[1], "rb").read()
# header: sanity, version, then (offset,size) pairs; stringLiterals = pair 0, stringLiteralData = pair 1
(sl_off, sl_size, sd_off, sd_size) = struct.unpack_from("<IIII", md, 8)
n = sl_size // 8
def esc(s): return s.replace("\\", "\\\\").replace("\n", "\\n").replace("\t", "\\t").replace("\r", "\\r")
with open(sys.argv[2], "w", encoding="utf-8") as f:
    for i in range(n):
        ln, di = struct.unpack_from("<II", md, sl_off + 8 * i)
        s = md[sd_off + di: sd_off + di + ln].decode("utf-8", "replace")
        f.write(f"{i}\t{esc(s)}\n")
print("literals", n)
