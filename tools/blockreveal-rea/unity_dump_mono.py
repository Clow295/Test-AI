import sys, os, json, csv, collections, re, time
import UnityPy
from UnityPy.helpers.TypeTreeGenerator import TypeTreeGenerator

APP = sys.argv[1]
UNCH = sys.argv[2]
OUT = sys.argv[3]
os.makedirs(OUT + "/mono", exist_ok=True)
os.makedirs(OUT + "/textassets", exist_ok=True)

from UnityPy.helpers.TypeTreeNode import TypeTreeNode

class G(TypeTreeGenerator):
    """IL2CPP assembly names are stored without the .dll suffix."""
    def get_nodes_up(self, assembly, fullname):
        if assembly.endswith(".dll"):
            assembly = assembly[:-4]
        key = (assembly, fullname)
        if key in self.cache:
            return self.cache[key]
        base_nodes = self.get_nodes(assembly, fullname)
        node = TypeTreeNode.from_list([
            TypeTreeNode(b.m_Level, b.m_Type, b.m_Name, 0, 0, m_MetaFlag=b.m_MetaFlag) for b in base_nodes])
        self.cache[key] = node
        return node

gen = G("2022.3.62f2")
gen.load_il2cpp(open(UNCH, "rb").read(), open(APP + "/Data/Managed/Metadata/global-metadata.dat", "rb").read())
env = UnityPy.load(APP + "/Data/data.unity3d")

# pass 1 (no generator): resolve script class for every MonoBehaviour
CLASSKEY = {}
for obj in env.objects:
    if obj.type.name != "MonoBehaviour":
        continue
    try:
        sc = obj.read(check_read=False).m_Script.deref_parse_as_object()
        CLASSKEY[(obj.assets_file.name, obj.path_id)] = f"{sc.m_AssemblyName}|{sc.m_Namespace}|{sc.m_ClassName}"
    except Exception as e:
        CLASSKEY[(obj.assets_file.name, obj.path_id)] = f"?|?|<no-script>"
print("pass1 classes resolved:", len(CLASSKEY), flush=True)
env.typetree_generator = gen

def safe(s):
    return re.sub(r"[^A-Za-z0-9_.-]+", "_", s)[:150]

go_cache = {}
def go_name(ptr):
    try:
        if ptr is None or ptr.m_PathID == 0:
            return None
        k = (id(ptr.assets_file), ptr.m_PathID)
        if k in go_cache:
            return go_cache[k]
        o = ptr.deref()
        n = o.parse_as_object().m_Name
        go_cache[k] = n
        return n
    except Exception:
        return None

stats = collections.defaultdict(lambda: {"count": 0, "ok": 0, "attached": 0, "err": collections.Counter(), "bytes": 0})
handles = {}
t0 = time.time()
n = 0
for obj in env.objects:
    t = obj.type.name
    if t == "TextAsset":
        try:
            ta = obj.parse_as_object()
            raw = ta.m_Script if isinstance(ta.m_Script, (bytes, bytearray)) else str(ta.m_Script).encode("utf-8", "surrogateescape")
            fn = f"{OUT}/textassets/{safe(ta.m_Name)}__{obj.path_id}.bin"
            open(fn, "wb").write(raw)
        except Exception as e:
            print("TextAsset err", obj.path_id, e)
        continue
    if t != "MonoBehaviour":
        continue
    n += 1
    key = CLASSKEY.get((obj.assets_file.name, obj.path_id), "?|?|<unknown>")
    s = stats[key]
    s["count"] += 1
    s["bytes"] += obj.byte_size
    rec = {"file": obj.assets_file.name, "path_id": obj.path_id, "size": obj.byte_size}
    try:
        dd = obj.parse_as_dict()
        s["ok"] += 1
        gn = None
        gp = dd.get("m_GameObject")
        if isinstance(gp, dict) and gp.get("m_PathID", 0) != 0:
            s["attached"] += 1
        rec["name"] = dd.get("m_Name")
        rec["data"] = dd
    except Exception as e:
        s["err"][f"{type(e).__name__}: {str(e)[:80]}"] += 1
        rec["error"] = f"{type(e).__name__}: {str(e)[:120]}"
    asm, ns, cl = key.split("|")
    fn = f"{OUT}/mono/{safe(asm)}__{safe(ns + '.' + cl)}.jsonl"
    h = handles.get(fn)
    if h is None:
        h = handles[fn] = open(fn, "w", encoding="utf-8")
    h.write(json.dumps(rec, default=lambda o: f"<{type(o).__name__}>", ensure_ascii=False) + "\n")
    if n % 1000 == 0:
        print("..", n, round(time.time() - t0, 1), "s", flush=True)
for h in handles.values():
    h.close()
with open(OUT + "/mono_class_summary.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["assembly", "namespace", "class", "count", "parsed_ok", "attached_to_go", "total_bytes", "errors"])
    for k, s in sorted(stats.items(), key=lambda x: (x[0].split("|")[0] != "Assembly-CSharp", -x[1]["total_bytes"] if False else -x[1]["bytes"])):
        a, ns, cl = k.split("|")
        w.writerow([a, ns, cl, s["count"], s["ok"], s["attached"], s["bytes"], json.dumps(dict(s["err"]))[:200]])
print("MonoBehaviours:", n, "classes:", len(stats), "time", round(time.time() - t0, 1))
