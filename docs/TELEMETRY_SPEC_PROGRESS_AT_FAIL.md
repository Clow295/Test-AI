# Đặc tả tính năng: đo "tiến độ lúc thua" (near-miss / far-miss) trong game thật

Ngày 2026-11-29 · Bản nháp để duyệt · Định dạng theo mẫu "Feature Design" của `gd-assistant` · **Chưa áp dụng vào repo game.** Bản vá đã làm sẵn và kiểm tra: `tools/telemetry-patch/progress-at-fail.patch` (mục 7).

> **Cập nhật cùng ngày sau khi đọc mã:** `js/tracking.js › gameEnd` **đã ghi sẵn** `progress` (= `round(100 × filledCount / total)` lúc kết thúc lượt, thắng = 100) và `lose_reason` trong sự kiện `game_end`. Nên `prog_final` ở dưới **đã có** (tên `progress`), và chỉ còn thiếu **tiến độ ở lần Out of space ĐẦU** (`prog_first`), số ô chờ và số lần hồi sinh. Bản vá vì thế nhỏ hơn dự kiến ban đầu.

Nhãn: **[SỐ]** đo/đọc từ mã hoặc dữ liệu · **[LT]** lý thuyết từ notebook GD assistant · **[GT]** giả thuyết.

## Trạng thái thực thi — 2026-11-29

**Đã áp dụng local** vào repo game `/home/longvv/Project/crystal-fill-sort-puzzle`, chưa commit/push/deploy. Mục 7 và các câu “chưa áp dụng/chờ duyệt” bên dưới mô tả bản nháp trước khi người dùng yêu cầu “check và tiếp tục tiến trình”; trạng thái hiện tại theo mục này và [README bản vá](../tools/telemetry-patch/README.md).

- `game_end` thêm `prog_first`, `slots_first`, `revives` khi lượt đã từng vào nhánh thua thật; không thêm `prog_final` hoặc sự kiện `out_of_space`. `progress` cũ vẫn ghi cho win/lose/quit/retry. Khi phân tích lượt thua, lọc `game_result=lose`; quit/retry sau fail cũng có các field mới.
- `progFirst`/`slotsFirst` được lưu và khôi phục qua `Track.snapPlay`/`resumePlay`. Snapshot cũ thiếu field không thể phục hồi tiến độ lần thua đầu trong quá khứ.
- `revives` hiện là `state.upper` (số ô hồi sinh đã thêm), có thể bao gồm ô tutorial, không đếm mở `adLocked` legacy và không phân loại free/ad/coin. Không dùng làm số lần hồi sinh trả phí. Không thêm cờ tutorial mới; nhánh fail tutorial có `return` được bỏ qua, cần lọc màn tutorial khi phân tích.
- Parent đã đọc diff và chạy lại regression Node: giữ lần fail đầu qua hai revive, reset ván mới, win sau revive=100, quit/retry, tutorial, resume/snapshot cũ, progress=0, SDK giả lỗi đều PASS. Kiểm cú pháp, `git diff --check` và reverse-check patch đều PASS. Test dùng stub UI/Rules/SDK; chưa chạy lại browser E2E cho bản có snapshot, chưa xác minh dashboard thật nhận field.
- Các thay đổi có sẵn của `config.js`, `edit-tool.js`, `generator.js` được giữ nguyên; không đổi luật 5 ô hay bake lại level.

## 1. Overview và Purpose

**Vấn đề.** Mô phỏng persona (`report/persona/PERSONA_SIM_v1.md`) cho thấy trong lượt thua của bot, chỉ ~5% là "suýt thắng" (≥90% tiến độ) và ~43% là "xa" (<50%). Nếu người thật cũng vậy thì lời mời hồi sinh/QC phần lớn rơi vào lúc vô vọng — trái nguyên lý near-miss (người chơi chi/xem QC nhiều nhất ở 90–95%, bỏ cuộc khi far-miss; *Tóm tắt video Match 3 & Analytics*, Supercell) [LT]. **Số 5% là của bot, chưa phải của người chơi.**

