# Persona simulation v2

> Snapshot trước sửa timing: thời gian attempt dùng Rules.moves gồm sweep. Không dùng journey này kết luận timing/churn; bản đã sửa dùng actions và được lưu tại [actions/PERSONA_SIM_v2.md](actions/PERSONA_SIM_v2.md). Pure fail-rate riêng không bị tác động.

Schema 2; 60 seeded runs/persona; L1–100; 5 open slots. Seed 1. Fingerprint SHA256: `98fca8d0c68a8d7e80846d96381e3e5a1969da7ac5963b727b8b4f6fd1e87e69`.
Luật action dùng plainEnd + afterAction chung với playtest (compact/sweep). Tutorial forced actions/holdsAuto không mô hình; action logic được kiểm, không khẳng định tương đương toàn bộ trải nghiệm UI.

Timing bảng thắng [GT]: thao tác cố định sau 3s; Horus kiểm inter ở CONFIG.ads.interAfterFx=2s. ×2 trước lần kiểm chặn inter; ×2 sau lần kiểm không xoá inter. Giả định ads luôn sẵn sàng và hoàn tất, không mô hình tải/lỗi SDK. CLAIM sớm kiểm ở winLeave sau thời gian coin-flight cố định 0.6s [GT]; tie đúng 2s ưu tiên lần kiểm. Đây không phải timing người thật.
Tất cả tham số hành vi/cảm xúc là [GT]. NoAds và mọi purchase/paid offer đã tắt; không mô phỏng giá trị kinh tế hoặc doanh thu. P14 chỉ mô hình nghỉ sau attempt, không kiểm resume ván dở.

firstAttemptWin = thắng attempt đầu, chưa từng OOS/revive / số player-level đã bắt đầu attempt. winWithoutRevive = attempt thắng không revive / số player-level thắng (có thể retry trước đó). Terminal fail = attempt kết thúc failed; OOS gồm cả lần sau đó được revive. firstFailProgress lấy OOS đầu mỗi player-level.
Khoảng Wilson95 dùng k/n ghi ngay trong bảng. Survival dùng runs độc lập trong persona. Số gộp nhiều màn cùng người có phụ thuộc: Wilson gộp chỉ mô tả mẫu, không phải CI độc lập cho retention hay dự báo người thật.

| Persona | Còn hết dải, Wilson95 | Attempts | OOS / terminal fail | Inter/người | Rewarded/người | Inter/player-level | guard/noMove/errors |
|---|---|---:|---:|---:|---:|---:|---|
| P00_ref | 60/60 100.0% [94.0%, 100.0%] | 6431 | 491/431 | 39.00 | 0.00 | 0.39 | 0/0/0 |
| P02_casual | 14/60 23.3% [14.4%, 35.4%] | 3758 | 225/135 | 17.02 | 27.35 | 0.28 | 0/0/0 |
| P03_impatient | 16/60 26.7% [17.1%, 39.0%] | 3661 | 424/204 | 5.33 | 18.67 | 0.09 | 0/0/0 |
| P04_purist | 10/60 16.7% [9.3%, 28.0%] | 3774 | 28/13 | 21.98 | 16.48 | 0.35 | 0/0/0 |
| P06_explorer | 0/60 0.0% [0.0%, 6.0%] | 2919 | 896/537 | 8.57 | 23.15 | 0.21 | 0/0/0 |
| P07_tilt | 15/60 25.0% [15.8%, 37.2%] | 3676 | 298/119 | 8.97 | 18.32 | 0.15 | 0/0/0 |
| P09_hoarder | 16/60 26.7% [17.1%, 39.0%] | 3761 | 163/120 | 10.65 | 49.85 | 0.18 | 0/0/0 |
| P10_adfarmer | 37/60 61.7% [49.0%, 72.9%] | 4969 | 326/59 | 7.18 | 72.05 | 0.09 | 0/0/0 |
| P11_adaverse | 4/60 6.7% [2.6%, 15.9%] | 2901 | 141/101 | 14.23 | 0.00 | 0.30 | 0/0/0 |
| P12_nearmiss | 19/60 31.7% [21.3%, 44.2%] | 4246 | 241/179 | 12.63 | 31.58 | 0.19 | 0/0/0 |
| P01_newbie | 3/60 5.0% [1.7%, 13.7%] | 2643 | 142/76 | 12.43 | 8.40 | 0.29 | 0/0/0 |
| P05_grinder | 38/60 63.3% [50.7%, 74.4%] | 4928 | 133/40 | 10.88 | 50.45 | 0.13 | 0/0/0 |
| P08_stubborn | 4/60 6.7% [2.6%, 15.9%] | 3227 | 222/182 | 12.95 | 9.18 | 0.25 | 0/0/0 |
| P13_spender | 14/60 23.3% [14.4%, 35.4%] | 3601 | 162/18 | 16.52 | 10.08 | 0.28 | 0/0/0 |
| P14_interrupted | 11/60 18.3% [10.6%, 29.9%] | 3210 | 164/85 | 11.62 | 20.08 | 0.22 | 0/0/0 |
| P15_returner | 2/60 3.3% [0.9%, 11.4%] | 1822 | 59/22 | 6.38 | 10.63 | 0.21 | 0/0/0 |
| P16_collector | 14/60 23.3% [14.4%, 35.4%] | 3664 | 154/71 | 17.80 | 25.78 | 0.30 | 0/0/0 |

