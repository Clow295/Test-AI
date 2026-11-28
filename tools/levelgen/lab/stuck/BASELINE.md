# BASELINE — bộ đo stuck, generator HIỆN TẠI (chưa có mốc stuck / giới hạn gem mỗi xe)

Chạy: `node run.cjs --levels 12,25,40,60,80,120,180 --json out/baseline.json` (sims=100, cands=6, seed 1; ~57 s cả 7 màn, mỗi màn ≤ 16 s).
JSON đầy đủ (kèm series, failProgress thô, thinkAt): `out/baseline.json`; bảng gốc: `out/baseline.txt`.
Game repo: `/home/longvv/Project/crystal-fill-sort-puzzle` (chỉ đọc). Cả bảng tất định (kiểm bằng `node selftest.cjs`).

| màn | xe | planSlots | ô chờ (cap) | peak ô chờ @ tiến trình | win% random | casual | smart | greedy | beam | failMean casual | smart | greedy | think/steps | fatalRatio |
|----:|---:|---:|---:|:---:|---:|---:|---:|---:|---:|---:|---:|---:|:---:|---:|
| 12  | 16 | 1 | 4 | 1 @ 85% | 25% | 100% | 100% | 100% | 100% | – | – | – | 0/16 | 0.00 |
| 25  | 13 | 2 | 4 | 2 @ 50% | 7%  | 71%  | 100% | 100% | 100% | 0.56 | – | – | 0/14 | 0.00 |
| 40  | 37 | 1 | 4 | 1 @ 36% | 1%  | 92%  | 95%  | 100% | 100% | 0.80 | 0.68 | – | 0/40 | 0.00 |
| 60  | 39 | 2 | 4 | 2 @ 19% | 0%  | 8%   | 95%  | 75%  | 100% | 0.54 | 0.49 | 0.75 | 3/60 | 0.03 |
| 80  | 23 | 2 | 4 | 2 @ 62% | 0%  | 49%  | 98%  | 100% | 100% | 0.77 | 0.13 | – | 0/26 | 0.00 |
| 120 | 21 | 3 | 4 | 3 @ 19% | 0%  | 42%  | 100% | 95%  | 100% | 0.45 | – | 0.78 | 0/32 | 0.00 |
| 180 | 24 | 2 | 4 | 2 @ 19% | 0%  | 17%  | 100% | 100% | 100% | 0.40 | – | – | 0/55 | 0.00 |

(“–” = bot không thua ván nào. failMean = tiến trình trung bình lúc thua = ô đã tô / tổng ô. cap = slotCount = 4; luật "ô chờ đầy là thua" ⇒ chỉ dùng được 3 ô cùng lúc.)

Histogram tiến trình lúc thua của casual (10 bin 0–10% … 90–100%, đếm ván thua / 100):
12: –; 25: 0,1,3,3,4,6,4,4,3,1; 40: 0,0,0,0,0,1,1,1,2,3; 60: 0,6,13,12,9,13,10,16,8,5; 80: 0,1,1,2,2,0,4,8,29,4; 120: 0,4,19,14,2,0,2,6,10,1; 180: 0,3,22,23,19,5,3,2,5,1.

