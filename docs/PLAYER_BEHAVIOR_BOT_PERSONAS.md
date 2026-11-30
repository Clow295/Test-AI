# Danh mục hành vi người chơi để làm bot test (persona bot) — Crystal Fill

**Baseline hiện hành sau kiểm toán:** [Persona v2 đã sửa timing actions](../report/persona/v2/actions/PERSONA_SIM_v2.md), [độ khó thuần theo thang bot](../report/persona/v2/pure-difficulty.md). Đã sửa các lỗi harness v1, review độc lập pure PASS có giới hạn; timing/cảm xúc vẫn [GT], không dự báo retention người thật. Bản v1 bên dưới giữ làm lịch sử nghiên cứu.

> **Kiểm toán 2026-11-29: kết quả mô phỏng v1 chưa đạt để ra quyết định.** Review phát hiện thiếu `plainEnd`/bước auto-sort cuối màn, trộn thắng sau revive với thắng không cứu trợ, thiếu failure event được cứu, giả định sai thời điểm ×2/interstitial, nhãn churn không chứng minh nguyên nhân, sai mẫu số/đơn vị và so toàn bộ tier với đích Normal. Chưa dùng các số v1 (kể cả what-if 4/5 ô) để chỉnh difficulty/ads hay kết luận USP; đang sửa harness và đo baseline schema v2. Đây là lỗi công cụ ngoài giới hạn giả thuyết cảm xúc. Dữ liệu v1 được giữ làm lịch sử.


Ngày 2026-11-29 · Bản nháp v1 · Người viết: GD assistant (Claude) · Liên quan: `docs/GDD_CRYSTAL_FILL.md` (P1–P4, USP "khó mà công bằng"), `docs/DIFFICULTY_FORMULA.md` (bot ε, D★).

**Nhãn.** **[LT]** = lý thuyết/số liệu lấy từ notebook GD assistant (truy vấn 2026-11-29, có tên nguồn) · **[CF]** = đọc từ mã/config của game · **[GT]** = giả thuyết của tôi, giá trị khởi điểm để hiệu chỉnh bằng telemetry.
Không có dữ liệu người chơi thật của Crystal Fill, nên mọi con số hành vi là **[GT]**. Bot persona dùng để **so sánh tương đối và tìm điểm gãy**, không dùng để dự báo tuyệt đối.

---

## 0. Tóm tắt

| | |
|---|---|
| **Vấn đề** | Bot hiện tại (`casual` ẩu / `smart` giỏi, ε-hỗn hợp → D★) chỉ đo **kỹ năng chơi** (thắng hay thua). Nó không có kiên nhẫn, cảm xúc, ví tiền, thái độ với quảng cáo, nên không thấy được **churn**, **khó chịu vì quảng cáo**, **vòng xoắn bực bội**, hay **ví/booster** ra sao. |
| **Giải pháp** | Bọc bot kỹ năng hiện có bằng 5 lớp hành vi: nhịp thao tác · trạng thái cảm xúc · chính sách tài nguyên · chính sách quảng cáo · chính sách phiên. Mỗi **persona** là một bộ tham số cho 5 lớp đó. |
| **Danh mục** | **16 persona** chia 4 nhóm: kỹ năng/kiên nhẫn (7) · tài nguyên & tiền (5) · phiên & thói quen (3) · kiểm thử đặc biệt (1). Mục 4. |
| **Đầu ra** | Với mỗi persona × mỗi màn: tỉ lệ thắng lần đầu, số lần thử, thời gian, tiến độ lúc thua (suýt/xa), xác suất rời game (hazard), số quảng cáo, độ khó chịu (annoyance), ví xu. Mục 6. |
| **Mục "setup level để xem quảng cáo không khó chịu"** | Mục 5: 7 quy tắc + mô hình annoyance + tiêu chí đạt. |
| **Điểm cần xử lý trong game** | Luật `failNote/interRule` làm quảng cáo xen giữa đến **sớm hơn ở lần thắng ngay sau chuỗi thua** [CF] — nên kiểm bằng persona P07/P12 (mục 5.4). |

---

## 1. Vì sao cần bot "có cảm xúc" (cơ sở lý thuyết)

| Hạn chế của bot kỹ năng thuần | Bằng chứng | Nguồn (tên trong notebook) |
|---|---|---|
| **Che giấu phương sai**: trung bình 3,3 lần thử trông khỏe, nhưng một nửa người chơi qua ngay, nửa kia kẹt 15+ lần | [LT] | *Tóm tắt video Match 3 & Analytics* (Supercell); *Balance for 1,000 Levels* |
| **Vách đá churn**: bot chơi 30 lần thua không cảm xúc; người thật tích lũy nguy cơ bỏ, đặc biệt sau **15–20 lần thua liên tiếp** | [LT] | *Tóm tắt video Match 3 & Analytics* |
| **Chi tiêu tập trung ở lần thử đầu** để bảo vệ chuỗi thắng; **near-miss 90–95%** là lúc dễ trả tiền/xem ad nhất, **far-miss (<50%)** thì bỏ cuộc | [LT] | *Tóm tắt video Match 3 & Analytics* |
| **Capture slip / lỗi thao tác**: người thật rơi về thói quen cũ khi mẫu thị giác quen xuất hiện trong luật mới | [LT] | *The Design of Everyday Things* (Don Norman) |
| **Quá tải bộ nhớ làm việc**: casual xử lý thoải mái 3–5 mục; "nhiễu" làm khó giả tạo | [LT] | *Puzzle Game Magic Secrets* (Brett Taylor, GDC) |
| **Hợp đồng lòng tin**: thua do may rủi/thông tin ẩn làm mất niềm tin, nhất là người chơi kiểu Spike | [LT] | *Puzzle Game Magic Secrets*; *'Magic: the Gathering': 20 Years, 20 Lessons Learned* (Rosewater) |
| **"Data-informed, not data-driven"**: bot phải đi cùng playtest người (quy tắc 5 người) | [LT] | *Tóm tắt video Match 3 & Analytics*; *Design of Everyday Things* |

**Giới hạn lý thuyết cần nhớ.** (1) Notebook không nêu rõ phân loại Bartle bốn góc; nguồn có SDT (Competence/Autonomy/Relatedness), Four Keys to Fun (Lazzaro), Timmy/Johnny/Spike (Rosewater), Explorer (Burgess). (2) Ngưỡng "15–20 lần thua" là **trung bình thể loại match-3**, không phải của Crystal Fill. (3) Có quan điểm trái chiều về độ dài màn: màn ngắn (1–2 phút, nhiều điểm chạm kiếm tiền) so với màn dài (chi phí chìm, stake lớn — *Level Design Workshop: Designing Celeste*). Bot persona nên đo cả hai.

---

## 2. Kiến trúc bot persona (5 lớp bọc quanh bot hiện có)

