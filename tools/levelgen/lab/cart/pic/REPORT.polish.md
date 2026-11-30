# Cỡ tranh, cỡ xe và độ khó trong Crystal Fill

- Cỡ tranh làm tăng số lần kéo, nhưng cùng một P cho khoảng kéo rộng tùy số mảng của hình. Bộ quét có 680 bố cục từ 10 nguồn và 0 ca tutorial đo riêng.
- **89/1000 tranh gốc (8.9%)** có P chia hết 5. Theo luật biên của bài thử, đổi màu trung vị **4 ô** đưa tất cả tổng màu về bội 5 ở các tranh đó, hoặc để đúng một màu giữ phần dư ở các tranh còn lại.
- Điểm bắt đầu cho thiết kế ở bốn bậc thường là khung **25×25, 24×30, 30×30 hoặc 28×35**, chọn cùng số mảng. Tut sớm dùng khung riêng. Các đề xuất và thời gian giả định đặt cuối báo cáo.

## A. Phân bố tranh gốc

[Khảo sát từng tranh](out/survey.json) dùng 1.000 màn từ `builtinLevelDef`. Cả 1.000 tranh có màu ở tất cả ô, nên P = W×H. Cỡ gặp nhiều nhất gồm 32×32 (635), 33×33 (99), 34×34 (56), 32×33 (39), 25×25 (23), 30×30 (22), 18×18 (12), 20×20 (12), 22×22 (12), 40×40 (10). Số tranh theo P mod 5 từ dư 0 đến dư 4 lần lượt là **89 / 119 / 6 / 5 / 781**.

| Bậc | n | P min / TV / p90 / max | k min / TV / max | Vuông / dọc / ngang | P mod 5 = 0 | P mod 10 = 0 | Màu lệch mod 5 TB | Màu lệch mod 10 TB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tất cả | 1000 | 100 / 1024 / 1089 / 1600 | 3 / 6 / 14 | 930 / 67 / 3 | 8.9% | 6.1% | 5.09 | 5.70 |
| Tut | 10 | 100 / 362 / 750 / 1024 | 3 / 6 / 10 | 7 / 2 / 1 | 70.0% | 60.0% | 4.40 | 4.90 |
| Easy | 27 | 400 / 1024 / 1024 / 1089 | 4 / 7 / 12 | 21 / 5 / 1 | 33.3% | 29.6% | 4.81 | 5.37 |
| Normal | 702 | 324 / 1024 / 1089 / 1600 | 4 / 6 / 14 | 655 / 47 / 0 | 7.4% | 4.8% | 5.08 | 5.68 |
| Hard | 162 | 324 / 1024 / 1089 / 1600 | 4 / 6 / 13 | 155 / 7 / 0 | 7.4% | 4.3% | 4.86 | 5.51 |
| Super | 99 | 324 / 1024 / 1122 / 1600 | 5 / 7 / 14 | 92 / 6 / 1 | 9.1% | 6.1% | 5.69 | 6.34 |

Vì từng màu phải bảo toàn tổng gem, mỗi màu có `n_c % m ≠ 0` cần ít nhất một xe không chia hết cho m. Đây là cận dưới theo số học, kể cả khi tổng P chia hết cho m. Trong riêng 89 tranh có P chia hết 5, trung bình vẫn có **4.47** màu lệch mod 5.

## B. Điều chỉnh màu để đạt tổng chia hết 5

**1000/1000 tranh** có nghiệm với ràng buộc biên gốc. Khi P có dư, màu có nhiều ô nhất giữ đúng phần dư P mod 5 và các màu khác chia hết 5. Nếu hai màu cùng nhiều ô nhất, chọn màu có chỉ số bảng màu nhỏ hơn.

Mã tính cận dưới của số ô phải đổi bằng cách làm tròn các tổng màu về hai mốc dư hợp lệ lân cận, giữ tổng P. Sau đó duyệt các vector tổng màu có thể đạt dưới từng ngân sách tăng dần từ cận dưới. Với mỗi vector, luồng chi phí nhỏ nhất cho phép đổi mỗi ô gốc tối đa một lần và chỉ sang một màu có sẵn trong tám ô kề của tranh gốc. Nghiệm đầu tiên đạt được chứng nhận số ô đổi tối thiểu theo ràng buộc biên gốc. Trong nhóm nghiệm cùng số ô đổi, mã tối thiểu hóa tổng khoảng cách Euclid OKLab. 198 tranh cần nhiều ô hơn cận dưới do thiếu đường đổi màu trực tiếp hoặc cạnh tranh cùng ô biên, chênh tối đa 6 ô.

