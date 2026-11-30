# lab/cart — trải nghiệm xe (cỡ xe, số lẻ, số lần kéo, lựa chọn) + cỡ tranh ↔ độ khó (v0.9.189)

Phục vụ yêu cầu: *"cắt nhiều xe số pixel nhỏ lẻ → kéo thả liên tục, mỏi tay, spam một màu, không phải nghĩ; số trên xe nên tròn đuôi 0 / 5"* và *"nghiên cứu số pixel lý tưởng trên tranh → tỉ lệ tranh hợp với độ khó"*.
Code của bộ sinh nằm ở game repo `js/generator.js` (mục "v0.9.189", `polishCarts`); thư mục này chỉ ĐO (đọc game repo, không sửa).

| File | Việc |
|---|---|
| `lib.cjs` | Thư viện đo: `cartMetrics` (cỡ xe, % chia hết 5, xe < 10 gem, xe lẻ so với sàn bắt buộc `oddMin`, cặp cùng màu liền nhau trong cột), `solRuns`, `botGames`, `fullRow` (gói tất cả, tuỳ chọn `rollouts` / `thinkMs` / `senseMs` / `decMs` / `forksOn`) |
| `cartstat.cjs` | CLI: sinh màn (hoặc `--pack` lấy từ gói) rồi in chỉ số. `--shape none\|rec\|'<json>'`, `--cands 12`, `--rollouts 30`, `--dec 12000`, `--forks`, `--json` |
| `sum.cjs`, `sum2.cjs` | Bảng tổng hợp theo màn (`sum.cjs <tên…>` đọc `out/<tên>-<màn>.json`) / so nhiều cấu hình (`sum2.cjs <tên…>` đọc `out/<tên>-all.json`) |
| `decisions.cjs` | **Quyết định có hậu quả** (Monte-Carlo): lựa chọn hợp lý mỗi bước, V = tỉ lệ thắng của K ván bot giỏi chơi tiếp, spread / conseq / trap / regret. KHÔNG dùng beam nên không bị "hết trần = chết" thổi phồng như `think()` |
| `forks.cjs` | **Phải so số**: mỗi bước có cả nước sạch lẫn nước phí (xe to vào vùng nhỏ) → người chơi phải so số xe với cỡ vùng; tỉ lệ nước phí; số nước đổ mỗi bước |
| `sense.cjs`, `thinkdump.cjs` | `sense`: think() chỉ với lựa chọn hợp lý; `thinkdump`: in từng bước "phải nghĩ" để xem cấu trúc thật (đã dùng để phát hiện think() phình — ERRORS #40) |
| `polish-test.cjs` | Bất biến của `polishCarts` (cùng seed, có / không polish): bảo toàn gem mỗi màu, giải được, ô chờ ≤ trần, xe lẻ / xe không tăng, tất định, mốc stuck không tụt, cột đúng, `polishRep` khớp. `node polish-test.cjs 12,40,80 12345 [step5+runs,step10]` |
| `polish-why.cjs` | Vì sao còn xe lẻ / xe liền nhau: `polishRep.rej` (lý do từ chối) + cặp còn lại vs trần gộp |
| `keycheck.cjs`, `regress.cjs` | genKey mặc định màn 1–200 giống bản trước (+ khoá mới đổi khoá); `buildLayout` KHÔNG đặt khoá mới giống từng byte (cần `/tmp/cf-cart-old` = bản sao `js/` trước v0.9.189: `mkdir -p /tmp/cf-cart-old && git -C <repo> archive <commit-trước> js \| tar -x -C /tmp/cf-cart-old`) |
| `editor-cart-test.cjs` | Chrome thật: tab Tự sinh › 🧩 → Điền gợi ý → Sinh → báo cáo "Xe: … chia hết 5" → Áp dụng → xuất → tải lại (`--level 60`) |
| `review/` | Review độc lập (Codex): `REVIEW.md`, ca đối kháng (`edge-cases.cjs` khẳng định LỖI CŨ — giờ sẽ không còn khớp; `fixes.cjs` khẳng định hành vi ĐÃ SỬA) |
| `pic/` | Nghiên cứu cỡ tranh (worker Codex, đã kiểm lại): `REPORT.md` (bộ sinh gốc), `REPORT.polish.md` (bộ sinh + gợi ý v0.9.189), `RECOMMEND.md` (kết luận + bảng cỡ tranh theo bậc), `survey.cjs`, `pixsnap.cjs` (đổi ≤ vài ô biên để mọi màu chia hết 5), `sweep.cjs` (`--shape '<json>'`), `summarize.py`, `out/` |
| `out/` | Kết quả: `vBase / vRec / vFinal…-all.json|txt` (10 màn × 12 phương án), `base-* / rec-* / pol5-*` (8 màn × 4 phương án) |

```bash
# so gốc / gợi ý cũ / gợi ý mới trên 10 màn (≈ 4 phút mỗi cấu hình, chạy song song)
LV=12,25,40,60,80,100,120,150,180,250
node cartstat.cjs --levels $LV --cands 12 --shape none --rollouts 30 --dec 12000 --forks --json out/vBase-all.json
node cartstat.cjs --levels $LV --cands 12 --shape rec  --rollouts 30 --dec 12000 --forks --json out/vRec-all.json
node cartstat.cjs --levels $LV --cands 12 --shape '{"unlockMax":2,"openMax":2,"unlockSharp":0.05,"unlockTol":0.15,"reach":{"from":1,"to":3},"spill":{"frac":1.5,"max":18},"cartMin":25,"cartMax":60,"cartStep":5,"cartRuns":true}' --rollouts 30 --dec 12000 --forks --json out/vFinal-all.json
node sum2.cjs vBase vRec vFinal
```

Khoá def mới (mặc định tắt — không đặt thì sinh y như cũ): `cartStep` (5 / 10…), `cartRuns` (gộp xe cùng màu liền nhau); bật toàn cục `CONFIG.gen.polish = { on: true, step: 5, runs: true }` (đổi khoá màn → gói màn 1–100 phải bake lại).