```
                     ┌────────────── Persona (bộ tham số) ──────────────┐
 trạng thái màn ───► │ S Kỹ năng   → chọn nước đi (botMove 'smart'/'casual', ε, lỗi thao tác)
                     │ T Nhịp      → thời gian nghĩ + thao tác  → độ dài phiên
                     │ E Cảm xúc   → F bực, B chán, T tin, A khó chịu QC  (cập nhật mỗi sự kiện)
                     │ R Tài nguyên→ khi nào dùng booster / hồi sinh / mua; có tích trữ không
                     │ Q Quảng cáo → có xem QC thưởng không; chịu được bao nhiêu QC xen giữa
                     │ M Phiên     → số phiên/ngày, số màn/phiên, quay lại hay rời
                     └──► quyết định: đi tiếp · thử lại · dùng tài nguyên · xem QC · nghỉ · RỜI GAME
```

### 2.1 Lớp S — kỹ năng (đã có, thêm 3 núm) [CF + GT]
| Núm | Ý nghĩa | Hiện có? |
|---|---|---|
| `eps` | xác suất mỗi nước đi như bot ẩu (ε-hỗn hợp) | ✔ (`levelgen.js` ε, D★) |
| `slip` | xác suất thả nhầm vùng hợp lệ gần đó (ngón tay/capture slip) | ✘ thêm |
| `forgetPark` | xác suất quên xe trong ô chờ (không kéo ra dù đã có chỗ) | một phần trong bot 'casual' |
| `lookahead` | số nước nhìn trước (0 = tham lam, 2–3 = có kế hoạch) | ✘ thêm (bot giỏi hiện dùng heuristic cỡ vùng) |
| `explore` | xác suất cố ý đi nước "lạ" để thử hệ thống | ✘ thêm (P06) |

### 2.2 Lớp T — nhịp thao tác [GT]
Thời gian mỗi nước = `think + move`; `think` ~ log-chuẩn theo độ phức tạp (số lựa chọn hợp lệ). Mặc định hệ thống: 2,4 s/nước + 6 s/màn (công thức workbook) — là giá trị **trung bình**, persona đổi hệ số. Dùng để tính **độ dài phiên** và **giới hạn kiên nhẫn theo thời gian**.

### 2.3 Lớp E — mô hình cảm xúc (tối giản, đủ để sinh hazard) [GT, bám LT]
Mỗi người chơi ảo có: **F** bực bội (0–1), **B** chán (0–1), **T** lòng tin (0–1), **A** khó chịu quảng cáo (0–1).

| Sự kiện | Cập nhật |
|---|---|
| Thua | `F += gF · (1 + wFar·(1 − tiếnĐộ))` — **far-miss** (tiến độ <50%) tăng F mạnh hơn **near-miss** (≥90%) [LT near/far] |
| Thua liên tiếp lần k | `F += kF · k` (vách đá 15–20 lần với người trung bình) |
| Thua "vô lý" (bí dù đi đúng, hoặc quyết định phụ thuộc xe "?" chưa lộ) | `T −= gT` — chỉ persona nhạy với công bằng (P04) phản ứng mạnh |
| Thắng | `F ×= 0,5`; thắng màn **thở** (sau đỉnh) → `F = 0` |
| Cấu trúc màn lặp lại, không điều mới (cùng cỡ/cùng số màu/cùng cơ chế) | `B += gB` mỗi màn; gặp cơ chế mới hoặc đỉnh → `B ×= 0,3` |
| Xem QC thưởng đúng lúc cần (near-miss, hết ô) | `A −= nhỏ`; QC xen giữa ép buộc: `A += gA`; QC ngay sau lúc thua/bực: `A += gA·2` |
| Thời gian nghỉ | F, A giảm theo `exp(−t/τ)` |

**Hazard rời game** (xác suất bỏ ở điểm quyết định): `h = σ( aF·(F − F*) + aB·(B − B*) + aT·(1 − T − T*) + aA·(A − A*) − aR·cóĐườngThoát )`. `F*, B*, T*, A*` là ngưỡng chịu đựng của từng persona; `cóĐườngThoát` = có booster/QC/hồi sinh khả dụng (nguồn nói *không để người chơi thua >2 lần liên tiếp mà không gợi ý giải pháp*).

### 2.4 Lớp R — chính sách tài nguyên [GT, bám LT]
Tham số: `spendOnFirstTry` (dùng booster ở lần thử đầu để giữ chuỗi), `nearMissSpend` (chỉ chi khi tiến độ ≥ x), `hoard` (giữ ví tối thiểu), `useBoosterAtFail`, `reviveCoin/reviveAd/reviveFree`, `buyBundle` (điều kiện mua gói), `ladder` (ngưỡng ví để mua). Neo giá trị: người chơi quy giá xu ra **thời gian công sức** kiếm lại (nguồn: *Định giá Infinite Heart theo Gold*: `GoldValuePerHeart = (xu kiếm/phút)×10`); hoarder không chi khi giá > vài phút chơi.

### 2.5 Lớp Q — chính sách quảng cáo [CF + GT]
| Điểm chạm quảng cáo trong Crystal Fill [CF] | Persona điều khiển bằng |
|---|---|
| **Bảng thắng "COINS ×2"** từ màn 4, không giới hạn lượt (`win ad`) | `pWinAd` (xác suất xem) |
| **Hồi sinh ở Out of space** bằng QC thay vì xu | `pReviveAd` |
| **Refill tim** bằng QC | `pHeartAd` |
| **Daily Reward** bậc QC | `pDailyAd` |
| **QC xen giữa sau thắng**: từ màn 16, cứ 2 màn, cooldown 150 s (60 s từ màn 81); thua **không bao giờ** hiện QC; sau 2 lần thua liên tiếp (màn >16) lần **thắng kế tiếp** có thể hiện sớm hơn sau cooldown 60 s (`failNote/interRule`) | `interTol` (số QC xen giữa chịu được / phiên), `A` |
| **No Ads offer** sau QC xen giữa thứ 3 trong ngày | `pBuyNoAds` |

### 2.6 Lớp M — phiên [GT]
`sessionsPerDay`, `levelsPerSession` hoặc `minutesPerSession`, `returnProb(24h)` (nguồn: 73% người quay lại mở phiên 2 trong 24 giờ; nếu không quay lại trong 24 giờ, xác suất mở ngày kế chỉ ~4,8% — *Nâng cấp Meta Leaderboard Tối ưu LTV*, Paul Levchuk), `waitForLife` (có chờ hồi mạng không).

---

## 3. Cách đọc bảng persona

Mỗi persona có: **Động lực** (nguồn) · **Hành vi quan sát được** · **Phản ứng với độ khó** · **Churn khi…** · **Mục đích test trong Crystal Fill** · **Tham số khởi điểm** [GT]. Giá trị trong ngoặc là mặc định để bắt đầu; mọi chỗ ghi "—" nghĩa là không dùng.

**Hiệu chỉnh ε (cập nhật sau lần chạy đầu):** `DIFFICULTY_FORMULA` cho biết người thật thua ≈ 0,75 × bot ẩu (đo ở L15), nên người "trung bình" ≈ ε 0,75 và cao thủ ≈ ε 0,05. Bản nháp đầu đặt ε≈0,2 (gần bot giỏi) làm persona gần như không bao giờ thua; đã sửa trong bảng dưới và trong `personas.json`.