## Điểm rời và đóng góp trội (không phải nguyên nhân)

- P00_ref: exitPoint {}; dominantContribution {}.
- P02_casual: exitPoint {"no-return-after":39,"before-attempt":4,"no-lives":1,"after-interstitial":2}; dominantContribution {"ads":42,"base":3,"frustrated":1}.
- P03_impatient: exitPoint {"no-return-after":36,"after-interstitial":1,"before-attempt":7}; dominantContribution {"bored":26,"ads":15,"frustrated":1,"base":2}.
- P04_purist: exitPoint {"no-return-after":43,"before-attempt":5,"after-interstitial":2}; dominantContribution {"ads":49,"base":1}.
- P06_explorer: exitPoint {"no-lives":25,"before-attempt":4,"no-return-after":30,"after-interstitial":1}; dominantContribution {"frustrated":26,"ads":33,"bored":1}.
- P07_tilt: exitPoint {"before-attempt":7,"after-interstitial":2,"no-return-after":35,"no-lives":1}; dominantContribution {"ads":37,"frustrated":5,"base":3}.
- P09_hoarder: exitPoint {"no-return-after":40,"before-attempt":4}; dominantContribution {"ads":42,"base":1,"frustrated":1}.
- P10_adfarmer: exitPoint {"before-attempt":4,"no-return-after":19}; dominantContribution {"ads":23}.
- P11_adaverse: exitPoint {"no-return-after":50,"before-attempt":4,"after-interstitial":2}; dominantContribution {"ads":55,"base":1}.
- P12_nearmiss: exitPoint {"no-return-after":37,"before-attempt":4}; dominantContribution {"ads":41}.
- P01_newbie: exitPoint {"no-return-after":52,"before-attempt":3,"no-lives":2}; dominantContribution {"ads":48,"base":6,"frustrated":3}.
- P05_grinder: exitPoint {"after-interstitial":1,"no-return-after":19,"before-attempt":2}; dominantContribution {"ads":21,"bored":1}.
- P08_stubborn: exitPoint {"no-lives":15,"before-attempt":6,"no-return-after":35}; dominantContribution {"frustrated":15,"ads":39,"base":2}.
- P13_spender: exitPoint {"no-return-after":44,"before-attempt":2}; dominantContribution {"ads":45,"base":1}.
- P14_interrupted: exitPoint {"interrupted-after-attempt":14,"no-return-after":33,"before-attempt":2}; dominantContribution {"base":7,"ads":41,"frustrated":1}.
- P15_returner: exitPoint {"no-return-after":53,"after-interstitial":2,"before-attempt":3}; dominantContribution {"ads":53,"base":5}.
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
| 31–60 | 1029/1028/1027 | 952/1028 92.6% [90.8%, 94.1%] | 998/1027 97.2% [96.0%, 98.0%] | 1.07 | 36.39 | 119/80 |
| 61–100 | 875/875/875 | 823/875 94.1% [92.3%, 95.4%] | 859/875 98.2% [97.1%, 98.9%] | 1.06 | 37.73 | 75/52 |

