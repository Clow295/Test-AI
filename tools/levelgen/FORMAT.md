# Đặc tả bộ sinh màn Crystal Fill (v0.9.179, `GEN_VERSION` 11)

Rút ra từ `js/generator.js`, `js/levels.js`, `js/difficulty*.js`, `js/level-pack.js` (bản live).

## 1. Đường đi một màn
`getLevelDef(n)` → `Generator.generateBase(def, opts)`:
1. `key = genKey(def)` (`P{n}#{salt}#g11#…`); nếu `LEVEL_PACK.v === STORE_V` và có `items[key]` → dùng ngay (màn 1–100).
2. Không có → vòng **generate-and-test**: `tries = CONFIG.gen.candidates (12)` phương án, mỗi phương án:
   `buildLayout(def, picture, seed = hash(key) + c·7919)` → `Rules.solve` (hợp lệ? có `solution`, `maxSlotsUsed`) → `evaluate(layout, sims=24)` (xen kẽ bot casual/smart) = `failRate`.
   Chọn phương án có |failRate − `def.targetFail`| nhỏ nhất; 3 phương án gần nhất đo thêm `finalSims=40`; loại phương án mà bot giỏi thua > `maxSmartFail=0.4`.
3. Nhánh "căng hơn" (`boosted`) / "nhẹ hơn" (`softened`) / bớt xích (`CHAIN_STEPS`) theo phương án đã thử → đây là phần "hill-climb thô" của game.

**Sinh ngược đã có sẵn**: `buildLayout` = `placeObstacles` → `generateSequence` (dựng chuỗi nước thắng từ tranh đã tô kín) → `absorbSmall` / `mergeBlocks` / `advanceBlocks` (đào xe lên sớm) / `bundleDetails` → `spreadColumns` hoặc `assignColumns` → `decorate` (xích, xe "?") → `makeShelf`. `solution` = chuỗi nước thắng đã biết; `Rules.solve` kiểm lại.

## 2. Nguồn không tất định (đã xác minh bằng `proto-determinism.cjs`)
Chỉ có **đồng hồ**: `performance.now()` trong vòng phương án (`budget*0.55`) và các `deadline` của `mergeBlocks`, `absorbSmall`, `advanceBlocks`, `spreadColumns`, `buildLayout`. Seed phương án là cố định.
- `generateBase(def, {noStore:true, noPack:true, budgetMs: 1e9})` → **cùng kết quả từng byte** (màn 201, 776, 415, 559, 292, chạy 2 lần ở 2 context), 2–3,3 s/màn.
- Cùng màn nhưng khác budget cho kết quả khác (màn 776: failRate 0,063 vs 0,078) → bản đang chơi phụ thuộc tốc độ máy.

## 3. Định dạng `level-pack.js`
```
/* header: tools/bake-levels.ps1 … thống kê từng màn */
(function () {
  const BR = (window.BR = window.BR || {});
  BR.LEVEL_PACK = { v: "11-s4-f-m8", made: "YYYY-MM-DD HH:MM", items: { "<genKey>": <packLayout>, … }, };
})();
```
`v` = `STORE_V = GEN_VERSION + '-s' + slotCount + '-f'(fullSlotsLose) + '-m8'`; lệch `v` → game bỏ cả pack. Mỗi `items[key]` = `Generator.packLayout(layout)`:

| trường | ý nghĩa |
|---|---|
| `seed` | seed phương án thắng |
| `failRate` | tỉ lệ thua bot đo lúc tạo (0–1) |
| `planSlots` / `planLimit` | số ô chờ tối đa lời giải dùng / ngân sách ô chờ của luật màn |
| `genMs` | thời gian tạo (chỉ để báo cáo — **đặt 0 khi so sánh**) |
| `columns` | `columns[j]` = danh sách id xe từ đầu cột tới cuối |
| `blocks[i]` | `[color, count, planAt, col, depth, mystery(0/1), link(-1 | id), linkOrder]` (id = chỉ số) |
| `ices[]` | `[count, cells]` hoặc `[count, cells, color]` (khoá màu) |
| `blasters[]` | `[color, ammo, cells]` |
| `solution[]` | `[id]` = cất xe · `[id, at]` = đổ vào ô `at` (−1 = tự chọn) |
| `shelves` | (tuỳ chọn) `[[cột…]]` kệ 2 tầng |
`unpackLayout` ghép lại với tranh/`def`: `slotCount = CONFIG.slotCount (+1 nếu preParked)`, `openRows`, `diagonal` lấy từ CONFIG.

Khoá `genKey` gồm: `def.id`, `salt` (độ khó làm tròn, cỡ tranh, tên tranh, chữ ký tranh), cờ cơ chế (`#ice3 #lk2 #sh1 #bk4 #bo1`, tutLayout, `#cc1`, `#ss`, `#tcN`, `#cN`, `#a`, `#xN`, `#oTAG`). **Đổi độ khó/tranh/luật → khoá đổi → pack không khớp → game tự sinh lại lúc chạy.** Vì vậy bake phải dùng đúng `getLevelDef` của bản game đích.

## 4. Tham số đáng điều khiển (`CONFIG.gen`, `def`)
`candidates 12`, `sims 24`, `finalSims 40`, `maxSmartFail 0.4`, `budgetMs 1800`, `boxMin 5`, `boxMax 40`, `boxMaxHard 80`, `soften`, `wholePool`, `evenChop`, `bundleMax`; `def.targetFail`, `mergeChance`, `advanceChance/Max`, `planParks`, `linkRatio/vertRatio`, `mysteryRatio`, `disorder`, `cols`, `shelves`, `ices`, `blasters`, `locks`. Gói 1–100 bake với 36 phương án, 400 ván/màn (header `level-pack.js`).

## 5. Công cụ trong thư mục này
- `lib/pack.cjs` — `parsePack` / `serializePack`; `node roundtrip.cjs` khớp **từng byte** với pack live (100 màn).
- `proto-determinism.cjs` — bằng chứng mục 2.