Ký hiệu tham số: `ε` ε-hỗn hợp · `P` patience = (thua liên tiếp tối đa / số lần thử mỗi màn tối đa / số nước tối đa mỗi màn chịu được) · `t` hệ số thời gian nghĩ.

---

## 4. Danh mục 16 persona

### Nhóm A — Kỹ năng và kiên nhẫn

#### P01 · Người mới lạ lẫm (FTUE newcomer)
| | |
|---|---|
| Động lực | Thử xem game có gì; chưa có mô hình tinh thần về luật |
| Hành vi | Thả sai vùng/xe sai nhiều; không hiểu ô chờ; theo tay chỉ; chạm lung tung khi tay chỉ biến mất |
| Phản ứng với độ khó | Thua ở L1–L10 là **lỗi onboarding**, không phải "khó" |
| Churn khi… | Không hiểu giá trị cốt lõi trong ~110 s; thua sớm trước khi hiểu luật; >50% người dùng rời sau phiên đầu (*Nâng cấp Meta Leaderboard Tối ưu LTV*, FTUE: các đỉnh rời ở 0 s, 10 s, 110 s) |
| **Test trong CF** | L1–L10: bài hướng dẫn, tay chỉ, bài thua + hồi sinh miễn phí lần đầu; thời gian tới nước đúng đầu tiên |
| Tham số | `ε 0,6→0,3` (giảm theo màn) · `slip 0,2` · `lookahead 0` · `t 2,0` · `P (2 / 3 / ∞)` · không dùng booster · `pWinAd 0,2` |
| Đạt khi | Thắng L1–L5 ≥ 95%; ≥ 90% đạt L10 trong 1 phiên; hazard phiên 1 thấp |

#### P02 · Người casual thư giãn (Zen decompressor)
| | |
|---|---|
| Động lực | Giải tỏa, "sắp xếp cho gọn"; phiên 1–5 phút (*Stories To Go*, "Starbucks test") |
| Hành vi | 5–10 màn/phiên, dùng ngón tay một tay, chú ý bị chia (xem TV/đi đường); bộ nhớ làm việc 3–5 mục |
| Phản ứng với độ khó | Chịu ≤3 lần thử/màn; hai đỉnh khó liên tiếp là nguyên nhân rời chính (*Balance for 1,000 Levels*: game thật gần như không xếp 2 màn khó liền nhau; màn sau đỉnh có số lần thử ≈ 0,48× đỉnh) |
| Churn khi… | Đỉnh khó liền nhau; quá tải ô chờ/xe "?"/xích cùng lúc; thao tác dài |
| **Test trong CF** | Nhịp răng cưa 15 màn; màn thở có thật sự thở không; số cơ chế/màn |
| Tham số | `ε 0,7` · `slip 0,05` · `lookahead 1` · `t 1,5` · `P (2 / 3 / 40 nước)` · booster khi bí `0,3` · `pWinAd 0,5` · `interTol 3/phiên` · phiên 6 màn, 2 phiên/ngày |
| Đạt khi | Thua lần đầu ≤ 25% ở Normal; không có 2 màn liền tiếp có P(thua) > 40% |

#### P03 · Người không kiên nhẫn (Impatient clicker) — *theo yêu cầu*
| | |
|---|---|
| Động lực | Phản hồi tức thì, nhịp nhanh; coi puzzle như đồ chơi, không như bài toán (nguồn: *Puzzle Game Magic Secrets*; *Design of Everyday Things* — capture slip, gulf of execution) |
| Hành vi | Hành động đầu tiên < 2 s sau khi vào màn; thả nhanh, thử-sai; bỏ qua hoạt ảnh nếu được; spam kéo-thả; dùng booster/hồi sinh ngay khi bí để khỏi nghĩ |
| Phản ứng với độ khó | Nhanh chóng thua hoặc kẹt trong vài giây; **không chịu màn nhiều nước đi** — màn dài và nhiều lượt kéo xe ra khỏi ô chờ làm "mệt" |
| Churn khi… | Màn có lời giải dài (số nước vượt ngưỡng), hoạt ảnh sóng tô dài không bỏ qua được, nhiều thao tác lặp (kéo xe ô chờ ra, nối xích), tải/reset chậm, mất >2 lần thử ở màn dài |
| **Test trong CF** | **Độ dài màn theo số nước & thời gian** (đặc biệt L100+ khi màn lớn hơn); thời gian hoạt ảnh sóng tô; tốc độ sóng "Như bản gốc" (D14); nút bỏ qua; xếp hàng thao tác khi sóng tô còn chạy (D158: thả khi sóng trước còn chạy) — **kiểm độ bền input**: kéo thả dồn dập không gây lỗi |
| Tham số | `ε 0,85` · `slip 0,10` · `lookahead 0` · `t 0,4` · `P (3 / 3 / 25 nước, 90 s)` · dùng booster khi bí `0,8` · `pWinAd 0,3` · `interTol 1/phiên` |
| Cảm xúc | `gB` cao với màn dài (B tăng theo số nước, không chỉ theo số màn); `F*` thấp (0,5) |
| Đạt khi | Thời gian trung vị mỗi màn ≤ 90 s ở Normal; ≥ 85% màn L11–L100 có số nước ≤ ngưỡng 25 hoặc có cách rút gọn (xe gộp, Magnet) |

#### P04 · Người chơi tinh tuý / cao thủ (Purist, "Spike")
| | |
|---|---|
| Động lực | Chứng minh năng lực, **Fiero** (Lazzaro: Hard Fun; Rosewater: Spike) |
| Hành vi | Nghĩ lâu rồi mới thả ("non-interactive play"); tránh booster vì cho là "gian"; ví xu phình to |
| Phản ứng với độ khó | Thích đỉnh khó *chính đáng*; sẵn sàng thử lại nhiều lần nếu thua là lỗi của mình |
| Churn khi… | **Vi phạm hợp đồng lòng tin**: thua do xe "?" buộc đoán, may rủi ẩn, hoặc đáp án cần "đọc xuyên nhiễu" (*Puzzle Game Magic Secrets*; *Magic 20 Years 20 Lessons*) |
| **Test trong CF** | **Trụ cột P4 "công bằng"**: tỉ lệ thua do "bí thật" so với "bí do đoán xe '?'"; màn Super có đường thắng đọc được không |
| Tham số | `ε 0,05` · `slip 0,01` · `lookahead 3` · `t 3,0` · `P (10 / 10 / ∞)` · không booster · `pWinAd 0,3` · `T*` cao (nhạy bất công) |
| Đạt khi | Bot này thua Hard ≥ 10%, Super ≥ 25% (đúng đích GDD §8.5); mọi thua đều có "đường thắng" cho bot lookahead |

