#!/usr/bin/env python3
"""Decode C# enum / const values from global-metadata.dat (v31) using REA's Evidence for names.

usage: il2cpp_enums.py <global-metadata.dat> <il2cpp_evidence.json> <out_enums.json>
Output: {"Namespace.Enum": {"underlying":"int","members":{"Name":value,...}}, ...} for every type with a `value__` field.
Integers in metadata >= 29 are stored in the "compressed" varint form (see ReadCompressed* below); this
script auto-checks which form yields a consistent result and reports it.
"""
import json, struct, sys, collections

md = open(sys.argv[1], "rb").read()
ev = json.load(open(sys.argv[2]))["records"][0]
r = ev["raw_result"] if ev.get("raw_result") else ev["normalized_result"]
sec = {s["name"]: s for s in r["sections"]}
fdv_off, fdv_size = sec["fieldDefaultValues"]["offset"], sec["fieldDefaultValues"]["size"]
data_off = sec["fieldAndParameterDefaultValueData"]["offset"]
types, fields, ftypes = r["types"], r["fields"], r["field_types"]

def cu32(pos):
    b = md[pos]
    if not (b & 0x80):
        return b, 1
    if (b & 0xC0) == 0x80:
        return ((b & 0x3F) << 8) | md[pos + 1], 2
    if (b & 0xE0) == 0xC0:
        return ((b & 0x1F) << 24) | (md[pos + 1] << 16) | (md[pos + 2] << 8) | md[pos + 3], 4
    if b == 0xF0:
        return struct.unpack_from("<I", md, pos + 1)[0], 5
    if b == 0xFE:
        return 0xFFFFFFFE, 1
    if b == 0xFF:
        return 0xFFFFFFFF, 1
    raise ValueError("bad varint")

def ci32(pos):
    e, n = cu32(pos)
    if e == 0xFFFFFFFF:
        return -(2 ** 31), n
    neg = e & 1
    e >>= 1
    return (-(e + 1) if neg else e), n

FMT = {"byte": ("<B", 1), "sbyte": ("<b", 1), "short": ("<h", 2), "ushort": ("<H", 2), "bool": ("<B", 1), "char": ("<H", 2),
       "long": ("<q", 8), "ulong": ("<Q", 8)}

def read_val(pos, under, compressed):
    if under in ("int", "uint"):
        if compressed:
            if under == "int":
                return ci32(pos)[0]
            return cu32(pos)[0]
        return struct.unpack_from("<i" if under == "int" else "<I", md, pos)[0]
    f, n = FMT[under]
    return struct.unpack_from(f, md, pos)[0]

# field index -> dataIndex
fdv = {}
for i in range(fdv_size // 12):
    fi, ti, di = struct.unpack_from("<iii", md, fdv_off + 12 * i)
    fdv[fi] = di

by_type = collections.defaultdict(list)
for gi, f in enumerate(fields):
    by_type[f["declaring_type"]].append(gi)

def build(compressed):
    out = {}
    for ti, t in enumerate(types):
        gis = by_type.get(ti, [])
        names = [fields[g]["name"] for g in gis]
        if "value__" not in names:
            continue
        under = ftypes[gis[names.index("value__")]]["name"]
        mem = {}
        for g in gis:
            n = fields[g]["name"]
            if n == "value__" or g not in fdv or fdv[g] < 0:
                continue
            try:
                mem[n] = read_val(data_off + fdv[g], under, compressed)
            except Exception:
                mem[n] = None
        full = (t.get("namespace", "") + "." + t["name"]).strip(".")
        out[full] = {"underlying": under, "members": mem}
    return out

def score(res):
    # fraction of enums whose int values (sorted by declaration) are small / non-negative-ish
    ok = tot = 0
    for e in res.values():
        v = [x for x in e["members"].values() if isinstance(x, int)]
        if not v:
            continue
        tot += 1
        ok += all(-1 <= x < 100000 for x in v)
    return ok / max(tot, 1)

res_c, res_p = build(True), build(False)
sc, sp = score(res_c), score(res_p)
print("compressed score", round(sc, 3), "plain score", round(sp, 3), "enums", len(res_c))
res = res_c if sc >= sp else res_p
json.dump(res, open(sys.argv[3], "w"), indent=1, ensure_ascii=False)
for k in sys.argv[4:]:
    for name, e in res.items():
        if name.endswith(k):
            print(name, e)
