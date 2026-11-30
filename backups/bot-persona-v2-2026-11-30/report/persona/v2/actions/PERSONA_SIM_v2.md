# Persona simulation v2

Schema 2; 60 seeded runs/persona; L1–100; 5 open slots. Seed 1. Fingerprint SHA256: `6308e69f9e5d5a00f46efa8a97469df45f57ce8e7bc968e26554af4e7293d497`.
Timing attempt dùng số thao tác bot thành công (actions), loại nước sweep tự động: actions × 2.4 × P.t + 6 [GT]. moveTol dùng actions; thời gian animation/autosort chưa mô hình riêng. Cột nước bên dưới vẫn là Rules.moves, gồm sweep.

Luật action dùng plainEnd + afterAction chung với playtest (compact/sweep). Tutorial forced actions/holdsAuto không mô hình; action logic được kiểm, không khẳng định tương đương toàn bộ trải nghiệm UI.

Timing bảng thắng [GT]: thao tác cố định sau 3s; Horus kiểm inter ở CONFIG.ads.interAfterFx=2s. ×2 trước lần kiểm chặn inter; ×2 sau lần kiểm không xoá inter. Giả định ads luôn sẵn sàng và hoàn tất, không mô hình tải/lỗi SDK. CLAIM sớm kiểm ở winLeave sau thời gian coin-flight cố định 0.6s [GT]; tie đúng 2s ưu tiên lần kiểm. Đây không phải timing người thật.
Tất cả tham số hành vi/cảm xúc là [GT]. NoAds và mọi purchase/paid offer đã tắt; không mô phỏng giá trị kinh tế hoặc doanh thu. P14 chỉ mô hình nghỉ sau attempt, không kiểm resume ván dở.

firstAttemptWin = thắng attempt đầu, chưa từng OOS/revive / số player-level đã bắt đầu attempt. winWithoutRevive = attempt thắng không revive / số player-level thắng (có thể retry trước đó). Terminal fail = attempt kết thúc failed; OOS gồm cả lần sau đó được revive. firstFailProgress lấy OOS đầu mỗi player-level.
Khoảng Wilson95 dùng k/n ghi ngay trong bảng. Survival dùng runs độc lập trong persona. Số gộp nhiều màn cùng người có phụ thuộc: Wilson gộp chỉ mô tả mẫu, không phải CI độc lập cho retention hay dự báo người thật.

| Persona | Còn hết dải, Wilson95 | Attempts | OOS / terminal fail | Inter/người | Rewarded/người | Inter/player-level | guard/noMove/errors |
|---|---|---:|---:|---:|---:|---:|---|
| P00_ref | 60/60 100.0% [94.0%, 100.0%] | 6431 | 491/431 | 39.00 | 0.00 | 0.39 | 0/0/0 |
| P02_casual | 15/60 25.0% [15.8%, 37.2%] | 3843 | 236/144 | 17.35 | 28.13 | 0.28 | 0/0/0 |
| P03_impatient | 15/60 25.0% [15.8%, 37.2%] | 3638 | 417/201 | 5.18 | 18.55 | 0.09 | 0/0/0 |
| P04_purist | 10/60 16.7% [9.3%, 28.0%] | 3786 | 27/13 | 22.03 | 16.50 | 0.35 | 0/0/0 |
| P06_explorer | 1/60 1.7% [0.3%, 8.9%] | 2936 | 883/525 | 8.72 | 23.23 | 0.21 | 0/0/0 |
| P07_tilt | 15/60 25.0% [15.8%, 37.2%] | 3786 | 317/126 | 9.10 | 18.80 | 0.15 | 0/0/0 |
| P09_hoarder | 19/60 31.7% [21.3%, 44.2%] | 3708 | 159/117 | 10.22 | 49.20 | 0.17 | 0/0/0 |
| P10_adfarmer | 37/60 61.7% [49.0%, 72.9%] | 4989 | 330/58 | 6.92 | 72.75 | 0.08 | 0/0/0 |
| P11_adaverse | 4/60 6.7% [2.6%, 15.9%] | 2901 | 141/101 | 14.23 | 0.00 | 0.30 | 0/0/0 |
| P12_nearmiss | 20/60 33.3% [22.7%, 45.9%] | 4347 | 244/180 | 12.92 | 32.38 | 0.19 | 0/0/0 |
| P01_newbie | 3/60 5.0% [1.7%, 13.7%] | 2643 | 142/76 | 12.43 | 8.40 | 0.29 | 0/0/0 |
| P05_grinder | 38/60 63.3% [50.7%, 74.4%] | 4939 | 136/44 | 10.52 | 50.68 | 0.13 | 0/0/0 |
| P08_stubborn | 3/60 5.0% [1.7%, 13.7%] | 3168 | 211/170 | 12.62 | 8.98 | 0.25 | 0/0/0 |
| P13_spender | 14/60 23.3% [14.4%, 35.4%] | 3570 | 163/17 | 16.37 | 9.77 | 0.28 | 0/0/0 |
| P14_interrupted | 12/60 20.0% [11.8%, 31.8%] | 3245 | 166/83 | 11.63 | 20.38 | 0.22 | 0/0/0 |
| P15_returner | 1/60 1.7% [0.3%, 8.9%] | 1829 | 60/21 | 6.37 | 10.67 | 0.21 | 0/0/0 |
| P16_collector | 14/60 23.3% [14.4%, 35.4%] | 3666 | 156/73 | 17.72 | 25.95 | 0.30 | 0/0/0 |

