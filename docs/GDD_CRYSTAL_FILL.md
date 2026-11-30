# Crystal Fill — Game Design Document (bản nháp v1)

Ngày 2026-11-29 · Trạng thái: **nháp v1 — USP và mức khó đã được chủ dự án chốt 2026-11-29** · Người viết: GD assistant (Claude)

**Cách đọc nhãn.** **[SỐ]** = đo/đọc từ dữ liệu dự án · **[GT]** = giả thuyết thiết kế, cần playtest hoặc telemetry · **[CHỐT]** = đã có quyết định trong `DESIGN.md` của repo game.
Nguồn dữ liệu: `report/level-design/level-data.json` (100 màn đã bake, 1000 ván bot mỗi màn, gói `11-s4-f-m9`, 2026-11-26), `docs/DIFFICULTY_FORMULA.md`, `DESIGN.md` (repo game), `private/BR_VS_CF_LEVEL_DIFFICULTY.md` (đối chiếu nội bộ).
Chưa có dữ liệu người chơi thật; mọi "độ khó" là **thang bot**. Công cụ tra cứu lý thuyết (NotebookLM) không có trong phiên viết tài liệu này nên các nguyên lý chung (flow, risk/reward) chưa trích nguồn.

---

## 0. Tóm tắt điều hành

| | |
|---|---|
| **Một câu** | Kéo xe gem vào đúng vùng màu để hé lộ bức tranh pixel — mỗi lượt là một phép tính "vừa khít hay chấp nhận dư", và ô chờ là thứ duy nhất bạn không được phép làm cạn. |
| **Core pillar** | **P1** Vừa khít hay chấp nhận dư · **P2** Ô chờ là sinh mạng (áp lực bằng sức chứa, không bằng đồng hồ) · **P3** Sóng tô đã mắt, tranh hé lộ là phần thưởng · **P4 (rào chắn)** Khó mà công bằng, đọc lại được |
| **USP đề xuất** [GT] | **"Khó mà công bằng, tranh có chủ thể."** Mỗi màn thua đều nhìn lại được đường thắng (nhờ thông tin đủ để tính + điểm chọn hiểm đo được); mỗi bức tranh là một hình nhận ra được, dựng bằng xe gem 3D. Không dùng "cơ chế kéo-thả" làm USP vì thể loại này đã có game đi trước. |
| **Cốt lõi level** | Một màn là một **câu hỏi về ô chờ**: "bạn còn bao nhiêu chỗ thừa để đi sai?". Độ khó = **slack** × **số điểm chọn hiểm** × **thông tin bị giấu**, chứ không phải độ phức tạp của tranh. Kịch bản = *một điều mới → luyện → trộn → đỉnh → thở*. |
| **Việc phải làm trước** | Hiện bot **giỏi thua 0–2% ở mọi dải màn** [SỐ] → P2 chưa được phát huy. Ưu tiên 1: dựng lại đường độ khó (mục 8.8). |

---

## 1. Tổng quan

| Mục | Nội dung |
|---|---|
| Thể loại | Puzzle sắp xếp-hàng-đợi + tô tranh pixel (casual puzzle) |
| Nền tảng | HTML5 + three.js trong WebView của Horus (Android / iOS), dọc, một ngón; bản web `crystal-fill.pages.dev` |
| Phiên chơi | 1 màn ≈ 0,5–3 phút; thua là chuyện thường, thắng mang tranh |
| Đối tượng [GT] | Người chơi casual thích puzzle thư giãn nhưng muốn "nghĩ một chút": nhóm tô tranh/zen + nhóm sort/jam puzzle, 25–55 tuổi, chơi lúc rảnh, sẵn sàng xem QC để đổi lấy mạng/xe |
| Phạm vi nội dung | 1000 tranh trong thư viện; **100 màn bake sẵn**; màn > 100 sinh lúc chạy (`Generator.generate`) |
| Kiếm tiền | Hybrid IAA + IAP (QC thưởng, QC xen giữa, hồi sinh bằng xu/QC, gói No Ads/Starter, offer khi thua) |

## 2. Vision và cảm xúc mục tiêu

**Vision.** *Cảm giác của việc dọn dẹp có thứ tự* — mỗi lượt gọn gàng, đủ chậm để thấy mình vừa mở ra phần nào của bức tranh, kết bằng một gợn nảy; sau đó là nỗi sợ nhẹ khi ô chờ chỉ còn một chỗ.