## P03_impatient — Không kiên nhẫn

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 591/589/589 | 583/589 99.0% [97.8%, 99.5%] | 583/589 99.0% [97.8%, 99.5%] | 1.00 | 12.15 | 6/0 |
| 11–30 | 964/963/963 | 935/963 97.1% [95.8%, 98.0%] | 940/963 97.6% [96.4%, 98.4%] | 1.01 | 36.74 | 31/6 |
| 31–60 | 1000/1000/997 | 867/1000 86.7% [84.5%, 88.7%] | 925/997 92.8% [91.0%, 94.2%] | 1.11 | 37.70 | 240/123 |
| 61–100 | 909/908/908 | 813/908 89.5% [87.4%, 91.4%] | 857/908 94.4% [92.7%, 95.7%] | 1.08 | 38.27 | 147/75 |

## P04_purist — Cao thủ / Spike

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 600/600 100.0% [99.4%, 100.0%] | 600/600 100.0% [99.4%, 100.0%] | 1.00 | 11.74 | 0/0 |
| 11–30 | 1141/1139/1139 | 1135/1139 99.6% [99.1%, 99.9%] | 1136/1139 99.7% [99.2%, 99.9%] | 1.00 | 34.97 | 5/1 |
| 31–60 | 1205/1205/1205 | 1198/1205 99.4% [98.8%, 99.7%] | 1202/1205 99.8% [99.3%, 99.9%] | 1.00 | 35.48 | 11/4 |
| 61–100 | 820/817/817 | 809/817 99.0% [98.1%, 99.5%] | 816/817 99.9% [99.3%, 100.0%] | 1.01 | 36.85 | 12/8 |

## P06_explorer — Tò mò thử nhiều kiểu

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 586/600 97.7% [96.1%, 98.6%] | 588/600 98.0% [96.5%, 98.9%] | 1.00 | 12.81 | 17/3 |
| 11–30 | 1039/1037/1037 | 908/1037 87.6% [85.4%, 89.4%] | 964/1037 93.0% [91.2%, 94.4%] | 1.08 | 37.66 | 178/80 |
| 31–60 | 632/632/609 | 496/632 78.5% [75.1%, 81.5%] | 558/609 91.6% [89.2%, 93.6%] | 1.33 | 35.71 | 621/405 |
| 61–100 | 140/139/136 | 110/139 79.1% [71.6%, 85.1%] | 120/136 88.2% [81.7%, 92.6%] | 1.24 | 38.19 | 80/49 |

## P07_tilt — Dễ bực / tilt

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 589/587/587 | 583/587 99.3% [98.3%, 99.7%] | 583/587 99.3% [98.3%, 99.7%] | 1.00 | 11.93 | 5/0 |
| 11–30 | 1000/998/998 | 971/998 97.3% [96.1%, 98.1%] | 975/998 97.7% [96.6%, 98.5%] | 1.00 | 36.41 | 31/4 |
| 31–60 | 1115/1114/1114 | 1025/1114 92.0% [90.3%, 93.5%] | 1050/1114 94.3% [92.7%, 95.5%] | 1.06 | 37.84 | 164/69 |
| 61–100 | 861/859/858 | 804/859 93.6% [91.8%, 95.0%] | 826/858 96.3% [94.8%, 97.3%] | 1.05 | 37.62 | 98/46 |

## P09_hoarder — Cày chay, không tiêu tài nguyên

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 594/593/593 | 590/593 99.5% [98.5%, 99.8%] | 590/593 99.5% [98.5%, 99.8%] | 1.00 | 11.95 | 3/0 |
| 11–30 | 1081/1080/1080 | 1069/1080 99.0% [98.2%, 99.4%] | 1071/1080 99.2% [98.4%, 99.6%] | 1.00 | 36.26 | 12/3 |
| 31–60 | 1110/1109/1108 | 1053/1109 95.0% [93.5%, 96.1%] | 1087/1108 98.1% [97.1%, 98.8%] | 1.05 | 36.81 | 79/53 |
| 61–100 | 860/860/860 | 817/860 95.0% [93.3%, 96.3%] | 856/860 99.5% [98.8%, 99.8%] | 1.07 | 37.62 | 69/64 |

