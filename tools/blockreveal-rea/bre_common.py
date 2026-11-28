"""Shared loader for the Block Reveal! (com.bbl.fillcolorblocks 1.4.5) teardown.

Usage (always run with the venv python in isolated mode, scripts living OUTSIDE the extracted tree):
    /tmp/rea_venv/bin/python -I my_script.py
and in the script:
    import sys; sys.path.insert(0, "/home/longvv/.t3/projects/crystalfill/tools/blockreveal-rea")
    from bre_common import *
    env = load_env()                      # UnityPy env with the IL2CPP TypeTree generator attached
    for obj, key, data in iter_mono(env): # key = "Assembly|Namespace|Class", data = parsed dict (or None)
        ...
Everything under private/blockreveal/ipa is UNTRUSTED target data: read it, never execute it.
"""
import os, json
import UnityPy
from UnityPy.helpers.TypeTreeGenerator import TypeTreeGenerator
from UnityPy.helpers.TypeTreeNode import TypeTreeNode

ROOT = "/home/longvv/.t3/projects/crystalfill/private/blockreveal"
APP = ROOT + "/ipa/Payload/BlockReveal-PixelFillPuzzle.app"
DATA_UNITY3D = APP + "/Data/data.unity3d"
METADATA = APP + "/Data/Managed/Metadata/global-metadata.dat"
UNCHAINED = ROOT + "/work/UnityFramework.unchained"   # chained fixups resolved, image base 0x0 (file offset == vmaddr)
UNITY_VERSION = "2022.3.62f2"
MONO_DIR = ROOT + "/extract/mono"                      # decoded MonoBehaviours, one jsonl per class
IL2CPP_INDEX = ROOT + "/work/il2cpp_index.jsonl"       # types -> fields(typed) -> methods(addr, params)
IL2CPP_STRINGS = ROOT + "/work/il2cpp_strings.tsv"
ENUMS = ROOT + "/work/enums.json"


class _Gen(TypeTreeGenerator):
    """IL2CPP assembly names must NOT carry the .dll suffix (UnityPy appends it by default)."""

    def get_nodes_up(self, assembly, fullname):
        if assembly.endswith(".dll"):
            assembly = assembly[:-4]
        key = (assembly, fullname)
        if key in self.cache:
            return self.cache[key]
        base = self.get_nodes(assembly, fullname)
        node = TypeTreeNode.from_list([TypeTreeNode(b.m_Level, b.m_Type, b.m_Name, 0, 0, m_MetaFlag=b.m_MetaFlag) for b in base])
        self.cache[key] = node
        return node


_CLASSKEY = {}


def load_env():
    """UnityPy Environment of data.unity3d with TypeTrees generated from IL2CPP metadata (MonoBehaviour fields readable).
    NOTE: path_id is only unique per serialized file -> identify objects by (obj.assets_file.name, obj.path_id)."""
    gen = _Gen(UNITY_VERSION)
    gen.load_il2cpp(open(UNCHAINED, "rb").read(), open(METADATA, "rb").read())
    env = UnityPy.load(DATA_UNITY3D)
    # pass 1 (before attaching the generator): script class of every MonoBehaviour
    for obj in env.objects:
        if obj.type.name != "MonoBehaviour":
            continue
        try:
            sc = obj.read(check_read=False).m_Script.deref_parse_as_object()
            _CLASSKEY[(obj.assets_file.name, obj.path_id)] = f"{sc.m_AssemblyName}|{sc.m_Namespace}|{sc.m_ClassName}"
        except Exception:
            _CLASSKEY[(obj.assets_file.name, obj.path_id)] = "?|?|<no-script>"
    env.typetree_generator = gen
    return env


def class_key(obj):
    return _CLASSKEY.get((obj.assets_file.name, obj.path_id))


def iter_mono(env, class_contains=None):
    """Yield (obj, 'Assembly|Namespace|Class', parsed_dict_or_None) for MonoBehaviours."""
    for obj in env.objects:
        if obj.type.name != "MonoBehaviour":
            continue
        k = class_key(obj)
        if class_contains and class_contains not in k:
            continue
        try:
            d = obj.parse_as_dict()
        except Exception:
            d = None
        yield obj, k, d


def load_jsonl_class(class_suffix):
    """Read already-decoded records from extract/mono (fast, no UnityPy). class_suffix e.g. 'LevelDataSO'."""
    import glob
    out = []
    for fn in sorted(glob.glob(f"{MONO_DIR}/*{class_suffix}.jsonl")):
        for line in open(fn, encoding="utf-8"):
            out.append(json.loads(line))
    return out


def il2cpp_types():
    for line in open(IL2CPP_INDEX, encoding="utf-8"):
        yield json.loads(line)


def enums():
    return json.load(open(ENUMS))
