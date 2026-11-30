# Tiến độ: tool auto-gen level cho Crystal Fill

> **Quy trình bắt buộc:** sau MỖI bước, cập nhật file này (trạng thái + số đo + việc kế tiếp) và ghi mọi lỗi / xung đột logic gặp phải vào [ERRORS.md](ERRORS.md).
> Đầu mỗi phiên làm việc: đọc file này trước để biết đang ở bước nào của plan.

**Plan đang thực hiện:** `/home/longvv/.t3/userdata/claude-freeclaudecode/plans/lazy-weaving-rocket.md` (tool auto-gen level, thư mục `tools/levelgen/`).
**Đầu ra cuối:** `level-pack.js` (1000 màn, tất định) + `difficulty-data.js` (đường cong) để chép vào repo game thật. Tool chạy trên bản tải về `tools/playtest/.cache/site`.

## PHA B (yêu cầu 2026-11-23): Level Editor chạy được, màn hình giống gameplay
Yêu cầu: tool gen level có giao diện, "màn hình giống gameplay", đủ chức năng setup level, dùng logic đã nghiên cứu. 2 khu vực:
- **Trên – phần tranh:** import tranh 2D → đọc mảng màu → đo độ phức tạp (dài × rộng, số màu, số vùng…) → gắn vào các ô trên bàn.
- **Dưới – các hộp màu (xe):** tự sinh thứ tự màu (thuật toán sinh ngược + leo đồi đã làm) + thuật toán **auto-swap theo cấu hình**: khi người chơi tô tới một mức tiến trình (vd. 60%) thì các hộp đang ẩn / chưa lộ đổi chỗ nhau để tạo lựa chọn tốn nhiều nước, dồn đầy ô chờ.

**Quyết định kiến trúc:** editor = chính trang game (`index.html` của `.cache/site`, nạp qua server tĩnh nhỏ, tiêm thêm `lg/*.js`) + bảng điều khiển cạnh màn chơi (như `edit-tool.js` của game) ⇒ hình ảnh/luật 100% như gameplay, chơi thử bằng kéo thả thật. Màn tuỳ biến đi qua hook `BR.getLevelDef` + `BR.Generator.generate`. Việc nặng (tự dò tới độ khó đích, đo bot) chạy ở server bằng worker pool đã có; việc nhẹ chạy trong trình duyệt. Module Node dùng chung (`mutate/spec/eval-core/gen-core`) được server gói cho trình duyệt.

