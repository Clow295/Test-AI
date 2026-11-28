#!/usr/bin/env python3
"""Flatten the REA il2cpp-metadata Evidence bundle into greppable files.

usage: il2cpp_index.py <il2cpp_evidence.json> <out_dir>
Writes:
  <out_dir>/il2cpp_index.jsonl   one type per line:
        {"i":typeIdx,"image":"Assembly-CSharp.dll","ns":..,"name":..,"decl":outerTypeIdx|null,
         "fields":[{"n":name,"t":typeName}], "methods":[{"n":name,"addr":"0x..."|null,"ret":typeName,"params":[[typeName,name],...]}]}
  <out_dir>/il2cpp_strings.tsv   idx<TAB>string literal (\\n, \\t, \\\\ escaped)
Method addresses are file offsets == vmaddrs of the *unchained* UnityFramework (image base 0x0).
"""
import json, sys, os, collections

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
ev = json.load(open(src))["records"][0]
r = ev["raw_result"] if ev.get("raw_result") else ev["normalized_result"]
types, fields, ftypes = r["types"], r["fields"], r["field_types"]
methods, maddr, rtypes = r["methods"], r["method_addresses"], r["return_types"]
params, ptypes = r["parameters"], r["parameter_types"]
images = r["images"]

img_of = {}
for im in images:
    for t in range(im["type_start"], im["type_start"] + im["type_count"]):
        img_of[t] = im["name"]

by_type_f = collections.defaultdict(list)
for i, f in enumerate(fields):
    by_type_f[f["declaring_type"]].append({"n": f["name"], "t": ftypes[i]["name"]})
by_method_p = collections.defaultdict(list)
for i, p in enumerate(params):
    by_method_p[p["method"]].append([ptypes[i]["name"], p["name"]])
by_type_m = collections.defaultdict(list)
for i, m in enumerate(methods):
    a = maddr[i]
    by_type_m[m["declaring_type"]].append({
        "g": i,  # global method index (== MethodDef metadata-usage index)
        "n": m["name"],
        "addr": a["address"] if a.get("state") == "code" else None,
        "ret": rtypes[i]["name"],
        "params": by_method_p.get(i, []),
    })

with open(os.path.join(out, "il2cpp_index.jsonl"), "w", encoding="utf-8") as f:
    for i, t in enumerate(types):
        f.write(json.dumps({
            "i": i, "image": img_of.get(i), "ns": t.get("namespace", ""), "name": t["name"],
            "decl": t.get("declaring_type"), "fields": by_type_f.get(i, []), "methods": by_type_m.get(i, []),
        }, ensure_ascii=False) + "\n")

def esc(s):
    return s.replace("\\", "\\\\").replace("\n", "\\n").replace("\t", "\\t").replace("\r", "\\r")

with open(os.path.join(out, "il2cpp_strings.tsv"), "w", encoding="utf-8") as f:
    for i, s in enumerate(r["string_literals"]):
        v = s.get("value")
        if v is None:
            v = "<base64:%s>" % s.get("value_base64")
        f.write(f"{i}\t{esc(v)}\n")
print("types", len(types), "methods", len(methods), "fields", len(fields), "strings", len(r["string_literals"]))