| Giai đoạn trong một màn | Cảm xúc | Cơ chế tạo ra |
|---|---|---|
| Đầu màn | Tò mò | 2 hàng ô đáy mở sẵn, tranh còn là chấm |
| Giữa màn | Thư giãn rồi tính toán | Sóng tô lan theo lớp; chọn vùng vừa khít |
| 2/3 màn | **Căng** | Ô chờ còn ≤ 1 chỗ → viền đỏ nhấp nháy |
| Cuối màn | Nhẹ nhõm + tự hào | Lộ hết tranh, gợn nảy cuối |
| Thua | "Tại mình" chứ không "tại game" | Thông tin đủ để tính (P4) |

---

## 3. Core pillars

| # | Trụ cột | Nghĩa là | KHÔNG có nghĩa là | Đo bằng | Hiện trạng |
|---|---|---|---|---|---|
| **P1** | **Vừa khít hay chấp nhận dư** | Quyết định chính mỗi lượt = chọn xe + chọn vùng; số trên xe so với cỡ vùng | Thả chính xác từng ô, phản xạ | Số điểm chọn hiểm/màn; tỉ lệ "người chơi tự giải thích được lý do chọn vùng" khi playtest | Có luật; **chưa có số đo điểm chọn hiểm cho CF** |
| **P2** | **Ô chờ là sinh mạng** | Áp lực bằng sức chứa (5 ô mở sẵn + 2 ô chỉ mở khi hồi sinh, tối đa 7), không bằng thời gian | Đồng hồ đếm ngược, thua vì chậm | **slack** = (ô − 1) − số ô tối thiểu lời giải cần | **Chưa đạt**: 540/1000 màn có slack 0 (lời giải dùng hết ô) mà bot giỏi vẫn thua chỉ 0–2% ở mọi dải [SỐ] — chỗ chứa "chật" trên giấy nhưng không làm người giỏi thua |
| **P3** | **Sóng tô đã mắt, tranh là thưởng** | Mỗi lượt có sóng lật + gợn nảy; tranh có chủ thể nhận ra được | Hiệu ứng che thông tin | Người chơi kịp nói "nó mở chỗ này"; tỉ lệ tranh có chủ thể rõ | Tốt (D11, D14 CHỐT); bộ tranh v2 chưa vào game |
| **P4** | **Khó mà công bằng** (rào chắn) | Thông tin đủ để tính: viền mở, ô sáng khi cầm xe, số trên xe, ô chờ đỏ | Thua vì thứ không nhìn thấy (trừ xe "?" có chủ đích) | Tỉ lệ thua do "bí thật" vs "bí do thông tin giấu"; điểm "tha lỗi" (độ rộng lựa chọn) | Nguyên tắc có trong `DESIGN.md` §1; chưa đo |

**Xung đột trụ cột cần theo dõi.** P2 (khan hiếm) kéo về phía *khó*, P4 (công bằng) kéo về phía *dễ đọc*. Cách hoà giải: giữ **thông tin hoàn toàn đủ** (P4) và đặt độ khó ở **số quyết định phải đúng liên tiếp** (P1) với **ít chỗ thừa** (P2) — không giấu thêm thông tin.

---

## 4. USP

### 4.1 Cái gì KHÔNG nên gọi là USP
| Ứng viên | Vì sao loại |
|---|---|
| "Kéo xe vào vùng màu để tô tranh" | Đã có game đi trước với đúng luật lõi này (CF bản thử vốn bám sát một game ref). Là *thể loại*, không phải *bản sắc*. |
| "Có booster/QC/hồi sinh" | Ai cũng có |
| "1000 màn" | Màn chưa bake là sinh tự động, chất lượng chưa đồng đều |

### 4.2 Ứng viên và xếp hạng [GT]

| # | Ứng viên USP | Bằng chứng ủng hộ | Điểm yếu hiện tại | Điểm |
|---|---|---|---|---|
| **A** | **Khó mà công bằng** — đường độ khó đo được, mỗi lần thua đọc lại được | Có chuỗi công cụ độc nhất: D★ (diện tích dưới đường thua theo ε), D̂ hồi quy 7 chỉ số (CV Spearman 0,79), 3 núm (tha lỗi / rộng lựa chọn / telegraph); nhãn tách bậc AUC 0,99 ở 4 ô | **Hiện chưa khó** (bot giỏi thua 0–2%) → lời hứa chưa được giữ | ★★★★★ tiềm năng / ★★ hiện tại |
| **B** | **Tranh có chủ thể + xe gem 3D** | 1000 tranh, luật tranh → màn (`PICTURE_RULES_FOR_LEVELGEN.md`), gem/xe 3D (D29, D44) | Bộ 120 màn tranh theo luật chưa tích hợp; bộ tranh v2 chưa vào game | ★★★★ |
| **C** | **Studio tự làm màn** (editor trong game: sinh màn, đo độ khó, đặt số cơ chế) | Level Studio + tab 🎲 Tự sinh đã chạy | Chưa phải trải nghiệm người chơi; chỉ có lợi cho vận hành/LiveOps | ★★ (lợi thế sản xuất) |