**Mục đích.** Ghi lại tiến độ của ván **tại thời điểm Out of space** và **lúc thua hẳn**, để (1) đo phân bố near/far-miss thật theo màn và theo bậc độ khó, (2) hiệu chỉnh persona bot (P12, P07, P09…), (3) quyết định đặt lời mời hồi sinh/QC ở đâu, (4) làm một đầu vào cho việc dựng lại đường độ khó (GDD §8.5).

**Player goal / User story (phía vận hành).** *Là GD, tôi muốn biết với mỗi màn: bao nhiêu % lượt thua xảy ra khi người chơi đã tô ≥90% / <50% tranh, để biết hồi sinh/QC có "đáng giá" hay không.*

## 2. Định nghĩa số đo

| Trường | Định nghĩa | Ghi chú |
|---|---|---|
| `prog` | `round(100 × board.filledCount / board.total)`, 0–100 | **Khớp tuyệt đối** với định nghĩa của bot mô phỏng `1 − Σremain/Σremain₀` (kiểm 204 mẫu trên L1–100, lệch tối đa 0,0000) [SỐ] → so được trực tiếp với mô phỏng |
| `prog_first` | `prog` tại lần **đầu** ván vào trạng thái `failed` (bảng Out of space hiện) | Quan trọng nhất: đây là lúc lời mời hồi sinh xuất hiện |
| `progress` (**đã có** trong `game_end`) | tiến độ lúc **kết thúc lượt** (thua hẳn, sau mọi hồi sinh; thắng = 100) | Cho biết hồi sinh có cứu được không; không cần thêm field |
| `slots_used` | số ô chờ đang chứa xe tại `prog_first` | Giải thích vì sao thua: tràn ô |
| `moves`, `parks` | `st.moves`, `st.parks` | Độ dài ván, số lần cất |
| `revives` | số lần hồi sinh đã dùng (miễn phí / QC / xu) và loại | Phân tích chuyển đổi |
| `cause` | `overflow` (ô chờ đầy) / `stuck` (hết nước đi) | Hiện game chỉ có `overflow` + hết nước |

Phân loại dùng khi báo cáo [LT, ngưỡng theo Supercell]: **near-miss** `prog ≥ 90`, **mid** `50 ≤ prog < 90`, **far-miss** `prog < 50`.

## 3. Gameplay Flow / vị trí đo [SỐ, mã hiện tại]

```
đánh nước → st.status = 'failed' (Rules.settle / checkEnd) → Game: case 'fail' (js/game.js ~759)
   → BR.UI.showLose(opts)  ── bảng Out of space: free revive / hồi sinh QC / hồi sinh xu / Special Revive Offer
        ├─ doContinue → Rules.reviveUpper (ván tiếp tục) ──► có thể 'failed' lần nữa
        └─ onLifeLost (js/game.js ~913): Lives.lose() + Horus.levelEnd(n,'fail',ms)  → Track.gameEnd('lose')
```
- **Điểm đo 1 (`prog_first`)**: ngay khi vào `case 'fail'` ở `Game` (lần đầu của lượt chơi màn này).
- **Điểm đo 2 (`prog_final`)**: trong `onLifeLost`, trước `Horus.levelEnd`.

## 4. Rules / State / Edge cases

| Tình huống | Quy tắc |
|---|---|
| Ván hồi sinh rồi thua lần nữa | `prog_first` giữ giá trị lần đầu; `prog_final` ghi lúc thua hẳn; `revives` đếm |
| Thoát màn giữa chừng (Quit / Replay / về Home) | **không** ghi `prog_final` (khớp luật hiện tại: thoát không phải thua); có thể ghi `quit_prog` riêng nếu cần đo bỏ dở |
| Ván khôi phục từ bản lưu (`Resume.restore`) | `prog` tính lại từ `board` đã khôi phục (đã kiểm: khôi phục khớp từng byte) |
| Màn hướng dẫn / bài thua có kịch bản (màn 1–3, `tutFail`) | gắn cờ `tutorial: true` để loại khỏi phân tích |
| Màn có băng / máy hút | `board.total` tính cả ô dưới chướng ngại; định nghĩa đã khớp với mô phỏng; giữ nguyên |
| Không có kết nối / SDK tắt | chỉ ghi vào log cục bộ như các sự kiện khác của `tracking.js` (không thêm yêu cầu mạng) |

