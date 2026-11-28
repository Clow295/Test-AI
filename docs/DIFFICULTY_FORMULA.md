# Crystal Fill — công thức độ khó, nhịp (pacing) và bài toán "sequence"

Ngày: 2026-11-25. Nguồn số liệu: phòng thí nghiệm `tools/levelgen/lab/` chạy trên **1000 màn** của gói `out/verify60b` (701 s, 0 lỗi, kết quả `lab/out/lab.json`). Mọi số đo là **thang bot**, chưa có dữ liệu người chơi. Mỗi điểm đo 60–120 ván nên sai số ±5–6 điểm %.

## 1. Kết luận ngắn
1. **Độ khó là "độ tha lỗi", không phải độ lừa.** Bot giỏi (greedy) gần như thắng mọi màn, nên số nước "mồi" làm bot giỏi thua gần bằng 0 (tỉ lệ bẫy 0,3% ở màn thường, 2,7% ở siêu khó). Màn khó vì **ô chờ không còn chỗ thừa** và vì có ít nước sạch để chọn.
2. **Đo độ khó bằng D★** (diện tích dưới đường "tỉ lệ thua theo mức ẩu ε") và **dự đoán bằng D̂** từ 7 chỉ số có sẵn lúc thiết kế. D̂ đạt Spearman 0,79 (kiểm chéo 5 nếp) với D★.
3. **Ý tưởng "sequence" của bạn đúng một nửa.** Giải từng phần màu là *hình dạng của lời giải ở màn khó*, và là *công cụ dẫn hướng/onboarding* tốt. Nhưng **không phải thang kỹ năng** (xem §4). Đề xuất thay bằng "3 núm": độ tha lỗi (slack) · độ rộng lựa chọn (nước sạch) · độ lộ của thứ tự (telegraph).
4. **Đường cong nhịp hiện có đã gần mẫu lý thuyết** (release ≈ 0,42 so với 0,48 mục tiêu). `pacing.cjs` tái tạo cấu trúc này có tham số, không tuyên bố cải thiện khi chưa có người chơi thật.

## 2. Công thức đo — D★
Với mỗi màn, chạy bot "người" (smart, mỗi nước có xác suất ε đi như người ẩu) ở ε ∈ {0 (smart), 0,1, 0,2, 0,35, 0,5, 0,75, 1 (casual)}, lấy tỉ lệ thua F(ε):

```
D★ = ∫₀¹ F(ε) dε            (hình thang trên 7 điểm; 0 = không thể thua, 1 = luôn thua)
d★ = 100 · (D★ / 0.6)^(1/1.8)      → thang 0–100 của difficulty-data.js
```
Hệ số 0,6 và mũ 1,8 hiệu chỉnh từ bảng trung bình D★ theo dải độ khó thiết kế (dải 90–100 ↔ D★ 0,59; 50–60 ↔ 0,18; 30–40 ↔ 0,08).

| Dải thiết kế | D★ | Thua người (ε=0,25) | Thua smart | Số lần thử ≈ 1/(1−F) |
|---|---|---|---|---|
| 30–40 | 0,077 | 2,3% | 0,7% | 1,03 |
| 50–60 | 0,180 | 9,2% | 4,4% | 1,10 |
| 70–80 | 0,350 | 21% | 8,6% | 1,28 |
| 90–100 | 0,588 | 39% | 21% | 1,69 |

**Hạn chế phải nhớ:** (a) độ khó thiết kế và D★ tương quan 0,89 một phần *do cấu trúc* (pack được bake để khớp `targetFail` của bot), nên con số 0,89 không chứng minh gì về người chơi; (b) "số lần thử" giả định ε=0,25 ≈ người chơi thường — chưa có dữ liệu; so với Lily's Garden (≈3,2 lần thử nền, đỉnh 6–6,5, Kristensen 2022) game này đang dễ hơn nhiều **trên thang bot**; cần telemetry `game_end` để chỉnh ε tham chiếu.

## 3. Công thức dự đoán — D̂ (không cần chạy bot)
```
slack = (slots − 1) − solveMaxSlots          # ô chờ dùng được = slots−1 vì fullSlotsLose=true (config.js:24, rules.js:734)
D̂ = ( 0.133 + 0.0889·C − 0.0504·slack + 0.0461·mechKinds + 0.0220·ices
      + 0.0214·blasters + 0.0208·shelves − 0.1604·cleanSolRate )²
```
C = số cột xe (3 cho easy/normal, 4 cho hard/super; **không phải số màu**), mechKinds = số loại cơ chế, cleanSolRate = tỉ lệ nước của lời giải đổ gọn, không tràn.
Kiểm chéo 5 nếp: Spearman 0,79 · Pearson(√D) 0,84 · MAE trên thang 0–100: 8,2. Chỉ dùng C, slack, ices, mechKinds, shelves, blasters (không cần replay lời giải) vẫn đạt 0,87 trên nửa kiểm — nên dùng được làm **sàng lọc ứng viên trước khi chạy bot**.