**Đề xuất [GT]: USP = A + B.**

> *"Puzzle tô tranh khó mà công bằng: mỗi bức tranh là một hình bạn nhận ra, và mỗi lần thua bạn đều thấy mình đã có thể thắng thế nào."*

**Điều kiện để USP thành thật** (phải đạt trước khi đưa vào marketing):
1. Màn Hard/Super thật sự khó với người chơi giỏi: bot giỏi thua ≥ 10–25% (hiện 0–2%).
2. Thua → luôn có *lý do đọc được* (không phải do may rủi/ẩn thông tin ngoài xe "?").
3. ≥ 80% tranh L1–100 qua bài "nhận ra chủ thể trong 3 giây" của 5 người ngoài nhóm.

**Phép thử USP (playtest 8–10 người):** sau mỗi lần thua hỏi "bạn sẽ đi nước nào khác?". Nếu ≥ 70% trả lời cụ thể → P4 đạt.

---

## 5. Core loop và meta loop

```
GIÂY   nhìn đầu cột + viền ô mở ─► chọn xe ─► kéo thả vào vùng ─► sóng tô + gợn nảy ─► ô mới mở / phần dư vào ô chờ
PHÚT   tô kín tranh không tràn ô chờ ─► +xu, thu thập mảnh ─► (QC xen giữa) ─► màn sau
         └─ thua: ô chờ đầy + thêm 1 xe ─► Out of space ─► hồi sinh (miễn phí lần đầu / xu / QC) hoặc chơi lại (mất 1 mạng)
GIỜ    cơ chế mới mỗi ~15–30 màn · màn Khó/Siêu khó làm nhịp · booster mở dần · Collection (9 màn/trang) · Daily Reward
```

**Meta loop** (đã có): xu → mua booster / hồi sinh · 5 mạng hồi 10 phút · Collection thưởng mỗi 9 màn (xu + mạng vô hạn + booster mỗi trang thứ n) · Daily Reward từ L11 · Starter Pack sau 15 lần thắng.
**Nhận xét hệ thống [GT].** Meta hiện thưởng **tiến độ** (số màn) hơn là **hoàn thành tranh**. P3 nói tranh là phần thưởng → nên có một "album tranh" làm đích dài hạn (mục 11).

---

## 6. Hệ thống chơi

### 6.1 Luật lõi [CHỐT, `DESIGN.md` §2]
- Xe (cột) chỉ kéo được xe **đầu cột**; thả vào vùng cùng màu đang mở; gem tô lan theo lớp, ô tô xong mở 4 ô kề; lúc đầu mở 2 hàng đáy.
- Dư gem **men theo gem cùng màu liền kề** (`autoJump`) rồi mới vào ô chờ; ô chờ không tự xả.
- **Ô chờ [SỐ, `config.js` HEAD `0550aa9`, D558/D560]:** người chơi có **5 ô mở sẵn**, không còn nắp "+"; ô chờ vừa **đầy** (`fullSlotsLose`) là thua → bảng Out of space. Hồi sinh: lần đầu của bản lưu **miễn phí**; sau đó mỗi lần thêm 1 ô (ô 6, 7; tối đa 7 ô, `revive.upper` 2, `revive.max` 7) với giá **900 xu** hoặc QC. Dữ liệu màn (máy sinh, lời giải, bot đo) vẫn theo `slotCount` = **4** (dùng được 3 ô cùng lúc), nên màn **dễ hơn khi chơi thật** — quyết định chủ ý, bảng đo ở `review-v0.9.181/wave20/SL20/`.
- Hàng đợi hết xe → xe trong ô chờ tự lên tô nốt (màn > 5 xe).

### 6.2 Cơ chế và vai trò thiết kế

| Cơ chế | Mở ở | Vai trò | Tác động lên pillar |
|---|---|---|---|
| Xe "?" (ẩn màu) | L5 | **Thông tin** | P1↑ (không tính trước hoàn toàn), P4↓ nếu quá nhiều |
| Xe nối xích | L7 | **Sức chứa** (cặp chiếm 2 ô) | P2↑ |
| Hộp băng | L21 | **Cổng** (đồng hồ đếm theo gem) | P1 (thứ tự mở vùng) |
| Máy hút | L51 | **Ngân sách gem theo màu** | P1, P2 |
| Kệ 2 tầng | L66 | **Thứ tự hàng đợi** | P1 |
| Khoá màu (thùng gỗ) | L81 | **Thứ tự theo màu** | P1 |