| Nhóm | n | Ô đổi TV / p90 / max | % P TV / p90 / max | ΣΔE TV / p90 / max | ΣΔE toàn nhóm |
| --- | --- | --- | --- | --- | --- |
| Tất cả | 1000 | 4.00 / 7.00 / 16.00 | 0.39 / 0.80 / 2.16 | 1.22 / 2.82 / 8.06 | 1553.61 |
| P chia hết 5 | 89 | 4.00 / 10.00 / 16.00 | 0.62 / 0.96 / 1.78 | 1.10 / 4.86 / 7.47 | 144.89 |
| P có dư | 911 | 4.00 / 7.00 / 15.00 | 0.39 / 0.78 / 2.16 | 1.23 / 2.72 / 8.06 | 1408.72 |

Đã kiểm bằng assert tổng P, dư của từng màu, chỉ số và gốc/đích của từng ô đổi. Có 0 ô trong kết quả mất láng giềng màu đích sau khi áp toàn bộ thay đổi đồng thời. Có 28 tranh mất ít nhất một màu hiếm, vì tổng màu sau đổi có thể về 0. Cần xem lại các chi tiết nhỏ trước khi áp vào tranh dùng thật. Các bộ ba ảnh dưới đây lần lượt là gốc, sau đổi và bản đồ ô đổi màu vàng, phóng 8 px/ô.

| Ảnh màn | P | Ô đổi | Cận dưới | ΣΔE |
| --- | --- | --- | --- | --- |
| [2](out/snap-2.png) | 324 | 3 | 3 | 0.862 |
| [3](out/snap-3.png) | 300 | 3 | 3 | 0.856 |
| [10](out/snap-10.png) | 484 | 3 | 3 | 0.997 |
| [5](out/snap-5.png) | 225 | 4 | 3 | 1.914 |
| [291](out/snap-291.png) | 1600 | 16 | 11 | 7.337 |
| [274](out/snap-274.png) | 1296 | 13 | 8 | 8.058 |

Đổi màu giải quyết điều kiện tổng gem theo màu. Chạy lại bộ sinh mặc định vẫn có thể ra xe lẻ do cách chia theo mảng và thứ tự mở vùng; thí nghiệm C dùng tranh resize chưa qua bước đổi màu. Dữ liệu chi tiết trong [snap.json](out/snap.json).

## C. Quét cỡ tranh giữ nguồn cố định

Đo được **680/680** bố cục hợp lệ, 0 ca lỗi/không giải được và 0 tổ hợp chưa có kết quả. Tutorial được đo riêng với 0 màn gốc. Có [JSON đầy đủ](out/sweep.polish.json), [CSV phẳng](out/sweep.polish.csv) và [biểu đồ số lần kéo](out/chart.polish.html).

| Bậc | Màn tham chiếu | d |
| --- | --- | --- |
| Easy | 12 | 14 |
| Normal | 25 | 25 |
| Hard | 47 | 65 |
| Super | 60 | 84 |

Ba điều kiện giữ cố định trong mỗi bậc gồm cùng màn tham chiếu, cùng số cột (4) và tắt băng, máy hút, kệ, khóa, nối, bí ẩn. Vẫn giữ logic độ khó nền của từng màn, bao gồm `spamSafe` ở màn 12. Mỗi tổ hợp có một seed, bốn lượt thử chính và `sims/finalSims = 20` (generator vẫn có ngoại lệ nội bộ). Đo theo `fullRow` với 30 lượt mỗi loại bot.

