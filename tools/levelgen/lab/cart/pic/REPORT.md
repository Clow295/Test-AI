# Cỡ tranh, cỡ xe và độ khó trong Crystal Fill

- Cỡ tranh làm tăng số lần kéo, nhưng cùng một P cho khoảng kéo rộng tùy số mảng của hình. Bộ quét có 680 bố cục từ 10 nguồn và 6 ca tutorial đo riêng.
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

Đo được **680/680** bố cục hợp lệ, 0 ca lỗi/không giải được và 0 tổ hợp chưa có kết quả. Tutorial được đo riêng với 6 màn gốc. Có [JSON đầy đủ](out/sweep.json), [CSV phẳng](out/sweep.csv) và [biểu đồ số lần kéo](out/chart.html).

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
| Easy | 16×16 | 256 | 10 | 20.8 | 8.8 / 8.8 | 29.2 | 12.9 |
| Easy | 20×25 | 500 | 10 | 30.0 | 12.3 / 12.3 | 38.1 | 17.1 |
| Easy | 25×25 | 625 | 10 | 31.2 | 13.8 / 13.8 | 37.5 | 21.1 |
| Easy | 30×30 | 900 | 10 | 34.8 | 16.5 / 16.5 | 40.0 | 27.2 |
| Easy | 32×32 | 1024 | 10 | 38.2 | 17.6 / 17.6 | 43.2 | 28.6 |
| Easy | 35×45 | 1575 | 10 | 46.9 | 21.9 / 21.9 | 50.7 | 34.9 |
| Easy | 45×45 | 2025 | 10 | 54.3 | 24.8 / 24.8 | 57.3 | 38.6 |
| Normal | 16×16 | 256 | 10 | 18.8 | 10.2 / 10.2 | 31.2 | 13.9 |
| Normal | 20×25 | 500 | 10 | 26.2 | 14.3 / 14.3 | 39.9 | 19.2 |
| Normal | 25×25 | 625 | 10 | 24.9 | 16.0 / 16.0 | 36.2 | 25.4 |
| Normal | 30×30 | 900 | 10 | 29.9 | 19.2 / 19.2 | 40.3 | 31.0 |
| Normal | 32×32 | 1024 | 10 | 32.1 | 20.5 / 20.5 | 45.4 | 32.8 |
| Normal | 35×45 | 1575 | 10 | 43.9 | 25.4 / 25.4 | 56.2 | 36.6 |
| Normal | 45×45 | 2025 | 10 | 53.6 | 28.8 / 28.8 | 65.1 | 38.4 |
| Hard | 16×16 | 256 | 10 | 17.2 | 15.5 / 27.8 | 29.7 | 15.5 |
| Hard | 20×25 | 500 | 10 | 20.0 | 21.6 / 38.9 | 38.7 | 25.6 |
| Hard | 25×25 | 625 | 10 | 20.1 | 24.1 / 27.8 | 34.1 | 31.9 |
| Hard | 30×30 | 900 | 10 | 24.8 | 29.0 / 33.3 | 38.5 | 37.1 |
| Hard | 32×32 | 1024 | 10 | 25.1 | 30.9 / 35.5 | 41.4 | 41.2 |
| Hard | 35×45 | 1575 | 10 | 32.6 | 38.3 / 44.1 | 47.5 | 48.7 |
| Hard | 45×45 | 2025 | 10 | 40.2 | 43.5 / 50.0 | 54.6 | 50.8 |
| Super | 16×16 | 256 | 10 | 16.5 | 17.9 / 32.3 | 29.4 | 15.8 |
| Super | 20×25 | 500 | 10 | 19.1 | 25.0 / 45.1 | 37.1 | 26.6 |
| Super | 25×25 | 625 | 10 | 20.9 | 28.0 / 32.2 | 34.3 | 31.1 |
| Super | 30×30 | 900 | 10 | 25.6 | 33.6 / 38.6 | 38.3 | 35.6 |
| Super | 32×32 | 1024 | 10 | 26.6 | 35.8 / 41.2 | 42.2 | 39.2 |
| Super | 35×45 | 1575 | 10 | 35.5 | 44.4 / 51.1 | 47.5 | 45.2 |
| Super | 45×45 | 2025 | 10 | 41.1 | 50.4 / 58.0 | 54.6 | 50.1 |