**Sau L81: không có cơ chế mới.** Đây là điểm yếu nội dung chính (mục 8.8).

**Chỗ CF đã chủ động khác luật gốc của thể loại** [CHỐT, do người dùng yêu cầu]: phần dư men theo gem cùng màu liền kề (`autoJump`) và cặp nối giữ tới khi cả hai hết gem (xe hết gem vẫn chiếm ô chờ). Hai luật này kéo độ khó về hai phía ngược nhau (`autoJump` dễ hơn, xích giữ cặp khó hơn về sức chứa), và là **ứng viên bản sắc** nếu đo được tác động lên P1/P2 — hiện chưa có số đo riêng [GT]. Tìm hiểu đối chiếu luật: `private/BLOCKREVEAL_GDD_DECONSTRUCTION.md` §8.2.

### 6.3 Booster [CHỐT]
Grab (L9) · Swap (L19) · Pick & Pour (L24) · Magnet (L29), mỗi cái mở ngay trước một màn Khó (L10, L20, L25, L30) — chủ đích "lưới an toàn trước khi thử thách". Pick & Pour cứu mạnh nhất (≈66% ván bot thua được cứu, Grab 43% theo mô phỏng v0.9.12).

---

## 7. Hành trình người chơi (player journey)

| Chặng | Màn | Mục tiêu trải nghiệm | Mốc |
|---|---|---|---|
| FTUE | 1–4 | Biết kéo, biết "màu khớp màu"; 0% thua | Tay chỉ mọi bước; bài học thua + hồi sinh miễn phí lần đầu |
| Học cơ chế đầu | 5–9 | Xe "?", nối xích; booster đầu | Grab L9 |
| **Thử thách đầu** | 10 | Hard #1 *cố ý dịu* | Special Revive Offer, QC nhóm B, Rate Us |
| Nhịp răng cưa | 11–50 | Hard mỗi ~5 màn; booster mở trước Hard | Daily Reward L11; QC xen giữa nhóm A L16; Super #1 L50 |
| Cơ chế muộn | 51–81 | Máy hút, kệ, khoá màu | — |
| Vòng lặp | 82–100+ | Cơ chế xoay vòng 15 màn: luyện → kết hợp → Hard | Thắng L100 → về L1 (game dừng nội dung bake) |

---

## 8. Thiết kế level — cốt lõi của tài liệu này

### 8.1 Một màn gồm 4 lớp

| Lớp | Là gì | Núm chỉnh |
|---|---|---|
| **Tranh** | Chủ thể + vùng màu | Số màu K, số vùng R, cỡ vùng trung bình, **bể chứa** (một vùng màu lớn mở sẵn) |
| **Hàng xe** | Cột, thứ tự, cỡ xe (Count) | Số cột, **độ sâu cột** (xe/cột), thứ tự màu × thứ tự xe, tỉ lệ xe gộp/đào |
| **Cơ chế** | Thông tin / sức chứa / cổng / thứ tự | Loại, số lượng, vị trí |
| **Ngân sách ô chờ** | Số ô dùng được vs số ô lời giải cần | **slack** = (ô − 1) − solveMaxSlots |

Bằng chứng về trọng số [SỐ]:
- Với CF: cột xe 0,72 · số loại cơ chế 0,68 · slack −0,51 · màu 0,19 · số xe −0,05 (Spearman với D★) → độ khó của CF hiện do **núm tier** (cột/cơ chế/slack) chứ không do quy mô.
- **Thứ tự xe tác động mạnh hơn tranh**: hoán thứ tự xe làm dS 0,24 (aligned) → 0,33 (gốc) → 0,54 (ngẫu nhiên) → 0,81 (anti); hoán tranh làm bot ẩu thua 0,03 → 0,70 nhưng gần như không đụng bot giỏi. Điểm chọn hiểm dồn **đầu màn và khi còn 1 ô chờ trống**; không có quy tắc đơn giản nào thắng.
- Tham chiếu ngoài: game cùng thể loại tăng độ khó chủ yếu bằng **độ sâu cột** và số điểm chọn hiểm, không bằng số cột (số liệu: `private/BLOCKREVEAL_GDD_DECONSTRUCTION.md` §5).

### 8.2 Thẻ kịch bản màn (Level Scenario Card)

Mỗi màn (hoặc mỗi nhóm 3–5 màn) nên điền thẻ này **trước khi** sinh/bake. Mọi ngưỡng số trong 8.2–8.7 là **[GT]** (điểm xuất phát để chỉnh), trừ chỗ ghi [SỐ]:

| Trường | Câu hỏi | Ví dụ L5 (xe "?") |
|---|---|---|
| Vai trò | Dạy / luyện / trộn / đỉnh / thở? | **Dạy** (phòng sạch) |
| Điều MỚI duy nhất | Người chơi học gì? (≤ 1) | Xe "?" lộ khi lên đầu cột |
| Điều CŨ được dùng lại | | Kéo-thả, chọn vùng vừa khít |
| Tranh | Chủ thể, K, R, bể chứa | Hình nhỏ, K=3–4, 1 bể chứa lớn |
| Hàng xe | Cột × xe/cột, đầu cột đổ được ngay x/y | 2–3 cột, đầu cột đổ ngay ≥ 2/3 |
| Slack mục tiêu | | ≥ 2 (không thể thua vì "?") |
| Điểm chọn hiểm | Số, vị trí | 0–1, cuối màn |
| Mục tiêu thua (bot giỏi / bot ẩu) | | 0% / ≤ 5% |
| Khoảnh khắc đáng nhớ | 1 câu | "Xe '?' hoá ra cùng màu vùng bể chứa" |
| Cảm xúc | | Tò mò → nhẹ nhõm |
| Điều kiện loại | Khi nào bỏ màn | Có đường thua do "?" mà không có đường đọc được |

### 8.3 Năm loại màn và nhịp răng cưa

| Loại | Vai trò | Quy tắc |
|---|---|---|
| **Dạy (phòng sạch)** | Cơ chế mới | **Một** cơ chế mới, ít xe, đầu cột đổ được ngay, bot thua 0%. CF đạt 5/5 [SỐ]. |
| **Luyện** | Dùng lại cơ chế vừa học | Không bao giờ Hard (CF: 3 màn luyện sau mỗi cơ chế) |
| **Trộn** | 2–3 cơ chế | Thêm 1 cơ chế cũ vào cơ chế mới |
| **Đỉnh (Hard/Super)** | Thử tay nghề | Chồng *thông tin + sức chứa*, slack thấp; luôn **có đường thắng đọc được** |
| **Thở** | Sau đỉnh | Màn nhỏ hơn, 1 cơ chế, thua ≤ hạ biên của Normal |

Cấu hình hiện có [SỐ]: vòng 15 màn (`loopLen` 15), 3 màn luyện sau mỗi cơ chế (`practice` 3), mỗi vòng có một cơ chế trọng tâm, màn trộn và một đỉnh Hard. Thứ tự chính xác trong vòng (*tập trung → luyện → trộn → Hard → thở*) là cách tôi diễn giải [GT].

### 8.4 Quy tắc thiết kế (checklist khi duyệt màn)

| # | Quy tắc | Lý do | Kiểm bằng |
|---|---|---|---|
| 1 | Một điều mới mỗi lần | Giảm tải nhận thức | Thẻ: "Điều MỚI duy nhất" ≤ 1 |
| 2 | Màn Dạy: bot thua 0% và đầu cột đổ ngay ≥ 2/3 | Phòng sạch | `evaluate` |
| 3 | Luôn có **bể chứa** | Xe lớn có chỗ xả, người chơi rảnh tay đào màu nhỏ | R/K, cỡ vùng lớn nhất ≥ 25% tổng ô [GT] |
| 4 | Đỉnh phải có **đường thắng đọc được** | P4 | Bot giỏi thắng ≥ 1 trong 3 ván cho màn Super |
| 5 | Sau đỉnh là thở | Tránh kiệt sức | D★ màn sau ≤ 0,5 × D★ đỉnh |
| 6 | Độ khó đến từ *thứ tự xe* trước, *tranh* sau | Hoán xe mạnh hơn hoán tranh | Đo dS khi hoán thứ tự |
| 7 | Xe "?" ≤ 30% xe và ưu tiên đặt trên vùng màu lớn | P4: không biến thành may rủi | `mystery.cjs` |
| 8 | Hai màn kề không lệch D★ quá ~0,15–0,2 (trừ vào/ra đỉnh) | Đường khó giật tạo "bức tường" ngẫu nhiên (game ref mắc lỗi này, xem `private/`) | TB \|ΔD★\| hiện CF 0,125 |
| 9 | Tranh nhận ra được chủ thể | P3 | Bài 3 giây |
| 10 | Ít "ngắt quãng" (xe tô xong mảng mà còn dư vào ô chờ) | Giữ P3 | `patchReport`: cut% hiện 12,9% sau làm mượt (từ 28,2%) |

### 8.5 Đường độ khó mục tiêu [GT, cần telemetry]