| Màn nguồn 32×32 | Tệp gốc | k | Mảng liền 8 hướng |
| --- | --- | --- | --- |
| 798 | Lv_798.png | 5 | 20 |
| 871 | Lv_871.png | 5 | 45 |
| 427 | Lv_427.png | 6 | 19 |
| 910 | Lv_910.png | 6 | 47 |
| 539 | Lv_539.png | 7 | 26 |
| 895 | Lv_895.png | 7 | 60 |
| 13 | 29_Jellyfish_32x32_x8.png | 8 | 19 |
| 65 | Lv_900.png | 8 | 62 |
| 34 | 13_Crab_32x32_x8.png | 9 | 24 |
| 125 | 08_Cocoa_32x32_x8.png | 10 | 25 |

Mảng được đếm trên `colors` bằng kề 8 hướng. Khi thu nhỏ, mỗi ô đích lấy màu theo phiếu diện tích giao lớn nhất, hòa thì ưu tiên màu ở tâm nếu cùng điểm. Khi phóng, lấy ô nguồn gần tâm nhất. Với khung dọc, hai trục biến đổi độc lập để phủ toàn khung, khiến hình vuông bị kéo dài hoặc thu hẹp theo trục. Màu và mảng nhỏ có thể biến mất hoặc nhập lại, và cạnh có thể đổi liên thông. Vì vậy ước lượng là cho phương pháp resize này, không tách được hoàn toàn pixel, tỉ lệ và topology của tranh được vẽ riêng ở cỡ đích.

### Số xe và lời giải theo P

`wantBasic = lerp(14,40,d/100) × sqrt(P/1024)`. `wantCode` bằng công thức đó ở Easy/Normal. Hard/Super nhân thêm 1,8 khi P <600 hoặc 1,15 từ 600; đây là đầu vào xác định min/maxBlock, không phải ràng buộc số xe. Easy/Normal cũng đổi trần cỡ xe khi P >600 trong các màn tham chiếu. Mảng đang mở, chia/gộp, thứ tự mở và chọn phương án cuối làm xe thật lệch `want`.

| Bậc | W×H | P | n | Xe TB | want cơ bản / theo mã | Kéo TB | Gem/xe TB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Easy | 16×16 | 256 | 10 | 13.4 | 8.8 / 8.8 | 32.6 | 19.7 |
| Easy | 20×25 | 500 | 10 | 18.0 | 12.3 / 12.3 | 40.5 | 28.5 |
| Easy | 25×25 | 625 | 10 | 18.6 | 13.8 / 13.8 | 40.3 | 34.2 |
| Easy | 30×30 | 900 | 10 | 23.8 | 16.5 / 16.5 | 46.1 | 38.3 |
| Easy | 32×32 | 1024 | 10 | 26.7 | 17.6 / 17.6 | 51.0 | 38.9 |
| Easy | 35×45 | 1575 | 10 | 36.1 | 21.9 / 21.9 | 59.8 | 44.0 |
| Easy | 45×45 | 2025 | 10 | 43.0 | 24.8 / 24.8 | 66.7 | 47.3 |
| Normal | 16×16 | 256 | 10 | 11.5 | 10.2 / 10.2 | 31.3 | 22.9 |
| Normal | 20×25 | 500 | 10 | 17.2 | 14.3 / 14.3 | 39.8 | 29.6 |
| Normal | 25×25 | 625 | 10 | 17.7 | 16.0 / 16.0 | 40.8 | 36.0 |
| Normal | 30×30 | 900 | 10 | 22.9 | 19.2 / 19.2 | 45.3 | 39.7 |
| Normal | 32×32 | 1024 | 10 | 25.3 | 20.5 / 20.5 | 48.1 | 40.8 |
| Normal | 35×45 | 1575 | 10 | 37.8 | 25.4 / 25.4 | 61.8 | 42.0 |
| Normal | 45×45 | 2025 | 10 | 46.7 | 28.8 / 28.8 | 71.4 | 43.5 |
| Hard | 16×16 | 256 | 10 | 11.0 | 15.5 / 27.8 | 32.2 | 24.0 |
| Hard | 20×25 | 500 | 10 | 15.0 | 21.6 / 38.9 | 38.9 | 34.2 |
| Hard | 25×25 | 625 | 10 | 17.3 | 24.1 / 27.8 | 39.6 | 36.6 |
| Hard | 30×30 | 900 | 10 | 23.3 | 29.0 / 33.3 | 46.1 | 39.1 |
| Hard | 32×32 | 1024 | 10 | 25.4 | 30.9 / 35.5 | 50.3 | 40.6 |
| Hard | 35×45 | 1575 | 10 | 37.8 | 38.3 / 44.1 | 63.3 | 41.9 |
| Hard | 45×45 | 2025 | 10 | 47.7 | 43.5 / 50.0 | 74.1 | 42.6 |
| Super | 16×16 | 256 | 10 | 11.8 | 17.9 / 32.3 | 34.0 | 22.4 |
| Super | 20×25 | 500 | 10 | 14.9 | 25.0 / 45.1 | 39.0 | 34.8 |
| Super | 25×25 | 625 | 10 | 17.1 | 28.0 / 32.2 | 41.2 | 37.2 |
| Super | 30×30 | 900 | 10 | 22.8 | 33.6 / 38.6 | 46.3 | 39.8 |
| Super | 32×32 | 1024 | 10 | 25.3 | 35.8 / 41.2 | 50.0 | 40.9 |
| Super | 35×45 | 1575 | 10 | 38.2 | 44.4 / 51.1 | 62.0 | 41.4 |
| Super | 45×45 | 2025 | 10 | 46.7 | 50.4 / 58.0 | 71.4 | 43.6 |