| Bậc | Số mũ xe ~ P | Số mũ kéo ~ P | Sai số tuyệt đối TB với want cơ bản | Sai số tuyệt đối TB với want theo mã |
| --- | --- | --- | --- | --- |
| Easy | 0.42 | 0.29 | 20.3 | 20.3 |
| Normal | 0.46 | 0.34 | 13.1 | 13.1 |
| Hard | 0.42 | 0.27 | 4.4 | 11.1 |
| Super | 0.44 | 0.27 | 8.4 | 16.9 |

Số mũ ước lượng từ log–log sau khi trừ trung bình theo nguồn trong mỗi bậc. Giá trị 0,5 là mốc của công thức căn bậc hai đơn giản. Sai số tính theo số xe, trung bình trên các bố cục.

### Cỡ xe, độ dài và độ khó theo dải P

`Giỏi / ẩu` là tỷ lệ thắng của hai bot trong đo lại, `Δ` là giỏi trừ ẩu tính bằng điểm phần trăm; `thua` là failRate của generator. Các tỷ lệ là trung bình theo bố cục, mỗi bố cục có trọng số như nhau. `Cất / đỉnh` là số thao tác cất chủ động và mức ô chờ dùng cao nhất trong lời giải mẫu, không nhất thiết cộng vào số xe thành số kéo. `Nghĩ` là tỷ lệ bước đã kiểm có nước đổ thay thế mà greedy/beam không cứu được, dùng như chỉ báo quyết định khó. `Phủ` là tỷ lệ số bước đã kiểm. Có 7/680 bố cục kiểm chưa hết bước vì hạn thời gian 6 giây. Tỷ lệ bot và think là chỉ báo mô phỏng, chưa được hiệu chuẩn bằng dữ liệu người chơi.