#### P05 · Người cày dài / hardcore (Grinder, Burst)
| | |
|---|---|
| Động lực | Cam kết cao, chơi nhiều; chịu tài nguyên nặng |
| Hành vi | 30–60 màn/ngày; phiên dài; quay lại nhiều lần |
| Phản ứng với độ khó | Chịu 5–6 lần thử ở đỉnh (mức đỉnh của thể loại ≈ 5–6,5 lần — *Balance for 1,000 Levels*) |
| Churn khi… | **Hết nội dung / lặp lại**: cấu trúc phẳng, không cơ chế mới (CF hiện: phẳng từ L11, không cơ chế mới sau L81, thắng L100 về L1) |
| **Test trong CF** | Độ phủ nội dung L1–L100 và vòng lặp; B (chán) theo màn |
| Tham số | `ε 0,05` · `lookahead 2` · `t 1,0` · `P (12 / 8 / ∞)` · dùng booster khi đỉnh `0,5` · `pWinAd 0,7` · 4 phiên/ngày × 15 màn |
| Đạt khi | B < ngưỡng suốt L1–L100; có ≥ 1 yếu tố mới mỗi ≤ 30 màn |

#### P06 · Người tò mò, thử nhiều kiểu chơi (Explorer / "Johnny") — *theo yêu cầu*
| | |
|---|---|
| Động lực | **Biểu đạt/khám phá** (Lazzaro: Easy Fun; Rosewater: Johnny/Jenny; Burgess: Explorer — cố ý đi ngược gợi ý thiết kế) |
| Hành vi | Cố ý thử nước "lạ": cất xe sớm dù có chỗ đổ, thả vào vùng nhỏ để xem dư đi đâu, kéo xe khác thứ tự, bấm mọi booster/ô, đọc hết chữ; thử **mọi cơ chế mới** ngay màn giới thiệu |
| Phản ứng với độ khó | Thích đỉnh có cơ chế *mới*; chán đỉnh chỉ "siết số" (*Magic 20 Years* — Lesson 16: sợ nhàm hơn sợ khó) |
| Churn khi… | Chỉ có **một** chuỗi thắng cứng và mọi lệch hướng đều thua ngay; layout lặp không đổi |
| **Test trong CF** | (1) **Đa dạng chiến lược**: đếm số lời giải khác nhau/độ rộng lựa chọn ("tha lỗi") — nếu một chiến lược thống trị thì P1 chỉ là hình thức; (2) **độ bền luật**: tìm kẹt luật, khai thác, thua vô lý, lỗi tiền/booster (mutation test); (3) phản ứng tutorial khi đi lệch kịch bản |
| Tham số | `ε 0,6` + `explore 0,35` (chọn nước ít được chọn nhất) · `slip 0,05` · `lookahead 1` · `t 1,8` · `P (6 / 5 / ∞)` · bấm booster để xem `0,9` · `pWinAd 0,5` |
| Đầu ra riêng | số chiến lược khác biệt thắng được/màn; số trạng thái "lạ" dẫn tới kẹt; số khai thác phát hiện |
| Đạt khi | ≥ 3 chiến lược thắng khác biệt ở màn Normal; 0 khai thác/kẹt luật; tutorial không vỡ khi đi lệch |

#### P07 · Người dễ bực / "tilt" (frustration-prone)
| | |
|---|---|
| Động lực | Muốn thắng nhanh; cảm xúc điều khiển quyết định |
| Hành vi | Sau mỗi lần thua chơi **tệ hơn** (ε tăng theo F), thử lại ngay (rage-retry), bỏ sau vài lần |
| Phản ứng với độ khó | **Vòng xoắn**: thua → bực → thua tiếp; màn thở không kịp cứu nếu vào quá sớm |
| Churn khi… | 3–4 lần thua liên tiếp; far-miss; quảng cáo ngay sau chuỗi thua (hiệu ứng **reflective level** của Norman: bực ở cuối trải nghiệm làm hỏng đánh giá chung) |
| **Test trong CF** | **Chuỗi thua có tự dừng không** (hỗ trợ sau 2 lần thua, màn thở); thời điểm QC sau chuỗi thua (mục 5.4); bảng Out of space có "lối thoát" thấy được |
| Tham số | `ε = 0,6 + 0,3·F` · `slip 0,08` · `t 0,6` · `P (3 / 4 / ∞)` · `F*` 0,55 · dùng booster ở lần thua 2 `0,6` · `pReviveAd 0,6` · `pWinAd 0,3` |
| Đạt khi | Sau 2 thua liên tiếp: xác suất thắng lần 3 ≥ mốc đặt (ví dụ ≥ 50%); hazard < 15% ở mọi màn Hard |

#### P08 · Người cứng đầu, ngại nhìn hướng dẫn (stubborn / no-hint)
| | |
|---|---|
| Động lực | Tự lực, không muốn dùng tay chỉ/gợi ý/xem QC |
| Hành vi | Tắt gợi ý, không xem video hướng dẫn, thử đi một chiến thuật tới cùng dù sai |
| Phản ứng | Kẹt lâu ở một chiến thuật, ít khi đổi hướng; chịu số lần thử cao |
| Churn khi… | Không có cách tự gỡ (không rõ vì sao thua), kẹt >8 lần |
| **Test trong CF** | **Telegraph**: thua có "đọc lại" được không (ô chờ đỏ, xem trước, màn hình thua); tay chỉ chỉ hiện khi cần |
| Tham số | `ε 0,25` · `lookahead 1` · `ruttin = 0 (không đổi chiến thuật 60% số lần)` · `P (8 / 8 / ∞)` · không booster · `pWinAd 0,2` |

### Nhóm B — Tài nguyên và tiền

#### P09 · Người cày chay, tích góp, không tiêu tài nguyên (Hoarder / Grinder-chay) — *theo yêu cầu*
| | |
|---|---|
| Động lực | An toàn, tích lũy; sợ dùng bây giờ thì không còn khi tệ hơn ("Final Fantasy 99 Hi-Potions", Burgess; *Định giá Infinite Heart theo Gold*) |
| Hành vi | **Không bao giờ** dùng xu/booster/hồi sinh có phí; chỉ dùng hồi sinh **miễn phí** lần đầu; chịu thua rồi thử lại; **thu hết** xu từ Daily Reward, Collection và QC thưởng |
| Phản ứng với độ khó | Chịu 8–12 lần thua trước khi tiêu thứ đã tích |
| Churn khi… | **Màn không thể thắng nếu không dùng consumable** (coi game "ăn tiền"); hết mạng phải chờ quá lâu; ví phình mà không có thứ gì đáng mua (kinh tế lạm phát) |
| **Test trong CF** | (1) **Đường miễn phí có thông được không**: tỉ lệ màn thắng được bằng kỹ năng thuần + mạng hồi tự nhiên; (2) thời gian chờ hồi mạng tích lũy; (3) **lạm phát ví** — xu tích bao nhiêu sau 100 màn, có sink đáng mong muốn không (booster ở ngưỡng giá nào thì họ mua) |
| Tham số | `ε 0,55` · `lookahead 2` · `t 1,5` · `P (10 / 10 / ∞)` · `spend 0` (trừ khi ví > ngưỡng `hoard = 3000` xu) · `pWinAd 0,95` · `pDailyAd 1,0` · `pHeartAd 0,8` · `pReviveAd 0` |
| Đầu ra riêng | số lần thử/màn khi không tiêu; thời gian chờ mạng; ví theo màn; tỉ lệ màn "buộc phải dùng consumable" (= 0 là đạt) |
| Đạt khi | Thắng ≥ 95% màn Normal, ≥ 70% màn Hard **không dùng** xu/booster; ví tăng nhưng có ≥ 1 sink hấp dẫn trước L50 |

