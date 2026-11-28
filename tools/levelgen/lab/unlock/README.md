# lab/unlock — đo "lan màu" mỗi nước đổ + bậc thang độ chạm xe (v0.9.185)

Phục vụ yêu cầu: *"fill 1 màu rất dễ lan tới vùng xa → kích hoạt fill được nhiều màu xung quanh. Mỗi move chỉ nên mở 1–2 màu khác; sau các move, xe cần dùng phải tốn nhiều move hơn để chạm tới → đầy hàng chờ."*

Code ở game repo `js/generator.js` (mục "v0.9.185"); thư mục này chỉ ĐO, không sửa game.

| File | Việc |
|---|---|
| `measure.cjs` | Sinh các màn rồi chạy lại lời giải: `act` (màu khác bị mở thêm ô sau mỗi nước đổ), `fresh` (màu khác từ 0 → có ô mở), `others` (màu khác đổ được sau nước), số lựa chọn đổ được ngay (đầu cột + ô chờ), đầu cột "chết", số nước cất trước mỗi lần đổ, đỉnh ô chờ theo 3 đoạn tiến trình. `--rollouts N`: thêm ván bot (casual / smart) — act / others MỖI nước bot làm. `--bots N`: bot ladder. |
| `regress.cjs` | Hồi quy: generator trước v0.9.185 (`/tmp/cf-old`, tạo từ `out/generator.before-v185.js`) vs bản mới, `buildLayout` KHÔNG đặt khoá mới phải giống từng byte. |
| `keycheck.cjs` | `genKey`: khoá mặc định giống bản cũ (màn 1–200), mọi tham số mới (sharp, tol, openMax, lead, release, ramp vs stuck) đổi khoá. |
| `shape-test.cjs` | Node: `LevelEdit.setShape` / `getLevelDef` / kẹp miền / genKey / xuất `edits-data.js` / số cột 1–4 sinh đúng. |
| `editor-shape-test.cjs` | Chrome thật: tab Tự sinh › 🧩 Số cột xe · lan màu · xe thừa → Sinh → báo cáo → Áp dụng → xuất → tải lại (`--level N --cols C`). |
| `editor-applyall-test.cjs` | Chrome thật: "📌 Áp dụng cho nhiều màn" (khoảng / tất cả / cùng bậc, xác nhận, hoàn tác, xuất, mở Sinh hàng loạt, xoá khi tắt khối). |
| `autotest-run.cjs` | Chạy autotest có sẵn của game (`?autotest=edittool`) trên bản sao repo. |
| `applied-solvable.cjs`, `applied-levelgen.cjs` | Bố cục sau Áp dụng có `unsolved` không (qua generateBase / qua LevelGen). |
| `diag.cjs` | In từng nước đổ: màu nào đang có ô mở (ô mở / ô còn lại) — để thấy vì sao độ rộng không xuống. |
| `out/` | Kết quả: `baseline.*` (generator cũ), `mea-*.txt` / `lad-*.txt` (3 cấu hình × 10 màn). |

```bash
node lab/unlock/measure.cjs --levels 40,80,120,180 --cands 4 --rollouts 40 --def '{"unlockMax":2,"openMax":2,"unlockSharp":0.05,"reach":{"from":1,"to":3}}'
node lab/unlock/regress.cjs            # cần /tmp/cf-old (xem README mục trên)
cd lab/stuck && node run.cjs --levels 40,80,120,180 --cands 4 --sims 60 --def '<json>'   # bot ladder + think
node ../test-stuck.cjs 80 '<json def>' 4 30      # báo cáo mốc stuck / ramp
```

Xe thừa (v0.9.186): `def.spill` — tăng gem trên xe cho tới khi thả bừa cũng để lại phần dư nằm ô chờ; đo bằng `measure.cjs --rollouts N` (xe thừa / ván, ô chờ đỉnh, thắng ẩu / giỏi).

Khoá def (mặc định tắt — không đặt thì sinh y như cũ): `unlockMax`, `openMax`, `unlockSharp`, `reach:{from,to,steps,start,end,span}`; hoặc bật toàn cục `CONFIG.gen.unlock = {on:true, max:2, open:2}` (đổi khoá màn → pack 1–100 phải re-bake).