| Bậc | Số mũ xe ~ P | Số mũ kéo ~ P | Sai số tuyệt đối TB với want cơ bản | Sai số tuyệt đối TB với want theo mã |
| --- | --- | --- | --- | --- |
| Easy | 0.60 | 0.36 | 9.3 | 9.3 |
| Normal | 0.67 | 0.39 | 6.3 | 6.3 |
| Hard | 0.74 | 0.42 | 4.9 | 11.8 |
| Super | 0.72 | 0.39 | 9.0 | 17.6 |

Số mũ ước lượng từ log–log sau khi trừ trung bình theo nguồn trong mỗi bậc. Giá trị 0,5 là mốc của công thức căn bậc hai đơn giản. Sai số tính theo số xe, trung bình trên các bố cục.

### Cỡ xe, độ dài và độ khó theo dải P

`Giỏi / ẩu` là tỷ lệ thắng của hai bot trong đo lại, `Δ` là giỏi trừ ẩu tính bằng điểm phần trăm; `thua` là failRate của generator. Các tỷ lệ là trung bình theo bố cục, mỗi bố cục có trọng số như nhau. `Cất / đỉnh` là số thao tác cất chủ động và mức ô chờ dùng cao nhất trong lời giải mẫu, không nhất thiết cộng vào số xe thành số kéo. `Nghĩ` là tỷ lệ bước đã kiểm có nước đổ thay thế mà greedy/beam không cứu được, dùng như chỉ báo quyết định khó. `Phủ` là tỷ lệ số bước đã kiểm. Có 42/680 bố cục kiểm chưa hết bước vì hạn thời gian 6 giây. Tỷ lệ bot và think là chỉ báo mô phỏng, chưa được hiệu chuẩn bằng dữ liệu người chơi.