Chỉ số liên quan mạnh nhất (Spearman với D★): C 0,71 · số xe đầu cột `fronts0` 0,65 · `ices` 0,64 · `mechKinds` 0,64 · `cleanSolRate` −0,59 · `slack` −0,45. Trong cùng bậc normal (đã gạt C): **slack −0,54**, cleanSolRate −0,17, forcedRate +0,14.

Đính chính một nhận định trước đó: **540/1000 màn có slack = 0** (lời giải đã dùng hết 3 ô chờ khả dụng của 4 ô), không phải "còn 1–2 ô thừa".

## 4. Bài toán sequence — dữ liệu nói gì
Giả thuyết: *dẫn người chơi tiếp cận từng cột / cơ chế / vùng màu để giải từng phần màu.*

| Bằng chứng | Kết quả |
|---|---|
| Bot dẫn hướng "màu ít ô còn lại nhất" (focus), "cột ít xe nhất" (column), cả hai (both) so với smart, lỗi thua | Chênh TB −0,01; ở màn khó (người thua >15%, n=204) −0,027. Có 72–82 màn tốt hơn >10 điểm, 32–46 màn tệ hơn |
| Lời giải màn khó có hình dạng "từng màu" không | Có: `colorRunMean` 1,2 (tut) → 1,7 (normal) → 2,1 (super); tỉ lệ đổi màu giữa các nước 0,85 → 0,49 |
| Số nước sạch để chọn (`cleanMean`) | 2,2 ở normal; 1,5 ở super. Tỉ lệ nước bị ép (`forcedRate`) 24% → 54% |
| Nước sai gây thua ngay không | Hiếm: `wrongFatal` 3,3% normal, 9,5% super; `wrongCost` 0,03 → 0,08 |

**Diễn giải.** Guided-bot không tạo khoảng cách → thứ tự màu không phải trục kỹ năng của bot. Với người, dẫn hướng giảm tải trí nhớ làm việc (Norman; Taylor "Puzzle Game Magic Secrets"; Thorson/Celeste "scaffolding") — **đây là giả thuyết thiết kế, chưa đo được ở đây**. Vậy ý tưởng của bạn nên dùng làm **thang dẫn hướng** chứ không phải thang độ khó:

| Núm | Đo bằng | Cách chỉnh | Dải hiện có (easy → super) | Đề xuất (giả định, cần playtest) |
|---|---|---|---|---|
| A. Độ tha lỗi | `slack` | `solveMaxSlots`, số ô chờ | slack=0: 10% → 70% màn | easy ≥1 · normal 0–1 · hard 0 · super 0 |
| B. Độ rộng lựa chọn | `cleanMean`, `forcedRate` | số xe đầu cột có thể đổ sạch cùng lúc | forced 0,21 / 0,24 / 0,44 / 0,54 | ≤0,2 / ≤0,3 / ≤0,45 / ≤0,55 |
| C. Độ lộ thứ tự (telegraph) | `colorSwitch` của lời giải, số xe cùng màu liền kề trong cột | xếp xe cùng màu liền nhau, gợi ý bằng viền/khoảng trống | 0,67 → 0,49 | màn mới cơ chế: đưa `colorSwitch` ≤0,35 rồi nới dần |

Quy tắc dẫn hướng (theo Celeste "lock-in" và Norman "chunking"): màn giới thiệu chỉ có **một** nước sạch đầu tiên đúng; mỗi cơ chế mới đi cùng một "phần màu" hoàn chỉnh để người chơi học "xong một màu rồi sang màu kế".