| Bậc | P | n | Xe | Kéo | Gem/xe | <10 | Chia hết 5 | Xe lẻ | Cất / đỉnh | Thua | Giỏi / ẩu | Δ đpt | Nghĩ | Phủ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Easy | 256–599 | 40 | 27.9 | 35.9 | 15.9 | 43% | 25% | 20.9 | 4.3 / 0.8 | 13% | 100% / 74% | +25.8 | 0.0% | 100% |
| Easy | 600–899 | 30 | 32.2 | 38.5 | 23.2 | 36% | 22% | 24.9 | 3.4 / 0.7 | 12% | 100% / 75% | +25.0 | 0.5% | 100% |
| Easy | 900–1.199 | 30 | 36.7 | 42.2 | 27.8 | 27% | 24% | 27.5 | 3.5 / 0.6 | 12% | 100% / 76% | +24.3 | 0.3% | 100% |
| Easy | 1.200–1.599 | 50 | 42.7 | 47.3 | 32.1 | 20% | 28% | 30.7 | 2.7 / 0.4 | 12% | 100% / 77% | +22.8 | 0.2% | 100% |
| Easy | 1.600–2.025 | 20 | 50.7 | 54.1 | 37.0 | 15% | 28% | 36.8 | 2.4 / 0.4 | 12% | 100% / 78% | +22.5 | 0.2% | 100% |
| Normal | 256–599 | 40 | 24.3 | 37.0 | 17.7 | 35% | 23% | 18.8 | 7.5 / 1.6 | 16% | 100% / 64% | +35.9 | 0.0% | 100% |
| Normal | 600–899 | 30 | 26.0 | 38.6 | 27.6 | 24% | 21% | 20.7 | 7.0 / 1.5 | 17% | 100% / 64% | +35.4 | 0.0% | 100% |
| Normal | 900–1.199 | 30 | 31.1 | 43.4 | 31.9 | 18% | 24% | 23.4 | 7.8 / 1.5 | 17% | 100% / 69% | +30.4 | 0.0% | 100% |
| Normal | 1.200–1.599 | 50 | 38.1 | 50.7 | 35.1 | 13% | 23% | 29.3 | 7.7 / 1.5 | 17% | 98% / 67% | +31.1 | 1.1% | 100% |
| Normal | 1.600–2.025 | 20 | 48.6 | 60.9 | 37.8 | 10% | 20% | 38.9 | 8.6 / 1.6 | 17% | 99% / 68% | +31.3 | 1.8% | 99% |
| Hard | 256–599 | 40 | 19.5 | 34.7 | 22.4 | 28% | 21% | 15.4 | 6.3 / 2.5 | 31% | 94% / 46% | +47.7 | 0.8% | 100% |
| Hard | 600–899 | 30 | 21.8 | 37.1 | 33.1 | 16% | 20% | 17.4 | 6.4 / 2.4 | 28% | 94% / 51% | +43.0 | 2.5% | 100% |
| Hard | 900–1.199 | 30 | 25.0 | 40.2 | 39.2 | 12% | 22% | 19.7 | 6.8 / 2.5 | 25% | 96% / 54% | +41.4 | 1.9% | 100% |
| Hard | 1.200–1.599 | 50 | 29.8 | 45.0 | 44.4 | 8% | 21% | 23.6 | 7.2 / 2.5 | 26% | 94% / 52% | +41.5 | 1.3% | 100% |
| Hard | 1.600–2.025 | 20 | 37.5 | 51.8 | 48.7 | 4% | 20% | 30.0 | 7.7 / 2.4 | 22% | 98% / 62% | +36.5 | 1.9% | 98% |
| Super | 256–599 | 40 | 18.8 | 34.5 | 23.0 | 28% | 20% | 15.0 | 6.1 / 2.3 | 30% | 98% / 44% | +53.4 | 0.6% | 100% |
| Super | 600–899 | 30 | 22.3 | 36.9 | 32.6 | 19% | 20% | 17.7 | 5.9 / 2.3 | 27% | 97% / 52% | +44.7 | 1.6% | 100% |
| Super | 900–1.199 | 30 | 25.7 | 40.8 | 38.1 | 12% | 19% | 20.9 | 7.0 / 2.7 | 31% | 91% / 49% | +42.3 | 3.1% | 99% |
| Super | 1.200–1.599 | 50 | 30.3 | 44.7 | 44.1 | 8% | 20% | 24.2 | 6.8 / 2.4 | 26% | 96% / 53% | +42.9 | 1.1% | 100% |
| Super | 1.600–2.025 | 20 | 37.0 | 51.9 | 49.6 | 6% | 22% | 28.8 | 7.8 / 2.4 | 26% | 95% / 58% | +36.8 | 3.0% | 98% |

Kéo TB từ dải dưới 600 ô sang dải từ 1.600 ô theo bậc là Easy 35.9→54.1, Normal 37.0→60.9, Hard 34.7→51.8, Super 34.5→51.9. Với Super, Δ bot đi từ +53.4 đến +36.8 điểm phần trăm, mật độ nghĩ đi từ 0.6% đến 3.0%.

### Ngưỡng quá ngắn, quá dài và cỡ xe ngoại lệ

Tử số đếm ván vượt ngưỡng, khoảng P là nhỏ nhất–lớn nhất **đã quan sát** trong các ván đó. Một P có thể nằm ở cả hai nhóm tùy tranh. Mốc có độ dài tối đa là **94 lần kéo**, nguồn 895 ở 45×45 Normal. Gem TB cao nhất là **59.3**, nguồn 895 ở 40×40 Super.

| Bậc | Gem TB <25 | Gem TB >55 | Kéo <15 | Kéo >60 |
| --- | --- | --- | --- | --- |
| Easy | 77/170 · P 256–1600 | 0 | 0 | 28/170 · P 576–2025 |
| Normal | 50/170 · P 256–1296 | 0 | 0 | 32/170 · P 576–2025 |
| Hard | 24/170 · P 256–576 | 3/170 · P 1575–2025 | 0 | 24/170 · P 500–2025 |
| Super | 26/170 · P 256–784 | 5/170 · P 1280–2025 | 0 | 27/170 · P 500–2025 |

### Độ khó theo số màu và số mảng