| Bậc | P | n | Xe | Kéo | Gem/xe | <10 | Chia hết 5 | Xe lẻ | Cất / đỉnh | Thua | Giỏi / ẩu | Δ đpt | Nghĩ | Phủ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Easy | 256–599 | 40 | 16.6 | 37.6 | 26.1 | 16% | 50% | 8.2 | 8.5 / 2.2 | 29% | 98% / 44% | +53.8 | 0.6% | 100% |
| Easy | 600–899 | 30 | 20.6 | 43.2 | 35.0 | 5% | 64% | 7.5 | 10.1 / 2.3 | 27% | 100% / 47% | +52.8 | 1.7% | 98% |
| Easy | 900–1.199 | 30 | 25.7 | 49.0 | 38.1 | 3% | 73% | 7.1 | 11.5 / 2.3 | 27% | 98% / 50% | +48.2 | 0.4% | 100% |
| Easy | 1.200–1.599 | 50 | 32.0 | 55.3 | 41.5 | 1% | 80% | 6.4 | 12.6 / 2.3 | 25% | 95% / 53% | +42.5 | 2.0% | 98% |
| Easy | 1.600–2.025 | 20 | 40.0 | 63.4 | 45.4 | 0% | 82% | 7.0 | 14.1 / 2.4 | 21% | 100% / 60% | +39.8 | 3.9% | 96% |
| Normal | 256–599 | 40 | 15.6 | 37.0 | 27.7 | 13% | 53% | 7.3 | 8.2 / 2.4 | 29% | 99% / 40% | +58.9 | 0.6% | 100% |
| Normal | 600–899 | 30 | 19.9 | 43.4 | 36.1 | 4% | 64% | 7.2 | 10.2 / 2.7 | 31% | 98% / 41% | +56.9 | 0.8% | 100% |
| Normal | 900–1.199 | 30 | 24.3 | 47.1 | 40.1 | 3% | 72% | 6.9 | 10.9 / 2.6 | 27% | 99% / 45% | +53.8 | 0.7% | 100% |
| Normal | 1.200–1.599 | 50 | 31.9 | 55.8 | 41.5 | 1% | 79% | 6.6 | 12.3 / 2.6 | 24% | 96% / 53% | +42.1 | 2.9% | 97% |
| Normal | 1.600–2.025 | 20 | 42.1 | 66.5 | 43.2 | 0% | 85% | 6.1 | 13.6 / 2.5 | 23% | 96% / 59% | +36.7 | 4.9% | 91% |
| Hard | 256–599 | 40 | 13.9 | 36.5 | 31.0 | 10% | 51% | 6.8 | 7.8 / 2.7 | 36% | 98% / 30% | +68.6 | 4.1% | 100% |
| Hard | 600–899 | 30 | 19.3 | 42.9 | 37.2 | 3% | 63% | 7.1 | 9.2 / 2.9 | 31% | 99% / 39% | +59.6 | 2.2% | 100% |
| Hard | 900–1.199 | 30 | 24.7 | 49.2 | 39.5 | 2% | 73% | 6.7 | 11.1 / 2.7 | 31% | 99% / 40% | +58.4 | 3.9% | 97% |
| Hard | 1.200–1.599 | 50 | 31.8 | 56.5 | 41.6 | 1% | 81% | 6.1 | 11.8 / 2.7 | 30% | 96% / 45% | +51.7 | 5.5% | 95% |
| Hard | 1.600–2.025 | 20 | 42.6 | 68.4 | 42.7 | 0% | 85% | 6.3 | 13.3 / 2.7 | 26% | 97% / 54% | +43.0 | 2.7% | 95% |
| Super | 256–599 | 40 | 14.2 | 37.2 | 30.8 | 13% | 49% | 7.2 | 8.0 / 2.9 | 36% | 97% / 29% | +68.5 | 4.3% | 100% |
| Super | 600–899 | 30 | 19.3 | 43.4 | 37.4 | 3% | 66% | 6.6 | 9.2 / 2.8 | 35% | 97% / 32% | +65.3 | 4.2% | 99% |
| Super | 900–1.199 | 30 | 24.5 | 48.9 | 39.9 | 2% | 73% | 6.7 | 11.0 / 2.7 | 33% | 96% / 44% | +52.1 | 4.5% | 98% |
| Super | 1.200–1.599 | 50 | 32.0 | 56.3 | 41.3 | 1% | 80% | 6.2 | 12.0 / 2.7 | 28% | 96% / 46% | +49.9 | 3.4% | 98% |
| Super | 1.600–2.025 | 20 | 42.3 | 67.2 | 43.0 | 0% | 85% | 6.2 | 13.4 / 2.5 | 25% | 97% / 55% | +42.3 | 4.8% | 93% |

Kéo TB từ dải dưới 600 ô sang dải từ 1.600 ô theo bậc là Easy 37.6→63.4, Normal 37.0→66.5, Hard 36.5→68.4, Super 37.2→67.2. Với Super, Δ bot đi từ +68.5 đến +42.3 điểm phần trăm, mật độ nghĩ đi từ 4.3% đến 4.8%.

### Ngưỡng quá ngắn, quá dài và cỡ xe ngoại lệ

