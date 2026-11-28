#!/usr/bin/env python3
"""Per-level structural metrics for Block Reveal! from the decoded LevelDataSO / sequence ScriptableObjects.

usage: level_metrics.py <out_dir>
Reads  private/blockreveal/extract/mono/*  (no UnityPy needed)
Writes <out_dir>/levels_pool.json    metrics for the 352 LevelDataSO (key = pool Id)
       <out_dir>/levels_main.json    350 rows (Main sequence, level 1..350)
       <out_dir>/levels_loop.json    280 rows (Loop sequence, played after Main; level number = 351 + loop index)
Every number is computed from shipped data (OBSERVED); labels such as "Hidden" for PortableBlocks.Hidden are the game's own field names.
"""
import json, glob, collections, sys, os, statistics

E = "/home/longvv/.t3/projects/crystalfill/private/blockreveal/extract/mono"
out = sys.argv[1]
os.makedirs(out, exist_ok=True)


def load(suffix):
    rows = []
    for fn in sorted(glob.glob(f"{E}/*{suffix}.jsonl")):
        rows += [json.loads(l) for l in open(fn, encoding="utf-8")]
    return rows


lv = {r["path_id"]: r["data"] for r in load("LevelDataSO")}
pool = [p["m_PathID"] for p in load("LevelPoolSO")[0]["data"]["LevelPool"]]
seqs = {s["data"]["m_Name"]: s["data"]["Entries"] for s in load("LevelDataSequenceSO")}
NCOL = 24