#### P10 · Người xem quảng cáo nhiều (Ad-farmer) — *theo yêu cầu*
| | |
|---|---|
| Động lực | Đổi thời gian lấy tài nguyên; tối đa hoá xu/booster/mạng mà không tốn tiền |
| Hành vi | Xem QC "COINS ×2" **mọi** bảng thắng; hồi sinh bằng QC; refill tim bằng QC; Daily Reward bậc QC; mục tiêu **2–4 QC/phiên** (mức khuyến nghị) hoặc hơn |
| Phản ứng với độ khó | Tỉ lệ thắng không quan trọng bằng "mỗi QC có đáng không" |
| Churn khi… | **Khó chịu tích lũy** (A cao): QC dài/không bỏ qua được, QC lỗi/tải chậm, QC ép buộc dồn dập, giá trị nhận được quá nhỏ, hoặc QC hiện **ngay lúc vừa thua** (nguồn: *Design of Everyday Things* — "backseat driver"; quá nhiều thông báo → bị bỏ qua/tắt) |
| **Test trong CF** | **Annoyance** theo mục 5.3; số QC/phiên; tỉ lệ QC thưởng so với QC xen giữa; kiểm `rvBackup` (QC thưởng lỗi → QC xen giữa dự phòng: người chơi vẫn nhận quà) |
| Tham số | `ε 0,65` · `P (6 / 5 / ∞)` · `pWinAd 0,95` · `pReviveAd 0,9` · `pHeartAd 0,9` · `pDailyAd 1,0` · `interTol 6/phiên` · `A*` 0,7 · 3 phiên/ngày |
| Đạt khi | A < A* suốt L1–L100; opt-in QC thưởng ≥ 60% (mục tiêu benchmark nội bộ); churn sau QC ≤ baseline |

#### P11 · Người ghét quảng cáo (Ad-averse)
| | |
|---|---|
| Động lực | Chơi liền mạch; coi QC xen giữa là xâm phạm |
| Hành vi | Không bao giờ opt-in QC thưởng; thoát/ tắt app khi QC xen giữa đến; cân nhắc mua No Ads |
| Churn khi… | QC xen giữa sớm (trước L16), dồn, ngay sau thua; nhiều hơn mức tol |
| **Test trong CF** | Nhịp QC xen giữa (từ L16, mỗi 2 màn, 150 s → 60 s sau L80); **thời điểm No Ads offer** (`noAdsOffer`: sau QC xen giữa thứ 3 trong ngày; từ ngày 4 có thêm lần 2 sau QC thứ 6) có hiện đúng lúc cao điểm khó chịu không |
| Tham số | `interTol 2/phiên` · `A*` 0,4 · `gA` ×1,5 · `pWinAd 0` · `pBuyNoAds` tăng theo A (0 → 0,3) · `ε 0,65` |
| Đạt khi | Hazard do QC < 5%/màn; `pBuyNoAds` cho thấy offer hiện khi A vừa vượt 0,5 (không quá muộn, không quá sớm) |

#### P12 · Người "suýt thắng" tiêu tiền (Near-miss / loss-averse streaker)
| | |
|---|---|
| Động lực | Sợ mất chuỗi thắng; **chi nhiều nhất ở lần thử đầu** và khi tiến độ 90–95% (*Tóm tắt video Match 3 & Analytics*) |
| Hành vi | Hồi sinh/booster ở Out of space nếu gần xong; bỏ cuộc nếu quá xa; không chi khi chắc thắng |
| Phản ứng | Hài lòng nếu thua "suýt"; **bực** nếu thua "xa" mà vẫn bị mời mua |
| Churn khi… | **Far-miss fatigue**: nhiều lần thua với <50% tiến độ; liên tục bị mời mua vô vọng |
| **Test trong CF** | **Phân bố tiến độ lúc thua** (đã tô bao nhiêu % ô khi Out of space): bao nhiêu thua là near-miss (≥90%) — đó là các cơ hội QC/hồi sinh có giá trị; hồi sinh 1 ô (ô 6, 7) có đủ cứu near-miss không; Special Revive Offer ($1,99, từ L10) có hiện lúc near-miss không |
| Tham số | `ε 0,65` · `spendOnFirstTry 0,6` (booster lần đầu ở màn Hard) · `nearMissSpend ≥ 0,9` · `farMissSpend 0` · `pReviveAd 0,8` · `reviveCoin 0,5` (nếu ví ≥ 900) · `P (6 / 6 / ∞)` · `buyBundle` khi near-miss + ví < 900 `0,15` |
| Đạt khi | ≥ 50% lượt thua ở Hard là near-miss; revive thành công cứu ≥ 70% near-miss |

#### P13 · Người chi tiền (Dolphin / Whale)
| | |
|---|---|
| Động lực | Tiện lợi, tiến nhanh, địa vị |
| Hành vi | Mua Starter Pack (sau 15 lần thắng), Special Revive Offer, bundle; dùng booster tự do; ít nhạy với độ khó, **nhạy với giá trị** |
| Churn khi… | **Cảm giác pay-to-win ép buộc**; offer không đúng thời điểm; chi nhưng màn kế vẫn quá khó |
| **Test trong CF** | Lịch mở gói (Starter, offer, No Ads) với ví và tiến độ thực; "sau khi chi, màn kế có tệ không" (hazard sau mua) |
| Tham số | `ε 0,15` · `spend 0,9` (dùng ngay khi có) · `buyBundle` khi khả dụng `0,5` · `pWinAd 0,2` · `interTol 2` · phiên dài |
| Đạt khi | Hazard sau mua ≤ baseline; đường thắng miễn phí vẫn đủ (P09 đạt) |

### Nhóm C — Phiên và thói quen

#### P14 · Người chơi bị ngắt quãng (interrupted)
| | |
|---|---|
| Hành vi | Thoát giữa màn (cuộc gọi, tin nhắn), quay lại sau 30 s–vài giờ |
| **Test trong CF** | Lưu/tiếp tục ván dở (`resume.js`): trạng thái đúng sau thoát; **mất tim khi thoát giữa màn?** (thoát = thua?) |
| Tham số | `quitMidLevel 0,12/màn` · `returnAfter ~ lognormal` · `ε 0,3` |
| Đạt khi | 0 mất trạng thái; không phạt oan |

#### P15 · Người quay lại sau thời gian nghỉ (lapsed returner)
| | |
|---|---|
| Hành vi | Nghỉ 3–14 ngày rồi quay lại; kỹ năng "gỉ" (ε tăng), quên luật cơ chế |
| **Test trong CF** | Màn tiếp theo có quá khó với người "gỉ"? có nhắc lại cơ chế? Daily Reward/offer chào mừng |
| Tham số | `ε = ε0 + 0,15` trong 3 màn đầu · `t 1,6` · `P (4 / 4 / ∞)` · `returnProb` theo cửa sổ 24 giờ |