## 5. Analytics Events

Đề xuất **thêm field** vào sự kiện đã có, không thêm sự kiện mới nếu có thể:

| Sự kiện (hiện có) | Field thêm | Khi nào |
|---|---|---|
| `game_end` qua `Track.gameEnd` (thua hẳn **hoặc** thắng sau hồi sinh) | **thêm** `prog_first`, `slots_first`, `revives` (đã có `progress`, `lose_reason`, `duration`) | khi lượt kết thúc, nếu đã từng Out of space |
| `level_end` của SDK (`lv.lost(n, {result, secs})`) | (không bắt buộc) | — |
| (mới, nhẹ) `out_of_space` | `level`, `prog_first`, `slots_used`, `moves`, `offer_shown`, `choice` (`free`/`ad`/`coin`/`offer`/`quit`) | khi bảng Out of space hiện và khi người chơi chọn |

Quyền riêng tư: chỉ số học của ván, không chứa định danh cá nhân mới.

## 6. KPIs và cách đọc [GT, ngưỡng cần chốt]

| KPI | Công thức | Mục tiêu khởi điểm (từ GDD) |
|---|---|---|
| Tỉ lệ near-miss ở màn Hard/Super | `thua(prog_first ≥ 90) / thua` | **≥ 50%** (GDD §8.8, §8.4) |
| Tỉ lệ far-miss ở mọi màn | `thua(prog_first < 50) / thua` | giảm xuống < 25% [GT] |
| Chuyển đổi hồi sinh theo nhóm | `revive / out_of_space` theo near/mid/far | near cao hơn far rõ rệt (kiểm giả thuyết near-miss) |
| Hiệu quả hồi sinh | `thắng sau hồi sinh / hồi sinh`, theo nhóm | ≥ 70% ở near-miss |
| So với mô phỏng | phân bố `prog_first` thật so với bot (ε 0,75) | chênh lệch → hiệu chỉnh ε/persona |

**Phân tích đi kèm (không chỉ trung bình):** báo cáo p90 và số người vượt 15–20 lần thua liên tiếp (*Tóm tắt video Match 3 & Analytics*, mục phương sai) [LT]; kết hợp Quadrant Matrix (tài nguyên tiêu so với rời 3–7 ngày) để xếp màn.

## 7. Bản vá (đã làm sẵn, CHƯA áp dụng)

**File:** `tools/telemetry-patch/progress-at-fail.patch` — 2 file, 16 dòng thêm, không đổi luật chơi:
- `js/game.js` — trong `onFail`, ngay sau `BR.Audio.fail()` (lần thua thật; bài thua màn 1 đã `return` trước đó nên không tính): gọi `BR.Track.firstFail(prog, slots)`.
- `js/tracking.js` — thêm `firstFail(progress, slots)` (chỉ ghi lần đầu mỗi lượt chơi); `gameEnd` thêm `prog_first`, `slots_first`, `revives` khi lượt từng Out of space.