## Nhận xét
1. **Bot chết ở đâu**: casual chết rải đều ở giữa màn (màn 60/120/180: bin 10–60%, tức failMean 0.40–0.54); riêng màn 40 và 80 chết **muộn** (0.77–0.80, đỉnh bin 80–90% ở màn 80). Không màn nào có "một chỗ chết" tập trung theo mốc — casual chết do cộng dồn ô chờ, không do một cú ngoặt cố định.
2. **smart gần như không chết** (95–100% ở mọi màn); greedy 100% trừ màn 60 (75%) và 120 (95%). Khoảng cách casual → smart (8%→95% ở màn 60, 17%→100% ở màn 180) là toàn bộ "độ khó" hiện có: màn khó chỉ vì người chơi ẩu, không vì có ngõ cụt thật.
3. **Gần như "nhìn màu đổ"** (thinkSteps = 0): 12, 25, 40, 80, 120, 180 (cả 6/7 màn). Hầu hết bước là `open` (nhiều lựa chọn đổ đều an toàn, greedy cứu được hết), chỉ 1–3 bước/màn có đúng 1 lựa chọn đổ. Chỉ màn 60 có 3/60 bước phải nghĩ (tiến trình ≈0%, 2%, 8% — toàn ở đầu màn), fatalRatio 0.03.
4. **Peak ô chờ của lời giải mẫu thấp**: 1–3 ô (cap 4 ⇒ dùng được 3). Chỉ màn 120 chạm 3 (tại 19%); các màn khác 1–2. Peak nằm sớm (19% ở 60/120/180) hoặc giữa (36–62% ở 25/40/80), chỉ màn 12 ở cuối (85%). Không có mốc căng ở nửa sau màn.
5. **Lời giải mẫu rất "thoáng"** nhưng bot random thua gần hết (0–25%): ô chờ đầy nhanh nếu không nhìn màu. Beam (width 8) thắng cả 7/7 ⇒ không màn nào cần suy luận vượt khả năng beam.
6. **Mốc để so sau**: tính năng stuck mới đạt khi (a) `stuckHit.planned = true` tại mốc `at`, (b) smart/casual có failProgress dồn quanh mốc (`botFailNear` cao), (c) thinkDensity > 0 ở vùng tiến trình đó. Baseline: thinkDensity ≤ 0.05 và `windowPeak` ≤ 3 ở mọi màn.

## Giả định / giới hạn của các chỉ số (quan trọng khi diễn giải)
- Luật ván thật: `plainEnd = true`, dồn ô chờ sau mỗi nước, tự sort cuối màn (`Rules.sweep`) như `playtest/lib/bots.cjs`; lời giải mẫu = `layout.solution` (nước nào hết hợp lệ vì đã tự sort cuối màn thì bỏ qua). `steps` = số nước hợp lệ đã chơi (gồm cả nước kéo từ ô chờ).
- `used` = số ô chờ đang có xe sau mỗi nước; `windowPeak` tính cả trạng thái đang mang vào cửa sổ (used là hàm bậc thang theo progress).
- `greedy` gần tất định (chỉ phá hoà ngẫu nhiên) nên chạy min(sims, 20) ván; `beam` tất định, chạy 1 ván (winRate chỉ 0/100%). Ước lượng "không làm đầy ô chờ" của greedy dùng công thức như `Generator.botMove` rồi kiểm lại bằng clone.
- `beam`: width 8, tối đa 3 vùng/xe, trần 20000 nút (children sinh ra) + 15 s; không thắng trong trần ≠ vô nghiệm. Hàm chấm: tiến độ tô − phạt chiếm ô chờ (nhất là xe chưa đổ được) + thưởng xe đầu cột đổ được.
- **think là ƯỚC LƯỢNG**: (1) chỉ thử thay thế = nước ĐỔ (tối đa 3 vùng/xe, tối đa 6 thay thế/bước, nhiều gem trước); nước cất không được thử như thay thế. (2) "FATAL" = greedy thua VÀ beam (width 8, 3000 nút, ≤3 s) cũng thua ⇒ có thể gán FATAL nhầm cho nhánh còn cứu được bằng đường dài hơn (thiên về đếm quá). (3) Bước "an toàn" = đổ ≥1 gem và không thua ngay, không xét thua sau 2–3 nước. (4) Quá 18 s/màn thì chỉ phân tích các bước lấy mẫu đều (thứ tự van der Corput); khi đó `thinkDensity = thinkSteps/analyzed` và `thinkStepsEst` là ước lượng; bảng ghi `~` + số bước đã phân tích. Baseline: không màn nào bị lấy mẫu trừ khi in `(n)`.
- Nước so với lời giải được nhận diện bằng dấu vân tay trạng thái sau nước (không so `id/at`), nên hai vùng cho cùng kết quả được gộp.
- `botFailNear` = tỉ lệ ván THUA của casual+smart có tiến trình lúc thua ∈ [at−0.1, at+0.15]; mẫu nhỏ (smart hiếm thua) thì rất nhiễu — xem `botFails`.
