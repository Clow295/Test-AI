# Cỡ tranh lý tưởng theo độ khó — kết luận (Tech Lead, 2026-11-29)

Dữ liệu: `REPORT.md` (bộ sinh GỐC, 680 bố cục = 10 tranh nguồn 32×32 × 17 cỡ × 4 bậc, worker Codex) và `REPORT.polish.md` (cùng 680 bố cục, bộ sinh + gợi ý v0.9.189: xe 25–60 gem, tròn 5, gộp xe, lan màu ≤ 2, ô chờ 1→3, xe thừa 1,5). Đã kiểm lại: game repo không bị worker sửa, tổng gem mỗi màu / W×H được assert trên từng bố cục, 10 màn thật cho số tương đương (xem `../README.md`).
Cách tranh nguồn đổi cỡ (bỏ phiếu đa số khi thu, lấy ô gần nhất khi phóng, kéo giãn từng trục với khung dọc) làm méo hình; mỗi tổ hợp 1 seed, 4 phương án → số liệu chỉ rõ XU HƯỚNG, đừng đọc chính xác từng ô của bảng.

## 1. Kết luận chính
1. **Số pixel quyết định độ DÀI màn, không quyết định độ KHÓ.** Lần kéo ≈ 28 + 0,021 × P (bộ sinh mới; gốc 27 + 0,015 × P), P ≥ 600. Chênh lệch tay nghề (bot giỏi thắng − bot ẩu thắng) *giảm* khi tranh to: Super 69 → 42 điểm khi P 256–599 → 1.600+. Muốn khó hơn phải đổi **cấu trúc** (lan màu, ô chờ, xe thừa — khối 🧩 trong editor), không phải phóng tranh.
2. **Số mảng liền màu (8 hướng) dự báo độ dài tốt hơn P**: sau khi trừ cỡ và bậc, mỗi mảng thêm ≈ **0,9 lần kéo** (r = 0,97 gốc / 0,98 mới); số màu k gần như không liên quan (r ≈ −0,1). P giải thích ít (sai số chuẩn ≈ 15 lần kéo ở cùng P). → Chọn tranh theo cả P **và** số mảng: trong bộ quét (bộ sinh gốc) nhóm ≤ 35 mảng TB 32 lần kéo, nhóm ≥ 45 mảng TB 60 lần kéo.
3. **Tranh nhỏ không làm nhẹ tay.** Bộ sinh gốc: P < 600 vẫn 29–37 lần kéo và xe TB chỉ 13–22 gem (43 % xe < 10 gem ở bậc Dễ) vì cỡ xe co theo √P. Bộ sinh mới: P < 600 còn 13–16 % xe < 10 gem, 50 % xe tròn. Tranh nhỏ (≤ 400 ô) chỉ hợp màn hướng dẫn ("một vùng = một xe").
4. **Số xe tròn đuôi 0 / 5 bị chặn bởi số học, không bởi thuật toán**: mỗi màu có tổng gem không chia hết 5 buộc ≥ 1 xe lẻ. Trung bình tranh có **5,1 màu lệch** (sàn ≈ 5,8 xe lẻ / màn); bộ sinh mới đạt 6,5–7 xe lẻ ≈ sát sàn. Tỉ lệ xe tròn tăng theo P chỉ vì có nhiều xe hơn chia cho cùng sàn: **~50 % (P < 600) → 64 % (~700) → 72 % (~1000) → 79 % (~1200) → 86 % (~1600)**.
5. **Đổi màu ô biên để mọi tổng màu chia hết 5 làm được cho 1000/1000 tranh**: trung vị **4 ô** (0,39 % tranh), p90 7 ô, tối đa 16 ô; 28 tranh mất một màu hiếm; khi P % 5 ≠ 0 (911/1000 tranh — 32×32 = 1024 dư 4) một màu lớn nhất giữ phần dư (1 xe lẻ). `pixsnap.cjs` + 6 ảnh trước / sau ở `out/snap-*.png`. **CHƯA áp vào tranh nào** (đổi nội dung art — cần bạn duyệt). Làm xong thì xe lẻ còn ≤ 1 / màn thay vì ~6.
6. **Khung dọc ≈ khung vuông ở cùng P** (±1–3 lần kéo) nhưng ô to hơn ~10 % trên vùng bảng giả định 340 × 440 dp (30×40: 11,0 dp/ô vs 35×35: 9,7). Khung ngang không dùng (đã chốt từ trước).

