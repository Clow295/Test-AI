# Persona harness v2

Chỉ đọc repo game, tất định theo seed; không sửa/rebake game. Schema v2 không so/trộn dữ liệu v1. Các tham số cảm xúc, nghỉ, churn, timing là **[GT]**, chưa hiệu chỉnh bằng người thật. 16 persona P01–P16 và tham chiếu P00 vẫn giữ CLI cũ.

Từ workspace root:

```bash
node tools/levelgen/lab/persona/regression-test.cjs
node tools/levelgen/lab/persona/persona-sim.cjs --levels 1-100 --runs 60 --seed 1 --out report/persona/v2/persona-sim.json
node tools/levelgen/lab/persona/report.cjs --dir report/persona/v2
node tools/levelgen/lab/persona/pure-difficulty.cjs --levels 1-100 --runs 200 --seed 1 --out report/persona/v2/pure-difficulty.json
node tools/levelgen/lab/persona/resume-test.cjs --levels 1-100 --snaps 8 --out report/persona/v2/resume-test.json
```

- `model.cjs`: `plainEnd=true`, mở ô đúng `CONFIG.openSlots`, dùng chung `afterAction` từ `tools/playtest/lib/bots.cjs` sau mỗi action/revive; compact rồi autosort khi hàng đợi hết. `checkState` kiểm bất biến từng action. UI/tutorial forced actions và holdsAuto chưa mô hình, nên parity chỉ là parity của lifecycle luật/bot, không phải toàn bộ trải nghiệm người chơi.
- `persona-sim.cjs`: mỗi attempt từ restart tới kết thúc, có thể chứa nhiều OOS và revive. Ghi mọi OOS trước quyết định revive: progress/moves/maxSlots/reason. `firstAttemptWin` = thắng attempt đầu không OOS / player-level đã bắt đầu; `winWithoutRevive` = attempt thắng không revive / player-level thắng (có thể đã retry); `terminalFail` đếm attempt kết thúc failed. Các OOS được revive không biến mất khỏi fail stats. `firstTry` là alias mới của clean first-attempt win, không còn nghĩa cũ.
- P06 explore chọn ngẫu nhiên ứng viên hợp lệ, fallback casual; không phải fuzz nước sai. Signature là chuỗi tối đa 6 trạng thái sau action của chính attempt thắng, bao gồm compact/autosort. Không chứng minh các lời giải khác nhau tới cuối màn. `terminalStatus`, guard/noMove/errors/warnings được ghi, không suy luận tất cả ván đều kết thúc hợp lệ nếu chưa kiểm.
- Ads: chạy **Horus.interRule/failNote và SDK monetize.interDue thật** qua VM. Pacing dùng đúng epoch milliseconds, simulation clock seconds; tutorial-next lấy `Tutorial.levels()` (có exception firstForce bỏ block). Giả định ads luôn sẵn sàng và hoàn tất. Không mô hình network, RV fallback, offer NoAds, SDK latency.
- `--winActionSeconds 3` [GT] là thời gian bấm trên win-screen, mặc định sau check `interAfterFx=2`. ×2 bấm trước 2s chặn inter; sau 2s không xoá inter. CLAIM trước check đợi coin flight 0.6s [GT], kiểm một lần ở winLeave; CLAIM muộn dùng winFx. Tie đúng mốc ưu tiên inter. Có thể chạy sensitivity trước/sau mốc bằng `--winActionSeconds 1` / `3`. Không khẳng định trung thành timing người thật.
- `exitPoint` là nơi rời; `dominantContribution` là nhãn weighted emotion lớn nhất tại lúc đó, **không phải nguyên nhân**. Các điểm hazard có nền và F/B/T/A; rời ngay sau inter không tự gán nhãn ads. `churnWhy` giữ alias cho tương thích nhưng chỉ mang nghĩa descriptive. `aScale` nhân **một lần độ nhạy A** ở mỗi hazard/leave probability, không nhân `gA`; A dynamics giữ nguyên. Thành phần A của logit là `wA*(aScale*A-As)`; baseline threshold giữ cố định.
- Tắt mọi purchase/NoAds/paid offer: không có NoAds miễn phí, không tự cho revive/coin từ offer sai. Các pBuyNoAds/pOffer/pStarter cũ giữ trong config để tương thích nhưng **ignored**. Không dùng USD/payerShare (luôn 0) làm kết quả kinh tế.
- Aggregate lưu tổng nước/attempt/thời gian/attempts-to-win thật. Band mean lấy tổng/count; không trung bình các medians. Ads/người = ads/runs; ads/player-level = ads/reached, nhãn tách biệt. Tier lấy trực tiếp `Difficulty.tierOf`, không suy đoán từ đuôi level.
- Wilson95 luôn ghi k/n. Survival: runs; firstAttemptWin: player-level bắt đầu; winWithoutRevive: player-level thắng; near/far: OOS events. Gộp nhiều màn cùng người có phụ thuộc: Wilson gộp chỉ mô tả mẫu, không CI retention độc lập. Không có sai số ± cố định.
- JSON có SHA256 từng source JS game, pure SDK, harness/config/README/GDD và playtest dependencies, SHA tổng, git HEAD + dirty/status (gồm untracked), Node version. Override nằm riêng trong meta. Fingerprint là snapshot lúc bắt đầu chạy, không hash outputs (tránh vòng tự tham chiếu).