Tử số đếm ván vượt ngưỡng, khoảng P là nhỏ nhất–lớn nhất **đã quan sát** trong các ván đó. Một P có thể nằm ở cả hai nhóm tùy tranh. Mốc có độ dài tối đa là **96 lần kéo**, nguồn 65 ở 45×45 Hard. Gem TB cao nhất là **51.9**, nguồn 427 ở 45×45 Easy.

| Bậc | Gem TB <25 | Gem TB >55 | Kéo <15 | Kéo >60 |
| --- | --- | --- | --- | --- |
| Easy | 15/170 · P 256–576 | 0 | 0 | 44/170 · P 500–2025 |
| Normal | 10/170 · P 256–576 | 0 | 0 | 39/170 · P 576–2025 |
| Hard | 6/170 · P 256–256 | 0 | 0 | 46/170 · P 500–2025 |
| Super | 9/170 · P 256–400 | 0 | 0 | 43/170 · P 500–2025 |

### Độ khó theo số màu và số mảng

Mật độ nghĩ và chênh lệch bot đo hai khía cạnh khác nhau. Bot ẩu có thể giữ quá nhiều xe dư dù beam vẫn tìm được đường tiếp. Bảng k dùng số màu **còn xuất hiện** sau resize, vì vậy k và mảng có thể cùng đổi theo cỡ.

| Bậc | k sau resize | n | Mảng TB | Nghĩ TB | Δ bot đpt |
| --- | --- | --- | --- | --- | --- |
| Easy | 3–5 | 34 | 33.3 | 0.0% | +50.5 |
| Easy | 6–8 | 102 | 38.6 | 2.2% | +54.5 |
| Easy | 9–10 | 34 | 24.2 | 1.4% | +24.5 |
| Normal | 3–5 | 34 | 33.3 | 0.6% | +56.0 |
| Normal | 6–8 | 102 | 38.6 | 2.4% | +55.2 |
| Normal | 9–10 | 34 | 24.2 | 1.4% | +28.9 |
| Hard | 3–5 | 34 | 33.3 | 1.5% | +58.9 |
| Hard | 6–8 | 102 | 38.6 | 5.4% | +60.6 |
| Hard | 9–10 | 34 | 24.2 | 2.0% | +45.4 |
| Super | 3–5 | 34 | 33.3 | 1.7% | +60.3 |
| Super | 6–8 | 102 | 38.6 | 5.8% | +59.9 |
| Super | 9–10 | 34 | 24.2 | 1.5% | +42.5 |

| Hai chỉ số, đã trừ trung bình từng cặp cỡ/bậc | Pearson r | Hệ số dốc |
| --- | --- | --- |
| Màu lệch mod 5 → số xe lẻ | +0.78 | +1.05 |
| Số màu k → tỷ lệ bot giỏi − ẩu | -0.22 | -4.38 điểm % |
| Số mảng → số lần kéo | +0.98 | +0.91 |
| Số mảng → tỷ lệ bot giỏi − ẩu | +0.87 | +1.85 điểm % |
| Số mảng → mật độ nghĩ | +0.37 | +0.18 điểm % |

Hệ số dốc cho biết mức chênh TB ứng với thêm 1 màu hoặc 1 mảng trong cùng cỡ và bậc, với mẫu tranh hiện tại. Mối liên hệ đồng biến không chứng minh tác động độc lập của màu hay mảng.

### Khung vuông so với dọc gần cùng P

Chênh lệch dọc trừ vuông trên cùng nguồn và bậc. Vì hai khung không bằng P hoàn toàn và dùng phép kéo giãn, bảng chỉ cho thấy mức thay đổi có thể gặp khi chọn khung, kèm lợi ích kích thước ô trên vùng giả định 340×440 dp.

