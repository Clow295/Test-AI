# Telemetry tiến độ lần thua đầu — đã áp dụng local

Đã áp dụng vào `/home/longvv/Project/crystal-fill-sort-puzzle` ngày 2026-11-29, chưa commit/push/deploy. Chỉ sửa `js/game.js`, `js/tracking.js`; giữ nguyên các sửa đổi có sẵn trong `js/config.js`, `js/edit-tool.js`, `js/generator.js` (đã đối chiếu diff trước/sau bằng `cmp`).

`progress-at-fail.patch` là diff đầy đủ hiện tại: thêm `prog_first`, `slots_first`, `revives` vào `game_end` của lượt từng Out of space. So với bản vá soạn trước: thêm lưu/khôi phục `progFirst`, `slotsFirst` qua `Track.snapPlay` / `resumePlay`, để không mất lần thua đầu khi đóng app rồi resume. Không thay luật chơi hoặc thêm sự kiện mới. Đặc tả tham khảo: `docs/TELEMETRY_SPEC_PROGRESS_AT_FAIL.md` (bản nháp có một số mô tả chưa khớp hành vi hiện tại; xem dưới).

Áp dụng vào một checkout **chưa có** thay đổi này:

```sh
cd ~/Project/crystal-fill-sort-puzzle
git apply --check ~/.t3/projects/crystalfill/tools/telemetry-patch/progress-at-fail.patch
git apply ~/.t3/projects/crystalfill/tools/telemetry-patch/progress-at-fail.patch
```

Checkout local đã áp dụng: dùng `git apply --reverse --check <patch>` để kiểm khớp; không áp dụng lần hai.

Kiểm đã chạy ở lượt này (không browser/server):

```sh
node ~/.t3/projects/crystalfill/tools/telemetry-patch/regression-progress-at-fail.cjs ~/Project/crystal-fill-sort-puzzle
node --check ~/Project/crystal-fill-sort-puzzle/js/game.js
node --check ~/Project/crystal-fill-sort-puzzle/js/tracking.js
git -C ~/Project/crystal-fill-sort-puzzle diff --check
```

Regression đọc `tracking.js` và `game.js` thật bằng Node VM, gọi `Game.onFail` / `doContinue` với UI, animation, save, Rules và SDK giả: first fail qua hai revive, ván mới reset, win sau revive (`progress=100`), quit/retry, tutorial, resume cùng play trong bộ nhớ hoặc sau JSON roundtrip/khởi động mới, snapshot cũ thiếu field, tiến độ 0 / total 0, ô xe id=0, SDK ném lỗi. Payload lose với cả bốn booster có 17 param (giới hạn hiện tại 25). Đây là kiểm logic tích hợp có stub, không thay thế autotest/browser thật.

Các chi tiết cần hiểu khi đọc dữ liệu:

- `progress` cũ vẫn ghi cho quit/retry; `prog_first`, `slots_first`, `revives` cũng ghi cho quit/retry nếu lượt đã từng vào nhánh thua thật. Quit trước lần thua không có ba field mới. Không có field `prog_final` riêng.
- Tutorial fail bị nhánh `return` của `onFail` bỏ qua; không thêm cờ `tutorial`. `revives` dùng `state.upper`, là số ô hồi sinh đã thêm: bao gồm ô thêm bởi `tutRevive`, không phân loại free/ad/coin/offer, và không đếm lần mở `adLocked` trong luồng legacy. Khi phân tích nên lọc stage tutorial; không coi field này là số revive trả phí chính xác.
- Snapshot mới giữ lần thua đầu. Snapshot cũ không chứa dữ liệu lịch sử này: nếu restore đang ở bảng thua, lần fail được hiện lại sẽ là điểm đo đầu được biết; nếu restore đang chơi sau revive thì chỉ đo được khi thua tiếp. Không thể khôi phục tiến độ lịch sử từ board hiện tại.
- Chưa xác minh SDK/dashboard thật nhận field mới hoặc cấu hình custom dimensions, và chưa phát hành nên chưa có dữ liệu người chơi mới. Kiểm local đã thấy field đi qua `Horus.log` giả; không khẳng định đã đến backend.

Kiểm E2E trước đó trên **bản sao đã vá** bằng `e2e-progress-at-fail.cjs`: fail 12% → revive → fail cuối 25%, `slots_first=5`, `revives=2`, không lỗi trang. Không chạy lại browser ở lượt này; bản E2E đó chưa bao gồm phần snapshot vừa bổ sung hoặc ca win sau revive.