## Điểm rời và đóng góp trội (không phải nguyên nhân)

- P00_ref: exitPoint {}; dominantContribution {}.
- P02_casual: exitPoint {"no-return-after":38,"before-attempt":5,"no-lives":1,"after-interstitial":1}; dominantContribution {"ads":41,"base":3,"frustrated":1}.
- P03_impatient: exitPoint {"no-return-after":37,"after-interstitial":1,"before-attempt":7}; dominantContribution {"ads":17,"bored":25,"frustrated":1,"base":2}.
- P04_purist: exitPoint {"no-return-after":43,"before-attempt":5,"after-interstitial":2}; dominantContribution {"ads":49,"base":1}.
- P06_explorer: exitPoint {"no-lives":23,"before-attempt":4,"no-return-after":31,"after-interstitial":1}; dominantContribution {"frustrated":24,"ads":34,"bored":1}.
- P07_tilt: exitPoint {"before-attempt":7,"after-interstitial":3,"no-return-after":34,"no-lives":1}; dominantContribution {"ads":36,"frustrated":6,"base":3}.
- P09_hoarder: exitPoint {"no-return-after":37,"before-attempt":4}; dominantContribution {"ads":39,"base":1,"frustrated":1}.
- P10_adfarmer: exitPoint {"before-attempt":3,"no-return-after":20}; dominantContribution {"ads":23}.
- P11_adaverse: exitPoint {"no-return-after":50,"before-attempt":4,"after-interstitial":2}; dominantContribution {"ads":55,"base":1}.
- P12_nearmiss: exitPoint {"no-return-after":36,"before-attempt":4}; dominantContribution {"ads":40}.
- P01_newbie: exitPoint {"no-return-after":52,"before-attempt":3,"no-lives":2}; dominantContribution {"ads":48,"base":6,"frustrated":3}.
- P05_grinder: exitPoint {"after-interstitial":1,"no-return-after":18,"before-attempt":3}; dominantContribution {"ads":21,"bored":1}.
- P08_stubborn: exitPoint {"no-lives":14,"before-attempt":7,"no-return-after":36}; dominantContribution {"frustrated":14,"ads":41,"base":2}.
- P13_spender: exitPoint {"no-return-after":44,"before-attempt":2}; dominantContribution {"ads":45,"base":1}.
- P14_interrupted: exitPoint {"interrupted-after-attempt":13,"no-return-after":33,"before-attempt":2}; dominantContribution {"base":7,"ads":41}.
- P15_returner: exitPoint {"no-return-after":54,"after-interstitial":2,"before-attempt":3}; dominantContribution {"ads":54,"base":5}.
- P16_collector: exitPoint {"no-return-after":40,"before-attempt":5,"after-interstitial":1}; dominantContribution {"ads":43,"base":1,"bored":2}.

Hazard vẫn có F/B/T/A và nền. Rời ngay sau inter là exitPoint, không được diễn giải là “rời vì quảng cáo”. aScale chỉ nhân độ nhạy A một lần tại mỗi phép tính hazard; không nhân gA.