Mật độ nghĩ và chênh lệch bot đo hai khía cạnh khác nhau. Bot ẩu có thể giữ quá nhiều xe dư dù beam vẫn tìm được đường tiếp. Bảng k dùng số màu **còn xuất hiện** sau resize, vì vậy k và mảng có thể cùng đổi theo cỡ.

| Bậc | k sau resize | n | Mảng TB | Nghĩ TB | Δ bot đpt |
| --- | --- | --- | --- | --- | --- |
| Easy | 3–5 | 34 | 33.3 | 0.0% | +20.7 |
| Easy | 6–8 | 102 | 38.6 | 0.3% | +32.5 |
| Easy | 9–10 | 34 | 24.2 | 0.2% | +2.4 |
| Normal | 3–5 | 34 | 33.3 | 0.5% | +28.8 |
| Normal | 6–8 | 102 | 38.6 | 0.7% | +41.9 |
| Normal | 9–10 | 34 | 24.2 | 0.1% | +10.1 |
| Hard | 3–5 | 34 | 33.3 | 0.5% | +48.2 |
| Hard | 6–8 | 102 | 38.6 | 2.3% | +51.9 |
| Hard | 9–10 | 34 | 24.2 | 0.4% | +9.1 |
| Super | 3–5 | 34 | 33.3 | 1.5% | +50.2 |
| Super | 6–8 | 102 | 38.6 | 2.1% | +53.0 |
| Super | 9–10 | 34 | 24.2 | 0.5% | +15.1 |

| Hai chỉ số, đã trừ trung bình từng cặp cỡ/bậc | Pearson r | Hệ số dốc |
| --- | --- | --- |
| Màu lệch mod 5 → số xe lẻ | +0.12 | +0.36 |
| Số màu k → tỷ lệ bot giỏi − ẩu | -0.22 | -4.97 điểm % |
| Số mảng → số lần kéo | +0.97 | +0.90 |
| Số mảng → tỷ lệ bot giỏi − ẩu | +0.93 | +2.17 điểm % |
| Số mảng → mật độ nghĩ | +0.23 | +0.06 điểm % |

Hệ số dốc cho biết mức chênh TB ứng với thêm 1 màu hoặc 1 mảng trong cùng cỡ và bậc, với mẫu tranh hiện tại. Mối liên hệ đồng biến không chứng minh tác động độc lập của màu hay mảng.

### Khung vuông so với dọc gần cùng P

Chênh lệch dọc trừ vuông trên cùng nguồn và bậc. Vì hai khung không bằng P hoàn toàn và dùng phép kéo giãn, bảng chỉ cho thấy mức thay đổi có thể gặp khi chọn khung, kèm lợi ích kích thước ô trên vùng giả định 340×440 dp.

| Bậc | Vuông → dọc | P | Cặp | Δ xe | Δ kéo | Δ gem | Δ dp | Δ mảng |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Easy | 35×35 → 30×40 | 1225 → 1200 | 10 | +0.1 | +0.2 | -0.4 | +1.3 | +0.7 |
| Normal | 35×35 → 30×40 | 1225 → 1200 | 10 | -0.3 | -0.8 | -0.4 | +1.3 | +0.7 |
| Hard | 35×35 → 30×40 | 1225 → 1200 | 10 | -0.5 | -0.8 | +0.2 | +1.3 | +0.7 |
| Super | 35×35 → 30×40 | 1225 → 1200 | 10 | +0.2 | +1.7 | -1.3 | +1.3 | +0.7 |
| Easy | 36×36 → 32×40 | 1296 → 1280 | 10 | +0.2 | -0.1 | -0.2 | +1.2 | +0.0 |
| Normal | 36×36 → 32×40 | 1296 → 1280 | 10 | -1.0 | +0.7 | -0.0 | +1.2 | +0.0 |
| Hard | 36×36 → 32×40 | 1296 → 1280 | 10 | +0.2 | -1.1 | -0.7 | +1.2 | +0.0 |
| Super | 36×36 → 32×40 | 1296 → 1280 | 10 | -1.3 | -3.4 | +1.1 | +1.2 | +0.0 |
| Easy | 40×40 → 35×45 | 1600 → 1575 | 10 | -0.2 | -0.3 | -0.4 | +1.2 | +0.0 |
| Normal | 40×40 → 35×45 | 1600 → 1575 | 10 | +0.2 | -0.5 | -0.7 | +1.2 | +0.0 |
| Hard | 40×40 → 35×45 | 1600 → 1575 | 10 | -2.1 | -1.4 | +2.1 | +1.2 | +0.0 |
| Super | 40×40 → 35×45 | 1600 → 1575 | 10 | +2.7 | -1.6 | -3.9 | +1.2 | +0.0 |