#### P16 · Người sưu tầm tranh / hoàn thiện (Collector)
| | |
|---|---|
| Động lực | Muốn xem bức tranh hoàn chỉnh; hài lòng ở khoảnh khắc hé lộ (P3) |
| Hành vi | Chơi chậm để thấy từng sóng; chơi tiếp để đủ trang Collection; không nhạy với độ khó nếu tranh đẹp |
| **Test trong CF** | Hiệu quả của **thưởng tranh/Collection** (mỗi 9 màn): chuỗi màn giữ họ tới trang kế; tranh có chủ thể nhận ra được (bài 3 giây) |
| Tham số | `ε 0,25` · `t 2,2` · `P (6 / 6 / ∞)` · `pWinAd 0,5` · `B*` thấp nếu tranh lặp phong cách |

---

## 5. Setup level để người chơi xem quảng cáo mà không khó chịu — *theo yêu cầu*

### 5.1 Nguyên lý (từ notebook) [LT]
| # | Nguyên lý | Nguồn |
|---|---|---|
| 1 | **QC thưởng đặt ở khoảnh khắc khao khát cao**: màn Out of space/pre-lose (cứu thua) và màn thắng (nhân đôi thưởng). Mục tiêu opt-in > 60%, 2–4 QC thưởng/phiên | benchmark nội bộ (breakdown game puzzle khác của công ty) |
| 2 | **QC ép buộc chỉ sau thắng**, khi về menu hoặc sau chu trình hoàn chỉnh; **không** giữa màn, **không** trước màn khó, **không** ngay lúc thua | cùng nguồn; *Design of Everyday Things* (bực cuối trải nghiệm hỏng đánh giá chung) |
| 3 | **Near-miss 90–95%** là lúc QC/hồi sinh "có giá trị"; far-miss (<50%) làm QC thành vô nghĩa và khó chịu | *Tóm tắt video Match 3 & Analytics* |
| 4 | **Không để thua >2 lần liên tiếp** mà không đưa giải pháp (QC thưởng cứu, giảm giá booster, hỗ trợ ngầm) | benchmark nội bộ; Supercell (dynamic difficulty "khéo để không đoán được") |
| 5 | **Đỉnh khó đơn lẻ + màn thở**; không đặt QC dày vào vòng thử của màn khó; để phần thưởng/QC rơi vào chiến thắng ngay sau | *Balance for 1,000 Levels*; benchmark nội bộ |
| 6 | **Nếu người chơi vừa xem QC thưởng, bỏ QC xen giữa của lượt đó** (đừng phạt người đã chủ động xem) | benchmark nội bộ |
| 7 | **Minh bạch tiến độ**: nếu có giai đoạn ẩn khiến người chơi không biết mình xa mục tiêu bao nhiêu thì họ ngại trả tiền/xem QC | *Tóm tắt video Match 3 & Analytics* (Best Fiends: thanh % rõ làm tiêu dùng tăng) |
| 8 | **Giai đoạn đầu miễn QC** (L1–L5 không QC; QC thưởng từ ~L5; QC xen giữa từ ~L7) và **nhịp thưa** (1 QC/2–3 màn đầu, tăng dần) | benchmark nội bộ |
| 9 | Phản đề: **thông báo độ khó công khai** (King gắn nhãn "Hard/Super Hard" trên nút Start) giúp chấp nhận vì người chơi biết sẽ có màn thở | *Balance for 1,000 Levels* |

### 5.2 Đối chiếu với Crystal Fill hiện tại [CF]
| Nguyên lý | Hiện trạng CF | Nhận xét |
|---|---|---|
| 8 Miễn QC sớm | QC xen giữa từ **L16** (muộn hơn benchmark L7: thận trọng, thu ít); bảng thắng QC ×2 từ **L4** | Bảo thủ; kiểm hazard P01 |
| 2 QC xen giữa chỉ sau thắng | **Thua không bao giờ hiện QC** | Đúng nguyên lý |
| 4 Hai thua liên tiếp → có lối | Out of space có hồi sinh (miễn phí lần đầu; sau đó 900 xu/QC); **chưa thấy** "hỗ trợ ngầm sau k lần thua" | Thiếu — đề xuất P07/P09 kiểm |
| 6 Xem QC thưởng thì bỏ QC xen giữa | **Đã có**: lượt thắng đã xem "COINS ×2" thì không hiện QC xen giữa (`interOnX2Skip` luôn đúng, `horus.js`), và không có QC xen giữa trong `rewardedGrace` = 200 s sau QC thưởng | Đúng nguyên lý; persona P10 xác nhận không dồn QC |
| 1 QC thưởng ở Out of space + thắng | Có (hồi sinh, ×2) | Đúng |
| 3 Near-miss | **Chưa đo phân bố tiến độ lúc thua** | Việc P12 |
| 5 QC dày vào vòng thử màn khó | QC xen giữa theo thắng, không theo màn khó | Kiểm P07 |

### 5.3 Mô hình annoyance A cho bot [GT]
`A` (0–1) tích lũy theo sự kiện, decay theo thời gian nghỉ:

| Sự kiện | ΔA (mặc định) |
|---|---|
| QC xen giữa sau thắng, bình thường | `+0,10` |
| QC xen giữa khi tiến độ gần đây xấu (≥ 2 thua trong 5 phút) | `+0,25` |
| QC xen giữa dài/không bỏ qua được (> 15 s) | `+0,05/ 5 s` thêm |
| QC lỗi, tải chậm (> 3 s chờ) | `+0,15` |
| **Hai QC liên tiếp trong < 90 s** | `+0,20` |
| QC thưởng chủ động, giá trị cao (near-miss/revive cứu được) | `−0,05` |
| QC thưởng chủ động, giá trị thấp | `+0,03` |
| Thắng màn thở / Daily Reward | `−0,10` |

`p(opt-in QC thưởng) = σ( kV·giáTrịNhậnĐược − kC·chiPhíThờiGian − kA·A )`. Persona khác nhau ở `kV, kC, kA, A*`.

### 5.4 Điểm cần kiểm riêng — QC sau chuỗi thua [CF]
Luật `failNote/interRule`: từ màn >16, **lần thua thứ 2 liên tiếp** ghi mốc `failArm`; **lần thắng kế tiếp** sẽ được hiện QC xen giữa sớm hơn (sau cooldown 60 s thay vì 150 s). Thua không hiện QC. Về lý thuyết đây là "QC sau thắng" (đúng nguyên lý 2), nhưng **thắng ngay sau chuỗi thua là lúc F cao vừa hạ**; nếu QC hiện ngay thì có thể bị cảm nhận như "bị phạt thua". **Phép thử:** chạy P07 và P11 ở màn >16 với/không bật luật này; so hazard sau QC và A. Nếu hazard tăng → hoãn QC một màn hoặc thay bằng offer hữu ích (booster miễn phí/QC thưởng tự nguyện).

### 5.5 Tiêu chí đạt "QC không khó chịu" [GT]
| Chỉ số | Đạt |
|---|---|
| Opt-in QC thưởng (P10, P12) | ≥ 60% |
| QC thưởng/phiên (P10) | 2–4 (không ép nhiều hơn 6) |
| A đỉnh của P02/P10 | < A* của từng persona suốt L1–L100 |
| Hazard ngay sau QC xen giữa so với baseline cùng màn | không tăng > 2 điểm % |
| Tỉ lệ thua near-miss ở màn Hard (P12) | ≥ 50% |
| Số lần thua liên tiếp tối đa của P09 không tiêu | ≤ 6 ở Normal, ≤ 12 ở Hard/Super |