## P00_ref — Tham chiếu: người trung bình (ε=0,75), không cảm xúc

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 593/600 98.8% [97.6%, 99.4%] | 594/600 99.0% [97.8%, 99.5%] | 1.00 | 12.09 | 8/1 |
| 11–30 | 1200/1200/1200 | 1167/1200 97.3% [96.2%, 98.0%] | 1182/1200 98.5% [97.6%, 99.0%] | 1.01 | 36.31 | 39/17 |
| 31–60 | 1800/1800/1800 | 1660/1800 92.2% [90.9%, 93.4%] | 1775/1800 98.6% [98.0%, 99.1%] | 1.10 | 37.42 | 213/183 |
| 61–100 | 2400/2400/2400 | 2250/2400 93.8% [92.7%, 94.7%] | 2400/2400 100.0% [99.8%, 100.0%] | 1.10 | 37.63 | 231/230 |

## P02_casual — Casual thư giãn

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 596/596/596 | 593/596 99.5% [98.5%, 99.8%] | 593/596 99.5% [98.5%, 99.8%] | 1.00 | 12.07 | 3/0 |
| 11–30 | 1128/1125/1125 | 1099/1125 97.7% [96.6%, 98.4%] | 1102/1125 98.0% [97.0%, 98.6%] | 1.00 | 36.48 | 28/3 |
| 31–60 | 1077/1076/1075 | 994/1076 92.4% [90.6%, 93.8%] | 1044/1075 97.1% [95.9%, 98.0%] | 1.07 | 36.39 | 127/85 |
| 61–100 | 904/903/903 | 851/903 94.2% [92.5%, 95.6%] | 888/903 98.3% [97.3%, 99.0%] | 1.06 | 37.87 | 78/56 |

## P03_impatient — Không kiên nhẫn

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 591/589/589 | 583/589 99.0% [97.8%, 99.5%] | 583/589 99.0% [97.8%, 99.5%] | 1.00 | 12.15 | 6/0 |
| 11–30 | 964/963/963 | 935/963 97.1% [95.8%, 98.0%] | 940/963 97.6% [96.4%, 98.4%] | 1.01 | 36.74 | 31/6 |
| 31–60 | 996/996/993 | 866/996 86.9% [84.7%, 88.9%] | 922/993 92.8% [91.1%, 94.3%] | 1.11 | 37.66 | 236/121 |
| 61–100 | 893/892/892 | 798/892 89.5% [87.3%, 91.3%] | 843/892 94.5% [92.8%, 95.8%] | 1.08 | 38.13 | 144/74 |

## P04_purist — Cao thủ / Spike

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 600/600 100.0% [99.4%, 100.0%] | 600/600 100.0% [99.4%, 100.0%] | 1.00 | 11.74 | 0/0 |
| 11–30 | 1141/1139/1139 | 1135/1139 99.6% [99.1%, 99.9%] | 1136/1139 99.7% [99.2%, 99.9%] | 1.00 | 34.96 | 5/1 |
| 31–60 | 1205/1205/1205 | 1199/1205 99.5% [98.9%, 99.8%] | 1203/1205 99.8% [99.4%, 100.0%] | 1.00 | 35.49 | 10/4 |
| 61–100 | 832/829/829 | 821/829 99.0% [98.1%, 99.5%] | 828/829 99.9% [99.3%, 100.0%] | 1.01 | 36.92 | 12/8 |

## P06_explorer — Tò mò thử nhiều kiểu

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 586/600 97.7% [96.1%, 98.6%] | 588/600 98.0% [96.5%, 98.9%] | 1.00 | 12.81 | 17/3 |
| 11–30 | 1039/1037/1037 | 908/1037 87.6% [85.4%, 89.4%] | 964/1037 93.0% [91.2%, 94.4%] | 1.08 | 37.66 | 178/80 |
| 31–60 | 629/629/607 | 494/629 78.5% [75.2%, 81.6%] | 556/607 91.6% [89.1%, 93.6%] | 1.33 | 35.67 | 609/395 |
| 61–100 | 170/169/167 | 138/169 81.7% [75.1%, 86.8%] | 150/167 89.8% [84.3%, 93.5%] | 1.21 | 38.84 | 79/47 |

