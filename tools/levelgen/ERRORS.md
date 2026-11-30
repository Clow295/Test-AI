# Nhật ký lỗi & xung đột logic (study case)

> Quy ước: mỗi lỗi / xung đột logic gặp trong lúc làm → thêm một mục theo mẫu **Triệu chứng → Nguyên nhân gốc → Cách xử lý → Bài học**. Ghi ngay khi gặp, không đợi cuối bước. Tiến độ tổng: [PROGRESS.md](PROGRESS.md).

---

## #1 Game không tất định giữa các lần chạy
- **Triệu chứng:** cùng màn (vd. 201, 776) sinh layout khác nhau giữa các máy; màn > 100 sinh lúc chạy mất tới 6 s.
- **Nguyên nhân gốc:** `Generator.generateBase` tìm theo **ngân sách thời gian** (`performance.now()` deadline), nên số phương án thử phụ thuộc tốc độ máy.
- **Xử lý:** gọi `buildLayout(..., deadline = Infinity)` và ngân sách theo **số vòng lặp**; `budgetMs: 1e9` cho đường game có sẵn. Bake offline thay cho sinh lúc chạy.
- **Bài học:** muốn tất định thì mọi giới hạn phải đếm bằng vòng lặp, không dùng đồng hồ. Kiểm bằng `gen.cjs --twice` (so từng byte).

## #2 Chạy lệnh sai thư mục (MODULE_NOT_FOUND)
- **Triệu chứng:** `node gen.cjs` báo MODULE_NOT_FOUND.
- **Nguyên nhân gốc:** cwd của shell trôi sang thư mục khác giữa các lệnh.
- **Xử lý:** dùng đường dẫn tuyệt đối hoặc `cd tools/levelgen && node ...` trong cùng một lệnh.

## #3 Tìm kiếm quá chậm và không chính xác (lần thiết kế đầu)
- **Triệu chứng:** ~30 s/màn, lệch đích ~10%.
- **Nguyên nhân gốc:** mỗi phương án đo 128+ ván cho cả bot; ngân sách lãng phí cho phương án sai rõ ràng.
- **Xử lý:** **đua (racing)** — chơi từng đợt 16 ván, loại ngay khi khoảng tin cậy Wilson nằm hẳn ngoài dải đích; chỉ phương án trong dải mới chơi tiếp tới `raceN`.
- **Bài học:** sai lệch đo và chi phí đo là cặp đánh đổi; dùng kiểm định tuần tự thay vì cỡ mẫu cố định.