**Đã kiểm:**
- `node --check` hợp lệ cho hai file sau khi vá (làm trên bản sao riêng của repo, không đụng working tree).
- `git apply --check` **sạch** trên working tree thật của repo game (cả hai file không nằm trong các thay đổi chưa commit hiện tại: `js/config.js`, `js/edit-tool.js`, `js/generator.js`).
- Kiểm logic bằng khung giả: `firstFail(35, 4)` rồi `firstFail(99, 1)` rồi `gameEnd('lose')` cho payload `{progress: 30, prog_first: 35, slots_first: 4, revives: 2, lose_reason: 'slots'}` — lần gọi thứ hai bị bỏ qua đúng.
- **E2E trình duyệt thật (Chrome + Playwright) — ĐÃ QUA** trên bản sao đã vá (`tools/telemetry-patch/e2e-progress-at-fail.cjs`): màn 30, thua lần 1 ở tiến độ 12% (bảng Out of space: nút hồi sinh miễn phí) → hồi sinh miễn phí → thua ở 24% → hồi sinh thêm → thua hẳn ở 25%. Sự kiện `game_end` nhận được: `game_result: lose`, `lose_reason: slots`, `progress: 25` (trường cũ), **`prog_first: 12`, `slots_first: 5`, `revives: 2`**. Sự kiện `game_end` kiểu `quit` (rời Home trước đó) **không** có `prog_first`; không có lỗi trang (`pageerror`). Lượt chơi lại (`replay`) bắt đầu lượt mới sạch.
- **Chưa kiểm:** thắng sau hồi sinh (kỳ vọng có `prog_first` < `progress` = 100), dashboard SDK thật nhận field mới.

**Cách áp dụng khi chủ dự án đồng ý:** `cd ~/Project/crystal-fill-sort-puzzle && git apply ~/.t3/projects/crystalfill/tools/telemetry-patch/progress-at-fail.patch` (rồi chạy autotest và ca e2e ở mục 8).

## 8. Kiểm chứng và tiêu chí chấp nhận

1. **Kiểm đơn vị (Node):** công thức tiến độ khớp mô phỏng 204/204 mẫu (đã làm); `firstFail`/`gameEnd` kiểm bằng khung giả (đã làm, mục 7).
2. **Kiểm e2e trình duyệt:** cố ý thua một màn (Playwright/`?autotest`), đọc payload `game_end` có đủ `prog_first`, `prog_final`; ván hồi sinh rồi thua giữ `prog_first` ≠ `prog_final`; thoát giữa màn **không** sinh `prog_final`.
3. **Không đổi hành vi:** autotest hiện có của game không đỏ thêm; kích thước payload tăng không đáng kể.
4. Sau ≥ 1.000 lượt thua thật: dựng phân bố near/mid/far theo màn, so với mô phỏng, rồi hiệu chỉnh persona.

## 9. Risks, Advantages, Disadvantages

| | |
|---|---|
| Ưu | Rẻ (vài dòng), không đổi luật, khớp mô phỏng, trả lời trực tiếp câu hỏi lời mời hồi sinh nằm ở đâu |
| Nhược | Cần một lần phát hành bản mới để có dữ liệu; `prog` đo theo ô tô, không phản ánh "cảm giác gần xong" nếu còn nhiều xe khó |
| Rủi ro | Đụng vào luồng thua của game (nơi đang có sửa đổi chưa commit) → làm sau khi chủ dự án commit hoặc trên nhánh riêng; thêm field phải khớp schema dashboard (SDK) |
| Giảm thiểu | Chỉ **thêm field**, không đổi tên sự kiện; kiểm e2e trước khi phát hành; bật qua Remote Config nếu cần |

## 10. Possible Iterations / Open Questions

| # | Câu hỏi | Người quyết |
|---|---|---|
| Q1 | Duyệt thêm field vào `game_end`/`level_end` và sự kiện `out_of_space` mới? | Chủ dự án |
| Q2 | Áp dụng bản vá lên repo game bây giờ (hai file không dính các thay đổi chưa commit của anh/chị), hay chờ commit trước? | Chủ dự án |
| Q3 | Có đo cả `quit_prog` (bỏ dở giữa màn) không? Có ích cho persona P03/P14 | Chủ dự án |
| Q4 | Ngưỡng near-miss: 90% (Supercell) hay dùng "còn ≤ 1–2 xe" làm định nghĩa phụ? | GD |