## P07_tilt — Dễ bực / tilt

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 589/587/587 | 583/587 99.3% [98.3%, 99.7%] | 583/587 99.3% [98.3%, 99.7%] | 1.00 | 11.93 | 5/0 |
| 11–30 | 1000/998/998 | 972/998 97.4% [96.2%, 98.2%] | 976/998 97.8% [96.7%, 98.5%] | 1.00 | 36.41 | 30/4 |
| 31–60 | 1159/1158/1158 | 1066/1158 92.1% [90.4%, 93.5%] | 1093/1158 94.4% [92.9%, 95.6%] | 1.06 | 37.80 | 169/70 |
| 61–100 | 920/918/917 | 861/918 93.8% [92.0%, 95.2%] | 881/917 96.1% [94.6%, 97.2%] | 1.05 | 37.58 | 113/52 |

## P09_hoarder — Cày chay, không tiêu tài nguyên

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 594/593/593 | 590/593 99.5% [98.5%, 99.8%] | 590/593 99.5% [98.5%, 99.8%] | 1.00 | 11.95 | 3/0 |
| 11–30 | 1081/1080/1080 | 1068/1080 98.9% [98.1%, 99.4%] | 1070/1080 99.1% [98.3%, 99.5%] | 1.00 | 36.26 | 13/3 |
| 31–60 | 1060/1059/1058 | 1002/1059 94.6% [93.1%, 95.8%] | 1037/1058 98.0% [97.0%, 98.7%] | 1.05 | 37.01 | 79/54 |
| 61–100 | 860/860/860 | 814/860 94.7% [92.9%, 96.0%] | 857/860 99.7% [99.0%, 99.9%] | 1.07 | 37.73 | 64/60 |

## P10_adfarmer — Xem quảng cáo nhiều

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 596/600 99.3% [98.3%, 99.7%] | 596/600 99.3% [98.3%, 99.7%] | 1.00 | 12.04 | 4/0 |
| 11–30 | 1137/1136/1136 | 1115/1136 98.2% [97.2%, 98.8%] | 1119/1136 98.5% [97.6%, 99.1%] | 1.00 | 36.27 | 28/4 |
| 31–60 | 1501/1499/1499 | 1401/1499 93.5% [92.1%, 94.6%] | 1415/1499 94.4% [93.1%, 95.5%] | 1.01 | 36.91 | 127/18 |
| 61–100 | 1696/1696/1696 | 1583/1696 93.3% [92.0%, 94.4%] | 1605/1696 94.6% [93.5%, 95.6%] | 1.02 | 38.19 | 171/36 |

## P11_adaverse — Ghét quảng cáo

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 596/600 99.3% [98.3%, 99.7%] | 596/600 99.3% [98.3%, 99.7%] | 1.00 | 12.06 | 4/0 |
| 11–30 | 1028/1026/1026 | 1002/1026 97.7% [96.5%, 98.4%] | 1009/1026 98.3% [97.4%, 99.0%] | 1.01 | 36.12 | 28/7 |
| 31–60 | 801/800/800 | 748/800 93.5% [91.6%, 95.0%] | 790/800 98.8% [97.7%, 99.3%] | 1.08 | 36.61 | 74/61 |
| 61–100 | 375/374/374 | 346/374 92.5% [89.4%, 94.8%] | 373/374 99.7% [98.5%, 100.0%] | 1.09 | 37.65 | 35/33 |

## P12_nearmiss — Suýt thắng mới chi

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 596/600 99.3% [98.3%, 99.7%] | 596/600 99.3% [98.3%, 99.7%] | 1.00 | 12.06 | 4/0 |
| 11–30 | 1095/1093/1093 | 1069/1093 97.8% [96.8%, 98.5%] | 1079/1093 98.7% [97.9%, 99.2%] | 1.01 | 36.22 | 28/10 |
| 31–60 | 1300/1298/1298 | 1219/1298 93.9% [92.5%, 95.1%] | 1274/1298 98.2% [97.3%, 98.8%] | 1.07 | 36.52 | 116/85 |
| 61–100 | 1176/1176/1176 | 1102/1176 93.7% [92.2%, 95.0%] | 1167/1176 99.2% [98.6%, 99.6%] | 1.07 | 37.45 | 96/85 |