## #4 Winner's curse khi dừng sớm trên bộ ván cố định (CRN)
- **Triệu chứng:** phương án "đạt đích" ở bước sàng lại lệch 5–12% khi đo lại bằng seed ván mới (màn 101: đua ra 15,6% nhưng đo mới 4,7%).
- **Nguyên nhân gốc:** chọn phương án tốt nhất trên **cùng một bộ seed ván** ⇒ chọn đúng phương án gặp may với bộ seed đó (overfit / winner's curse).
- **Xử lý:** bước chốt đo lại shortlist trên **bộ seed mới** (`seedKey = cand.key ^ 0x1b873593`), rồi mới chọn theo loss.
- **Bài học:** số đo dùng để chọn không được dùng làm số đo báo cáo. Luôn tách tập chọn và tập đánh giá.

## #5 Đột biến tham số gần như vô tác dụng
- **Triệu chứng:** đổi tham số def (merge/advance/parks…) hầu như không đổi tỉ lệ thua; loss đứng yên suốt hàng chục vòng.
- **Nguyên nhân gốc:** `seed` quyết định layout hơn các nấc nhỏ; mỗi nấc chỉ tác động vài %.
- **Xử lý:** (a) thêm đột biến **cấu trúc** `mutateColumns` (dời xe giữa các cột, giữ cột tăng dần theo `sIndex`); (b) thêm núm **`shift`** dịch độ khó hiệu dụng `t` → dời đồng thời mọi tham số tuyến tính theo `t` của `getLevelDef` (đòn bẩy mạnh nhất); (c) đi hướng theo khoảng cách tới đích: lệch xa → đổi tham số (85%), gần đích → chỉnh cấu trúc (70%).

## #6 Chỉ đua trên bot ẩu → không kiểm soát được độ khó bot người
- **Triệu chứng:** màn 109 đích ẩu 29% / người 5%, đo được 39,7% / 28,3%; mức "in-band" quá dễ tính (|lệch ẩu| trung bình 9%).
- **Nguyên nhân gốc:** hai trục (ẩu, người) bị ràng buộc bởi nhau nhưng tiêu chí chọn chỉ nhìn trục ẩu; "in" = Wilson CI chạm dải ±1 tol nên rất rộng ở n = 160.
- **Xử lý:** đua cả `human` sau khi `casual` vào dải; xếp hạng theo tổng lệch chuẩn hoá theo tol; `full()` đòi |ẩu−đích| ≤ 0,6·tolC **và** |người−đích| ≤ 1·tolH; init 8 → 32 để đủ độ đa dạng cho màn Khó.
- **Kết quả:** lệch TB ẩu 8,9% → 4,1% → 2,6%; người 4,5% → 1,6% → 1,9%.

## #7 Màn Khó bị kẹt ở ~17% (đích 55%)
- **Triệu chứng:** màn 103 (hard) loại hết phương án 'low'; lịch sử loss phẳng.
- **Nguyên nhân gốc:** 8 seed khởi tạo gần như không có phương án nào ở phần đuôi khó; đột biến chỉ leo từ gốc thấp.
- **Xử lý:** tăng init lên 32 seed + núm `shift` có biên ±0,6. Màn 103 → 46,7% (đích 55,2%).

## #8 Xung đột logic: mục tiêu "< 2 s mỗi màn" vs. độ chính xác
- **Mô tả:** plan đặt "mỗi màn < 2 s" nhưng một ván bot tốn 3–10 ms, cần hàng nghìn ván để đo ±3%.
- **Quyết định:** đổi tiêu chí thành "bake offline" (thực tế TB 78 s CPU/màn, tổng ~1 giờ 55 phút trên 16 worker). Màn đã bake nạp trong game ≤ 27 ms — điều người chơi thật sự cần.
- **Bài học:** tiêu chí đặt ra từ trước khi có số đo phải được xem lại khi số đo cho thấy nó phi thực tế; ghi rõ cho người dùng thay vì lặng lẽ bỏ.

## #9 Xung đột logic: bot giỏi thắng ~100% ở mọi bậc
- **Mô tả:** trong dữ liệu gốc, bot giỏi (`smart`) chỉ thua 0–3% ở mọi bậc → không phân biệt được độ khó; chỉ số Spearman(difficulty, thua giỏi) = 0,04.
- **Quyết định:** thêm bot **người** (smart + 25% nước chơi như ẩu) và đặt dải mục tiêu cho cả hai. Độ khó thật do ẩu + người quyết định; `maxSmart = 0,4` chặn màn bot giỏi cũng không qua được (màn 750 vẫn lọt: thua giỏi 100%).
- **Còn mở:** hiệu chỉnh `eps = 0,25` với dữ liệu người chơi thật (`game_end` tracking) khi có.

## #10 Spearman(verify) 0,69 < 0,8 dù số đo chính xác 0,85
- **Triệu chứng:** verify báo ❌ tiêu chí Spearman; trong khi Spearman trên số đo chính xác của generator là 0,854 (ẩu) / 0,80 (người).
- **Nguyên nhân (giả thuyết, chưa xác nhận):** (a) verify chỉ chơi 12 ván/bot ⇒ sai số mỗi màn ±10%; (b) 100 màn đầu giữ nguyên gói cũ; (c) bảng `difficulty` chỉ có 47 giá trị khác nhau, nhiều hạng trùng nên Spearman tự bị chặn trên.
- **Hướng xử lý:** chạy `verify --sims 60`; nếu vẫn thấp → làm `curve.cjs` để làm mượt/đa dạng hoá difficulty và thêm vòng sửa màn lệch.
- **Trạng thái: đã xác nhận giả thuyết (a).** `verify --sims 60`: Spearman(difficulty, thua ẩu) = **0,80** ✅ (12 ván: 0,69). Tức phần lớn chênh lệch là nhiễu đo. Vẫn sát ngưỡng ⇒ `curve.cjs` (nhiều giá trị difficulty hơn) và vòng sửa màn lệch vẫn đáng làm để có biên an toàn.
- **Bài học:** tiêu chí xếp hạng (Spearman) phải đo với cỡ mẫu đủ lớn; đừng kết luận "gói chưa đạt" từ lần verify nhanh.

## #12 Màn siêu khó: đích ẩu rất cao mâu thuẫn với trần `maxSmart`
- **Triệu chứng:** 11 màn (520, 560, 620, 660, 723, 750, 860, 900, 928, 973, 980) bot giỏi thua > 40%; màn 750 bot giỏi thua 100% (cảnh báo của logic playtest).
- **Nguyên nhân gốc:** bảng đích đẩy bot ẩu lên 88–92% ở difficulty 100, nhưng ẩu thua nhiều ⇒ bot giỏi cũng thua nhiều (hai chỉ số tương quan mạnh); loss chỉ phạt `maxSmart` chứ không loại hẳn.
- **Xử lý (tạm):** repair theo loss. **Còn mở:** hoặc hạ đích ẩu của super (~80%), hoặc biến `maxSmart` thành cổng cứng trong `full()`; quyết định ở bước 3 (calibrate) khi có số đo.
- **Bài học:** đừng đặt dải mục tiêu độc lập cho các bot có tương quan; chọn dải theo phân bố đo được.

## #13 Vòng repair dùng lại 32 seed khởi tạo
- **Mô tả:** `salt` chỉ đổi rng của leo đồi, các seed init suy ra từ `genKey` nên mỗi vòng repair xuất phát từ cùng tập phương án. Vẫn cải thiện 99/185 (53%) vì đột biến khác nhau, nhưng trần khám phá bị giới hạn.
- **Kết quả:** vòng 2 cải thiện 60/129 (47%) — vẫn hiệu quả; Spearman verify lên 0,83. Còn 105 màn lệch: nếu cần nữa, trộn `salt` vào `baseSeed` cho vòng repair kế tiếp.

## #11 Phiên làm việc bị đứt giữa một lệnh dài
- **Triệu chứng:** `verify --sims 60` chạy foreground, phiên kết thúc → không có kết quả (`out/verify60/` chỉ có thư mục `site`).
- **Xử lý:** lệnh dài (> vài phút) luôn chạy nền (`run_in_background`) và ghi log ra file; bake có cache theo đợt để làm tiếp được.
- **Lần 2:** chạy nền bằng `run_in_background` vẫn bị dừng khi phiên khởi động lại (thông báo "stopped", log chỉ có dòng đầu). Xử lý: chạy tách hẳn bằng `nohup ... &` để sống qua phiên, và kiểm `out/verify60.log` + `verify.md` thay vì chờ thông báo.
- **Bài học:** không tin kết quả của lệnh bị ngắt; kiểm file đầu ra trước khi chạy lại.


## #14 Auto-swap không có tác dụng: toàn bộ xe ẩn nằm trên kệ
- **Triệu chứng:** `chooseSwaps` trả 0 cặp (test) / 1 xe ẩn trong editor ở màn tranh #150 độ khó mặc định.
- **Nguyên nhân gốc:** xe có `shelf>=0` bị loại khỏi hoán đổi (đúng thiết kế: xe trên kệ luôn thấy được, sắp đặt riêng); tranh #150 sinh 27/39 xe vào kệ ⇒ chỉ còn 3 xe ẩn.
- **Xử lý:** panel hiện số "xe ẩn" ở ngưỡng đang chọn + nút "Chỉnh màn cho swap" (`shelves=0`, `cols>=4`, sinh lại) → 6 xe ẩn ở 60%, áp lực bot 0,79 → 1,67.
- **Bài học:** tính năng phụ thuộc cấu hình màn phải báo rõ điều kiện (số ứng viên) thay vì im lặng không làm gì.

## #15 Chỉ số "xe có chọc ô nào" (openCount) không dự đoán được áp lực
- **Triệu chứng:** heuristic badness tăng 0,42 → 0,79 nhưng thua bot ẩu chỉ 33% → 37% và áp lực ô chờ không đổi.
- **Xử lý:** đổi sang `Rules.reachCount` + vòng leo đồi chấm bằng bot (`playScore`: maxSlots/cap + 2·chưa thắng), hoàn tác cặp không cải thiện.
- **Bài học:** heuristic tĩnh phải được kiểm bằng đo thật; ưu tiên hàm mục tiêu đo bằng mô phỏng.

## #16 ALPHA lệch bảng chữ của game + genome trong chữ ký
- `custom.cjs` dùng bảng chữ hoa-trước, game dùng thường-trước ⇒ tranh đọc sai màu. Đã sửa theo game.
- Genome để NGOÀI `c` (không vào `sigOf`) để chữ ký lúc dựng = lúc cắm vào game (nếu không `genKey` lệch, game bỏ qua gói và sinh lại).

## #17 Bản tải về (.cache/site) thiếu CSS/ảnh → trang editor trống, 404 hàng loạt
- **Nguyên nhân:** `fetch-game.cjs` chỉ tải `<script src>` (đủ cho test logic). Editor cần giao diện y như game.
- **Xử lý:** server proxy: file thiếu → tải từ site gốc, lưu `out/assets/` (27 MB), lần sau đọc đĩa. Không đụng `.cache`.

## #18 Kiểm thử headless quá chậm (rAF 4 fps) + `pkill -f` tự giết phiên
- **Triệu chứng:** autoplay 1 nước ~8–10 s (GPU phần mềm), e2e treo; lệnh có `pkill -f "tên"` giết luôn bash chứa chuỗi đó (exit 144).
- **Nguyên nhân:** Tween nối tiếp đợi microtask nên vòng `BR.step` đồng bộ chỉ chạy 1 chặng/lượt; vẽ khung tốn ~250 ms.
- **Xử lý:** `pump` = `BR.step` + `await` microtask giữa các khung, `S.noDraw` bỏ vẽ khi tua → 27 nước trong vài giây. Dùng `fuser -k PORT/tcp` thay `pkill -f`.

## #19 Hiệu quả auto-swap bị chặn bởi số xe ẩn, không bởi thuật toán
- **Số đo (tranh #150, `shelves=0`, 4 cột, swap tại 50%, 60/60/30 ván):** thua ẩu 30,0% → 36,7%, người 1,7% → 6,7%, giỏi 0% → 0%. Đổi `count` 8→12, `tries` 24→40, `mustSolve` bật/tắt cho CÙNG số (ít xe ẩn ⇒ cùng tập cặp tối ưu).
- **Nguyên nhân:** ở 50–60% tiến trình chỉ còn 6–9 xe ẩn; cặp hoán đổi tốt đã hết. Bot giỏi thắng nhờ đếm ô nên không bị bẫy bằng thứ tự màu.
- **Hướng xử lý còn mở:** hạ `at` (30–40% còn 15–21 xe ẩn), tăng `visibleRows` thấp (ít hàng lộ), thêm cột; hoặc cho swap đổi cả cặp (màu+số gem) giữa hàng lộ-chưa-chạm và hàng ẩn. Đo bằng nút "Đo bot" của panel.
- **Bài học:** đánh giá một cơ chế tăng khó bằng bot ở nhiều ngưỡng, không chỉ ngưỡng mặc định; eval có swap tốn ~1 s/ván nên chia theo loại bot lên các worker (53 s thay vì 170 s).

## #20 Nhầm `C` (số cột xe) với số màu khi đọc số liệu lab
- `structural().C` = `cols.length`; số màu là `K`. Hệ quả: "C=3/4" thực ra là bậc (easy·normal = 3 cột, hard·super = 4 cột), nên C là biến gần trùng bậc. Ghi rõ trong DIFFICULTY_FORMULA.md.

## #21 Khẳng định "còn 1–2 ô chờ thừa" sai
- `CONFIG.fullSlotsLose=true` ⇒ ô dùng được = slotCount−1 (rules.js:734). Với 4 ô: 540/1000 màn có `solveMaxSlots`=3 ⇒ slack 0. **Bài học:** kiểm cấu hình trước khi nói về dư địa.

## #22 Tương quan độ-khó-thiết-kế ↔ đo bị thổi phồng bởi cấu trúc
- Pack được bake để khớp `targetFail` của bot, nên Spearman 0,89 (diff vs D★) một phần là hệ quả của bake; hiệu chỉnh d★ cũng dùng chính `diff`. Không dùng làm bằng chứng về người chơi. Cần telemetry.

## #23 Môi trường: Python thiếu numpy/pandas
- Phân tích viết bằng Node (`lab/stats.cjs`: Spearman, ridge, groupBy). Không cài thư viện toàn cục.

## #24 — Nhãn "Nhanh (vài giây)" sai thực tế
Cấu hình Nhanh (init 12, iters 15, raceN 80, finalN 32) chạy 15 s trong Chrome (Node 6–14 s với mặc định). Bài học: ghi thời gian đo thật vào nhãn UI, đừng ước lượng. Ngoài ra `delegate_task` lần đầu lỗi hạ tầng "workspace routing discovery failed" (repo đích ngoài workspace); giao lại cùng brief + ghi rõ đường dẫn tuyệt đối thì chạy.

## #25 — Dữ liệu dây nối (Connected) của DyePop chỉ đánh dấu một đầu
Lần mô phỏng đầu gần như mọi màn "không giải được" vì (a) dữ liệu chỉ ghi `linked_col/connected_index` ở một xô nên đối tác không biết mình có dây, (b) có dây nối hai xô liền nhau trong cùng một cột (port sẽ kẹt). Sửa: đối xứng hoá `partner`, coi cặp liền nhau cùng cột là lên đầu cùng lúc. **Bài học:** khi tỉ lệ "không giải được" ~100% thì nghi dữ liệu/mô phỏng trước khi nghi thiết kế màn.

## #26 — Thí nghiệm hoán tranh: generateBase bỏ qua tranh mới / trả layout của pack
Gọi `generateBase` với `def.pic` đã đổi vẫn lấy layout từ `LEVEL_PACK` theo `genKey` ⇒ xe không khớp tranh ⇒ thua 100%. Sửa: `noPack:true, noStore:true`, `salt` riêng cho mỗi tranh. Và `Pictures.forLevel(m)` luôn 32×32 khi m>100, nên lấy tranh donor từ `getLevelDef(m).pic`. Hai trong sáu màn gốc chọn ra bị `null` (không đủ màn đúng điều kiện) ⇒ thực tế 4 định nghĩa (64 lượt).

## #27 — Số trong bản nháp tài liệu ghi từ trí nhớ lệch dữ liệu
Bản nháp doc so sánh DyePop ghi "màu mở ≥3 + layer0 ≥0,5 ⇒ dễ" và số của tranh #288/#356 sai. Đối chiếu `lab/out/swap.json` cho thấy open0Colors cao lại khó hơn với bot ẩu (0,36 vs 0,19). Đã sửa doc. **Bài học:** viết số vào tài liệu bằng cách trích lại từ file kết quả, không từ tóm tắt.

## #28 — Ước lượng "điểm quan trọng" nhiễu
`decide.cjs` dùng 16 ván/nước; max−min của các ước lượng nhiễu bị thổi lên nên tỉ lệ "quan trọng" (12%) là cận trên. **Bài học:** chỉ dùng cho chiều hướng; muốn con số thì tăng ván/nước hoặc dùng cùng seed cho các nước.

## #29 (2026-11-27) — editor-test hết giờ chờ: hai nguyên nhân khác nhau
(1) Máy quá tải (tải ~30 trên 16 nhân do tiến trình khác): ảnh chụp lúc hết giờ cho thấy bộ sinh vẫn chạy ("Chốt 4/5"); chạy lại lúc rảnh thì qua trong 30–60 s. (2) Máy sinh BÁO LỖI thật: "màn 150: không dựng được phương án nào ({thiếu xích, thiếu kệ})" với một số tranh (3–5% ở màn có cơ chế, gặp cả tranh ngẫu nhiên lẫn tranh theo luật; g3). Script chỉ chờ nút "Áp dụng" nên tưởng là treo 900 s. Đã sửa: chờ nút HOẶC chữ "Lỗi:" và ghi lỗi. Cách xử lý trong pipeline: thử tranh khác (`make-levelset.cjs`, TRIES).

## #30 (2026-11-27) — Chụp bản "trước thay đổi" sau khi đã sửa dòng đầu tiên
`lab/unlock/out/generator.before-v185.js` được sao SAU khi tôi đã chèn dòng `const UZ = unlockSpec(p)` vào `generateSequence` → `regress.cjs` báo "unlockSpec is not defined" ở cả 12 màn (tưởng hồi quy hỏng). Sửa: xoá đúng dòng đó trong bản chụp. **Bài học:** chụp bản gốc (`cp`) TRƯỚC khi đụng file đầu tiên, và kiểm bản chụp tự chạy được.

## #31 — Giả thuyết "mỗi nước mở ≤ 2 màu → người chơi thấy ít lựa chọn" sai
Cổng act ≤ 2 hạ đuôi (17,9 % → 2,2 % nước mở > 2 màu) nhưng act TB chỉ 1,23 → 1,14, màu khác đổ được sau nước 3,67 → 3,39, xe đổ được ngay 3,06 → 3,16. Lý do: 6–8 màu mảng to luôn có 3–5 màu có ô mở; bot thả vùng bất kỳ vẫn vượt ngưỡng 14,6 %. **Bài học:** chốt chỉ số trải nghiệm (lựa chọn đổ được ngay) trước khi đo kết quả — đừng chỉ báo chỉ số tự đặt (act trên lời giải mẫu).

## #32 — Cổng "không tăng điểm vi phạm" quá chặt làm thuật toán đứng yên
Lần đầu cổng tính cả `openMax` (độ rộng) và đòi không tăng: `plantStuck` kéo xe lên 0 lần, gộp xe bị từ chối nên số xe gấp đôi (24 → 51). Sửa: cổng chỉ tính act (+0,25 × phần act thừa), độ rộng chỉ là ưu tiên mềm khi chọn; thêm dung sai `unlockTol` × số xe. Số xe vẫn gấp đôi ở tol 0,04 — đó là giá thật của giới hạn, không phải lỗi cổng.

## #33 — `t3_background_wait` trả về ngay (không chờ thật)
Gọi sau lệnh nền nhiều lần đều trả `matched` tức thì. Cách chờ dùng được: vòng `until [ -s file ]; do sleep 5; done` trong Bash có `timeout` (sleep trong vòng lặp có điều kiện không bị chặn), kết quả đọc từ file.

## #34 — "robust" (xe đổ vùng nào cũng act ≤ max) không giúp
Thử trong bản sao `/tmp/cf-new` (không vào repo): xét thêm 3 vùng lớn nhất khác của màu khi cắt xe và khi đo; bot casual vượt ngưỡng vẫn 12–14 % (không robust 7–13 %). Trạng thái bảng lúc người chơi đổ khác trạng thái lúc sinh nên không bảo đảm được; chỉ xe nhỏ hơn mới giảm (cartMax 10 → 5 %) nhưng 80–150 xe/màn.

## #30 (2026-11-27) — `BR.Rules.solve` báo "không giải được" với layout đã hoán thứ tự xe dù bot thắng 100%
Thí nghiệm `lab/pic/cf-order.cjs`: biến thể aligned / rand có `solve().ok` = false nhưng bot ẩu / người / giỏi thắng 0–13% thua. Nghi `solve` dùng dữ liệu lưu trong layout gốc (planAt / lời giải cũ) không cập nhật khi đổi `columns`. Dùng bot giỏi làm chỉ số hợp lệ; chưa tìm nguyên nhân gốc.

## #35 — Hai lỗi do review độc lập (Codex) tìm ra, đã sửa
(1) `shapeTag` / `genKey` chỉ mã hoá `unlock.max/open` + `[at, slots, span]` → đổi `unlockSharp`, `unlockTol`, `reach.lead`, `reach.release`, hoặc thay ramp bằng stuck cùng giá trị vẫn trùng khoá và `generateBase` trả lại màn cache của cấu hình cũ (kiểm: cùng seed khác sharp ra 37 vs 36 xe nhưng cùng đối tượng). Sửa: khoá gồm mọi giá trị hiệu lực + cờ ramp / release / lead, khoá mặc định không đổi (`lab/unlock/keycheck.cjs`: 1–200 giống bản cũ, 7 cặp tham số đều khác). (2) `unlockProfile` lấy màu đã đổ từ `groupIds` nên xe xích đã hết gem (chỉ đi theo) bị loại khỏi phép đếm act / others → điểm cổng thấp hơn thật (fixture: 2,75 thay vì 4). Sửa: màu đổ = màu của các xe có sự kiện `fill` tô ≥ 1 ô. **Bài học:** mọi tham số đổi hành vi bộ sinh phải vào `genKey` ngay khi thêm; sự thật "màu nào đã đổ" lấy từ sự kiện của luật, đừng suy từ danh sách xe.

## #36 (2026-11-27) — Dữ liệu màn CF đo theo 4 ô, game thật chơi 5 ô; vài ghi chú cũ lệch thực tế
(1) `slotCount` 4 = số ô của DỮ LIỆU màn (máy sinh, lời giải, bot) còn `openSlots` 5 = số ô mở lúc chơi (wave 20, D558). Bot và `lab-run.cjs` không đọc `openSlots` ⇒ mọi D★ trong `rows.json` / `lab.json` / `level-data.json` là của luật 4 ô. Chơi 5 ô: D★ TB L1–350 0,157 → 0,037, bot-người thua ≤ 5% ở 88–98% màn mỗi dải. Số đo ở `lab/cmp/out/cf-table-open5.json` (bản `lab-run-x.cjs --openSlots 5`). Bảng wave20 `../review-v0.9.181/wave20/SL20/` mà config nhắc không còn ở đường dẫn đó.
(2) HANDOFF mục 8 và mục 7 doc DyePop ghi "chưa có luật/bot Block Reveal!" — đã có mô phỏng + bot từ 2026-11-26 (`lab/br/`, mục 9). HANDOFF mục 10 ghi "ĐANG CHỜ": dữ liệu IPA đã giải mã và kiểm CRC 348/348.
(3) Worker CF báo layout giống gói cũ ở 995/1000 màn; L1–4 và L9 lệch khi dùng `config.js` mới (nghi `adSlot.from` 9 → 1 đổi màn hướng dẫn "nắp +"); chưa bisect, đo lại 5 màn đó bằng `config.js` cũ.
(4) Bài học đo: `eps.cjs` greedyFrom cũ có tham số eps đi bừa theo "random" (đều trên mọi nước kể cả cất), không phải theo "casual" như bot `human` của CF; giao thức chung phải dùng chính sách casual cho nước ẩu.

## #36 — Đo "tách xe nhỏ" ngược với kỳ vọng: nhiều xe thừa hơn nhưng dễ hơn
Số xe thừa/ván của bot ẩu tăng 6,3 → 10,6 sau khi giới hạn lan màu cắt xe nhỏ, nhưng tỉ lệ thắng cũng tăng 0,43 → 0,58 và ô chờ đỉnh giảm. Xe thừa nhỏ được đổ lại ngay khi vùng cùng màu mở. **Bài học:** đếm "số xe thừa" không đo áp lực hàng chờ; phải đo ô chờ đỉnh + tỉ lệ thua do ô chờ đầy. Cũng: `mea-base.json` / `mea-rec2.json` cũ không có chỉ số xe thừa (đo trước khi thêm) nên so sánh bị `-` — phải chạy lại cùng điều kiện, không ghép số từ lần đo khác.

## #37 — Bố cục "Áp dụng" chỉ lưu cột → màn có ô chờ tăng dần / xe thừa thành unsolved
Thử editor thật (Chrome) màn 80 + hình dạng đầy đủ: sau Áp dụng `layout.unsolved = true`. `LevelEdit.build` dựng lại thứ tự lời giải theo hàng (không nhớ thứ tự kéo của bộ sinh). Đo trong node qua `generateBase` (14 màn) và qua `LevelGen.generate` (12 lần) đều "ok" — chỉ Chrome ra 1 trường hợp, tức hiếm nhưng có; kiểm nhầm trong node suýt kết luận không có lỗi. Sửa bằng cổng `appliedOk` trong LevelGen (xem PROGRESS). **Bài học:** kiểm đường người dùng thật (UI → Áp dụng → tải lại), không chỉ hàm sinh; và một lần thử không lỗi trong node không loại trừ lỗi hiếm.

## #38 — Ghi nhầm "tối đa 4 ô chờ dùng được"
Tooltip ô "ô chờ cuối màn" ban đầu ghi "tối đa 4 ô (5 ô chờ)". Thực tế `CONFIG.slotCount` = 4 và đầy là thua → dùng được 3 (`usableSlots`); `reach.to` bị kẹp về 3 (shape-test bắt được khi kiểm kẹp miền). Đã sửa tooltip + giới hạn ô nhập lấy từ `Rules.usableSlots`. **Bài học:** lấy số từ cấu hình lúc chạy, đừng viết cứng trong chữ giao diện.

## #39 — Nút "Xuất edits-data.js" trong khối mới không làm gì
Lần đầu nối nút `saexport` bằng `this.act('export')`, nhưng nhánh `'export'` nằm trong `onClick`, không phải `act()` → bấm không tải gì, không báo lỗi. Chrome thật bắt được (đợi sự kiện download hết giờ). Sửa: tách `exportFile()` dùng chung. Cũng trong lượt này: test đầu kỳ vọng "khoảng 20–30 = 11 màn" sai — màn 21 là màn hướng dẫn giới thiệu cơ chế nên bị bỏ qua (10 màn) → luôn đọc số màn từ chính danh sách bị bỏ qua, đừng suy từ khoảng.

## #40 — Chỉ số "bước phải nghĩ" (think) phình lên vì nước ngớ ngẩn + beam hết trần
`lab/stuck/lib.cjs › think()` báo mật độ 25–41 % ở màn 25 / 180 (tranh to, 14 màu), nhưng `lab/cart/thinkdump.cjs` cho thấy các nước "CHẾT" phần lớn là (a) đổ xe 52 gem vào vùng 9 ô trong khi có vùng 103 ô (người chơi tỉnh táo không chọn), (b) hai xe cùng màu 24 / 25 gem đổi chỗ nhau — chết chỉ vì beam (width 8) hết trần = tính FATAL. Chỉ số này đo "độ khó với người bấm bừa", không đo "phải nghĩ". **Cách làm lại:** `lab/cart/decisions.cjs` — chỉ xét lựa chọn hợp lý (đổ ≥ 1 gem, không thêm xe thừa), V = tỉ lệ thắng của K ván bot giỏi chơi tiếp (cùng bộ hạt giữa các lựa chọn), "quyết định có hậu quả" = spread ≥ 0,5. Kết quả: 1–4 % số bước ở MỌI cấu hình (kể cả bản gốc) — nước hợp lý hầu như không có hậu quả; độ khó đến từ nước phí (xe to vào vùng nhỏ) và ô chờ. **Bài học:** đừng báo "mật độ nghĩ" từ solver có trần; luôn kiểm vài ví dụ bước cụ thể trước khi tin một chỉ số.

## #41 — `lib.replay` đưa trạng thái SỐNG cho callback + phát đôi bước khi chạy lại bằng lời giải mới
`post` trong callback là chính `st` được chơi tiếp → ai lưu lại để so sánh sau (sense.cjs, thinkdump.cjs) thấy trạng thái CUỐI ván, nước mẫu không bao giờ khớp ("✓ mẫu" không hiện) và, khi lời giải lưu không thắng, lần chạy lại bằng `Rules.solve` phát callback lần nữa (bước bị đếm đôi). Review Codex bắt ra phần đếm đôi; phần trạng thái sống tự tìm thấy khi sửa. Sửa: đệm bước từng lượt, `post: cloneState`, chỉ phát lượt được chọn. `think()` đã dùng key tính ngay trong callback nên số cũ của nó chỉ bị ảnh hưởng bởi đếm đôi.

## #42 — Bước "xe tròn đẹp" (polishCarts) lần đầu: 2 lỗi chặn do review độc lập (Codex gpt-6.2-sol)
(1) Cổng mốc stuck so TỔNG số mốc đạt → đổi hai xe cùng màu 22/28 → 25/25 làm mốc 82,9 % mất, mốc 34,3 % đạt, cổng vẫn nhận. Sửa: giữ TỪNG mốc (+ cờ `only`). (2) Gộp xe trong cột kệ 2 tầng → mỗi cột kệ còn 1 xe, kệ không nâng tầng nhưng `mechCounts` vẫn đếm 1 kệ, solve vẫn thắng. Sửa: không gộp xe cột kệ (chỉ chuyển gem). Nên sửa đã làm: phần dư 1–2 gem không bao giờ tăng (cổng riêng, `costSlack` lớn không bù được); chốt giờ chỉ khi có hạn giờ thật (deadline 0 / Infinity / > 10 phút = chỉ giới hạn số lần thử → tất định); `decisions` dùng chung hạt giữa lựa chọn, bẫy chỉ tính khi mọi nước tô nhiều nhất đều kém; trung vị cỡ xe dãy chẵn. Chưa đổi (có chủ đích, đã ghi chú trong code): dung sai lan màu là trần chung; J ưu tiên cỡ tối thiểu hơn làm tròn; `genKey` không chứa `tries` / `ms`. Kiểm: `lab/cart/review/fixes.cjs`. **Bài học:** cổng "không tệ hơn" phải so từng thành phần, không so tổng; mọi bước sửa bố cục phải biết các cấu trúc phụ (kệ, xích, "?") mà `remakeLayout` không bảo vệ — bước `enforceLimits` / `tidyCarts` có từ trước cũng có thể gộp xe cột kệ (chưa sửa, ngoài phạm vi lượt này).

## #43 — `pkill -f <tên script>` giết luôn shell của chính lệnh
`pkill -f polish-test.cjs` khớp cả dòng lệnh `bash -c` chứa chuỗi đó → mã thoát 144, lệnh sau không chạy. Dùng mẫu neo `pkill -f "^node polish-test.cjs"`. Cũng: lệnh chờ bằng `until … sleep` dài (> ~4 phút) bị kill (mã 137) khi máy bận — chia nhỏ lệnh chờ.


## #44 — Harness persona v1 lệch luật và mẫu số, kết luận vượt dữ liệu
Review độc lập 2026-11-29: newState thiếu plainEnd, vòng action thiếu compact/auto-sort afterAction (154/300 player-level khác moves/attempts ở kiểm 3 seed L1–100); thắng sau revive tính firstTry; failure event được cứu biến mất; ×2 luôn chặn inter dù game check sau 2 giây và có tutorial block. Các lỗi khác: nhãn churn 'ads' chứa hazard F/B/T/nền, aScale nhân hai chỗ; P06 signature từ attempt đầu có thể thua, guard/noMove coi như fail; mean-of-medians gọi TB, ads/player-level gọi /người, so tất cả tier với mục tiêu Normal; NoAds miễn phí; CI ±6% không đúng n=60. **Trạng thái:** đã đánh dấu v1 không dùng ra quyết định, đang sửa + đo lại v2. **Bài học:** kiểm parity game trước khi mô hình cảm xúc, lưu event trước can thiệp cứu trợ, ghi đúng mẫu số/đơn vị/tier và khoảng tin cậy; không coi nhãn điểm rời là nguyên nhân nhân quả.


## #46 (2026-11-30) — Không đổi tranh thì phần dư phải xét từng màu; lý thuyết không phải ngưỡng nghiệm thu
Giữ nguyên tranh/bảo toàn gem từng màu: màu có tổng không chia hết 5 cần ít nhất một xe không chia hết 5, trừ phần gem do cơ chế khác cung cấp (phải tính đầy đủ). Vì vậy “1 xe lẻ toàn màn” không bảo đảm khi nhiều màu có dư; min/max, kệ/xích và mốc stuck có thể buộc nhiều xe lẻ hơn. Chỉ gộp/chuyển khi mọi bất biến đạt; báo phần chưa đạt, không sửa tranh cho đủ số. NotebookLM đề xuất các ngưỡng OPCO/win-rate/3–5 lựa chọn nhưng đó là diễn giải/giả thuyết, không là tiêu chuẩn đã đo; 2 lựa chọn hoặc xe hoàn tất 1 lần vẫn có thể có chiều sâu thứ tự.

## #47 (2026-11-30) — Ít xe hơn vẫn có thể kéo-thả nhiều hơn; replay VM cần chuẩn hóa kiểu
Handling Normal witness (4 layout): 140 → 114 xe nhưng 154 → 159 input; không nghiệm thu UX chỉ bằng số xe/min/làm tròn. Đếm input Rules.play hợp lệ, xích một input chạm hai xe; đóng băng số chạm tại lúc xe hết gem, không tính tiếp follower đã rỗng vào phân bố hoàn tất. Xe chưa hết khi thua/dừng là kiểm duyệt phải, không gộp vào nhóm hoàn tất 0 thao tác. Parent chạy 11 test + tính lại aggregate + replay 80 snapshot PASS. Lần assert replay đầu báo sai khác trace do array từ VM khác prototype dù giá trị giống nhau; chuẩn hóa JSON trước deepStrictEqual khắc phục ở verifier, không sửa dữ liệu hoặc luật. Source generator thay đổi sau experiment: replay snapshot không chứng minh generator mới có cùng kết quả.

## #49 (2026-11-30) — Hook compact không tự viết lại ngữ nghĩa chưa lưu
Khảo sát Claude Code 2.1.325: PreCompact stdout là chỉ dẫn summarizer, exit2 có thể chặn compact; SessionStart compact mới là điểm inject recall. Không có handler gọi skill trực tiếp trong phiên cha. Script save-progress cũ chỉ nhắc viết tài liệu rồi rebuild registry, không lưu quyết định. Cần checkpoint theo mốc trước đó, giữ timestamp bao phủ thật; không hứa zero-loss hay copy transcript chứa dữ liệu nhạy cảm. Đã triển khai/cấu hình; parent rerun 18 test và pipe manual/auto/recall PASS, chưa quan sát lifecycle host thật. Study case quyền: private/ 775 bị từ chối; chỉ bỏ group-write về 755 rồi seed thành công. Phiên mới cần checkpoint riêng; thiếu/hỏng cố ý exit 2, không che lỗi bằng || true. Mở /hooks để kiểm tra/reload hoặc gỡ khi recovery bị chặn; không đồng nhất cấu hình đúng với bằng chứng hook đã tự chạy.

## #48 (2026-11-30) — Có mọi vùng không đồng nghĩa có mọi nước hợp lệ
Nghiệm thu allocation/lookahead: gameAdapter gắn complete=true dù pourActions chỉ chọn seed mỗi vùng và nhánh slot chưa liệt kê mọi target của partner xích. Chưa có chứng minh các điểm thả trong một vùng tương đương nên hết candidate không chứng minh vô nghiệm. Parent sửa complete=false, thêm test guard và empty-candidate nonterminal → UNKNOWN; 9 test PASS. WIN có đường chứng kiến và trạng thái runtime failed vẫn phân loại được trong model; vét cạn LOST chỉ áp adapter graph tổng hợp complete đã khai báo. Không gọi chỉ số này là độ khó người chơi nhìn thấy.

## #45 — Rules.moves gồm autosort, không dùng làm số thao tác người chơi
Review v2: L5 seed 108107 có 7 bot input nhưng 8 Rules.moves do sweep tăng moves. Lấy moves × giây/input gây lệch clock/cooldown/boredom journey. Đã tách actions, dùng actions cho timing và moveTol, giữ moves để đo luật; thêm regression fixture. Pure fail-rate không dùng clock không bị ảnh hưởng. Parity test dùng chung helper đã đổi nhãn đúng; review độc lập kiểm bổ sung 300 trial với Game lifecycle thật trong VM riêng.