## 5. Cải tiến số gem/hộp, số màu, nước bổ trợ và nước mồi
1. **Số gem mỗi xe bám theo kích thước vùng, không bám độ khó.** `meanRegion` ↔ `cleanSolRate` Spearman 0,64; `regionsTotal` ↔ `cleanSolRate` −0,61. Xe bằng đúng vùng (hoặc vùng = k·xe) → nước sạch; lệch → tràn/cất ô chờ. Số gem/xe trực tiếp **không** dự báo D★ sau khi gạt C (ρ ≈ 0,03). Quy tắc: tỉ lệ nước lệch μ = 1 − cleanSolRate mục tiêu ≈ 0,15 (easy) · 0,3 (normal) · 0,5 (hard) · 0,6 (super) — đây là dải đang có (0,81 / 0,71 / 0,50 / 0,40 sạch).
2. **Số màu K** gần như phẳng (5,3 → 6,5 theo bậc; D★ theo K chỉ 0,13 → 0,26 và tự bão hoà). Tăng K nhỏ giọt (+1 mỗi ~100 màn) là an toàn; đòn bẩy thật là C (3 → 4 cột) và cơ chế.
3. **Nước bổ trợ** = nước sạch không bắt buộc, cho lại 1 đơn vị slack. Quy tắc: trong mỗi cửa sổ 8 nước, màn easy/normal có ≥1; hard/super cho phép cửa sổ 0 nhưng không quá 2 cửa sổ liền.
4. **Nước mồi** hiện **gần như không có**. Bốn điều kiện cho một mồi hợp lệ: (i) bot greedy chọn nó (điểm cao: tràn nhiều ô hoặc màu nhiều xe); (ii) tốn ≥1 đơn vị slack, không thua ngay (`wrongCost` 0,05–0,12); (iii) tín hiệu nhìn thấy trên bàn (Upton: bế tắc không có hệ quả nhìn thấy là bất công); (iv) không quá 1 mồi mỗi 10 nước. Không đặt mồi ở màn giới thiệu cơ chế và màn sau thế (Khripin: màn sau đỉnh ≈ 0,48 số lần thử).
5. **Cổng kiểm** nên thêm vào `evaluate.cjs`: D̂ trong ±12 điểm của mục tiêu → mới chạy bot; sau đó đo D★ để chốt.

## 6. Nhịp độ khó (pacing)
Lý thuyết (New Perk / Khripin, *Balance for 1,000 Levels*): số lần thử = 1 + Base(x)·R(x), Base = 2,3(1−e^(−x/90)), sóng sin chu kỳ 7/11/30, màn khó = đỉnh cục bộ của sóng; ≈20% màn khó sớm → 27–40% sau; đỉnh = 1,5–2× nền; màn sau đỉnh ≈ 0,48×; màn giới thiệu cơ chế ≈ 0,5×. Royal Match: chu kỳ 10 màn, khó ở vị trí 5, siêu khó ở 9.

Đo trên pack hiện tại (hiệu lực = chỉ tính đuôi số cho phép 5,0 / 3,8,0):

| Chỉ số | Hiện có | Lý thuyết |
|---|---|---|
| Khó + siêu khó hiệu lực | 17% + 5,9% | 20% → 27–40% |
| Tỉ lệ D★ màn sau đỉnh / đỉnh | 0,42 | 0,48 |
| Trung bình độ khó theo dải 100 màn | 31,8 → 56,4 (phẳng từ ~400) | bão hoà (khớp mô hình) |
| Màn liền kề bằng nhau | 204 (mẫu 34,34,34) | — |

`tools/levelgen/pacing.cjs` sinh lại `levels[]` theo mô hình này (đuôi số, tut, giới thiệu, luyện tập, release 0,665 trên thang d ≈ 0,48 trên D★) và chạy `--compare` với bảng cũ. Với tham số mặc định nó cho kết quả **gần tương đương** (D★ TB theo dải 0,09 → 0,22; khó 10 → 19 màn/100). Không nên thay `difficulty-data.js` chỉ vì nó: đổi bảng đổi `genKey` ⇒ phải bake lại ~2 giờ. Dùng nó khi muốn đổi chủ đích (ví dụ hạ ngưỡng θ để tăng tỉ lệ màn khó về 27%).

## 7. Việc còn lại / cách kiểm chứng
- Telemetry `game_end` → chỉnh ε tham chiếu, kiểm D★ ↔ tỉ lệ thua người; nếu lệch, đổi hệ số 0,6/1,8.
- Playtest người cho 3 núm (§4), đặc biệt `colorSwitch` thấp ở màn giới thiệu.
- Mô hình ngân sách lỗi Poisson(κ·ε) ≥ m khớp đường ε với RMSE 0,038 nhưng κ không liên quan D★ (ρ −0,02), m ↔ slack chỉ 0,31 → **chưa dùng được làm công thức**; để mở.
- Màn lệch lớn nhất giữa thiết kế và đo: 460 (89 → 33), 852, 919, 962 (54 → 11–15).

Tệp: `tools/levelgen/lab/{lab,lab-run,stats,analyze,analyze2,model}.cjs`, `lab/out/{lab.json,rows.json,difficulty-model.json}`, `tools/levelgen/pacing.cjs`, `tools/levelgen/out/curve-v6.json`.