---

## 6. Đầu ra và bảng đối chiếu persona × câu hỏi thiết kế

### 6.1 Số đo mỗi (persona × màn)
Thắng lần đầu · số lần thử trung vị / p90 · thời gian & số nước · **tiến độ lúc thua** (phân bố, near/far-miss) · ô chờ đỉnh · điểm chọn hiểm đã đi · hazard rời game · F/B/A đỉnh · số booster/hồi sinh/QC dùng · ví xu · **số đường thắng khác biệt** (P06).

### 6.2 Persona nào trả lời câu hỏi nào

| Câu hỏi thiết kế | Persona chính |
|---|---|
| FTUE có giữ chân không? | P01, P15 |
| Đường độ khó có răng cưa lành mạnh? | P02, P07 |
| Màn có quá dài/mệt? | **P03** |
| Công bằng (USP)? | P04, P08 |
| Hết nội dung/lặp? | P05, P16 |
| Chiến lược/robustness của luật? | **P06** |
| Vòng xoắn bực bội? | P07 |
| Đường miễn phí thông không? Kinh tế lạm phát? | **P09** |
| QC có khó chịu? | **P10, P11** |
| Near-miss, hồi sinh, offer thua | P12, P13 |
| Lưu/tiếp tục ván, quay lại | P14, P15 |

---

## 7. Kế hoạch triển khai [GT]

| Bước | Việc | Đầu ra |
|---|---|---|
| 1 | Chốt danh mục + tham số khởi điểm (tài liệu này) → chủ dự án duyệt | file này |
| 2 ✔ | **Đã cài v1 (2026-11-29)** — `tools/levelgen/lab/persona/` : `personas.json` (16 bộ tham số), `persona-bot.cjs` (bọc `Generator.botMove`, thêm `slip`, `lookahead`, `explore`, nhịp T), `session-sim.cjs` (chuỗi màn L1→L100 với tim, xu, booster, QC, hazard) — **tái dùng bộ mô phỏng QC thật** trong `js/horus.js` (mô phỏng bằng luật `interRule + failNote`) | bộ mô phỏng |
| 3 ✔ | Đã chạy **đủ 16 persona** (P01–P16) + tham chiếu P00 trên 100 màn, 60 người ảo/persona, kèm 4 kịch bản đổi lịch QC và kiểm độ nhạy | `report/persona/PERSONA_SIM_v1.md` |
| 4 | Bổ sung số đo **tiến độ lúc thua** (cần hook trong `Rules`/bot) cho P12 | phân bố near/far-miss |
| 5 | Hiệu chỉnh bằng telemetry thật sau soft-launch (thay `[GT]`), và 8–10 người playtest theo quy tắc "5 người" | tham số v2 |
| 6 | Cổng phát hành level: mỗi màn mới phải qua bộ persona rút gọn (P02, P03, P04, P09) | cổng QA |

**Quy tắc dùng kết quả.** Chỉ so sánh **tương đối** (màn A vs màn B, trước vs sau chỉnh). Phát hiện của bot phải được **xác nhận bằng người** trước khi đổi đường độ khó hay lịch QC. Báo cáo luôn nêu phương sai (p90), không chỉ trung bình.

---

## 8. Nguồn trong notebook GD assistant (đã truy vấn 2026-11-29)

*Puzzle Game Magic Secrets* (Brett Taylor, GDC) · *The Design of Everyday Things* (Don Norman) · *'Magic: the Gathering': 20 Years, 20 Lessons Learned* (Mark Rosewater) · *(PDF) Designing For Ludonarrative Harmony* (Lazzaro, Four Keys to Fun) · *Joel Burgess: GDC 2011 — Motivating Players in Open World Games* · *Balance for 1,000 Levels: What the Sine Formulas Actually Draw* (Michael Khripin) · *Tóm tắt video Match 3 & Analytics* (Supercell) · *Nâng cấp Meta Leaderboard Tối ưu LTV* · *Tối ưu thiết kế leaderboard thành sheet* · *Định giá Infinite Heart theo Gold* · *Stories To Go: Narrative Design for Mobile Games* · *Level Design Workshop: Designing Celeste* · *Level Design for Combat — NLD Originals* (SDT, Worch) · *PlayUK Salon 7 — The Level Design of Fall Guys*.
Một số nguồn là tài liệu nội bộ về game khác của công ty (đánh dấu "benchmark nội bộ"); nội dung chi tiết không chép vào đây.

## 9. Câu hỏi mở

| # | Câu hỏi | Người quyết |
|---|---|---|
| Q1 | Duyệt danh mục 16 persona, hay rút còn bộ đầu tiên (P03, P06, P09, P10, P12 + P02, P04, P07)? | Chủ dự án |
| Q2 | Có cho phép đổi luật `failNote/interRule` (QC sớm sau chuỗi thua) nếu persona cho thấy hazard tăng? | Chủ dự án + monetization |
| Q3 | Có thêm "hỗ trợ ngầm" sau 2–3 lần thua (dynamic assist) vào game không? (nguồn khuyên, nhưng phải khéo để không bị khai thác) | Chủ dự án |
| Q4 | Có thể lấy telemetry thật (D1/D7, lần thử/màn, QC/phiên) để hiệu chỉnh tham số `[GT]` khi nào? | Kỹ thuật / vận hành |

## 10. Kết quả v1 và điều rút ra (2026-11-29)

Báo cáo đầy đủ: `report/persona/PERSONA_SIM_v1.md`. Công cụ: `tools/levelgen/lab/persona/` (`persona-sim.cjs`, `personas.json`, `report.cjs`; chạy `node lab/persona/persona-sim.cjs --levels 1-100 --runs 60`). Chỉ **đọc** repo game; tất định theo seed.

| Phát hiện | Ý nghĩa |
|---|---|
| Người trung bình (ε 0,75) thắng ngay lần đầu 92–100% ở mọi dải | Với 5 ô mở sẵn, **độ khó gần như không gây bực**; trụ cột P2 và USP "khó mà công bằng" chưa được giữ lời hứa (khớp GDD §8.8) |
| Lượt thua: suýt thắng (≥90%) chỉ ~6%, xa (<50%) ~42% | Lời mời hồi sinh/QC đa số rơi vào far-miss, trái nguyên lý near-miss ở mục 5.1; cần **đo tiến độ lúc thua trong game thật** |
| Trong mô hình, QC xen giữa là nguồn rời game chính | Biên độ phụ thuộc hằng số khó chịu [GT]: giảm một nửa thang thì khoảng cách co lại rõ; chỉ dùng để chọn kịch bản đáng A/B |
| P06 tò mò: nửa số người ảo hết mạng | Hệ mạng phạt hành vi thử nghiệm; kết quả là cận trên vì bot tò mò dùng nước ngẫu nhiên mạnh tay |
| P03 không kiên nhẫn: rời vì "chán" khi màn dài ra (≈12 nước ở L1–10 → ≈41 nước ở L71–100) | Độ dài màn là nguy cơ thật khi cỡ tranh/xe tăng |