| Bậc | Vuông → dọc | P | Cặp | Δ xe | Δ kéo | Δ gem | Δ dp | Δ mảng |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Easy | 35×35 → 30×40 | 1225 → 1200 | 10 | -1.3 | +0.0 | +0.6 | +1.3 | +0.7 |
| Normal | 35×35 → 30×40 | 1225 → 1200 | 10 | +0.2 | +0.8 | -1.0 | +1.3 | +0.7 |
| Hard | 35×35 → 30×40 | 1225 → 1200 | 10 | -0.9 | -2.0 | +0.3 | +1.3 | +0.7 |
| Super | 35×35 → 30×40 | 1225 → 1200 | 10 | -1.0 | +0.3 | +0.5 | +1.3 | +0.7 |
| Easy | 36×36 → 32×40 | 1296 → 1280 | 10 | -1.2 | -2.3 | +1.2 | +1.2 | +0.0 |
| Normal | 36×36 → 32×40 | 1296 → 1280 | 10 | -0.5 | -0.6 | +0.1 | +1.2 | +0.0 |
| Hard | 36×36 → 32×40 | 1296 → 1280 | 10 | -0.7 | -0.6 | +0.4 | +1.2 | +0.0 |
| Super | 36×36 → 32×40 | 1296 → 1280 | 10 | +0.5 | +0.2 | -1.3 | +1.2 | +0.0 |
| Easy | 40×40 → 35×45 | 1600 → 1575 | 10 | -1.0 | -0.2 | +0.7 | +1.2 | +0.0 |
| Normal | 40×40 → 35×45 | 1600 → 1575 | 10 | +0.3 | +0.1 | -0.8 | +1.2 | +0.0 |
| Hard | 40×40 → 35×45 | 1600 → 1575 | 10 | +0.3 | +0.6 | -0.9 | +1.2 | +0.0 |
| Super | 40×40 → 35×45 | 1600 → 1575 | 10 | +0.3 | -0.9 | -1.0 | +1.2 | +0.0 |

### Số dư màu và số xe lẻ

So sánh ở cấp bố cục. Vì P mod 5 do W×H quyết định, các nhóm P mod 5 còn khác nhau về P và cách nội suy. Hệ số trong bảng tương quan phía trên dùng khác biệt của số màu lệch trong **cùng cỡ và bậc**.

| Bậc | P mod 5 | n | Cận dưới xe lẻ TB | Xe lẻ TB | Xe chia hết 5 TB |
| --- | --- | --- | --- | --- | --- |
| Easy | 0 | 120 | 5.7 | 7.1 | 71.3% |
| Easy | 1–4 | 50 | 5.6 | 7.4 | 64.3% |
| Normal | 0 | 120 | 5.7 | 6.8 | 71.9% |
| Normal | 1–4 | 50 | 5.6 | 7.0 | 64.9% |
| Hard | 0 | 120 | 5.7 | 6.7 | 71.7% |
| Hard | 1–4 | 50 | 5.6 | 6.4 | 65.1% |
| Super | 0 | 120 | 5.7 | 6.5 | 72.2% |
| Super | 1–4 | 50 | 5.6 | 6.8 | 63.5% |

## Đề xuất cỡ tranh theo bậc

Ưu tiên các khung dưới đây vì P chia hết 5 và có thể đưa tổng mỗi màu về bội 5 bằng bước B. Số liệu kỳ vọng là **trung bình các ca đo đúng bộ lọc trong hàng**, dùng làm điểm xuất phát cho thiết kế. Cỡ Tut lấy từ các màn thật dùng khung vuông và chia hết 5. Bộ lọc được chọn sau khi xem số liệu; tỷ lệ đạt ngưỡng cần được kiểm chứng trên bộ tranh khác. Dẫn chứng từng ca nằm trong [sweep.csv](out/sweep.polish.csv), lọc theo `tier`, `size`, `k`, `components`. Các cỡ dp ở cùng thứ tự với W×H.