## P10_adfarmer — Xem quảng cáo nhiều

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 596/600 99.3% [98.3%, 99.7%] | 596/600 99.3% [98.3%, 99.7%] | 1.00 | 12.04 | 4/0 |
| 11–30 | 1137/1136/1136 | 1115/1136 98.2% [97.2%, 98.8%] | 1119/1136 98.5% [97.6%, 99.1%] | 1.00 | 36.27 | 28/4 |
| 31–60 | 1501/1499/1499 | 1399/1499 93.3% [92.0%, 94.5%] | 1412/1499 94.2% [92.9%, 95.3%] | 1.01 | 36.94 | 128/17 |
| 61–100 | 1676/1675/1675 | 1569/1675 93.7% [92.4%, 94.7%] | 1593/1675 95.1% [94.0%, 96.0%] | 1.02 | 38.10 | 166/38 |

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
| 31–60 | 1272/1270/1270 | 1191/1270 93.8% [92.3%, 95.0%] | 1246/1270 98.1% [97.2%, 98.7%] | 1.07 | 36.61 | 116/85 |
| 61–100 | 1104/1104/1104 | 1033/1104 93.6% [92.0%, 94.9%] | 1097/1104 99.4% [98.7%, 99.7%] | 1.08 | 37.41 | 93/84 |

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
| 11–30 | 1135/1135/1135 | 1119/1135 98.6% [97.7%, 99.1%] | 1119/1135 98.6% [97.7%, 99.1%] | 1.00 | 35.71 | 17/0 |
| 31–60 | 1515/1515/1515 | 1492/1515 98.5% [97.7%, 99.0%] | 1496/1515 98.7% [98.0%, 99.2%] | 1.00 | 36.52 | 30/5 |
| 61–100 | 1646/1645/1645 | 1595/1645 97.0% [96.0%, 97.7%] | 1619/1645 98.4% [97.7%, 98.9%] | 1.02 | 37.80 | 86/35 |

## P08_stubborn — Cứng đầu, không nhìn gợi ý

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 600/600/600 | 597/600 99.5% [98.5%, 99.8%] | 598/600 99.7% [98.8%, 99.9%] | 1.01 | 12.00 | 7/4 |
| 11–30 | 1088/1085/1085 | 1066/1085 98.2% [97.3%, 98.9%] | 1069/1085 98.5% [97.6%, 99.1%] | 1.01 | 35.98 | 27/10 |
| 31–60 | 918/916/910 | 882/916 96.3% [94.9%, 97.3%] | 895/910 98.4% [97.3%, 99.0%] | 1.03 | 35.52 | 92/74 |
| 61–100 | 460/459/450 | 436/459 95.0% [92.6%, 96.6%] | 448/450 99.6% [98.4%, 99.9%] | 1.09 | 35.84 | 96/94 |

## P13_spender — Chi tiền (dolphin/whale)

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 594/593/593 | 590/593 99.5% [98.5%, 99.8%] | 590/593 99.5% [98.5%, 99.8%] | 1.00 | 11.95 | 3/0 |
| 11–30 | 1111/1110/1110 | 1097/1110 98.8% [98.0%, 99.3%] | 1097/1110 98.8% [98.0%, 99.3%] | 1.00 | 36.32 | 15/0 |
| 31–60 | 1090/1090/1090 | 1030/1090 94.5% [93.0%, 95.7%] | 1033/1090 94.8% [93.3%, 95.9%] | 1.01 | 36.97 | 76/6 |
| 61–100 | 790/790/790 | 748/790 94.7% [92.9%, 96.0%] | 755/790 95.6% [93.9%, 96.8%] | 1.02 | 37.91 | 68/12 |

## P14_interrupted — Bị ngắt quãng

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 567/567/567 | 561/567 98.9% [97.7%, 99.5%] | 562/567 99.1% [98.0%, 99.6%] | 1.00 | 11.85 | 7/1 |
| 11–30 | 962/962/962 | 947/962 98.4% [97.4%, 99.1%] | 950/962 98.8% [97.8%, 99.3%] | 1.00 | 36.28 | 17/3 |
| 31–60 | 948/948/947 | 886/948 93.5% [91.7%, 94.9%] | 919/947 97.0% [95.8%, 97.9%] | 1.04 | 37.22 | 82/43 |
| 61–100 | 651/650/649 | 610/650 93.8% [91.7%, 95.4%] | 637/649 98.2% [96.8%, 98.9%] | 1.06 | 37.63 | 58/38 |