## 2. Bảng đề xuất (bộ sinh mới; kéo = lần kéo lời giải mẫu, ×2,2 s/lần là GIẢ ĐỊNH — nhạy 1,5 / 3 s trong `REPORT.polish.md`)
Nguyên tắc chọn: (a) xe TB ≥ 35 gem, xe < 10 gem ≤ 5 %; (b) độ dài màn tăng nhẹ theo bậc (người chơi khó thường chịu màn dài hơn — QUYẾT ĐỊNH THIẾT KẾ, đổi được); (c) P chia hết 5 (cạnh 25 / 30 / 35 / 40 → bước đổi màu tối thiểu); (d) ô ≥ 11 dp; (e) số mảng của tranh nằm trong dải ghi ở cột cuối.

| Bậc | W×H nên dùng | P | Kéo (gốc → mới) | Xe | Gem/xe | Xe tròn 5 | Số mảng tranh | Gợi ý editor |
|---|---|---:|---|---:|---:|---:|---|---|
| Tut | 10×10 · 15×15 · 20×20 (như hiện tại) | 100–400 | 4–7 | 4–7 | 37–75 | — | — | không áp |
| Dễ | **25×25 · 24×30 · 30×30** | 625–900 | 38–40 → 40–46 | 19–24 | 34–38 | 64–71 % | ≤ 35 | ✨ Chỉ làm tròn xe |
| Thường | **24×30 · 30×30 · 28×35** | 720–980 | 40–44 → 45–48 | 21–25 | 35–40 | 63–72 % | ≤ 45 | ✨ Chỉ làm tròn xe |
| Khó | **30×30 · 28×35 · 30×40** | 900–1.200 | 38–44 → 46–54 | 23–30 | 39–41 | 72–78 % | 25–55 | ✨ Điền gợi ý |
| Siêu khó | **28×35 · 30×40 · 32×40** | 980–1.280 | 42–45 → 50–56 | 26–32 | 39–41 | 72–80 % | 35–55 | ✨ Điền gợi ý |

Ghi chú:
- **Không nên** 35×45 trở lên với gợi ý mới: 60–63 lần kéo (gốc 48–56), ô 9,7 dp, chênh tay nghề tụt còn +37…+50.
- **32×32 hiện chiếm 635/1000 tranh** (P = 1024 dư 4 mod 5): với gợi ý mới ~48–51 lần kéo, 73–75 % xe tròn — vẫn dùng được nhưng nằm ở mép trên của bậc Dễ/Thường; đổi sang 30×30 bớt ~5 lần kéo/màn và được P chia hết 5.
- Gợi ý ĐẦY ĐỦ (lan màu + ô chờ + xe thừa) làm cả màn Dễ/Thường thành "khó" (bot ẩu thắng 40–50 %, bậc Dễ mục tiêu ~0 %) → màn Dễ / Thường chỉ dùng "✨ Chỉ làm tròn xe" (giữ độ khó thiết kế, sinh nhanh như cũ).
- Hai gợi ý trên đã nằm trong editor (tab 🎲 Tự sinh › 🧩); áp cho cả bậc bằng "📌 Áp dụng cho nhiều màn".

## 3. Cái chưa biết / không nên tin quá
- 10 tranh nguồn, 1 seed, tranh bị lấy mẫu lại: nên kiểm lại bằng tranh vẽ riêng đúng cỡ 30×30 / 28×35 / 30×40 trước khi vẽ hàng loạt.
- Thời gian chơi = lần kéo × 2,2 s là giả định; chưa có dữ liệu người chơi thật (thời gian suy nghĩ khác nhau giữa bậc).
- Kích thước ô trên máy thật (dp/ô) tính từ vùng bảng giả định; chưa đo cỡ ngón tay / độ chính xác thả xe.
- "Quyết định có hậu quả" ở mọi cấu hình chỉ 1–4 % số bước (xem `../out/vFinal2-all.txt`): nước đi hợp lý hầu như luôn cứu được → độ khó thật là tránh nước phí + giữ ô chờ. Chưa có cách sinh "ngã rẽ" thật; đó là hướng nghiên cứu tiếp, không phải thứ cỡ tranh giải quyết.