Đơn vị: **tỉ lệ thua lần đầu của người chơi** ≈ 0,75 × thua bot ẩu (hệ số đo ở L15; ngoại suy). Chỉ là đích khởi đầu để chỉnh.

| Loại màn | L1–4 | L5–30 | L31–100 | L100+ |
|---|---|---|---|---|
| Dạy | 0% | 0–2% | 0–3% | 0–3% |
| Dễ / Thở | 0% | 0–5% | 3–8% | 5–10% |
| Normal | — | 5–12% | 8–18% | 12–25% (dốc nhẹ tới L200) |
| Hard | — | ≤ 18% (L10, L15 dịu) → 20–30% | 25–40% | 30–45% |
| Super | — | — | 40–55% | 45–60% |

Ràng buộc: người *giỏi* vẫn phải thua được ở Hard/Super (bot giỏi ≥ 10% ở Hard, ≥ 25% ở Super) — nếu không P2 chỉ phạt người ẩu.

### 8.6 Nhịp ra cơ chế mới [GT]
Hiện 6 cơ chế trong L5–L81 rồi **dừng**. Đề xuất: **1 cơ chế mới mỗi 25–40 màn** tới tận L300 (≈ 6–8 cơ chế nữa), mỗi cái là một *loại vai trò* khác nhau (bảng 6.2: thông tin / sức chứa / cổng / thứ tự), mở ngay sau một Hard để có khoảng thở học. Không chép tên/hình cơ chế của game khác; thiết kế từ **vai trò**.

### 8.7 Quy mô tranh theo tiến độ [GT]
Tăng theo hướng "độ sâu cột" chứ không phải "số cột": giữ 3–4 cột, tăng xe/cột 6 → 12–15, tăng K 6 → 9–12 (bộ tranh v2 đã nhắm K ≈ 10).

### 8.8 Hiện trạng 100 màn hiện tại so với nguyên tắc [SỐ]

| Dải | Màn | Ô tranh | Cột | Xe | Màu K | Cơ chế/màn | Thua bot ẩu | Thua bot giỏi |
|---|---|---|---|---|---|---|---|---|
| 1–10 | 10 | 341 | 2,5 | 9,3 | 4,6 | 0,6 | 4% | 1% |
| 11–20 | 10 | 769 | 3,2 | 18,0 | 5,2 | 1,2 | 12% | 2% |
| 21–30 | 10 | 742 | 3,1 | 18,2 | 5,5 | 1,6 | 15% | 2% |
| 31–50 | 20 | 723 | 3,1 | 19,9 | 6,2 | 1,45 | 26% | 1% |
| 51–70 | 20 | 698 | 3,1 | 20,3 | 6,5 | 1,65 | 24% | 0% |
| 71–100 | 30 | 638 | 3,2 | 19,8 | 6,1 | 2,0 | 37% | 1% |

Phân bố nhãn: Very Easy 10 · Easy 29 · Normal 43 · Hard 13 · Super Hard 5. Hard ở L10, 15, 20, 25, 30, 35, 45, 58, 63, 73, 78, 88, 90; Super ở L50, 60, 80, 93, 100.

| Phát hiện | Nguyên tắc vi phạm | Mức | Hành động đề xuất |
|---|---|---|---|
| **Bot giỏi thua 0–2% ở mọi dải**; chỉ bot ẩu thua (4% → 37%) | P2 / USP A | **Cao** | Dựng đường mới theo 8.5; dùng 3 núm (tha lỗi / rộng lựa chọn / telegraph) + tăng điểm chọn hiểm; đo lại 5 ô vs 4 ô |
| Từ L11 cột (~3,1), xe (~20), K (~6) **phẳng**; số xe/cột ≈ 6–7 | 8.7 | **Cao** | Tăng độ sâu cột; đưa bộ tranh v2 vào |
| Không cơ chế mới sau L81 | 8.6 | Cao | Thiết kế 4–6 cơ chế mới (theo vai trò) |
| Chênh lệch giữa ô dùng được khi **đo** và khi **chơi** (so sánh 2026-11-27: D★ trung bình 0,157 → 0,037 khi chơi với 1 ô nhiều hơn) | P2 | Cao — **đã xác minh** trong `config.js`: đo theo `slotCount` 4 (dùng được 3), chơi thật `openSlots` 5 (dùng được 4); là quyết định chủ ý D558/D560 | Đo lại độ khó theo đúng luật chơi thật (5 ô mở) trước khi chỉnh đường 8.5 |
| Ghi chú L10 nói "mục tiêu ≤ 18%" nhưng bot ẩu thua 29% | Nhất quán tài liệu | Thấp | Sửa ghi chú hoặc nắn lại màn |
| Hard giãn dần (L35 → 45 → 58) | 8.3 | Trung bình | Giữ nhịp ~5–8 màn tới L100 |
| Màn giới thiệu cơ chế = phòng sạch (5/5) | ✔ | — | Giữ |
| Nhãn tách bậc tốt (AUC 0,99 ở 4 ô) | ✔ | — | Giữ; chỉ cần "kéo" đường lên |