| Bước | Nội dung | Trạng thái |
|---|---|---|
| B0 | Khảo sát game: `Game.start` → `Generator.generate(def)`; tranh `{W,H,palette,colors(Int8, y=0 đáy)}`; `Pictures.stats` | ✅ |
| B1 | `editor/server.cjs` + `lib/custom.cjs` (hook màn tuỳ biến) + tiêm panel; thấy màn tuỳ biến trong game | ✅ (Chrome thật: màn 500 chơi được, CSS/ảnh game lấy qua proxy `out/assets`) |
| B2 | Khu TRÊN: import ảnh → lượng tử hoá/vùng/độ phức tạp (`lg-image.js`, test 128/128) + panel TRÊN (thả/dán/chọn file, lưới 8–32, số màu, gộp vùng vụn, thống kê, gợi ý độ khó/số xe) | ✅ |
| B3 | Khu DƯỚI: sinh xe + sửa thứ tự (hoán đổi / dời) + kiểm hợp lệ | ✅ (dải xe theo cột, mờ = ẩn, chọn 2 xe → Hoán đổi / Hoàn tác, kiểm invariants + solve) |
| B4 | Thuật toán auto-swap theo tiến trình (`lib/swap.cjs`, test Node) + hook chạy thật khi chơi thử | ✅ (kích hoạt ở 61% trên Chrome thật; hiệu quả: xem ERRORS #14–#16) |
| B5 | Đo bot (server) + tự dò độ khó đích + lưu/xuất JSON/pack | ✅ (đo bot qua `/api/eval`, tự dò `/api/gen`, lưu/tải JSON) |
| B6 | Kiểm trong Chrome thật (Playwright) + ảnh chụp + cập nhật docs | ✅ `editor/e2e-editor.cjs` 6/6, ảnh `out/shots/editor-*.png` |

## Bảng trạng thái (Pha A — gói 1000 màn)

| Bước | Nội dung | Trạng thái | Ghi chú |
|---|---|---|---|
| 0 | `FORMAT.md`, round-trip pack, kiểm tất định | ✅ xong | pack đọc → ghi byte-đúng; game chỉ không tất định do `performance.now()` deadline |
| 1 | `evaluate.cjs` (evaluator tất định) | ✅ xong | 0 khác biệt / 100 màn × 4 bot × 2 lần; khớp `failRate` pack trong ±2,5% |
| 2 | Generator lõi (`gen.cjs`, `lib/gen-core.cjs`, `lib/mutate.cjs`) | ✅ xong | lệch đích TB 2,6% (ẩu) / 1,9% (người) ở màn 201–208; `--twice` byte-giống |
| 3 | Hiệu chỉnh độ khó (`calibrate.cjs`, `bands.json`) | ⏳ chưa làm | tạm dùng `DEFAULT_BANDS` trong `lib/spec.cjs`; bot "người" đã có (eps 0,25) |
| 4 | `bake.cjs` (xong) + `curve.cjs` (chưa) | 🟡 một phần | đã bake đủ 1000 màn → `out/bake/level-pack.js` (1639 KB, 6910 s); chưa làm làm-mượt `difficulty-data.js` |
| 5 | `verify.cjs` | ✅ đạt (sims 60, sau repair) | Spearman 0,83; 6/6 tiêu chí; còn thiếu: e2e trình duyệt trên gói mới + 3 ảnh mẫu từng bậc |

## Kết quả bake + verify (sims 12)

- 1000/1000 màn nạp từ gói, thời gian nạp lớn nhất 27 ms (trước: 6013 ms). Logic: 0 lỗi nghiêm trọng, giải được 100%. Cases: 32/32.
- Màn Khó mà 2 bot thắng 100%: **10 → 0**.
- Thua ẩu theo bậc: easy 6,9% · normal 32,2% · hard 65,2% · super 88,3%. Thua giỏi: hard 7,7% (trước 2,7%), super 15,8% (trước 2,5%).
- Spearman(difficulty, thua ẩu): **0,46 → 0,69** (verify, 12 ván/bot, có nhiễu) · **0,854** (số đo chính xác của generator trên 900 màn sinh) · Spearman(difficulty, thua người) 0,80 (chính xác).
  - ❌ tiêu chí plan ≥ 0,8 chưa đạt ở verify. Nghi nhiễu mẫu nhỏ + 100 màn cũ không đổi + bảng difficulty chỉ có 47 giá trị khác nhau (nhiều hạng trùng). Đang kiểm bằng `verify --sims 60` (chạy dở khi phiên đứt, cần chạy lại).
- Lệch đích TB (chính xác): ẩu 5,5% · người 3,6%; 132 màn lệch ẩu > 10%, 94 màn lệch người > 8% → cần vòng "sửa màn lệch" sau bake.
- Thời gian sinh TB 78 s CPU/màn, lâu nhất 534 s. Mục tiêu "< 2 s/màn" của plan **không thực tế** → thay bằng "bake offline một lần ~ 2 giờ trên 16 worker".

## Kết quả verify (sims 60) — ✅ đạt toàn bộ tiêu chí plan
- Logic 0 lỗi nghiêm trọng · cases 32/32 · mọi 1000 màn nạp từ gói (≤ 21 ms) · 0 màn Khó mà 2 bot thắng 100% (trước: 10).
- Spearman(difficulty, thua ẩu) **0,46 → 0,80** (sát ngưỡng) · thua giỏi 0,04 → 0,29.
- Thua ẩu: easy 6,7% · normal 31,4% · hard 64,7% · super 87,7%; thua giỏi: hard 8,2% · super 14,6%.
- Báo cáo: `out/verify60/verify.md`. (Lần verify 12 ván cho 0,69 là do nhiễu — ERRORS #10.)

## Repair (sinh lại màn lệch đích)
- **Vòng 1 (salt 1) ✅:** 185 màn lệch (ẩu > 10% hoặc người > 8%) → cải thiện 99 (1067 s). Lệch TB ẩu 5,5% → 4,9%, người 3,6% → 3,2%; còn 128 màn lệch. Cache các vòng: `out/bake/cache-0.round0.json`, `.round1.json`.
- **10 màn "Khó mà 2 bot thắng 100%" (103, 108, 168, 530, 658, 703, 763, 843, 943, 963):** đều đã sinh lại, thua ẩu 47–76% (đích 53–67%), thua người 17–32% (đích 16–25%), bot giỏi 0–23%.
- **Vòng 2 (salt 2) ✅:** 129 màn lệch → cải thiện 60 (799 s). Lệch TB ẩu 4,7% · người 3,0%; còn 105 màn lệch; bot giỏi > 40%: 520, 560, 620, 660, 750, 860, 928, 973, 980. Cache: `cache-0.round2.json`.
- **Verify sau repair (sims 60, `out/verify60b/verify.md`) ✅ 6/6 tiêu chí:** Spearman(ẩu) **0,83** (gốc 0,46) · thua giỏi 0,31 · 0 màn Khó dễ · nạp ≤ 4 ms · logic 0 lỗi · cases 32/32. Thua ẩu: easy 6,7% · normal 31,4% · hard 64,4% · super 86,8%; thua giỏi: hard 7,4% · super 16,3%.
- **Gói giao:** `tools/levelgen/out/bake/level-pack.js` (1645 KB, 1000 màn; màn 1–100 giữ nguyên gói duyệt) — chép vào `js/level-pack.js` của repo game thật. Chưa chép, chưa commit.
- Màn bot giỏi thua > 40% (cổng `maxSmart`): 520, 560, 620, 660, 723, 750, 860, 900, 928, 973, 980 — toàn màn super; xem ERRORS #12.
- Lưu ý: salt chỉ đổi rng leo đồi; 32 seed khởi tạo vẫn theo `genKey`.

## Việc kế tiếp
1. ~~verify --sims 60~~ ✅ xong.
2. Màn lệch lớn (xem `out/bake/bake.csv`): sinh lại với `--seed` khác / thêm vòng, gộp bản tốt hơn.
3. Bước 3: `calibrate.cjs` từ `levels.csv` + `bake.csv`; xem lại dải mục tiêu (bot giỏi gần như thắng 100% nên độ khó dựa vào bot ẩu + người).
4. Bước 4b: `curve.cjs` (làm mượt / răng cưa bảng `levels[]`). Lưu ý: đổi `difficulty-data.js` đổi `genKey` ⇒ phải bake lại.
5. Màn 750: bot giỏi thua 100% (nhưng có lời giải) → xem lại.
6. Chưa commit gì (chỉ commit khi người dùng yêu cầu).

## Nhật ký bước
- **Bước 2 (hiệu chỉnh tìm kiếm):** đua 2 trục (ẩu + người), núm `shift` dịch t hiệu dụng, tiêu chí chấp nhận chặt (|ẩu−đích| ≤ 0,6·tol, |người−đích| ≤ 1·tol), init 32 · iters 60. Chi tiết lỗi: ERRORS.md #3–#7.
- **Bước 4a (bake):** chạy theo đợt 64 màn, cache `out/bake/cache-0.json` (làm tiếp được nếu ngắt).
- **Bước 5a (verify):** `verify.cjs` dựng bản site có gói mới rồi chạy logic + cases, so với `playtest/out/levels.csv`.


## Chạy Level Editor
`cd tools/levelgen && nohup node editor/server.cjs --port 8123 --workers 6 > out/server.log 2>&1 &` → mở http://127.0.0.1:8123/?pic=150 (cùng trang game thật + panel bên phải; màn 500 = màn tuỳ biến).
Kiểm: `node editor/e2e-editor.cjs` (Chrome headless, cần server đang chạy).

## Phòng thí nghiệm độ khó + sequence (2026-11-25)
- `lab/` (lab.cjs, lab-run.cjs, stats.cjs, analyze.cjs, analyze2.cjs, model.cjs): đo cấu trúc, replay lời giải, bait, 4 bot dẫn hướng, đường ε cho 1000 màn (701 s, 0 lỗi → `lab/out/lab.json`).
- Kết quả đầy đủ: `docs/DIFFICULTY_FORMULA.md`. D★ = diện tích dưới đường thua-theo-ε; D̂ hồi quy 7 chỉ số (CV Spearman 0,79); slack = (slots−1) − solveMaxSlots, 540/1000 màn slack 0.
- Sequence: bot dẫn hướng không tạo khoảng cách (Δ −0,01); độ khó nằm ở slack + nước sạch + cột/cơ chế → đề xuất 3 núm (tha lỗi, rộng lựa chọn, telegraph).
- `pacing.cjs` (+ `out/curve-v6.json`): sinh `levels[]` theo đuôi số; gần tương đương bảng cũ. Chưa đụng `difficulty-data.js` (đổi ⇒ bake lại).
- Việc mở: telemetry người để chỉnh ε; Poisson ngân sách lỗi chưa dùng được; cổng D̂ trong evaluate.cjs chưa làm.

## Chuyển thuật toán vào game thật (2026-11-25)
- **Editor riêng đã cất:** `tools/levelgen/editor/` → `tools/levelgen/_shelved/editor/` (khôi phục: xem `_shelved/README.md`). Các mục "Chạy Level Editor" và bảng pha B ở trên chỉ còn giá trị lịch sử.
- **Đưa vào repo game `/home/longvv/Project/crystal-fill-sort-puzzle` (chưa commit):**
  - `js/levelgen.js` → `BR.LevelGen` (911 dòng, IIFE, không phụ thuộc Node): `generate/generateSync` (init → leo đồi → chốt, tất định theo số vòng, có tiến độ + huỷ), `evaluate`, `measure/measureAsync` (đường ε → D★/d★), `features`, `predict` (D̂/d̂), `check`, `toEdit`, `pacing.build/metrics`.
  - `tools/levelgen-selftest.cjs`: so với `lib/gen-core.cjs` trên 8 màn (150, 151, 300, 555, 100, 16, 17, 21) → packed + report **giống hệt**; async = sync; tất định; huỷ; D★/D̂ khớp; pacing khớp `curve-v6.json` 0 sai khác. Chạy lại ngày 2026-11-25: PASS toàn bộ (≈10 phút).
  - `js/edit-tool.js`: tab **🎲 Tự sinh** (cấu hình Nhanh/Chuẩn, hạt, tiến độ, Dừng, ứng viên với ẩu/người/giỏi + D̂, Áp dụng qua `LevelEdit.setLevel`, nút đo D★). `css/style.css`: select/disabled. `index.html`, `tests.html`: thẻ script.
  - `tools/playtest/lib/game-loader.cjs`: tham số `extraFiles`.
- **Kiểm Chrome thật (Playwright, màn 16):** mở `?level=16&edit=1&tab=gen` → sinh 15 s (cấu hình Nhanh) → Áp dụng → `layout.edited = true` → đo ε chạy; 0 lỗi console.
- **Số thời gian (Node):** `generateSync` mặc định easy #16 ≈ 7 s, normal #27 ≈ 6 s, hard #15 ≈ 14 s; `measure` games=60 ≈ 1,5–3 s/màn.
- **Giới hạn:** lát async nhường ≤ 20 ms nhưng `buildLayout/generateBase/solve` của game không ngắt được (đo trễ ≈ 66 ms ở màn 21). `toEdit` chỉ lưu cột xe — tranh/chướng ngại lấy từ màn gốc nên layout sinh ra phải khớp tổng gem của màn gốc, nếu không UI từ chối áp dụng.
- Việc mở: gắn pacing vào "Bảng độ khó" (`js/editor.js`, mẫu đường cong); e2e Chrome tab Tự sinh chưa đưa vào kho test (script tạm).

## Nghiên cứu cấu trúc tranh với DyePop (2026-11-26)
- `lab/dyepop/` (sim, features, run, analyze, ours, peel, compare, ablate, swap): mô phỏng luật DyePop (bản port ThreeJS), đặc trưng tranh dùng chung 2 game, đo 40 màn phát hành + 149 màn dùng được, đo 400 màn Crystal Fill, thí nghiệm bỏ tường/sương (DyePop) và hoán tranh (Crystal Fill, 4 định nghĩa × 16 tranh).
- Kết luận + số liệu + giới hạn: `private/DYEPOP_VS_CRYSTALFILL_PICTURE_STRUCTURE.md` (nội bộ, gitignore). Tóm tắt: DyePop khó chủ yếu nhờ hình tường (bỏ tường dS 0,52→0,14, bỏ sương ≈ không đổi); Crystal Fill: cùng định nghĩa, đổi tranh làm bot ẩu thua 0,03→0,70, tác động qua số vùng R/K, vùng trung bình, cặp (màu,lớp)/màu, không qua D; bot giỏi ít bị ảnh hưởng.
- Việc mở: Block Reveal! (chờ output thread khác); thử đưa R/K, meanRegion, pairs/K vào D̂; hoán tranh trên tier easy/hard, mẫu lớn hơn.
- (2026-11-26, sau) Block Reveal!: thread khác giải mã level (`private/blockreveal/analysis/`); `lab/dyepop/blockreveal.cjs` so cấu trúc tranh tĩnh 3 game + nhãn Difficulty 0/1/2. Kết luận: nhãn Hard của BR đi cùng cơ chế (búa, băng, xe ẩn), không đi cùng cấu trúc tranh; tranh BR sạch (0 vùng lẻ), K≈11, T≈1260. Chưa có luật/bot BR nên chưa đo thua. Chi tiết: mục 7 của `private/DYEPOP_VS_CRYSTALFILL_PICTURE_STRUCTURE.md`.
- (2026-11-26, sau) Phân bổ màu × thứ tự hộp: `seqexp.cjs` (hoán thứ tự hộp, 40 màn) + `decide.cjs`/`decide-an.cjs` (điểm lựa chọn quan trọng). dS 0,24 (aligned) → 0,33 (gốc) → 0,54 (ngẫu nhiên) → 0,81 (anti); điểm quan trọng dồn đầu màn + khi còn 1 ô chờ trống; không quy tắc đơn giản thắng. Mục 8 của doc private.
- (2026-11-26, sau nữa) Block Reveal!: `lab/dyepop/brdigest.cjs` (tóm tắt từng màn: màu, ô mở đầu, lớp lộ, đầu cột đổ được ngay, cờ cơ chế) → `private/BLOCKREVEAL_LEVEL_TEACHING_SCENARIOS.md` (kịch bản dạy L1–L50 + khung L51+). Giả thuyết "booster dạy bằng nỗi đau" (L6/9/12 đầu cột chết 0/3) mới 3 điểm dữ liệu, L47 và L16 lệch. Chưa viết L51–L350.
- (2026-11-26, sau nữa) Game repo: tắt tut `spread` màn 3 (bỏ `3:'spread'` ở `CONFIG.tutorial.scripts`) + thêm tab "📝 Chữ hướng dẫn" trong công cụ Sửa màn (`js/edit-tool.js` › `textHtml`, `TUT_TEXTS`): liệt kê 32 câu hướng dẫn, sửa trực tiếp / Xoá chữ / Khôi phục gốc. Lưu `BR.LevelEdit.setTutText` (localStorage `br_edits.tutText`, xuất vào `edits-data.js › tutText`); `BR.T` (`js/i18n.js`) áp bản sửa (chỉ tiếng Anh; xoá = ẩn mọi ngôn ngữ); bước `info` bị xoá chữ thì `tutorial.js › enter` bỏ qua. Chưa kiểm trong trình duyệt (chỉ kiểm bằng node + stub DOM). Autotest `js/autotest.js:1169` (màn 3 spread) sẽ FAIL vì tut đã tắt.
- (2026-11-26, sau nữa) Game repo: dời bài cất xe `basic2` (layout `park`) từ màn 4 → màn 3 (`CONFIG.tutorial.scripts` {3:'basic2'}, `layouts` {2:'bands',3:'park'}, `levels.js › TUT_HINTS` {3: park}); màn 4 thành màn thường. Kiểm bằng node: màn 3 = basic2/park, màn 4 không bài. Autotest còn chữ "màn 4" cho bài cất xe (`autotest.js` ~1201, 1825) sẽ lệch.
- (2026-11-26, sau nữa) Game repo: tut cất xe (màn 3) — khung chữ che mất vùng trắng cần tô của tranh. Thêm cờ bước `compact: true` (+ `bubbleAbove`) cho `basic2`: `tutorial.js › placeBubble(…, compact)` thu nhỏ khung (css `.tut-bubble.tut-compact`: chữ 3,5cw thay 4,6cw) và gap sát dãy ô chờ 0,022W (trước 0,05W). Chưa kiểm bằng mắt.

## 2026-11-26 — Mảng màu + làm mượt (giảm "ngắt quãng")
- Ngắt quãng = xe tô xong mảng liền màu mà còn dư → phần dư vào ô chờ (gemPath chỉ đi trong MỘT mảng). Gốc: mergeBlocks/absorbSmall/bundleDetails tạo phần dư để tăng độ khó, cartStats chỉ phạt dư ≤ 4 gem.
- Game repo: `generator.patchReport(layout)` (mảng/màu, xe, gợi ý min–max, ngắt/lượt), `cartStats` thêm pours/cutN/cutGems/cutOver, `tidyCost` + `cartPen` phạt cutOver, `tidyEdits` thêm cách (6) tách xe "đủ mảng + phần dư" (`remakeLayout add.after`), `CONFIG.gen.smooth {on,cutFrac 0.08,cutCost 12,pen 0.01}`.
- Editor: tab "🧩 Mảng màu" (bảng theo màu + chọn mức ngắt cho phép + "Làm mượt" xem trước + Áp dụng) — chỉ kiểm bằng node vm, chưa mở trình duyệt.
- Đo (lab/patch/runall.sh, NOPACK=1, màn 10–100 sinh lại, smooth tắt → bật): cut% 28.2→12.9, hiệu suất lượt đổ đầu 83.9→93.6%, màn ≥25% ngắt 54→15, xe 19.0→22.0; bot thua 13.5→10.4% (hard 25.4→18.2, super 63.2→52.2 — màn dễ hơn một chút).
- Chưa làm: gói LEVEL_PACK 1–100 là bản bake sẵn → chưa đổi (cần re-bake); ép cutFrac=0 bằng tay còn màn nhiều chi tiết (vd 60: 36% sau smooth).

## 2026-11-26 — Game repo: Studio, tab Xếp xe, tắt câu i2, dim tutorial màn 1
- Chi tiết thiết kế ở repo game: `DESIGN.md` D535 (tab Xếp xe tách cơ chế + `fillText`), D536 (dim màn 1); README.md có 3 dòng tương ứng.
- Kiểm: `?autotest=edittool` 29/29; `?autotest=tut17` 20/20 (C3 fillText, C4 dim: hình học khung sáng, cất xe giữ nguyên, thả → tắt dần đơn điệu ~0,93 giây, vào lại màn, màn 2 không có, on = 0); Studio 34/34; Chrome thật kéo bằng chuột.
- Bài kiểm đang đỏ do dữ liệu / config người dùng đổi (không do phần này): `?autotest=1` và `?autotest=tut` dừng ở `autotest.js:1203` (bài cất xe `basic2` dời sang màn 3); `tut15` 1 FAIL và C1 cũ (tutText xoá câu bước 2); kỳ vọng tranh màn 2 / 3 của `?autotest=1` và tests.html (người dùng đổi tranh qua Studio).
- Việc mở: máy hút, kệ 2 tầng, khoá màu trong tab Xếp xe; kiểm hợp lệ hộp băng không bảo đảm màn còn giải được; xác nhận "i2".

## 2026-11-26 — Giấu màu ("?") trên tranh mảng to + số cơ chế đặt tay
- "?" trên tranh có màu to (mảng lớn nhất ≥ 35% tranh): `generator.decorate` chọn xe "?" có trọng số (màu to nặng 0,15) + `aimMystery` (16 ván bot mô phỏng, chọn xe có f(1−f) cao, loại f<0,3, rải đều cột). `CONFIG.gen.mystery {aim, bigCut, bigWeight, sim, sims, trapMin}`. Lab `lab/seq/mystery.cjs` + `runmys.sh` (13 màn 1–200, NOPACK): H 0,025→0,068 (×2,7), trap% 7,6→13,8, dom% 32,7→5,1. Bot không đọc cờ "?" nên không đo được tác dụng thật → cần playtest người. `seqquality.cjs` chạy rồi nhưng chưa tổng hợp.
- **Số cơ chế đặt tay từng màn** (game repo, v0.9.183): `Generator.applyMech(def, mech)` (mech = {ices, locks, blasters, shelves, links, mystery}) — chọn hạt đặt chướng ngại `def.obstSeed` (thử 48 hạt, đủ số băng/khoá/máy hút; thiếu chỗ → `def.mechShort`), `def.linkCount/mysteryCount`, `def.mechTag` vào `genKey` (`#m…`). `buildLayout`: `placeObstacles` dùng rng riêng theo `obstSeed` (chướng ngại giống nhau giữa mọi phương án + bản Apply), `fixCounts` (sau tidyCarts) bù/bớt "?" và cặp xích cho đúng số, lời giải được dùng tới số ô chờ tối đa khi có mechTag. `generateBase`: chỉ phương án đủ số vào vòng chọn. `LevelGen.mechanicsOk`: sai số → loại ứng viên. `LevelEdit.mech/setMech` (localStorage `br_edits.mech`, xuất `edits-data.js › mech`), `BR.getLevelDef` áp mech (màn hướng dẫn / JSON không áp). Editor: tab 🎲 Tự sinh có khối "🔧 Đặt số cơ chế" (6 ô số) + báo thực/yêu cầu sau khi sinh.
- Kiểm (tools/levelgen/test-mech.cjs, node): màn 80 {băng2 khoá1 xích3 ?4} khó "super": đủ số, casual 0,767 (mục tiêu 0,768), human 0,367 (0,321); màn 25 hard {băng4 khoá2 máy2 xích5 ?6 kệ1}: đủ số, casual 0,577/0,504, human 0,075/0,147; màn 12, 40, 60 đạt. Round-trip Apply: chướng ngại giống, đủ số, game dựng lại chơi được (không mech: chướng ngại LỆCH — rủi ro cũ nay chỉ còn ở màn không đặt số).
- Chưa làm: kiểm bằng trình duyệt thật (chỉ node); số xích lớn + kệ trên 4 cột (vd xích 5 + kệ) đôi khi chỉ đạt qua LevelGen (generateBase 6 ứng viên có thể thiếu 1 xích → báo lỗi / lấy gần nhất); chưa có autotest trong game.

## 2026-11-27 — Mốc stuck + giới hạn gem từng xe + puzzle (v0.9.184, game repo `js/generator.js`)
- **Trả lời câu hỏi:** trước đó KHÔNG có luật đặt mốc stuck. Chỉ có `planParks` (trần ô chờ cả màn) và `advanceBlocks` (kéo xe lên sớm ngẫu nhiên) — đỉnh căng nằm đâu là tình cờ.
- Khoá def mới (mặc định tắt, màn cũ giữ nguyên — kiểm 24/24 màn buildLayout giống từng byte khi bỏ hook): `stuck:[{at,slots,span=0.08,only}]`, `cartMin`, `cartMax`, `cartBy:{màu:[min,max]}`, `puzzle:true|{casualMin .2, casualMax .75, smartMin .03, smartMax .12}`. Màn hướng dẫn không áp. `genKey` thêm `#z<hash>` chỉ khi dùng khoá mới.
- Hàm mới (xuất qua `BR.Generator`): `solveProfile`, `windowPeak`, `stuckSpecs`, `stuckReport`, `plantStuck`, `enforceLimits`, `limitReport`, `cartPlan`, `cartLimit`, `hasCartLimits`, `puzzleSpec`.
- `plantStuck`: hai kiểu chỉnh — (1) kéo xe tương lai (màu chưa có ô mở, tới lượt ngay sau mốc) lên trước mốc; (2) chuyển gem từ xe cùng màu phía sau sang xe đang đổ quanh mốc → phần dư nằm ô chờ. Chỉ nhận khi lời giải thắng, ≤ usableSlots, mốc đã đạt không tụt, trong giới hạn gem, tidyCost không tăng quá `CONFIG.gen.stuck.costSlack` (24). Ngân sách mặc định `stall 150`, `ms 3000` mỗi lần.
- `enforceLimits`: tách / gộp / chuyển gem cho xe vượt min–max; `limitReport` báo vi phạm + "không tránh được" (màu có tổng gem < min).
- `cartPlan(layout, moves)`: mỗi xe dùng để tô những mảng nào (mảng + số gem) + số lần cất → là phần "mỗi cart sẽ fill khu vực nào".
- `generateBase`: `shapePen` (mốc chưa đạt +0.35, "only" chưa đạt +0.15, vi phạm giới hạn +0.1, puzzle lệch dải) vào điểm chọn ứng viên; màn nhắm thua 0 % không dừng ở ứng viên 0 % đầu tiên nếu `shapePen > 0`.
- CLI thử: `tools/levelgen/test-stuck.cjs <màn> '<json def>' [cands] [sims]`.
- **Bộ đo bot ladder (worker, `lab/stuck/`)**: `run.cjs --levels … --def '<json>' --stuck '<json>'` cho random / casual / smart / greedy / beam + `think` (số bước có thay thế dẫn tới ngõ cụt) + `stuckHit`. Baseline (generator cũ, 7 màn): thinkSteps = 0 ở 6/7 màn, mọi bot ≥ smart thắng ~100 % → "nhìn màu đổ" là đủ.
- **Kết quả mới** (stuck 3 ô @0.5, cartMin 6, cartMax 20, puzzle, 10 ứng viên; `lab/stuck/out/new-c.txt`): màn 80 think 22/71, casual 73 %, smart 90 %, greedy 85 %; màn 120 think 12/80; màn 180 think 4/104; bot thua quanh mốc 44–54 %. Màn 25 (tranh nhỏ, vùng to): think 0/35 — không ép nổi. Màn 60 trước đó 19/68.
- **Giới hạn đã biết:** tranh đơn giản / vùng lớn khó đặt mốc giữa màn (màn 12: ~20 % hạt đạt; 120 hay thiếu ở 3 ô); `cartMax` sát cỡ xe tự nhiên (màn 12: xe 22–24, cartMax 24) → không còn chỗ chuyển gem → không đặt được mốc giữa màn; dùng `cartMax` nhỏ hơn cỡ tự nhiên (≈ 0,6–0,8 lần) thì có thêm xe + chỗ chuyển. `puzzle` không đảm bảo think > 0 trên mọi tranh.
- Việc còn: UI editor cho stuck / cartMin / cartMax; đo lại hết bộ levels 12–180 bằng `lab/stuck`; chưa kiểm trình duyệt; pack 1–100 chưa re-bake.

## Luật tranh để sinh nhanh (2026-11-27)
- `lab/pic/`: pfeat (đặc trưng), br-pic (BR 350 tranh × thua bot, phần dư), picgen (sinh), rules (bậc + ngưỡng), cf-exp / cf-gen (thí nghiệm CF), editor-test (Chrome thật, bản sao repo ở /tmp), run-exp.sh, an-*.cjs. Kết quả: `private/PICTURE_RULES_FOR_LEVELGEN.md`.
- Số chính: tranh theo ngưỡng K, R đưa máy sinh vào dải đích tốt hơn tranh ngẫu nhiên (hard 55% vs 18%); đối xứng / nền / chi tiết không đổi thua của bot.
- Bộ 120 màn: `lab/pic/make-levelset.cjs` (VERIFY=1 xác nhận bằng ván mới, SPECTIER=1 chọn họ tranh theo độ khó đích, TEMPLATES=1 chủ thể nhận ra được), `levelset-merge.cjs`, `levelset-verify.cjs`, `subjects.cjs`. Kết quả: 120/120 hợp lệ, 115/120 vào dải.

## 2026-11-27 — Giới hạn "lan màu" mỗi nước đổ + bậc thang độ chạm xe (v0.9.185, game repo `js/generator.js`)
- **Yêu cầu:** đổ một màu dễ lan tới vùng xa → mở thêm nhiều màu quanh → ai cũng đổ được nhiều màu; muốn mỗi nước chỉ mở 1–2 màu khác và xe cần dùng phải tốn nhiều nước hơn để chạm tới → đầy hàng chờ.
- **Đo trước khi sửa** (`lab/unlock/measure.cjs`, 10 màn 12–200, lời giải mẫu; `lab/unlock/out/mea-base.txt`): mỗi nước mở thêm TB 1,23 màu khác (tối đa 8), **17,9 % nước mở > 2 màu**; sau nước còn TB **3,67 màu khác** đổ được; ở đầu cột / ô chờ có TB **3,06 xe (2,60 màu khác nhau) đổ được ngay**, đầu cột "chết" chỉ 0,12; nước cất nửa sau màn ≈ 0; ô chờ đỉnh TB 1,7 / 1,4 / 1,6 (đầu / giữa / cuối).
- **Khoá def mới** (mặc định tắt — không đặt thì `buildLayout` + `genKey` giống từng byte, kiểm 12 + 13 màn): `unlockMax` (màu KHÁC bị mở thêm ô tối đa mỗi nước đổ), `openMax` (màu khác đổ được sau nước — chỉ ưu tiên mềm), `unlockSharp` (0,4; nhỏ hơn = ưu tiên nước khép bớt màu mạnh hơn), `unlockTol` (0,04: dung sai cổng × số xe), `reach:{from,to,steps,start,end,span,release,lead}` (bậc thang ô chờ theo tiến trình). Hoặc bật cho mọi màn thường bằng `CONFIG.gen.unlock = {on:true,max:2,open:2}` (đổi khoá màn → pack 1–100 phải re-bake).
- **Cách làm:** (1) `generateSequence` đổ thử mỗi lựa chọn (vùng × cỡ xe × chỗ thả) trên bản sao bảng, lấy lựa chọn có act ≤ unlockMax (đổi chỗ thả, rồi cắt xe nhỏ lại — act không giảm khi xe to lên nên cắt nhỏ luôn hiệu quả), ưu tiên nước khép bớt màu; (2) cổng `unlockGate` ở mergeBlocks / absorbSmall / bundleDetails / advanceBlocks / spreadColumns / tidyCarts / enforceLimits / plantStuck: không nhận sửa nào làm điểm vi phạm vượt max(bản đang giữ, tol × số xe); (3) `reach` → chuỗi mốc stuck tự sinh (dùng lại `plantStuck`), các bước gộp/đào xe bị hạ `planParks` xuống `from + lead` để không dựng sẵn một bậc phẳng ở đầu màn; (4) `layout.unlockRep` + `shapePen` (phạt phương án còn vi phạm); `BR.Generator.{unlockSpec, unlockProfile, unlockReport, unlockGate, rampSpecs}`.
- **Kết quả** (cấu hình khuyến nghị `{"unlockMax":2,"openMax":2,"unlockSharp":0.05,"reach":{"from":1,"to":3}}`, 10 màn × 1 bố cục, bot ladder 60 ván nên ±5 %; số cuối sau khi sửa 2 lỗi review — `lab/unlock/compare.cjs base rec2`):
  | | base | sau |
  |---|---:|---:|
  | % nước đổ mở > 2 màu (lời giải mẫu) | 17,9 % | **2,0 %** |
  | act tối đa | 8 | 4 |
  | màu khác đổ được sau nước (TB) | 3,67 | 3,43 |
  | xe đổ được ngay (xe / màu khác nhau) | 3,06 / 2,60 | 3,26 / 2,45 |
  | xe / màn | 24,0 | **50,3** |
  | nước cất / màn | 7,2 | 12,6 |
  | ô chờ đỉnh đầu / giữa / cuối | 1,7 / 1,4 / 1,6 | 1,7 / 2,1 / 2,6 |
  | bot ẩu / giỏi thắng | 0,47 / 0,90 | 0,62 / 0,84 |
  | greedy / beam thắng | 0,91 / 1,00 | 0,89 / 0,90 |
  | bước phải nghĩ TB (số màn có) | 2,0 (2) | 4,5 (5) |
  | bot casual: % nước mở > 2 màu | 19,8 % | 13,2 % |
  Bậc thang: mốc 0,2 / 0,417 / 0,633 / 0,85 đạt 10 / 9 / 10 / **4** trên 10 màn (đủ 4/4: 4 màn; màn dễ + màn 12 chỉ 1–2 ô chờ); `lead` = 2 đạt nhiều mốc hơn nhưng đường cong phẳng sớm. (Lần đo trước khi sửa lỗi review ra số tương đương: 2,2 % / 48,6 xe / mốc 10/10/9/4 — chênh là nhiễu giữa các bố cục.)
- **Giới hạn thật (đọc trước khi dùng):**
  1. Chỉ ĐƯỜNG LỜI GIẢI mẫu được bảo đảm act ≤ max. Bot thả vào vùng bất kỳ vẫn mở > 2 màu ở 12–15 % nước (base 19,8 → 14,6 %). Thử "robust" (xe cỡ n đổ vùng nào cũng act ≤ max) không giảm được; `cartMax` 10–14 giảm còn 5–8 % nhưng ra 80–140 xe/màn → không dùng được.
  2. Số màu đổ được sau nước (độ rộng) gần như KHÔNG giảm (3,67 → 3,4): tranh 6–8 màu mảng to luôn còn 3–5 màu có ô mở (vd màn 180 — `lab/unlock/diag.cjs`: palette 6 màu, từ khoảng nước đổ thứ 20 luôn có 5 màu có ô mở, màu 2 còn ~110–170 ô); màn 40 xuống được TB 1,8. Muốn ≤ 2 màu phải chọn tranh nhiều lớp hơn, không phải chỉnh bộ sinh.
  3. Giá phải trả: xe/màn gấp đôi (24 → 43–49) vì gộp xe làm xe to → mở nhiều màu → cổng từ chối. `unlockTol` 0,04 → 0,12 → 0,25 đổi lấy: xe 41–55 → 34–40 → 21–28, vi phạm 2–4 % → 5–8 % → 11–13 % (màn 80/120/180).
  4. Độ khó đo bằng bot KHÔNG tăng chung: `generateBase` vẫn chọn phương án theo `targetFail`, nên chỉ đổi kiểu thua (nhiều bước phải nghĩ + cất xe hơn), không đổi tỉ lệ. Bot ẩu thắng nhiều hơn (0,47 → 0,60).
  5. Sinh chậm hơn (máy rảnh ≈ 1,5–3×; màn 100 tới 55 s lúc máy tải) → dùng với bake (pack), không sinh lúc chơi.
  6. Chưa có UI editor, chưa kiểm trình duyệt, pack 1–100 chưa re-bake, chưa commit.
- **Kiểm:** `lab/unlock/regress.cjs` 12/12 màn giống từng byte (so bản trước v0.9.185); `genKey` 13/13 giống; `test-mech.cjs` PASS; `logic.cjs` màn 1–60 không lỗi nghiêm trọng (bảng giống lần trước). Review độc lập (Codex gpt-6.1-sol, `lab/unlock/out/review-codex.md`): không lỗi mức chặn, 2 lỗi "nên sửa" ĐÃ SỬA (`genKey` bỏ sót sharp / tol / lead / release / cờ ramp → đổi cấu hình vẫn nhận màn cache cũ, kiểm bằng `lab/unlock/keycheck.cjs`; `unlockProfile` loại nhầm màu xe xích đã hết gem → đếm thiếu act / others, kiểm lại bằng `/tmp/cf-review/chain-empty.cjs`). Clone / replay / tất định (4 lần dựng cùng seed cùng SHA) đạt.
- **Công cụ:** `lab/unlock/` (README.md: `measure.cjs`, `compare.cjs`, `regress.cjs`, `keycheck.cjs`, `diag.cjs`, `seqcount.cjs`; kết quả `out/`).

## 2026-11-27 — So sánh độ khó Block Reveal! vs Crystal Fill bằng cùng thước đo ε → D★ (nội bộ)
- Làm: bot ε-hỗn hợp cho BR (`lab/br/eps.cjs`, `eps-report.cjs`; Holder 5/4/3 qua `BR_HOLDER`), đo lại CF dưới `rules.js`/`config.js` hiện tại + luật 5 ô mở (`lab/cmp/`: `build-snapshots.sh`, `lab-run-x.cjs`, `to-table.cjs`, `cmp-pack.cjs`), gộp + biểu đồ (`compare_tables.py`, `make_chart.py`). Báo cáo: `private/BR_VS_CF_LEVEL_DIFFICULTY.md`; bảng: `private/compare/br_vs_cf_tables.md`.
- Kết quả chính (thang bot): cùng ngân sách ô chờ BR khó hơn CF nhiều (3 ô: D★ 0,675 vs 0,157; 4 ô: 0,583 vs 0,037; chỉ tính thua hết ô chờ 0,394 vs 0,157 và 0,340 vs 0,037). CF phẳng ≈ 0,14–0,19 từ L51; cấu trúc (ô, màu, xe) đứng yên từ L101; không có cơ chế mới sau L81.
- Phát hiện: dữ liệu màn CF đo/bake với `slotCount` 4 (3 ô dùng được) nhưng game thật mở `openSlots` 5 (4 dùng được): D★ TB L1–350 0,157 → 0,037, tier hard 0,291 → 0,069, super 0,512 → 0,189. D★ cũ trong `rows.json` vẫn đúng với luật cốt lõi hiện tại (đo lại 350 màn: giống từng bit; phần `rules.js` đổi chỉ là hồi sinh).
- Kiểm: ε = 0 / ε = 1 của bot BR mới trùng greedy / casual cũ; BR đổi Holder làm khó hơn ở 341/350 màn; tự chạy lại L100/150/250/300 với 4 vs 5 ô bằng bộ bot khác cho cùng chiều cùng cỡ.
- Giới hạn: thang bot; hai bot tương tự chứ không tương đương; CF được bake theo chính các bot này; luật BR suy ngược (321/350 màn có cơ chế giả định); chưa có người chơi. Chưa commit.

## 2026-11-27 (tiếp) — Xe THỪA: tăng gem trên xe để bù độ khó khi thả bừa vẫn mở màu (v0.9.186, `def.spill`)
- **Yêu cầu:** thả bừa vẫn mở được nhiều màu thì không thể trông vào giới hạn lan màu; phải tăng độ khó bằng cách tách lẻ hoặc tăng số pixel trên một xe → nhiều xe thừa nằm ô chờ.
- **Đo trước khi làm** (10 màn, 40 ván bot mỗi kiểu, `lab/unlock/measure.cjs --rollouts 40`): cấu hình lan màu (`rec2`) làm bot ẩu THẮNG nhiều hơn: 0,43 → 0,58, vì xe nhỏ lại (24 → 50 xe/màn) nên ít khi to hơn vùng được thả. Số xe thừa/ván tăng (6,3 → 10,6) nhưng toàn xe nhỏ, đổ lại nhanh → ô chờ đỉnh không tăng (3,25 → 3,10). **Tách lẻ = sai hướng**: nhiều xe thừa hơn mà dễ hơn; xe thừa chỉ gây áp lực khi to và nằm lâu.
- **Khoá mới** `def.spill = frac | {frac = 0.4, min = spillMin (5), max = 14, slots = planParks + 1}` (mặc định tắt): `spillCarts` chuyển k ∈ [min, max] gem từ một xe cùng màu sang một xe khác (tổng gem mỗi màu giữ nguyên) tới khi ≈ frac × số xe được "thừa". Nhận khi lời giải còn thắng với ≤ slots ô chờ, trong giới hạn xe (cartMax / maxMerged), cổng lan màu không tệ đi, điểm dọn xe không tăng quá costSlack (KHÔNG tính `cutOver` — phần ngắt quãng là thứ cần tạo; `cartPen` của generateBase cũng bỏ phạt `cutOver` khi màn có spill). Phương án "tăng độ khó" của generateBase nhân frac × 1,5, "nhẹ hơn" × 0,5. `layout.spillRep` = số xe thừa trên lời giải + số xe thừa cùng lúc; `BR.Generator.{spillSpec, spillCarts, spillProfile}`. `CONFIG.gen.spill = {frac, max, ms, costSlack}` đặt mặc định chung.
- **Kết quả** (cấu hình `{"unlockMax":2,"openMax":2,"unlockSharp":0.05,"reach":{"from":1,"to":3},"spill":{"frac":1.5,"max":18}}`, 10 màn 12–200; `lab/unlock/compare.cjs base rec2 spill`):
  | | base | lan màu (rec2) | + spill |
  |---|---:|---:|---:|
  | % nước mở > 2 màu (lời giải mẫu) | 17,9 % | 2,0 % | 2,2 % |
  | xe / màn | 24,0 | 50,3 | 48,3 |
  | bot ẩu thắng (ván thật) / giỏi | 0,43 / 0,91 | 0,58 / 0,87 | **0,43 / 0,90** |
  | bot ẩu: ô chờ đỉnh TB | 3,25 | 3,10 | 3,34 |
  | bot ẩu: xe thừa / ván | 6,3 | 10,6 | 9,4 |
  | bước phải nghĩ TB | 2,0 | 4,5 | 7,4 |
  | nước cất / màn | 7,2 | 12,6 | 14,4 |
  Màn 80 / 120 / 180 (mục tiêu thua 44 / 44 / 45 %): máy sinh đo thua 13 / 18 / 30 % (rec2) → 40 / 23 / 43 % (spill 1,5); bot ẩu thắng 78 / 80 / 33 % → 38 / 50 / 23 %, bot giỏi thắng 85–100 % giữ nguyên (90 / 100 / 100 %). Vẫn thua do ô chờ đầy 100 % số ván thua. Màn 120 không tới mục tiêu (tranh).
- **Giới hạn:** (1) spill KHÔNG giảm lan màu — xe to hơn làm act của bot ẩu nhích lên (1,14 → 1,19; 13,2 → 14,4 % nước mở > 2 màu); đây là giá của việc bù độ khó; (2) số xe/màn vẫn ~48 (spill không thêm / bớt xe); (3) frac 0,4–0,9 chỉ đưa màn 80/120/180 từ 13–30 % lên 23–45 %, cần 1,5 + max 18 để sát mục tiêu; (4) `slots` mặc định = planParks + 1 (= trần ô chờ dùng được ở tier super) nên đặt 4 không đổi gì; (5) code spill (~60 dòng) CHƯA qua review độc lập; (6) chưa kiểm trình duyệt / pack chưa re-bake / chưa commit.
- **Kiểm:** `regress.cjs` 12/12 giống từng byte khi không đặt khoá; `keycheck.cjs` 10 cặp tham số (kể cả spill) đều ra khoá khác, khoá mặc định 1–200 không đổi; `test-mech.cjs` PASS.

## 2026-11-27 (tiếp) — Đưa vào editor: tab 🎲 Tự sinh › "🧩 Số cột xe · lan màu · xe thừa" (v0.9.187, game repo)
- **Trả lời "đã khó hơn chưa":** CHƯA khó hơn bản gốc. Bot ẩu thắng 0,43 (gốc) → 0,58 (chỉ giới hạn lan màu) → 0,43 (+ spill): spill chỉ đưa độ khó về mức gốc, đổi KIỂU thua (nhiều bước phải nghĩ hơn: 2,0 → 7,4; thua do ô chờ đầy). Trong editor, `LevelGen` vẫn nhắm tỉ lệ thua đích theo độ khó thiết kế của màn → bật khối này KHÔNG tự làm màn khó hơn; muốn khó hơn đổi độ khó thiết kế (Bảng độ khó).
- **Giao diện:** khối mới trong tab Tự sinh (dưới "Đặt số cơ chế"): ô bật + các ô số (0 = không đặt): số cột xe (1–4, hiện bậc mặc định), màu mở thêm tối đa / nước, màu đổ được sau nước (ưu tiên), ô chờ có xe đầu → cuối màn, xe thừa (độ đậm + gem thừa tối đa), gem tối thiểu / tối đa mỗi xe; "Nâng cao" (ưu tiên khép màu, dung sai); nút "✨ Điền gợi ý" (2 / 2 / ô chờ 1→3 / xe thừa 1,5 · 18). Sinh xong, báo cáo ứng viên thêm: số cột thực, "Lan màu (lời giải mẫu)" (đạt / vi phạm báo ✗), "Ô chờ theo tiến trình" từng mốc ✓/✗, "Xe thừa trên lời giải", "Cỡ xe". Bấm Sinh khi ô tắt → hình dạng bị bỏ khỏi màn.
- **Lưu / xuất:** `BR.LevelEdit.shape(n) / setShape(n, s) / isLocalShape` (localStorage `br_edits.shape`, xuất vào `edits-data.js › shape`, file mới đè bản máy như `mech`); `BR.getLevelDef` áp qua `BR.Generator.applyShape` (kẹp miền hợp lệ; màn hướng dẫn / JSON không áp). Số cột = `def.cols` (+ `colsForced`, `colsChanged` → genKey `#c<cols>`); < 3 cột thì màn bỏ kệ 2 tầng (makeShelf cần ≥ 3). Đổi hình dạng → genKey đổi → bố cục chỉnh tay cũ của màn không còn khớp (như số cơ chế).
- **Lỗi tìm ra khi thử trên Chrome thật (màn 80 + shape):** "Áp dụng" ra `unsolved: true` — bố cục chỉ lưu CỘT, `LevelEdit.build` dựng lại thứ tự lời giải THEO HÀNG nên bậc thang ô chờ / xe thừa (lời giải dựa vào thứ tự kéo của bộ sinh) đôi khi không giải được theo hàng. Sửa: `LevelEdit.appliedOk(layout)` + cổng ở `levelgen.js` (`buildCandidate`, `tryColumns`) chỉ nhận phương án mà bản ÁP DỤNG vẫn giải được, chỉ khi màn đặt hình dạng (`Generator.shapeActive`); `buildCandidate` cũng nâng `planLimit` theo số ô chờ lời giải. Sau sửa: màn 80 (3 cột) và 25 (2 cột) Áp dụng đều `unsolved: false`.
- **Kiểm:** `lab/unlock/shape-test.cjs` (node: lưu / kẹp / khoá / xuất / số cột 1–4 trên màn 25 và 80 — sinh đúng số cột, lời giải thắng), `lab/unlock/editor-shape-test.cjs` (Chrome thật: bật khối → điền gợi ý → đặt số cột → Sinh → đọc báo cáo → Áp dụng → xuất → tải lại giữ giá trị → tắt rồi Sinh bỏ cấu hình; màn 25 / 80 đạt, lỗi trang = 0), `lab/unlock/autotest-run.cjs edittool` (autotest có sẵn của game: tất cả đạt), `regress.cjs` 12/12, `keycheck.cjs`, `test-mech.cjs` PASS.
- **Giới hạn:** (1) thời gian Sinh (preset Nhanh, Chrome headless): màn 25 ≈ 20 s, màn 80 ≈ 65 s (không đặt hình dạng ≈ 12–15 s trong node); (2) kết quả sinh trong editor KHÔNG bảo đảm đạt mọi mốc — màn 80 ra 35/37 nước mở ≤ 2 màu, mốc ô chờ 85 % hụt; báo cáo ghi rõ ✓/✗; (3) lan màu chỉ đúng trên lời giải mẫu (xem mục trên); (4) chưa thêm autotest vào `js/autotest.js` (các bài trên nằm ở lab); (5) chưa commit; pack 1–100 chưa re-bake; chưa thử trên thiết bị thật.

## 2026-11-27 (tiếp) — "Áp dụng cho nhiều màn" (apply all → lưu data toàn bộ level) (v0.9.188, game repo)
- **Chỗ đặt:** ngay dưới khối 🧩 Số cột xe · lan màu · xe thừa (tab 🎲 Tự sinh): khối "📌 Áp dụng cho nhiều màn (lưu data)". Phạm vi: tất cả màn thường (bỏ 10 màn hướng dẫn / file JSON) · cùng bậc độ khó với màn đang mở · khoảng màn từ–đến. Hiện trước số màn sẽ lưu, số màn bị bỏ qua và số màn sẽ bị ghi đè (đã có hình dạng khác).
- **Cái được lưu:** đúng các ô của khối 🧩 (số cột, lan màu, ô chờ tăng dần, xe thừa, cỡ xe, nâng cao). Khối đang TẮT = XOÁ hình dạng ở các màn trong phạm vi (nút đổi chữ "Xoá hình dạng ở N màn"). Xác nhận 2 bước (bấm lần 2 mới ghi); "↩ Hoàn tác lần áp dụng vừa rồi"; "⬇ Xuất edits-data.js" (cùng hàm với nút Xuất ở đầu công cụ — tách `exportFile()`); "🗂 Sinh bố cục cho các màn này" mở sẵn khối Sinh hàng loạt đúng khoảng + bậc.
- **Code:** `LevelEdit.setShapes({n: shape|null})` (một lần ghi localStorage, trả số màn thật sự đổi; `setShape` gọi lại hàm này); `edit-tool.js › shapeAll*` (state / pick có cache màn hướng dẫn / apply / undo / toBatch). Không đổi bộ sinh.
- **Số đo:** áp dụng 990 màn ≈ 1,1 s trong Chrome (gồm vẽ lại); localStorage +131 KB; `edits-data.js` xuất 137 KB (cấu hình gợi ý đầy đủ); đọc lại / tải lại giữ dữ liệu.
- **Quy trình đưa vào bản build (đã chạy thử 2 màn):** áp dụng → Xuất `edits-data.js` → chép vào `js/` → `node tools/levelgen/gen.cjs --src <repo> --levels 11-1000 --workers 16` bake pack. Thử với màn 25 (2 cột + lan màu) và 40 (3 cột + xe thừa): pack có khoá mang shape (`#c2…#z60tple`, `#zyrbttu`), 7,4 s/màn với 2 worker (preset mặc định của gen.cjs ở --init 6 --iters 6). Ước tính 990 màn × ~15 s ÷ 16 worker ≈ 15–25 phút — CHƯA chạy thật, chỉ ngoại suy.
- **Cảnh báo quan trọng:** áp dụng cho nhiều màn đổi genKey của từng màn → `LEVEL_PACK` 1–100 hiện có không còn khớp, bố cục chỉnh tay cũ của các màn đó không khớp. Chưa bake lại pack thì game sinh ngay trên máy người chơi (vài giây tới hàng chục giây mỗi màn, đồng bộ → đơ). Sinh hàng loạt TRONG trình duyệt 990 màn ≈ 20–65 s/màn (preset Nhanh) = nhiều giờ → nên dùng gen.cjs.
- **Kiểm:** `editor-applyall-test.cjs` (Chrome thật: khoảng 20–30 = 10 màn, hỏi xác nhận chưa lưu, lưu đúng, hoàn tác, tất cả = 990, xuất có "shape", mở Sinh hàng loạt 1–1000, tải lại còn, tắt khối rồi áp dụng cùng bậc = xoá, bậc khác giữ; lỗi trang 0), `shape-test.cjs` (+ setShapes 1000 màn / hoàn tác / xuất), `autotest edittool` tất cả đạt, `regress.cjs` 12/12, `keycheck.cjs`, `editor-shape-test.cjs` màn 25.

## 2026-11-29 — Xe "tròn đẹp" (số gem đuôi 0 / 5, ít xe tí hon, bớt spam) + nghiên cứu cỡ tranh ↔ độ khó (v0.9.189, game repo)
- **Yêu cầu (người dùng, sau khi thử v0.9.187):** độ khó tạm ổn nhưng trải nghiệm chưa tốt — cắt nhiều xe số pixel nhỏ lẻ → kéo thả liên tục, mỏi tay, spam một màu, không phải nghĩ; số trên xe nên tròn đuôi 0 / 5. Mục tiêu chốt: (1) cải thiện thuật toán gen xe → trải nghiệm + độ khó suy nghĩ về lựa chọn từng nước đi; (2) nghiên cứu số pixel lý tưởng của tranh → tỉ lệ dài × rộng hợp với độ khó.
- **Đo hiện trạng (10 màn × 12 phương án, `lab/cart/cartstat.cjs`):** gốc 27 xe · 26 % xe chia hết 5 · 11 % xe < 10 gem · 36 lần kéo · "phải nghĩ" 1 %; gợi ý v0.9.187 (lan màu + ô chờ + xe thừa) 40 xe · gem TB 25,7 · 21 % chia hết 5 · 21 % xe < 10 gem · **57 lần kéo** — đúng điều người chơi phàn nàn.
- **Làm:** `generator.polishCarts` (bước cuối `buildLayout`, mặc định TẮT): tìm cục bộ trên bố cục đã xong — chuyển gem giữa hai xe CÙNG MÀU hoặc gộp xe — để xe chia hết `def.cartStep` (5 / 10), bớt xe < `cartMin`, bớt cặp xe cùng màu liền nhau (`def.cartRuns`). Mỗi nước chỉ nhận khi lời giải còn thắng (≤ ô chờ cũ), từng mốc stuck đã đạt còn đạt, lan màu không tệ đi (dung sai chung), phần dư 1–2 gem không tăng, điểm sai J giảm. Mỗi màu có tổng gem không chia hết step còn đúng 1 xe lẻ (sàn số học). Khoá mới `cartStep`, `cartRuns` trong shape / genKey (`q5r`); `CONFIG.gen.polish = {on:false, step, runs, tries, ms, costSlack}` bật toàn cục (đổi khoá mọi màn → bake lại). Editor tab 🎲 Tự sinh › 🧩: 2 hàng (làm tròn, gộp xe cùng màu), dòng báo cáo "Xe: … chia hết 5: a/b", 2 nút gợi ý: **✨ Điền gợi ý** (lan màu 2 · ô chờ 1→3 · xe thừa 1,5 · xe 25–60 · tròn 5 · gộp · dung sai 0,15) và **✨ Chỉ làm tròn xe** (xe 20–60 · tròn 5 · gộp; không lan màu / ô chờ / xe thừa → giữ độ khó thiết kế, sinh nhanh như cũ).
- **Kết quả (10 màn × 12 phương án, bộ sinh đã sửa theo review; `lab/cart/out/v*2-all.json`):**
  | | gốc | gợi ý cũ v0.9.187 | **mới (đầy đủ)** | **chỉ làm tròn** |
  |---|---:|---:|---:|---:|
  | xe / màn | 27,1 | 40,0 | 28,0 | 25,3 |
  | gem TB / xe | 37,0 | 25,7 | 36,2 | 39,3 |
  | xe < 10 gem | 11 % | 21 % | 7 % | 5 % |
  | xe chia hết 5 | 26 % | 21 % | **71 %** | **70 %** |
  | xe lẻ (sàn bắt buộc ≈ 5,9) | 20,1 | 30,3 | 7,6 | 7,5 |
  | cặp cùng màu liền nhau trong cột | 6,6 | 9,3 | 4,0 | 3,5 |
  | lần kéo / màn (cất) | 36,1 (6,2) | 57,2 (12,3) | 46,7 (11,7) | 41,3 (8,8) |
  | thua đo / lệch mục tiêu | 36 % / 4 % | 34 % / 11 % | 35 % / 9 % | 41 % / 9 % |
  | bot giỏi / ẩu thắng | 94 / 34 | 95 / 43 | 97 / 35 | 94 / 31 |
  | bước phải so xe↔vùng · nước đổ là phí | 73 % · 40 % | 70 % · 31 % | 77 % · 44 % | 78 % · 44 % |
  | quyết định có hậu quả (MC) | 1 % | 1 % | 2 % | 1 % |
  | thời gian sinh / màn (node) | 10 s | 27 s | 21 s | 7 s |
- **Phát hiện quan trọng:** (1) tỉ lệ xe tròn bị chặn bởi số học (mỗi màu lệch mod 5 buộc ≥ 1 xe lẻ; tranh TB 5,1 màu lệch) — bộ sinh đã sát sàn; muốn hết xe lẻ phải đổi trung vị 4 ô biên mỗi tranh (`pic/pixsnap.cjs`, chưa áp). (2) **"Độ khó suy nghĩ" theo từng nước KHÔNG tăng và KHÔNG thể tăng bằng cỡ xe**: số "bước phải nghĩ" cũ (`think()`) phình do nước ngớ ngẩn + beam hết trần (ERRORS #40); đo lại bằng Monte-Carlo chỉ 1–4 % bước có hậu quả ở MỌI cấu hình kể cả gốc — nước hợp lý hầu như luôn cứu được; độ khó đến từ tránh nước phí (xe to vào vùng nhỏ: 40–44 % nước đổ hiện ra là phí) và ô chờ. Gợi ý mới giữ chênh tay nghề (bot giỏi − ẩu) 61 điểm (gốc 60) với 28 xe thay vì 40. (3) Cùng một số lần kéo thì 4–5 lần kéo thừa so với gốc là các nước CẤT của bậc thang ô chờ (11,7 vs 6,2) — đó là phần "thử thách" người chơi đã yêu cầu ở lượt trước, không phải xe nhỏ. (4) `cartRuns` gộp được ít: phần lớn cặp liền nhau còn lại là vùng to (tổng > 60 gem) hoặc xe xích / "?" / cột kệ (`lab/cart/polish-why.cjs`).
- **Nghiên cứu cỡ tranh** (worker Codex, đã kiểm; `lab/cart/pic/`): 1000 tranh, 680 bố cục quét (10 tranh × 17 cỡ × 4 bậc) × 2 bộ sinh. Kết luận (`pic/RECOMMEND.md`): lần kéo ≈ 28 + 0,021 × P (mới; gốc 27 + 0,015 × P) nhưng mỗi MẢNG liền màu thêm ≈ 0,9 lần kéo (r 0,98) còn số màu không liên quan; chênh tay nghề giảm khi tranh to (Super 69 → 42) → cỡ tranh quyết định độ DÀI, không phải độ khó; tranh nhỏ không nhẹ tay (xe 13–22 gem). Đề xuất: Dễ 25×25 · 24×30 · 30×30; Thường 24×30 · 30×30 · 28×35; Khó 30×30 · 28×35 · 30×40; Siêu khó 28×35 · 30×40 · 32×40 (P chia hết 5, 625–1.280); tránh ≥ 35×45 (60+ lần kéo, ô 9,7 dp). 32×32 (635/1000 tranh) dùng được nhưng ~49 lần kéo.
- **Review độc lập (Codex gpt-6.2-sol, `lab/cart/review/REVIEW.md`):** 2 lỗi chặn (cổng mốc stuck so tổng số; gộp xe cột kệ làm mất tầng) + 6 nên sửa → ĐÃ SỬA (ERRORS #42), kiểm `review/fixes.cjs`. Đo: `polish-test.cjs` 57 màn × 2 biến thể (màn 13…700 cách 36) 0 lỗi; `regress.cjs` 12/12 giống từng byte; `keycheck.cjs` đạt (khoá mặc định 1–200 không đổi); `shape-test.cjs` đạt; Chrome `editor-cart-test.cjs` chạy 2 lần (trước và sau sửa review; màn 60: sinh 63 s khi máy rảnh / 143 s khi máy bận, Áp dụng không unsolved, 20/30 xe chia hết 5 — báo cáo ghi thật "1 xe lẻ vượt phần dư bắt buộc ✗", xe lớn nhất 54, 2 nút gợi ý điền đúng, xuất có cartStep, tải lại giữ, lỗi trang 0).
- **Giới hạn (đọc trước khi dùng):** (1) quét cỡ tranh chạy TRƯỚC 3 sửa review (so 10 màn thật trước / sau sửa: xe 27,8 / 28,0, gem 36,4 / 36,2, chia hết 5 72 / 71 %, kéo 46,9 / 46,7 → khác < 1 %); (2) 10 tranh nguồn bị lấy mẫu lại, 1 seed; thời gian chơi = kéo × 2,2 s là giả định; chưa có người chơi thật; (3) gợi ý đầy đủ làm màn Dễ / Thường thành khó (bot ẩu thắng 40–50 %) → màn Dễ / Thường dùng "Chỉ làm tròn xe"; (4) độ lệch với mục tiêu thua (9 %) lớn hơn gốc (4 %) — chọn bằng 12 phương án, bake dùng 36 sẽ khít hơn nhưng chưa đo; sinh chậm hơn 2–3× (đầy đủ) — dùng với bake; (5) `enforceLimits` / `tidyCarts` có từ trước vẫn có thể gộp xe cột kệ (chưa sửa); (6) chưa áp cho màn nào, chưa bake lại gói, chưa commit.


## 2026-11-29 — Nghiệm thu telemetry local
- Theo yêu cầu “check và tiếp tục tiến trình”, đã áp dụng bản vá first fail vào repo game (`js/game.js`, `js/tracking.js`), có lưu qua snapshot/resume. Parent đọc diff và chạy lại regression Node (PASS), syntax, diff-check, reverse-check patch đều đạt.
- Giữ nguyên sửa đổi sẵn trong config/editor/generator; chưa commit/push/deploy, chưa đổi luật 5 ô/bake level. Chưa xác minh SDK/dashboard hoặc chạy lại browser E2E phần snapshot.
- Mâu thuẫn spec cũ đã được ghi rõ trong mục Trạng thái thực thi: quit/retry có progress và field first fail nếu từng thua; `revives=state.upper` chỉ số ô thêm; chưa có event out_of_space/cờ tutorial mới. Review persona đang chạy, sẽ nghiệm thu riêng.


## 2026-11-29 — Persona v1 chưa đạt, đang sửa v2
Review tìm 8 nhóm lỗi harness/report (ERRORS #44), đặc biệt end-phase và mẫu failure trước revive. Đã gắn cảnh báo báo cáo/doc, tạm rút kết luận 4/5 ô. Đang sửa harness + regression + baseline schema v2 riêng và difficulty thuần phân tier. Game giữ 5 ô; chưa chỉnh/bake level.


## 2026-11-29 — Baseline persona v2 đã tạo, đang nghiệm thu độc lập
- Harness đã sửa 8 nhóm findings, xuất riêng `report/persona/v2/`, giữ dữ liệu v1 làm lịch sử. Thêm lifecycle chung, OOS trước revive, timing ads dùng Horus/SDK thật, nhãn exitPoint, sums/counts, Wilson và dấu vân tay source.
- Parent đọc code model/pure-difficulty và README, chạy lại `node tools/levelgen/lab/persona/regression-test.cjs`: 10 nhóm PASS, gồm parity 300 attempt. Parent tính lại từng SHA256 trong hai dataset persona/pure: không có file lệch, cùng digest `98fca8d0c68a8d7e80846d96381e3e5a1969da7ac5963b727b8b4f6fd1e87e69`.
- Worker báo baseline 17 persona × 60 runs / 63.191 attempt; pure difficulty 80.000 attempt (4 mode × 100 màn × 200); guard/noMove/error = 0. Resume 800/800, malformed snapshot 1.000/1.000 từ validation.json; parent chưa chạy lại full batch vì chưa có lý do.
- Lưu ý GDD dùng 0,75 × casual fail; ε=.75 theo action là đại lượng khác. Report xuất cả hai, không gọi là số người chơi đã hiệu chỉnh. Mẫu 200/level và nhiều phép so sánh chỉ phục vụ sàng lọc; chưa dùng để chốt chỉnh game.
- Đã giao review độc lập v2 chỉ đọc; chờ kết quả để nghiệm thu cuối. Giới hạn: tutorial forced actions/holdsAuto, booster/purchase, P14 interrupt giữa ván chưa mô hình; timing/cảm xúc/churn là [GT]. Game giữ nguyên ngoài bản vá telemetry đã nghiệm thu; chưa bake/commit/push/deploy.


## 2026-11-29 — Nghiệm thu độc lập v2 và sửa timing actions
- Review độc lập PASS có giới hạn: pure-difficulty v2 dùng sàng lọc level theo thang bot; không phải bằng chứng human fail. Review tái tạo đầy đủ row L43 và kiểm lifecycle Game thật trong VM riêng 300 trial, khớp. Tám lỗi v1 đã đóng trong phạm vi công bố.
- Review phát hiện timing journey tính từ Rules.moves gồm sweep. Parent sửa: đếm `actions` sau mỗi input bot thành công và trước afterAction; timing = actions × 2.4 × P.t + 6 [GT], moveTol dùng actions. `moves` vẫn giữ số nước luật. Fixture L5 seed 108107: 7 actions/8 moves; regression mới kiểm riêng. Không đổi fail-rate pure.
- Baseline journey đang chạy lại ở `report/persona/v2/actions/`, không ghi đè snapshot cũ; report cũ không dùng để kết luận timing/churn. Fingerprint pure cũ là source lịch sử trước sửa timing, không còn khớp toàn bộ source harness hiện tại; không sửa metadata hồi tố.


## 2026-11-30 — Checkpoint trước compact: cấu hình + kiểm thử mô phỏng đạt
- Utility/test/hợp đồng ở SSOT `shared/compact-checkpoint.md`; ssot-build đã đồng bộ 3 bản cài, active CLAUDE.md yêu cầu lưu theo mốc. Private checkpoint riêng session có 6 description để đọc lướt; không raw transcript/summary/secret.
- Đã merge PreCompact manual|auto và SessionStart compact vào active settings, giữ nguyên decision-context. Parent rerun 18 test PASS, kiểm JSON/cấu trúc/command PASS; pipe-test dự án manual/auto/recall PASS. Gate private/ 775 từ chối đúng; bỏ group-write về 755 rồi seed thành công.
- Chưa quan sát lifecycle host thật; /hooks hoặc restart có thể cần để reload. Phiên mới phải khởi tạo checkpoint; thiếu/hỏng ở dự án opt-in exit 2. Hook chỉ đóng băng ngữ nghĩa đã lưu, không force skill hay bảo đảm zero-loss. Bot có tư duy và batch allocation mới vẫn pending; dữ liệu cũ không chứng minh UX mới.

## 2026-11-30 — Đo UX từng xe và bảo toàn tranh/mốc stuck (đang thực hiện)
- Người dùng chốt giữ nguyên tranh; tối ưu min gem/xe, gộp xe nhỏ cùng màu và ưu tiên lựa chọn có ý nghĩa, không tăng thao tác để giả độ khó. Mục tiêu số lẻ là tối đa một xe dư **mỗi màu** khi khả thi; không hứa một xe dư toàn màn nếu tổng nhiều màu không chia hết 5.
- Đã tạo skill dùng chung `decision-context` tại SSOT, cài để gọi thủ công, thêm hook UserPromptSubmit ở config home T3 FreeClaudeCode để nạp mỗi lượt; pipe-test JSON PASS và đã quan sát additionalContext được nạp ở prompt tiếp theo. Thêm quy tắc trực tiếp vào CLAUDE.md của config home làm lớp chỉ dẫn luôn nạp. Chưa chứng minh tự kích hoạt ở nền tảng khác.
- Đặc tả nghiên cứu: `lab/cart/MEANINGFUL_CHOICES.md`, phân biệt WIN_WITNESS/PROVEN_DEAD/UNKNOWN, ghi giới hạn các ngưỡng do NotebookLM đề xuất; không dùng như mục tiêu thực chứng.
- Worker handling đã xong. Parent đọc harness/test/experiment, chạy lại **11/11 test PASS**, tính lại toàn bộ aggregate **80 layout / 1.040 lượt / 18.395 quan sát xe hoàn tất / 8.073 bị kiểm duyệt phải / 0 lỗi**; metadata cơ chế/kệ/slot không đổi ở 80 layout. Thêm `lab/cart/handling/verify.cjs`, replay **80/80 witness snapshot khớp** về kết quả/input/xe/trace. `generator.js` đã đổi sau lần đo nên đây là nghiệm thu dữ liệu lịch sử và replay luật hiện tại, không phải đo lại generator mới.
- Study case Normal witness: 140 → 114 xe nhưng 154 → 159 input (4 layout): ít xe hơn không đồng nghĩa ít kéo-thả. Chưa chốt ngưỡng move/xe theo bậc; chỉ 2 tranh × 2 seed/bậc, bot không thay thế cảm giác người chơi. Phân bổ min15/merge/combined mới là ứng viên thử lớn hơn, không phải cấu hình phát hành.
- Worker phân bổ đã xong; parent đọc mã generator, regression/lookahead/report và chạy lại **13 allocation + 5 prior-fixes + 28 polish invariant cases PASS**, syntax/diff-check PASS. Giữ từng mốc stuck đã đạt (không chỉ tổng), gem từng màu/tranh, cơ chế và độ sâu chính xác cột kệ trong mẫu. L25/L40/L60 vẫn có màu dư chưa tối ưu (UNKNOWN); L180 còn một xe nhỏ có thể tránh về số học nhưng chưa tìm được phương án qua mọi cổng. Không tuyên bố đã đạt min/làm tròn mọi màu.
- Parent phát hiện bộ lookahead dùng region seed/slot actions chưa chứng minh đầy đủ nhưng gắn complete=true. Đã sửa adapter game thành complete=false, thêm hai regression; **9 lookahead checks PASS**. Chỉ graph tổng hợp được dùng chứng minh LOST bằng vét cạn; hết ứng viên game không-terminal trả UNKNOWN. Prototype offline, chưa chứng minh tăng lựa chọn có ý nghĩa.
- Chạy lại handling **11 test + 80 snapshot replay PASS** sau nhận kết quả phân bổ. Batch 1.040 lượt là dữ liệu generator trước thay đổi, không phải UX của bản allocation mới; chưa chốt target thao tác/tier, chưa chạy batch lớn mới/playtest người thật. Không còn worker đang chạy. Chưa áp rộng/bake/commit.

## 2026-11-29 — Hoàn tất nghiệm thu persona v2 sau sửa actions
- Baseline journey hiện hành: `report/persona/v2/actions/PERSONA_SIM_v2.md`, dữ liệu `actions/persona-sim.json`, kiểm chứng `actions/validation.json`. Đã chạy đủ 17 persona × 60 runs L1–100: 63.425 attempts; 4.279 OOS = 2.380 terminal fail + 1.899 revive; guard/noMove/errors = 0. Parent kiểm tổng, actionSum ≤ Rules.movesSum, SHA256 từng source khớp (digest 6308e69f9e5d5a00f46efa8a97469df45f57ce8e7bc968e26554af4e7293d497).
- 11 nhóm regression PASS; sửa actions không đổi luật. L43 rerun 4 mode × 200 giữ nguyên toàn bộ row pure baseline. Pure v2 được review độc lập chấp nhận sàng lọc bot; source hash lịch sử giữ nguyên. Review parity shared-helper đã đổi nhãn chính xác, kiểm độc lập Game lifecycle 300 trial do reviewer thực hiện.
- Bộ nghiên cứu/bot/telemetry local đã hoàn tất trong phạm vi hiện tại. Chưa có telemetry người thật/SDK dashboard xác minh, timing/churn là giả thuyết; không dùng để tự động chỉnh game. Không còn batch/delegate chạy. Giữ 5 ô, chưa chỉnh/bake level, chưa commit/push/deploy.


## 2026-11-30 — Người dùng chốt tạm config bot, lưu doc và backup
- Quyết định người dùng: “tạm thời chốt config bot như vậy, backup lưu ra doc”. Giữ nguyên 16 persona + P00 và tham số hiện tại; không sửa runtime config.
- Doc canonical: `docs/BOT_CONFIG_FROZEN_2026-11-30.md`, gồm thiết lập chạy, bảng persona, defaults/overrides đầy đủ, knobs inactive, bằng chứng/giới hạn và khôi phục.
- Snapshot `backups/bot-persona-v2-2026-11-30/`; gói `backups/bot-persona-v2-2026-11-30.tar.gz` + SHA256. Đã kiểm đủ 21 payload file trong archive theo manifest. Có config gốc/effective, harness/dependencies và dữ liệu/báo cáo hiện hành; không chép game source/SDK/secret.
- Config khớp params baseline. Manifest ghi khác biệt source sau lần đo; fingerprint lịch sử giữ nguyên. Không chạy lại mô phỏng hoặc đổi game; chưa commit/push/deploy. Không còn tác vụ nền của lượt này.
- Không tạo checkpoint semantic theo session: không có trusted current parent session_id từ hook/filename metadata trong ngữ cảnh; không đoán session id từ thread hay dùng lại session khác. Quyết định đã lưu trong doc/WORKLOG/HANDOFF và memory.

- Làm mới registry SSOT đã chạy; kiểm strict chưa đạt do 3 con trỏ thiếu ở sand-loop và 59 mục chưa phân loại trên các dự án. Con trỏ doc bot mới hợp lệ/đã phân loại; không tự sửa dữ liệu dự án khác. Backup riêng đã kiểm đầy đủ, không phụ thuộc trạng thái registry toàn cục.