## P01_newbie — Người mới lạ lẫm (FTUE)

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 581/578/578 | 575/578 99.5% [98.5%, 99.8%] | 575/578 99.5% [98.5%, 99.8%] | 1.00 | 11.98 | 3/0 |
| 11–30 | 936/936/936 | 916/936 97.9% [96.7%, 98.6%] | 922/936 98.5% [97.5%, 99.1%] | 1.01 | 36.56 | 21/6 |
| 31–60 | 747/747/746 | 690/747 92.4% [90.2%, 94.1%] | 717/746 96.1% [94.5%, 97.3%] | 1.05 | 38.69 | 84/47 |
| 61–100 | 308/308/307 | 285/308 92.5% [89.0%, 95.0%] | 299/307 97.4% [94.9%, 98.7%] | 1.06 | 37.40 | 34/23 |

## P05_grinder — Cày dài / hardcore

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 594/593/593 | 593/593 100.0% [99.4%, 100.0%] | 593/593 100.0% [99.4%, 100.0%] | 1.00 | 11.83 | 0/0 |
| 11–30 | 1135/1135/1135 | 1119/1135 98.6% [97.7%, 99.1%] | 1119/1135 98.6% [97.7%, 99.1%] | 1.00 | 35.70 | 17/0 |
| 31–60 | 1523/1522/1522 | 1497/1522 98.4% [97.6%, 98.9%] | 1502/1522 98.7% [98.0%, 99.1%] | 1.00 | 36.51 | 32/6 |
| 61–100 | 1646/1645/1645 | 1593/1645 96.8% [95.9%, 97.6%] | 1620/1645 98.5% [97.8%, 99.0%] | 1.02 | 37.73 | 87/38 |

## P08_stubborn — Cứng đầu, không nhìn gợi ý

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 597/600 99.5% [98.5%, 99.8%] | 598/600 99.7% [98.8%, 99.9%] | 1.01 | 12.00 | 7/4 |
| 11–30 | 1088/1085/1085 | 1066/1085 98.2% [97.3%, 98.9%] | 1069/1085 98.5% [97.6%, 99.1%] | 1.01 | 35.98 | 27/10 |
| 31–60 | 910/908/902 | 873/908 96.1% [94.7%, 97.2%] | 886/902 98.2% [97.1%, 98.9%] | 1.03 | 35.59 | 93/74 |
| 61–100 | 421/419/411 | 398/419 95.0% [92.5%, 96.7%] | 409/411 99.5% [98.2%, 99.9%] | 1.10 | 35.67 | 84/82 |

## P13_spender — Chi tiền (dolphin/whale)

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 594/593/593 | 590/593 99.5% [98.5%, 99.8%] | 590/593 99.5% [98.5%, 99.8%] | 1.00 | 11.95 | 3/0 |
| 11–30 | 1111/1110/1110 | 1095/1110 98.6% [97.8%, 99.2%] | 1095/1110 98.6% [97.8%, 99.2%] | 1.00 | 36.33 | 17/0 |
| 31–60 | 1080/1080/1080 | 1019/1080 94.4% [92.8%, 95.6%] | 1022/1080 94.6% [93.1%, 95.8%] | 1.01 | 37.04 | 77/6 |
| 61–100 | 770/770/770 | 730/770 94.8% [93.0%, 96.2%] | 736/770 95.6% [93.9%, 96.8%] | 1.01 | 38.00 | 66/11 |

## P14_interrupted — Bị ngắt quãng

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 567/567/567 | 561/567 98.9% [97.7%, 99.5%] | 562/567 99.1% [98.0%, 99.6%] | 1.00 | 11.85 | 7/1 |
| 11–30 | 962/962/962 | 946/962 98.3% [97.3%, 99.0%] | 950/962 98.8% [97.8%, 99.3%] | 1.00 | 36.27 | 18/4 |
| 31–60 | 967/967/966 | 906/967 93.7% [92.0%, 95.1%] | 937/966 97.0% [95.7%, 97.9%] | 1.04 | 37.25 | 82/41 |
| 61–100 | 669/667/667 | 628/667 94.2% [92.1%, 95.7%] | 654/667 98.1% [96.7%, 98.9%] | 1.06 | 37.61 | 59/37 |