---

## 9. Kinh tế và kiếm tiền (tóm tắt hiện trạng)

| Hạng mục | Giá trị [SỐ, config] |
|---|---|
| Khởi đầu | 400 xu · 5 mạng · hồi 1 mạng / 10 phút (mua 1 mạng 900 xu hoặc 1 QC) |
| Thắng | 40 xu (thường) / 60 (Hard) / 100 (Super); nút QC "COINS ×2" ở bảng thắng từ màn 4, không giới hạn số lần (D551) |
| Hồi sinh | Lần đầu miễn phí → mỗi lần thêm 1 ô (ô 6, 7): 900 xu hoặc QC |
| Offer | Special Revive Offer $1,99 (hồi sinh + 60 xu + 1 booster, cửa sổ 60 phút, 1 lần/ngày) từ L10 |
| QC xen giữa | Nhóm B (A/B) từ L10 sau thắng; nhóm A từ L16, cứ 2 màn, cách ≥ 120 s |
| Gói | No Ads · Mini · Venti · Starter ($ theo Shop), 1 pop-up/phiên từ L11 |
| Collection | Mỗi 9 màn: xu + phút mạng vô hạn (+ booster mỗi trang thứ n) |

**Nhận định hệ thống [GT].** Hồi sinh/booster là nguồn thu chính, nên **doanh thu phụ thuộc trực tiếp vào việc màn có thật sự làm người chơi thua không**. Hiện ~88–98% màn gần như không thể thua với người giỏi [SỐ, so sánh nội bộ 2026-11-27] → áp lực kinh tế yếu. Đây là lý do thứ hai (ngoài USP) để dựng lại đường độ khó. Ràng buộc: "không tối ưu doanh thu làm hại retention" — chỉ tăng độ khó *công bằng* (P4), không bằng giấu thông tin; theo dõi D1/D7 và tỉ lệ rời game ở màn Hard đầu tiên (bản cũ: L15 mất 39,5%).

---

## 10. Analytics và KPI

| Nhóm | Sự kiện / KPI | Dùng để |
|---|---|---|
| Phễu | % còn chơi tại L5 / L10 / L15 / L20 | So với phễu bản cũ 0.9.179 (còn chơi: L5 52%, L10 28,9%, L12 22,4%, L16 9,4%, L20 6,1%) |
| Độ khó | Thua lần đầu theo màn; số lần thử trung vị; **tỉ lệ thua theo màn × tier** | Hiệu chỉnh hệ số 0,75 và đường 8.5 |
| P1 | Số lần kéo bị huỷ/hoàn; thời gian suy nghĩ trước nước đầu | Đo điểm chọn hiểm thật |
| P2 | Số ô chờ đã dùng khi thua; % thắng với 0 slack | Kiểm slack |
| Kinh tế | Tỉ lệ hồi sinh / thua; xu tồn; booster dùng/màn; conversion Special Revive Offer | Cân bằng xu và booster |
| Thoả mãn | Tỉ lệ xem QC thưởng ×2 ở bảng thắng; Rate Us | P3 |
| Retention | D0 / D1 / D3 / D7 / D14 / D30 | Mục tiêu theo Vision |

**Bot test theo hành vi/cảm xúc** (không kiên nhẫn, tò mò, cày chay, xem QC nhiều, ghét QC, near-miss…) và tiêu chí "QC không khó chịu": `docs/PLAYER_BEHAVIOR_BOT_PERSONAS.md`.

Mục tiêu KPI cụ thể: chưa đặt — **cần dữ liệu người chơi thật** [?]; đặt sau 1–2 tuần soft-launch.

---

## 11. LiveOps và mở rộng [GT]

| Ý tưởng | Vai trò | Chi phí |
|---|---|---|
| **Album tranh** (mỗi tranh thắng = 1 mảnh album) | Làm P3 thành đích dài hạn | Trung bình (UI + bộ tranh) |
| Màn sự kiện bằng Studio (bộ 10 màn theo chủ đề) | Tận dụng Level Studio | Thấp |
| Thử thách tuần: "thắng mà ≤ k ô chờ" | Tận dụng slack (P2) | Thấp |
| Daily puzzle | Giữ thói quen | Thấp (`daily.js` có) |
| Cơ chế mới theo mùa | Giữ nội dung mới | Cao |