### Số dư màu và số xe lẻ

So sánh ở cấp bố cục. Vì P mod 5 do W×H quyết định, các nhóm P mod 5 còn khác nhau về P và cách nội suy. Hệ số trong bảng tương quan phía trên dùng khác biệt của số màu lệch trong **cùng cỡ và bậc**.

| Bậc | P mod 5 | n | Cận dưới xe lẻ TB | Xe lẻ TB | Xe chia hết 5 TB |
| --- | --- | --- | --- | --- | --- |
| Easy | 0 | 120 | 5.7 | 28.5 | 25.7% |
| Easy | 1–4 | 50 | 5.6 | 25.1 | 24.8% |
| Normal | 0 | 120 | 5.7 | 26.8 | 21.8% |
| Normal | 1–4 | 50 | 5.6 | 21.9 | 23.2% |
| Hard | 0 | 120 | 5.7 | 21.5 | 20.6% |
| Hard | 1–4 | 50 | 5.6 | 18.6 | 21.2% |
| Super | 0 | 120 | 5.7 | 21.7 | 19.7% |
| Super | 1–4 | 50 | 5.6 | 18.7 | 21.1% |

## Đề xuất cỡ tranh theo bậc

Ưu tiên các khung dưới đây vì P chia hết 5 và có thể đưa tổng mỗi màu về bội 5 bằng bước B. Số liệu kỳ vọng là **trung bình các ca đo đúng bộ lọc trong hàng**, dùng làm điểm xuất phát cho thiết kế. Cỡ Tut lấy từ các màn thật dùng khung vuông và chia hết 5. Bộ lọc được chọn sau khi xem số liệu; tỷ lệ đạt ngưỡng cần được kiểm chứng trên bộ tranh khác. Dẫn chứng từng ca nằm trong [sweep.csv](out/sweep.csv), lọc theo `tier`, `size`, `k`, `components`. Các cỡ dp ở cùng thứ tự với W×H.

| Bậc | P khuyến nghị | W×H đã thử | k và số mảng 8 hướng | Xe / kéo / gem TB | Giây @2,2 | dp/ô | Bằng chứng |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tut | 100–400 | 10×10, 15×15, 20×20 | 3–6 | 5.8 / 5.2 / 46.6 | 12 | 34.0, 22.7, 17.0 | 4 ca trong CSV · kéo 4–7 · 0/4 trên 60 · Δ bot +0.0 đpt |
| Easy | 720–900 | 24×30, 30×30 | 5–8, ≤35 mảng | 26.9 / 28.0 / 30.7 | 62 | 14.2, 11.3 | 7 ca trong CSV · kéo 24–33 · 0/7 trên 60 · Δ bot +4.8 đpt |
| Normal | 625–900 | 25×25, 24×30, 30×30 | 5–10, ≤45 mảng | 26.0 / 31.4 / 29.6 | 69 | 13.6, 14.2, 11.3 | 21 ca trong CSV · kéo 22–47 · 0/21 trên 60 · Δ bot +11.7 đpt |
| Hard | 625–980 | 25×25, 24×30, 30×30, 28×35 | 5–8, 25–55 mảng | 23.3 / 40.7 / 34.5 | 90 | 13.6, 14.2, 11.3, 12.1 | 19 ca trong CSV · kéo 28–57 · 0/19 trên 60 · Δ bot +64.9 đpt |
| Super | 720–1200 | 24×30, 30×30, 28×35, 30×40 | 5–8, 35–55 mảng | 26.6 / 48.0 / 34.9 | 106 | 14.2, 11.3, 12.1, 11.0 | 10 ca trong CSV · kéo 38–57 · 0/10 trên 60 · Δ bot +79.3 đpt |