## P15_returner — Quay lại sau thời gian nghỉ

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 577/576/576 | 574/576 99.7% [98.7%, 99.9%] | 574/576 99.7% [98.7%, 99.9%] | 1.00 | 11.74 | 2/0 |
| 11–30 | 718/718/718 | 698/718 97.2% [95.7%, 98.2%] | 703/718 97.9% [96.6%, 98.7%] | 1.01 | 36.58 | 22/5 |
| 31–60 | 368/366/366 | 343/366 93.7% [90.7%, 95.8%] | 352/366 96.2% [93.7%, 97.7%] | 1.04 | 36.18 | 30/14 |
| 61–100 | 148/148/148 | 143/148 96.6% [92.3%, 98.5%] | 145/148 98.0% [94.2%, 99.3%] | 1.01 | 38.60 | 6/2 |

## P16_collector — Sưu tầm tranh

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 591/589/589 | 584/589 99.2% [98.0%, 99.6%] | 584/589 99.2% [98.0%, 99.6%] | 1.00 | 11.97 | 7/0 |
| 11–30 | 1113/1113/1113 | 1096/1113 98.5% [97.6%, 99.0%] | 1101/1113 98.9% [98.1%, 99.4%] | 1.00 | 36.32 | 19/5 |
| 31–60 | 1127/1125/1125 | 1063/1125 94.5% [93.0%, 95.7%] | 1091/1125 97.0% [95.8%, 97.8%] | 1.03 | 37.12 | 79/37 |
| 61–100 | 767/766/766 | 735/766 96.0% [94.3%, 97.1%] | 756/766 98.7% [97.6%, 99.3%] | 1.04 | 37.67 | 51/31 |

## P06 — chiến lược mở màn của attempt thắng

explore = chọn ngẫu nhiên ứng viên vùng/xe hợp lệ, có fallback casual; không phải fuzz nước bất hợp lệ. Signature là chuỗi tối đa 6 trạng thái sau action của chính attempt thắng; không lấy attempt đầu thua. Distinct signatures không chứng minh số lời giải toàn màn.