## Pure difficulty

4 mode: smart, casual, hỗn hợp per-action ε=.75 và ε=.05, **ít nhất 200 attempt độc lập/mode/màn**. Không journey/churn/ads/revive/booster. Mỗi trial tạo state mới 5 ô theo game. Seed độc lập theo màn/mode/trial; kiểm bất biến từng action.

Xuất fail Wilson95, first fail progress/moves/slots (mean/median/min/max), tổng valid trials và terminal status. Lỗi/guard/noMove bị loại khỏi mẫu số thắng/thua nhưng luôn hiển thị số loại; không quy về thua.

Đích GDD §8.5 theo tier và dải: Hard L10/L15 ≤18%, Hard còn lại L5–30 20–30%, Super L≤30 không có đích. Hard ≥10% / Super ≥25% cho bot giỏi là kiểm riêng. Báo cáo dùng CI ε=.75 so đích, đồng thời xuất **0.75 × casual fail** theo công thức GDD; hai cách không đồng nhất và không được gọi là calibrated human fail. CI không hiệu chỉnh đa so sánh. Không điều chỉnh game từ kết quả.

## CLI tương thích

`--root`, `--levels`, `--runs`, `--seed`, `--personas`, `--aScale`, `--ads k=v,...`, `--cfg openSlots=4`, `--loop`, `--out` vẫn dùng được. Mặc định output/report chuyển vào `report/persona/v2/`. Không đọc what-if/sensitivity/loop/resume v1 trong report v2. Chạy lại cùng `--out` sẽ ghi đè file đó; dùng tên mới cho kịch bản mới.

P14 chỉ mô hình nghỉ sau attempt; không mô phỏng interrupt giữa ván. `resume-test.cjs` kiểm pack/restore và continuation riêng qua `BR.Resume`, không kiểm DOM/Save lifecycle thật. Daily Reward/booster/in-app purchase/tutorial gestures chưa mô hình.

## Phân biệt nước luật và thao tác (sửa sau review v2)

`moves` vẫn là `Rules.moves`, bao gồm nước tự động từ sweep. `actions` đếm từng lần bot nhập thành công, trước `afterAction`, không đếm autosort hoặc revive. Timing attempt = `actions × 2.4 × P.t + 6` [GT]; ngưỡng `moveTol` cũng dùng actions. Thời gian animation/autosort chưa mô hình riêng. Baseline journey trước sửa này không dùng để kết luận timing/churn; lần chạy sửa được lưu riêng trong `report/persona/v2/actions/`. Pure fail-rate không dùng timing nên baseline pure v2 trước sửa vẫn hợp lệ với fingerprint lịch sử. Regression parity dùng chung helper; review độc lập đã kiểm thêm 300 trial với lifecycle Game thật trong VM riêng.