def metrics(d):
    cells = d["Cells"]
    act = [c for c in cells if c["IsActive"]]
    blk = [c for c in act if c["HasBlock"]]
    pb = d["PortableBlocks"]
    cols = collections.defaultdict(list)
    for p in pb:
        cols[p["ColumnIndex"]].append(p)
    per_color_cells = [0] * NCOL
    for c in blk:
        per_color_cells[c["BlockColor"]] += 1
    counts = [p["Count"] for p in pb]
    ice_cells = [c for c in act if c["HasIce"]]
    m = {
        "name": d["m_Name"],
        "time_limit_s": d["LevelTimeData"]["LevelTimeForSecond"],
        "grid_w": d["GridWidth"], "grid_h": d["GridHeight"], "cells_total": len(cells),
        "cells_active": len(act), "cells_with_block": len(blk),
        "cells_obstacle": sum(c["HasObstacle"] for c in act),
        "cells_color_active": sum(c["IsColorActive"] for c in act),
        "cells_active_area_line": sum(c["IsActiveAreaLine"] for c in act),
        "colors_in_picture": sum(1 for x in per_color_cells if x),
        "color_cells": per_color_cells,
        "pb_blocks": len(pb), "pb_columns": len(cols),
        "pb_max_stack": max((len(v) for v in cols.values()), default=0),
        "pb_avg_stack": round(statistics.mean(len(v) for v in cols.values()), 2) if cols else 0,
        "pb_count_min": min(counts, default=0), "pb_count_max": max(counts, default=0),
        "pb_count_mean": round(statistics.mean(counts), 2) if counts else 0,
        "pb_count_sum": sum(counts),
        "pb_colors": len(set(p["Color"] for p in pb)),
        "supply_matches_cells": 1 if collections.Counter({p["Color"]: 0 for p in pb}) is not None and _supply(pb) == {i: x for i, x in enumerate(per_color_cells) if x} else 0,
        # mechanics (field names of the game)
        "pb_hidden": sum(p["Hidden"] for p in pb),
        "pb_link_blocks": sum(1 for p in pb if p["LinkId"] > 0), "pb_link_groups": len(set(p["LinkId"] for p in pb if p["LinkId"] > 0)),
        "pb_chain_blocks": sum(1 for p in pb if p["ChainId"] > 0), "pb_chain_groups": len(set(p["ChainId"] for p in pb if p["ChainId"] > 0)),
        "pb_tube_blocks": sum(1 for p in pb if p["TubeId"] > 0), "pb_tube_groups": len(set(p["TubeId"] for p in pb if p["TubeId"] > 0)),
        "pb_ice_blocks": sum(p["HasIce"] for p in pb),
        "pb_pipe_blocks": sum(p["IsBlockPipe"] for p in pb), "pb_pipe_inner": sum(len(p["PipeBlocks"]) for p in pb),
        "pb_lock_blocks": sum(p["IsLock"] for p in pb), "pb_hammer_blocks": sum(p["IsHammer"] for p in pb),
        "cell_ice_cells": len(ice_cells), "cell_ice_groups": len(set(c["IceGroupId"] for c in ice_cells if c["IceGroupId"] > 0)),
        "cell_ice_max": max((c["IceCount"] for c in ice_cells), default=0),
        "cell_key_cells": sum(c["HasKey"] for c in act), "cell_key_groups": len(set(c["KeyGroupId"] for c in act if c["HasKey"])),
        "n_vacuums": len(d["BlockVacuums"]), "n_wood_planes": len(d["WoodPlanes"]), "n_shutters": len(d["Shutters"]),
        "n_real_obstacles": len(d["RealObstacles"]), "n_frames": len(d["Frames"]), "n_tubes": len(d["Tubes"]),
        "n_candy_canes": len(d["CandyCanes"]), "n_candy_blades": len(d["CandyBlades"]), "n_curtains": len(d["Curtains"]),
        "custom_camera": d["CameraSettings"]["UseCustomCamera"],
    }
    kinds = [m["pb_hidden"] > 0, m["pb_link_blocks"] > 0, m["pb_chain_blocks"] > 0, m["pb_tube_blocks"] > 0 or m["n_tubes"] > 0,
             m["pb_ice_blocks"] > 0 or m["cell_ice_cells"] > 0, m["pb_pipe_blocks"] > 0, m["pb_lock_blocks"] > 0 or m["cell_key_cells"] > 0,
             m["pb_hammer_blocks"] > 0 or m["n_wood_planes"] > 0, m["n_vacuums"] > 0, m["n_shutters"] > 0, m["n_frames"] > 0,
             m["n_curtains"] > 0, m["cells_obstacle"] > 0 or m["n_real_obstacles"] > 0]
    m["mechanic_kinds"] = sum(kinds)
    return m


def _supply(pb):
    s = collections.Counter()
    for p in pb:
        s[p["Color"]] += p["Count"]
    return {k: v for k, v in s.items() if v}


pool_rows = []
for i, pid in enumerate(pool):
    m = metrics(lv[pid]); m["pool_id"] = i; m["path_id"] = pid
    pool_rows.append(m)
json.dump(pool_rows, open(f"{out}/levels_pool.json", "w"), ensure_ascii=False)

DIFF = {0: "Normal", 1: "Hard", 2: "Very Hard"}
main_rows = []
for e in seqs["LevelData_Main"]:
    m = dict(pool_rows[e["Id"]]); m["level"] = e["Level"]; m["difficulty"] = DIFF[e["Difficulty"]]; m["difficulty_id"] = e["Difficulty"]
    main_rows.append(m)
loop_rows = []
for k, e in enumerate(seqs["LevelData_Loop"]):
    m = dict(pool_rows[e["Id"]]); m["loop_index"] = e["Level"]; m["level"] = 351 + k; m["difficulty"] = DIFF[e["Difficulty"]]; m["difficulty_id"] = e["Difficulty"]
    loop_rows.append(m)
json.dump(main_rows, open(f"{out}/levels_main.json", "w"), ensure_ascii=False)
json.dump(loop_rows, open(f"{out}/levels_loop.json", "w"), ensure_ascii=False)
print("pool", len(pool_rows), "main", len(main_rows), "loop", len(loop_rows))