**Cả 16 persona đã cài** (P01, P05, P08, P13–P16 thêm sau lần chạy đầu). Hành vi mô hình hoá: P08 lặp lại đúng chiến thuật vừa thua (70%) · P13 mua Special Revive Offer / Starter Pack theo xác suất giả định · P14 ngắt giữa màn (không kiểm được lưu/tiếp tục ván dở) · P15 nghỉ ~4 ngày giữa phiên, kỹ năng gỉ 3 màn · P16 hưởng thưởng Collection nhiều hơn.

**Hai khoảng trống đã đóng (cùng ngày):**
- **P14 lưu/tiếp tục ván dở** — kiểm trực tiếp trên `js/resume.js` thật (`lab/persona/resume-test.cjs`): 1.800/1.800 ca khớp từng byte và chơi tiếp y hệt, gồm cả ván ở bảng thua (176) và sau hồi sinh (119); 1.000/1.000 bản lưu bị phá trả `null` không ném lỗi; `Resume.sig` ổn định. **Còn lại cần trình duyệt:** logic ghi/bỏ bản lưu và mất tim khi thoát nằm ở `js/game.js` (chú thích `horus.js`: thoát màn không phải thua).
- **P05 hết nội dung** — mô phỏng 200 màn với vòng lặp L31–100 (`--loop`): sau L100 người cày nhiều bắt đầu rời vì chán (13/60 so với 0/60 ở 100 màn đầu), xác nhận cần nội dung mới sau L100.

**Chưa mô hình:** booster, hướng dẫn màn 1–3, Daily Reward, gói coin/bundle lớn, offer ngoài Special Revive/Starter. **Phiên bản kế:** thêm đo `tiến độ lúc thua` vào game thật qua telemetry, hiệu chỉnh `[GT]` bằng dữ liệu, và đo lại sau khi dựng lại đường độ khó (GDD §8.5).

## 11. Kiểm chứng bằng người thật: A/B lịch quảng cáo (tra notebook GD assistant, 2026-11-29)

Mô phỏng persona chỉ **chọn kịch bản đáng thử**; kết luận về quảng cáo phải được xác nhận bằng người thật. Thiết kế dưới đây là **lý thuyết [LT]** từ notebook, chưa áp dụng vào dự án.

| Hạng mục | Khuyến nghị | Nguồn (tên trong notebook) |
|---|---|---|
| Nhóm thử | **Cài mới, chia ngẫu nhiên** (ví dụ nhóm đối chứng 1 QC/3 màn thắng so với nhóm thử 1 QC/2 màn); người cũ đã quen ít QC sẽ coi tăng nhịp là bị phạt | *The Design of Everyday Things* (Norman, tầng phản xạ) |
| Điều khiển | Nhịp QC đặt ở **Remote Config + công tắc tắt** (CF đã có khoá `ads_*`), rollback ngay khi chỉ số xấu | *SDD – Tracking / Event / Analytics (TEMPLATE)*; *Nâng cấp Meta Leaderboard Tối ưu LTV* |
| Chỉ số chính | **D1, D7, D14** (mệt vì QC tích lũy qua nhiều phiên, D1 một mình chưa đủ); thêm D0 thời gian chơi, số phiên/ngày | *Tóm tắt video Match 3 & Analytics*; *You Only Pitch Once* |
| Cửa sổ 24 giờ | 73% người quay lại mở phiên 2 trong 24 giờ (48% trong 8 giờ); lỡ cửa sổ thì xác suất mở ngày sau còn ~4,8% → theo dõi tỉ lệ quay lại phiên 2 | *Nâng cấp Meta Leaderboard Tối ưu LTV* |
| Chốt chặn | **Ma trận góc phần tư** (QC/tài nguyên tiêu so với rời 3–7 ngày): nếu thêm QC đẩy các nhóm màn vào "rời cao, tương tác thấp" thì **dừng nhánh thử**; QC chỉ ở màn thắng/về menu | *Tóm tắt video Match 3 & Analytics*; *Tối ưu thiết kế leaderboard thành sheet* |
| Cỡ mẫu | Retention/thời gian chơi: **≥ 5.000–10.000 người mỗi nhánh**; doanh thu (ARPU/LTV): **hàng chục nghìn** | *You Only Pitch Once* (Dunn) |
| Thời gian | **14–21 ngày** để D7/D14 chín và qua chu kỳ cuối tuần; **không kết luận sau 3 ngày** (doanh thu QC tăng ngay vì lượng QC, trong khi D7/D14 giảm âm thầm) | *You Only Pitch Once*; *Design of Everyday Things* (hạn chế A/B) |
| Trung bình vs phương sai | Báo cáo **p90 / số người vượt 15–20 lần thua liên tiếp**, không chỉ trung bình; hai nhóm cùng trung bình có thể trải nghiệm ngược nhau | *Tóm tắt video Match 3 & Analytics* (mục 4) |
| Định tính | Kèm **5 người chơi thử** (quan sát thở dài/bực khi gặp QC) — thấy trong 30 phút cái mà D14 báo sau vài tuần | *The Design of Everyday Things* (chương 6, Nielsen) |

**Giới hạn lý thuyết cần nhớ.** A/B kiểu leo đồi dễ tìm cực đại cục bộ (thêm 8% lượt QC) mà bỏ lỡ việc cả trải nghiệm có làm xa lánh người chơi hay không (Norman); "data-informed, không data-driven" (Supercell). Cỡ mẫu ở trên là chuẩn nhà phát hành, **chưa tính cho tập người dùng thực tế của Crystal Fill** — cần ước lượng theo lượng cài đặt thực.

**Liên hệ với kết quả mô phỏng.** Kịch bản đáng đưa vào A/B đầu tiên (mục 6 của báo cáo): *QC xen giữa mỗi 3 màn* và *cooldown 300 s*, vì chúng thay đổi nhẹ và giữ nguyên nguyên lý "chỉ sau thắng"; *bỏ hẳn QC xen giữa* chỉ dùng làm cận tham chiếu, không phải kịch bản kinh doanh.

### 10b. What-if luật 4 ô mở (2026-11-29, báo cáo mục 6c)

Chạy bộ persona với `--cfg openSlots=4` (đúng luật lúc đo/bake màn) thay vì 5 ô hiện tại: người trung bình thắng ngay lần đầu **93% → 74%** ở L31–100 (thua ~7% → ~26%). Đích GDD §8.5 cho Normal là thua 8–18% nên **5 ô quá dễ, 4 ô quá khó; đích nằm giữa** → chỉnh bằng slack/cấu trúc màn, không bằng số ô cả game. Tỉ lệ thua "suýt" gần như không đổi (~10%) dù số lượt thua tăng nhiều lần: near-miss là vấn đề cấu trúc (tràn ô giữa màn), cần đo thật bằng bản vá telemetry. Dùng làm đầu vào cho việc dựng lại đường độ khó; chưa phải quyết định.