Số mảng giúp sàng lọc tranh trước khi sinh. Gộp cả bốn bậc, nhóm ≤35 mảng có 408 ca với 32.3 lượt kéo TB; nhóm ≥45 mảng có 244 ca với 59.9 lượt kéo TB. Khác biệt cùng cỡ/bậc được lượng hóa ở phần C. Các dải k có chủ đích chồng nhau vì cùng một số màu có thể tạo rất ít hoặc rất nhiều mảng. Với Hard/Super, kiểm chênh lệch bot, mật độ nghĩ và lời giải của từng bố cục trước khi chốt bậc.

Cỡ chia hết 5 chỉ hỗ trợ chọn tổng màu. Trong 480 bố cục có P chia hết 5, trung bình chỉ **22.0%** xe có đuôi 0/5. Trên toàn bộ sweep, 0/680 bố cục đạt đúng cận dưới số xe lẻ. Muốn giữ đuôi 0/5 trên từng xe, cần thêm điều kiện khi chia xe theo màu và đo lại tính giải được.

### Nhạy theo số giây mỗi lần kéo

**Giả định thời gian** bằng lượt kéo lời giải mẫu nhân với số giây mỗi lượt. Bảng chưa tính đọc hình, dừng suy nghĩ, sai đường hay hiệu ứng. **Giả định vùng bảng** là 340×440 dp, với dp/ô = min(340/W, 440/H). Kích thước kéo xe và diện tích chạm trên thiết bị chưa được đo.

| Bậc | Kéo TB | 1,5 s/kéo | 2,2 s/kéo | 3 s/kéo |
| --- | --- | --- | --- | --- |
| Tut | 5.2 | 8 | 12 | 16 |
| Easy | 28.0 | 42 | 62 | 84 |
| Normal | 31.4 | 47 | 69 | 94 |
| Hard | 40.7 | 61 | 90 | 122 |
| Super | 48.0 | 72 | 106 | 144 |

### Sáu màn tutorial đo bổ sung

Dùng quy tắc gốc riêng của tutorial và giữ cơ chế giới thiệu. Màn 7 có kéo cặp xe nối nên số lượt kéo thấp hơn số xe. Màn 2 cho thấy cất xe làm kéo nhiều hơn số xe. Tutorial về sau có thể dùng tranh lớn hơn để dạy cơ chế, ngoài phạm vi sáu ca bổ sung này.

| Màn | W×H | P | k | Xe | Kéo | Gem/xe | Bot ẩu thắng |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 10×10 | 100 | 3 | 4 | 4 | 25.0 | 100.0% |
| 2 | 18×18 | 324 | 5 | 5 | 7 | 64.8 | 100.0% |
| 3 | 20×15 | 300 | 4 | 4 | 6 | 75.0 | 100.0% |
| 4 | 20×20 | 400 | 6 | 7 | 7 | 57.1 | 100.0% |
| 5 | 15×15 | 225 | 6 | 6 | 6 | 37.5 | 100.0% |
| 7 | 20×20 | 400 | 3 | 6 | 4 | 66.7 | 100.0% |

## Giới hạn áp dụng

- Dữ liệu C là phép đo generator trên 10 tranh nguồn chọn theo dải k và độ phân mảnh. Mỗi nhóm cỡ–bậc có 10 ảnh và mỗi ảnh chỉ có một seed, nên một vài tranh nhiều mảng có thể ảnh hưởng mạnh đến trung bình.
- Các reference cùng bốn cột và tắt sáu cơ chế. Định nghĩa bậc, luật xếp và `spamSafe` đi theo từng màn tham chiếu. Điều kiện màn thật có thể khác.
- Tổng gem theo từng màu, W/H và cận dưới số xe lẻ được đối chiếu tự động trên mỗi bố cục. Thắng/thua và số kéo theo bot/lời giải mẫu không thay thế playtest người thật. Cần đo lại thời gian thao tác và khả năng chạm trên thiết bị trước khi ấn định ngưỡng UX.