| Màn | Tier | Thắng | Signature khác nhau | guard/noMove/errors |
|---|---|---:|---:|---|
| 1 | tut | 60 | 19 | 0/0/0 |
| 2 | tut | 60 | 18 | 0/0/0 |
| 3 | tut | 60 | 8 | 0/0/0 |
| 4 | tut | 60 | 27 | 0/0/0 |
| 5 | tut | 60 | 24 | 0/0/0 |
| 6 | easy | 60 | 54 | 0/0/0 |
| 7 | tut | 60 | 13 | 0/0/0 |
| 8 | easy | 60 | 57 | 0/0/0 |
| 9 | easy | 60 | 60 | 0/0/0 |
| 10 | easy | 60 | 56 | 0/0/0 |
| 11 | easy | 60 | 60 | 0/0/0 |
| 12 | easy | 60 | 57 | 0/0/0 |
| 13 | easy | 60 | 57 | 0/0/0 |
| 14 | easy | 60 | 57 | 0/0/0 |
| 15 | normal | 59 | 57 | 0/0/0 |
| 16 | easy | 59 | 58 | 0/0/0 |
| 17 | hard | 53 | 52 | 0/0/0 |
| 18 | easy | 53 | 53 | 0/0/0 |
| 19 | easy | 53 | 53 | 0/0/0 |
| 20 | super | 53 | 52 | 0/0/0 |
| 21 | tut | 53 | 41 | 0/0/0 |
| 22 | easy | 53 | 51 | 0/0/0 |
| 23 | easy | 52 | 46 | 0/0/0 |
| 24 | easy | 51 | 50 | 0/0/0 |
| 25 | normal | 43 | 42 | 0/0/0 |
| 26 | easy | 43 | 43 | 0/0/0 |
| 27 | hard | 43 | 37 | 0/0/0 |
| 28 | normal | 43 | 41 | 0/0/0 |
| 29 | easy | 43 | 41 | 0/0/0 |
| 30 | super | 43 | 42 | 0/0/0 |
| 31 | easy | 43 | 42 | 0/0/0 |
| 32 | normal | 43 | 42 | 0/0/0 |
| 33 | normal | 36 | 36 | 0/0/0 |
| 34 | hard | 36 | 35 | 0/0/0 |
| 35 | normal | 36 | 36 | 0/0/0 |
| 36 | easy | 36 | 36 | 0/0/0 |
| 37 | hard | 36 | 35 | 0/0/0 |
| 38 | easy | 36 | 32 | 0/0/0 |
| 39 | easy | 36 | 26 | 0/0/0 |
| 40 | super | 35 | 35 | 0/0/0 |
| 41 | easy | 31 | 29 | 0/0/0 |
| 42 | normal | 31 | 31 | 0/0/0 |
| 43 | normal | 11 | 11 | 0/0/0 |
| 44 | hard | 11 | 11 | 0/0/0 |
| 45 | normal | 11 | 11 | 0/0/0 |
| 46 | normal | 11 | 11 | 0/0/0 |
| 47 | hard | 10 | 10 | 0/0/0 |
| 48 | normal | 10 | 10 | 0/0/0 |
| 49 | normal | 10 | 10 | 0/0/0 |
| 50 | super | 10 | 10 | 0/0/0 |
| 51 | tut | 10 | 10 | 0/0/0 |
| 52 | normal | 10 | 10 | 0/0/0 |
| 53 | normal | 10 | 10 | 0/0/0 |
| 54 | easy | 10 | 10 | 0/0/0 |
| 55 | easy | 10 | 10 | 0/0/0 |
| 56 | easy | 10 | 10 | 0/0/0 |
| 57 | hard | 7 | 7 | 0/0/0 |
| 58 | normal | 7 | 7 | 0/0/0 |
| 59 | easy | 7 | 7 | 0/0/0 |
| 60 | super | 7 | 7 | 0/0/0 |
| 61 | normal | 7 | 7 | 0/0/0 |
| 62 | normal | 7 | 7 | 0/0/0 |
| 63 | normal | 7 | 7 | 0/0/0 |
| 64 | hard | 7 | 7 | 0/0/0 |
| 65 | normal | 5 | 5 | 0/0/0 |
| 66 | tut | 5 | 4 | 0/0/0 |
| 67 | easy | 5 | 5 | 0/0/0 |
| 68 | normal | 5 | 5 | 0/0/0 |
| 69 | normal | 5 | 5 | 0/0/0 |
| 70 | super | 5 | 5 | 0/0/0 |
| 71 | easy | 5 | 5 | 0/0/0 |
| 72 | normal | 5 | 5 | 0/0/0 |
| 73 | normal | 4 | 4 | 0/0/0 |
| 74 | hard | 4 | 4 | 0/0/0 |
| 75 | normal | 4 | 4 | 0/0/0 |
| 76 | normal | 4 | 4 | 0/0/0 |
| 77 | hard | 4 | 4 | 0/0/0 |
| 78 | normal | 4 | 4 | 0/0/0 |
| 79 | normal | 4 | 4 | 0/0/0 |
| 80 | super | 4 | 4 | 0/0/0 |
| 81 | tut | 4 | 3 | 0/0/0 |
| 82 | normal | 4 | 4 | 0/0/0 |
| 83 | normal | 4 | 4 | 0/0/0 |
| 84 | normal | 4 | 4 | 0/0/0 |
| 85 | normal | 4 | 4 | 0/0/0 |
| 86 | normal | 4 | 4 | 0/0/0 |
| 87 | hard | 4 | 4 | 0/0/0 |
| 88 | normal | 4 | 4 | 0/0/0 |
| 89 | normal | 4 | 4 | 0/0/0 |
| 90 | super | 4 | 4 | 0/0/0 |
| 91 | normal | 4 | 4 | 0/0/0 |
| 92 | normal | 4 | 4 | 0/0/0 |
| 93 | normal | 3 | 3 | 0/0/0 |
| 94 | hard | 3 | 3 | 0/0/0 |
| 95 | normal | 3 | 3 | 0/0/0 |
| 96 | normal | 3 | 3 | 0/0/0 |
| 97 | normal | 2 | 2 | 0/0/0 |
| 98 | normal | 2 | 2 | 0/0/0 |
| 99 | normal | 2 | 2 | 0/0/0 |
| 100 | super | 1 | 1 | 0/0/0 |