---

## 12. Rủi ro

| Rủi ro | Hậu quả | Giảm thiểu |
|---|---|---|
| Làm khó bằng cách giấu thông tin | Phá P4, người chơi bỏ vì "bị lừa" | Chỉ dùng "?" có kiểm soát (quy tắc 7) |
| Đường độ khó giật | Churn tại "bức tường" | Quy tắc 8 |
| Tăng độ khó khi chưa có người chơi thật | Tụt retention | Soft-launch + telemetry trước; bắt đầu bằng đích bảo thủ (8.5) |
| Đo bằng bot rồi nắn màn theo chính bot đó | Số đo phản ánh mục tiêu hơn là thực tế | Playtest người; telemetry thay hệ số 0,75 |
| Bị coi là bản sao | Pháp lý/định vị | Không dùng tên/hình/level của game ref trong bản phát hành; chỉ rút nguyên lý; nhấn USP A + B. Bản chơi thử có dữ liệu của game ref là **công cụ nội bộ**, không công khai (chi tiết: `private/BLOCKREVEAL_GDD_DECONSTRUCTION.md` §8.4) |
| Chênh lệch ô đo vs ô chơi | Số đo sai | Bake/đo lại bằng config hiện tại |

## 13. Việc tiếp theo (thứ tự ưu tiên)

1. **Xác minh số ô dùng được** (đo vs chơi) với config hiện tại; nếu lệch, bake/đo lại.
2. **Dựng đường độ khó mới** theo 8.5 và đo lại 100 màn: mục tiêu bot giỏi thua ≥ 10% ở Hard.
3. **Tăng độ sâu cột** + đưa bộ tranh v2 (K≈10) vào theo 8.7; kiểm bằng thẻ kịch bản (8.2).
4. **Thiết kế 4–6 cơ chế mới theo vai trò** (8.6), mở ở L100–300.
5. **Playtest 8–10 người** cho P4 ("bạn sẽ đi nước nào khác?") và bài nhận ra chủ thể.
6. Đưa **telemetry** vào (mục 10) để thay hệ số 0,75.
7. Duyệt ảnh ghép bộ 120 màn tranh theo luật, quyết định đưa vào game (đang chờ người dùng).

## 14. Câu hỏi mở

| # | Câu hỏi | Người quyết |
|---|---|---|
| Q1 | ~~Chọn USP = A + B?~~ **Đã chốt 2026-11-29: "khó mà công bằng + tranh có chủ thể"** | Chủ dự án (xong) |
| Q2 | ~~Mức khó mục tiêu (Hard thua ≥ 10% / Super ≥ 25% cho người giỏi)~~ **Đã chốt 2026-11-29: "mức độ khó như vậy ổn"**; lưu ý đường 8.5 vẫn là giả thuyết cần telemetry | Chủ dự án (xong) |
| Q3 | Có làm album tranh làm meta dài hạn không? | Chủ dự án |
| Q4 | ~~Số ô dùng được khi chơi là 4 hay 5?~~ **Đã xác minh trong `config.js`:** chơi thật 5 ô mở sẵn (dùng được 4 khi `fullSlotsLose`), dữ liệu màn đo theo 4 ô (dùng được 3). Việc còn lại: đo lại độ khó theo đúng luật chơi thật (xem mục 8.8) | Kỹ thuật (xong phần xác minh) |
| Q5 | Giữ vòng lặp "thắng L100 → về L1" hay mở tiếp nội dung sinh tự động có kiểm soát? | Chủ dự án |

## 15. Thuật ngữ

| Từ | Nghĩa |
|---|---|
| **Slack** | (số ô chờ − 1) − số ô tối thiểu lời giải cần; chỗ thừa để đi sai |
| **D★ / d★** | Diện tích dưới đường tỉ lệ thua theo ε (bot hỗn hợp: mỗi nước xác suất ε đi như bot ẩu) / bản chuẩn hoá 0–100 |
| **D̂** | D★ ước lượng từ 7 chỉ số cấu trúc |
| **Điểm chọn hiểm** | Nước đi mà chọn sai làm tăng mạnh xác suất thua |
| **Bể chứa** | Vùng màu rất lớn mở sẵn để xả xe lớn |
| **Phòng sạch** | Màn giới thiệu cơ chế không có áp lực |
| **Ngắt quãng** | Xe tô xong một mảng liền màu mà còn dư, phần dư vào ô chờ |
| **Bot ẩu / giỏi** | `Generator.botMove` 'casual' (thả đại, quên xe ở ô chờ) / 'smart' (biết cỡ vùng) |