| Bậc | P khuyến nghị | W×H đã thử | k và số mảng 8 hướng | Xe / kéo / gem TB | Giây @2,2 | dp/ô | Bằng chứng |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Easy | 720–900 | 24×30, 30×30 | 5–8, ≤35 mảng | 19.9 / 32.9 / 41.5 | 72 | 14.2, 11.3 | 7 ca trong CSV · kéo 26–42 · 0/7 trên 60 · Δ bot +22.9 đpt |
| Normal | 625–900 | 25×25, 24×30, 30×30 | 5–10, ≤45 mảng | 20.3 / 37.2 / 37.7 | 82 | 13.6, 14.2, 11.3 | 21 ca trong CSV · kéo 27–54 · 0/21 trên 60 · Δ bot +44.6 đpt |
| Hard | 625–980 | 25×25, 24×30, 30×30, 28×35 | 5–8, 25–55 mảng | 21.0 / 48.0 / 38.1 | 106 | 13.6, 14.2, 11.3, 12.1 | 19 ca trong CSV · kéo 33–69 · 3/19 trên 60 · Δ bot +68.6 đpt |
| Super | 720–1200 | 24×30, 30×30, 28×35, 30×40 | 5–8, 35–55 mảng | 24.0 / 57.1 / 38.8 | 126 | 14.2, 11.3, 12.1, 11.0 | 10 ca trong CSV · kéo 42–73 · 3/10 trên 60 · Δ bot +81.0 đpt |

Số mảng giúp sàng lọc tranh trước khi sinh. Gộp cả bốn bậc, nhóm ≤35 mảng có 408 ca với 38.7 lượt kéo TB; nhóm ≥45 mảng có 244 ca với 67.1 lượt kéo TB. Khác biệt cùng cỡ/bậc được lượng hóa ở phần C. Các dải k có chủ đích chồng nhau vì cùng một số màu có thể tạo rất ít hoặc rất nhiều mảng. Với Hard/Super, kiểm chênh lệch bot, mật độ nghĩ và lời giải của từng bố cục trước khi chốt bậc.

Cỡ chia hết 5 chỉ hỗ trợ chọn tổng màu. Trong 480 bố cục có P chia hết 5, trung bình chỉ **71.8%** xe có đuôi 0/5. Trên toàn bộ sweep, 341/680 bố cục đạt đúng cận dưới số xe lẻ. Muốn giữ đuôi 0/5 trên từng xe, cần thêm điều kiện khi chia xe theo màu và đo lại tính giải được.

### Nhạy theo số giây mỗi lần kéo

**Giả định thời gian** bằng lượt kéo lời giải mẫu nhân với số giây mỗi lượt. Bảng chưa tính đọc hình, dừng suy nghĩ, sai đường hay hiệu ứng. **Giả định vùng bảng** là 340×440 dp, với dp/ô = min(340/W, 440/H). Kích thước kéo xe và diện tích chạm trên thiết bị chưa được đo.

| Bậc | Kéo TB | 1,5 s/kéo | 2,2 s/kéo | 3 s/kéo |
| --- | --- | --- | --- | --- |
| Easy | 32.9 | 49 | 72 | 99 |
| Normal | 37.2 | 56 | 82 | 112 |
| Hard | 48.0 | 72 | 106 | 144 |
| Super | 57.1 | 86 | 126 | 171 |

### Sáu màn tutorial đo bổ sung

Dùng quy tắc gốc riêng của tutorial và giữ cơ chế giới thiệu. Màn 7 có kéo cặp xe nối nên số lượt kéo thấp hơn số xe. Màn 2 cho thấy cất xe làm kéo nhiều hơn số xe. Tutorial về sau có thể dùng tranh lớn hơn để dạy cơ chế, ngoài phạm vi sáu ca bổ sung này.

| Màn | W×H | P | k | Xe | Kéo | Gem/xe | Bot ẩu thắng |
| --- | --- | --- | --- | --- | --- | --- | --- |

## Giới hạn áp dụng

- Dữ liệu C là phép đo generator trên 10 tranh nguồn chọn theo dải k và độ phân mảnh. Mỗi nhóm cỡ–bậc có 10 ảnh và mỗi ảnh chỉ có một seed, nên một vài tranh nhiều mảng có thể ảnh hưởng mạnh đến trung bình.
- Các reference cùng bốn cột và tắt sáu cơ chế. Định nghĩa bậc, luật xếp và `spamSafe` đi theo từng màn tham chiếu. Điều kiện màn thật có thể khác.
- Tổng gem theo từng màu, W/H và cận dưới số xe lẻ được đối chiếu tự động trên mỗi bố cục. Thắng/thua và số kéo theo bot/lời giải mẫu không thay thế playtest người thật. Cần đo lại thời gian thao tác và khả năng chạm trên thiết bị trước khi ấn định ngưỡng UX.