## P15_returner — Quay lại sau thời gian nghỉ

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 577/576/576 | 574/576 99.7% [98.7%, 99.9%] | 574/576 99.7% [98.7%, 99.9%] | 1.00 | 11.74 | 2/0 |
| 11–30 | 718/718/718 | 700/718 97.5% [96.1%, 98.4%] | 705/718 98.2% [96.9%, 98.9%] | 1.01 | 36.57 | 20/5 |
| 31–60 | 368/366/366 | 345/366 94.3% [91.4%, 96.2%] | 353/366 96.4% [94.0%, 97.9%] | 1.04 | 36.24 | 27/13 |
| 61–100 | 140/140/140 | 133/140 95.0% [90.0%, 97.6%] | 136/140 97.1% [92.9%, 98.9%] | 1.03 | 38.03 | 10/4 |

## P16_collector — Sưu tầm tranh

| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |
|---|---:|---|---|---:|---:|---:|
| 1–10 | 591/589/589 | 584/589 99.2% [98.0%, 99.6%] | 584/589 99.2% [98.0%, 99.6%] | 1.00 | 11.97 | 7/0 |
| 11–30 | 1113/1113/1113 | 1096/1113 98.5% [97.6%, 99.0%] | 1101/1113 98.9% [98.1%, 99.4%] | 1.00 | 36.32 | 19/5 |
| 31–60 | 1127/1125/1125 | 1064/1125 94.6% [93.1%, 95.8%] | 1091/1125 97.0% [95.8%, 97.8%] | 1.03 | 37.15 | 78/36 |
| 61–100 | 767/766/766 | 736/766 96.1% [94.5%, 97.2%] | 755/766 98.6% [97.4%, 99.2%] | 1.04 | 37.66 | 50/30 |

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
| 39 | easy | 36 | 27 | 0/0/0 |
| 40 | super | 35 | 35 | 0/0/0 |
| 41 | easy | 32 | 30 | 0/0/0 |
| 42 | normal | 32 | 32 | 0/0/0 |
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
| 70 | super | 4 | 4 | 0/0/0 |
| 71 | easy | 4 | 4 | 0/0/0 |
| 72 | normal | 4 | 4 | 0/0/0 |
| 73 | normal | 3 | 3 | 0/0/0 |
| 74 | hard | 3 | 3 | 0/0/0 |
| 75 | normal | 3 | 3 | 0/0/0 |
| 76 | normal | 3 | 3 | 0/0/0 |
| 77 | hard | 3 | 3 | 0/0/0 |
| 78 | normal | 3 | 3 | 0/0/0 |
| 79 | normal | 3 | 3 | 0/0/0 |
| 80 | super | 3 | 3 | 0/0/0 |
| 81 | tut | 3 | 3 | 0/0/0 |
| 82 | normal | 3 | 3 | 0/0/0 |
| 83 | normal | 3 | 3 | 0/0/0 |
| 84 | normal | 3 | 3 | 0/0/0 |
| 85 | normal | 3 | 3 | 0/0/0 |
| 86 | normal | 3 | 3 | 0/0/0 |
| 87 | hard | 3 | 3 | 0/0/0 |
| 88 | normal | 3 | 3 | 0/0/0 |
| 89 | normal | 3 | 3 | 0/0/0 |
| 90 | super | 3 | 3 | 0/0/0 |
| 91 | normal | 3 | 3 | 0/0/0 |
| 92 | normal | 3 | 3 | 0/0/0 |
| 93 | normal | 2 | 2 | 0/0/0 |
| 94 | hard | 2 | 2 | 0/0/0 |
| 95 | normal | 2 | 2 | 0/0/0 |
| 96 | normal | 2 | 2 | 0/0/0 |
| 97 | normal | 1 | 1 | 0/0/0 |
| 98 | normal | 1 | 1 | 0/0/0 |
| 99 | normal | 1 | 1 | 0/0/0 |
| 100 | super | 0 | 0 | 0/0/0 |
