# picture-brief — bộ công cụ để agent vẽ / sửa tranh Crystal Fill theo yêu cầu

Dành cho agent: đọc `BRIEF.md` (lõi), rồi `BRIEF-ref.md` (tiêu chí từng bậc, công thức theo chủ đề, cạm bẫy, mẫu báo cáo) và `BRIEF-fix.md` (bảng sửa lỗi, ví dụ đã chạy).
Mẫu yêu cầu: `CHỦ ĐỀ + CHI TIẾT + ĐỘ KHÓ` (chế độ A, vẽ mới) hoặc thêm `TRANH MẪU + GIỮ + ĐỔI` (chế độ B, tách chủ thể / nền rồi sửa từng phần).

| File | Việc |
|---|---|
| `BRIEF.md`, `BRIEF-ref.md`, `BRIEF-fix.md` | tài liệu cho agent — SINH từ `*.template.md` + `picture-spec.json` + `examples/results.json` bằng `node build-brief.cjs` |
| `picture-spec.json` | ngưỡng từng bậc (nguồn duy nhất), gợi ý sửa lỗi, thao tác kit |
| `picture_check.cjs`, `lib/evaluate.cjs` | bộ kiểm (CLI và module); `lib/profile.cjs` + `lib/metrics.cjs` + `lib/region-dag.cjs` = bản sao các hàm đo của game (không phụ thuộc repo game) |
| `picture_kit.py` | vẽ bằng mã (Canvas, ramp, palette_report) |
| `picture_layers.py` | chế độ B: `prepare` (ghi cả `prepare.txt`), `segment` (boxes / bg_colors / bg_through / fg_colors / fg_boxes / exclude…), `Layered` (hai lớp nền / chủ thể, `reframe`, `scale`, `extend`, `crop`, `compose`, `report`) |
| `picture_gen.cjs`, `jobs.example.json`, `grid2png.py` | công cụ gen tự động (agent AI + tự kiểm + sửa nhiều vòng + gen thử); `grid2png.py` đổi `.grid.json` → PNG |
| `picture_color.cjs`, `lib/color-rule.cjs` | **rule màu dễ nhầm** (cùng rule với `tools/color-confusion.mjs` của game): `check` / `pairs` kiểm, `plan --k K` lập bảng màu đạt rule, `fix` tự đổi màu (giữ nguyên hình). Là mục BẮT BUỘC `colorRule` của bộ kiểm (tắt: `--color-rule off` hoặc `PICTURE_COLOR_RULE=off`) |
| `lib/fidelity.cjs` | đo "% ô chủ thể mẫu còn nguyên vẹn" (chế độ có ảnh mẫu): chặn việc thêm chi tiết làm hỏng nhân vật |
| `lib/route.cjs` | đo mảng vụn (`fragSmall`) và đường mở khoá tới chủ thể to (`route`: chủ thể mở muộn, đi lên → sang bên → xuống); dùng trong bộ kiểm và `picture_gen` |
| `png2grid.py`, `ref2grid.py` | PNG pixel-art phẳng màu (chính xác từng ô, hiểu nền trong suốt) / minh hoạ độ phân giải cao (bản nháp; tôn trọng luật khoảng cách màu + mỗi màu ≥ 8 ô) → `.grid.json` |
| `examples/` | 5 ví dụ chế độ A + 4 ví dụ chế độ B (ref ghim ở `modeB-ref/`) + `modeB-template.py` + kết quả kiểm và gen thật (`results.json`, 13 tranh, trong đó 4 ví dụ nội bộ dựng từ bộ Paint nằm ở `private/picture-brief-paint-examples/`, ngoài bộ công cụ) |
| `tests/selftest.sh`, `tests/batch-dir.cjs` | tự kiểm bộ công cụ / kiểm hàng loạt một thư mục lưới |

## Gen tranh tự động (`picture_gen.cjs`) — cách nhanh nhất cho team

Một lệnh: nhập chủ đề / chi tiết / độ khó / tranh mẫu → agent AI vẽ theo BRIEF → công cụ tự kiểm → chưa đạt thì đưa báo cáo lại cho agent sửa (tối đa `--rounds` vòng) → ghi `final.png` (nhập Level Studio), `final.grid.json`, `report.md`.

```
cd tools/levelgen/picture-brief
# 1) vẽ mới (chế độ A)
node picture_gen.cjs --theme "cá koi trong hồ sen" --details "2 con cá, lá sen, một bông sen hồng" --tier hard --out ~/tranh/koi
# 2) sửa từ tranh mẫu (chế độ B)
node picture_gen.cjs --theme "hươu hoàng hôn" --ref ~/mau/huou.png --keep "dáng con hươu" --change "đổi nền thành hoàng hôn" --tier super --out ~/tranh/huou
# 3) nhiều tranh một lượt (jobs.example.json), chạy song song 3 agent, có gallery.html + summary.md
node picture_gen.cjs --jobs jobs.example.json --out ~/tranh/lo1 --parallel 3
# 4) thêm --verify-gen để gen thử v5-RDT xác nhận "đạt chuẩn" (cần repo game: --game-repo hoặc CF_GAME_REPO)
```
- Bậc: `easy|normal|hard|super` (hoặc `dễ|thường|khó|siêu khó`). `--backend claude|codex`, `--model` (mặc định Sonnet cho claude), `--timeout-min`, `--budget-usd`, `--strict` (CHẤP NHẬN vẫn bắt sửa tiếp).
- Không có CLI agent: `--mode prompt` ghi `task.md` để dán cho agent bất kỳ, rồi `--mode check --grid …/final.grid.json --tier hard [--verify-gen]` để kiểm; `--mode convert --ref mau.png --tier hard` đổi tranh mẫu thành lưới KHÔNG dùng AI (chỉ là bản nháp).
- Mã thoát: 0 mọi tranh ĐẠT · 1 có tranh CHẤP NHẬN / chưa đạt · 3 lỗi đầu vào. Mỗi tranh có thư mục riêng: `task.md`, `rounds/` (lời nhắc + bản từng vòng), `check.txt`, `result.json`.
- **Sửa từ bản trước**: `--revise-dir <thư mục bản trước> --feedback-file fb.txt [--revise-mode edit|redraw]` (edit = sửa tiếp từ draw.py + ảnh bản hiện tại, chỉ sửa chỗ feedback nêu, đo "% ô không đổi"). Kết quả có `result.json › diagnosis` (code: infra / auth / nofile / constraint / subject / must / gen / soft / ok; retry: same / revise / none; feedback tự sinh) — dùng để thử lại CÓ HƯỚNG. Gen hàng loạt có sẵn trong tab Studio (xem `tools/studio/API.md`).
- Chi phí token (backend api): `--thinking 10000|off` (ngân sách suy nghĩ ẩn mỗi lượt, mặc định 10000; không giới hạn thì có lượt tốn 14–36 nghìn token output), `--max-turns 28`; agent gom mọi chỉnh sửa vào một lần `build(edits=[…])`. Đo trên tranh rồng từ ảnh mẫu: ~490k → ~310–380k token quy đổi, chất lượng tương đương.
- Có ảnh mẫu pixel-art: `--keep-subject strict|medium|free|auto` (strict ≥ 92 % ô chủ thể nguyên vẹn, medium ≥ 75 %; auto = strict nếu chỉ có ảnh, medium nếu có thêm prompt). Chủ thể to + ít màu thì chỉ mở rộng khung và vẽ nền, không đụng chủ thể; chưa đạt hết tiêu chí MỀM thì dừng ở CHẤP NHẬN.
- **Rule màu**: tranh phải đạt `colorRule` (cặp cùng họ sắc: ΔE ≥ 20–32 và chênh L* ≥ 25). Chỉ trượt mục này thì tool tự đổi màu (giữ hình, ghi vết `rounds/rN.before-colorfix.grid.json`). Các ví dụ cũ trong `examples/` vẽ TRƯỚC rule màu (selftest chạy chúng với rule tắt); bản đạt rule: `tests/fixtures/ca-koi-ho-sen.rule.grid.json`.
- **Gọn, không vụn (15/12)**: mục `fragSmall` đo ô thuộc mảng ≤ 6 ô — Khó / Siêu khó BẮT BUỘC ≤ 8 % (cảnh báo `fragSmallClean` khi > 4 %; các bậc khác chỉ cảnh báo). Ngưỡng lấy từ 480 tranh game (trung vị 3 %, p90 7,8 %). Có ảnh mẫu giữ chủ thể thì mảng của chủ thể mẫu không bị tính (bộ kiểm tự nhận `subject-ref.grid.json` nằm cạnh lưới, hoặc `picture_check.cjs --subject-ref ref.grid.json`).
- **Chủ thể TO (≥ 40 % khung, có ảnh mẫu giữ chủ thể)**: lời nhắc kèm "ngân sách chi tiết" = phần bậc yêu cầu còn THIẾU so với chủ thể (số màu, số mảng ≥ 3 ô, số ô) + lề nhỏ, mỗi mảng mới ≥ 7 ô; độ khó lấy từ bối cảnh dẫn đường (đất ở đáy → vật cao một bên → tán / mây ở trên → vật bên kia → chủ thể mở cuối; BRIEF §4c). Bộ kiểm có hai CẢNH BÁO cấu trúc `subjectLate` (ô chủ thể mở ngay từ đầu ≤ 2 %, tầng TB ≥ 0,45 × Lmax) và `routeWinding` (≥ 3/4 dấu hiệu đi lên / sang bên / xuống chủ thể). Đây là số đo cấu trúc, KHÔNG phải bot chơi: độ khó thật vẫn do `--verify-gen` kết luận. Ngưỡng ở `picture-spec.json › bigSubject`.
- `--budget-eq N` (backend api): trần token quy đổi CHO MỖI TRANH; chạm trần thì dừng agent ngay sau lượt đó, giữ bản đang có, không chạy thêm vòng (chẩn đoán `budget`, không thử lại mù). Studio truyền phần còn lại của trần lô.
- Bộ kiểm không chấm đẹp / đúng chủ đề: NHÌN `final.png` (hoặc `gallery.html`) trước khi dùng. Gen thật ở thang bot, ngưỡng từ 13 tranh (`picture-spec.json › genGate`); bậc Dễ chưa có cổng.
- Agent chạy với danh sách lệnh được phép (python3, node, ls, cat…) và chỉ ghi trong thư mục `--out`; nên chạy trên máy dev của bạn.

## Hoạ tiết nền, gộp chi tiết vụn, nhiều bản / tranh (16/12, nghiên cứu 1.000 tranh SandyJam)
- `L.enrich_bg(TIER, style='auto|rays|stripes|dots')` (picture_layers.py): nâng số màu / mảng của tranh có NỀN PHẲNG bằng tia / sọc chéo / chấm bằng các tông của màu nền (`L.tone`) + sao lấp lánh màu sáng có sẵn; nền CẢNH nhiều lớp chỉ chuyển tông lượn (gradient). Lắp tay: `L.pattern(kind, nền, [tông…])`, `L.sparkles(màu, n)`. Không đụng chủ thể, không tạo khối hộp.
- `picture_simplify.py vao.grid.json ra.grid.json`: gộp chi tiết vụn THÔNG MINH (chấm điểm quan trọng; GIỮ điểm lẻ mắt / mũi / miệng vì Studio có "tô sẵn"; gộp phần còn lại vào màu gần nhất; trần 6 % ô đổi). `picture_gen.cjs` tự chạy khi `fragments` / `fragSmall` trượt (`autoSimplify`).
- **Rule gen tranh GD đã brainstorm (tổng hợp, kèm nơi thực thi): `RULES_GEN_TRANH.md`** — đọc TRƯỚC khi sửa pipeline / ngưỡng / lời nhắc.
- `L.balance_bg(TIER)` (GD 17/12): ĐỔI MÀU các mảng nền cho nhiều màu, ít trùng màu cùng tầng mở khoá, không màu nào quá 22 % ô; KHÔNG đổi hình / tầng mở khoá, không thêm màu, không đụng chủ thể và màu viền. Bộ kiểm có thêm 3 cảnh báo (Khó / Siêu khó): `colourSpread` (màu lớn nhất ≤ 22 %, ≥ 7 màu ≥ 3 %, một màu ≤ 30 % số mảng), `sameLayerDup` (ô thuộc mảng trùng màu cùng tầng ≤ 50 %), `bigDeep` (mảng to mở ngay ≤ 35 %, tầng TB ≥ 0,35 × Lmax); màu viền tối không tính.
- `L.deepen_bg(TIER)` (GD 17/12 "cất sâu" mảng to): chèn DẢI NGĂN CÁCH (rộng 3 ô, biên lượn, màu khác mọi mảng kề, có sẵn trong bảng màu) xuyên qua mảng nền to đang mở sớm → nửa xa đáy phải đi qua dải mới mở được. Thử ngang / chéo / dọc × vài vị trí, chỉ nhận cách cắt làm điểm cất sâu tăng, không sinh mảng < 8 ô, không làm tăng mảng trùng màu cùng tầng; không đụng chủ thể / màu viền. Bản khởi tạo thử cả có / không deepen (`--no-deepen` để tắt).
- **Bản khởi tạo tất định** (`picture_gen.cjs --seed auto|assist|only|none`, mặc định auto; chỉ tranh có mẫu pixel-art): trước agent, công cụ tự dựng outpaint + `enrich_bg` + `balance_bg` + cleanup + gộp vụn + đổi màu rule (vài giây, 0 token), thử vài hạt × hướng nền, chọn bản kiểm tốt nhất, ghi `draw.py` + `final.grid.json`. Đạt hẳn → bỏ qua agent; chưa đạt → agent chỉ tinh chỉnh từ bản đó (không vẽ lại); phương án 2..N không gọi agent (`--variant-agent` để cứu cả chúng). `--seed-dry`: chỉ dựng + kiểm bản khởi tạo (đo tỉ lệ đạt, 0 token); `--no-balance`, `--seed-tries 4`. Vòng sửa dùng phản hồi gọn (chỉ mục chưa đạt) + `--fix-thinking 4000`. Đo 12 tranh SandyJam (Khó): 5 ĐẠT / 3 CHẤP NHẬN / 4 KHÔNG ĐẠT trong ~3,5 s mỗi tranh, giữ chủ thể 96–100 %; 4 tranh còn lại qua agent: 1 vòng, CHẤP NHẬN cả 4, nhanh hơn cách cũ 1,6–4 lần, output token giảm ~3 lần.
- `picture_gen.cjs --variant K --variants N`: phương án K/N của cùng một tranh (mỗi bản một hướng: tự nhiên / nền tia / nền sọc / nền chấm; tranh theo chủ đề: cân bằng / đối xứng / chiều sâu / cận cảnh). Level Studio chạy 2–4 bản song song (ô "Số bản / tranh") để người dùng chọn.

## Gen BỘ tranh theo thuật toán level (`picture_set.cjs`, 16/12)

Một bộ = các màn liên tiếp; bậc từng màn lấy từ `assets/config/level-difficulty.json` của game (tut → Dễ), ngưỡng từng bậc lấy từ `picture-spec.json` (cùng cổng với bộ kiểm và gen thật v5-RDT).
```
node picture_set.cjs plan   --levels 321-330 [--themes themes.txt] --out jobs.json      # bậc từng màn + chủ đề + chỉ dẫn PHONG CÁCH CHUNG của bộ
node picture_gen.cjs --jobs jobs.json --out ~/bo-321 --backend api --parallel 3 --verify-gen --gen-level 321
node picture_set.cjs report --dir ~/bo-321                                               # set-report.md/.json/.csv + set-collage.png; mã thoát 0 ĐẠT / 1 CHẤP NHẬN / 2 KHÔNG ĐẠT
node picture_set.cjs calibrate                                                           # dựng lại style-baseline.json từ tranh game (khi game đổi bộ tranh)
```
Báo cáo bộ kiểm 4 thứ, mỗi thứ có ngưỡng kiểm được:
- **Độ khó, số lượng, tỉ lệ màu** (từng tranh): điều BẮT BUỘC của bậc (số ô, K màu, R3), tiêu chí mềm (top1, top3, effK, mảng lớn nhất…) và, khi có `--verify-gen`, gen thật: thời gian ước tính, D★, F0 so với `genGate`.
- **Độ chênh hue** (từng tranh): hai màu lệch hue **≥ 25°** là khác họ sắc (đạt); lệch **< 25°** (cùng họ sắc: sáng / tối của một màu) chỉ đạt khi ΔE2000 ≥ 15,7 và ΔL* ≥ 10 (xám: ΔL* ≥ 15). Báo cáo ghi hue lệch nhỏ nhất và ΔE / ΔL* tệ nhất của mỗi tranh so với ngưỡng; mức siết khuyến nghị của game (60°, ΔL* ≥ 25) chỉ cảnh báo. Là mục BẮT BUỘC `colorRule` của bộ kiểm.
- **Art style đồng nhất** (cả bộ): mỗi tranh có 6 trục (độ rực C*, độ sáng L*, tương phản, viền tối, tông mỗi họ màu, cỡ mảng) — đo từ lưới, không dùng AI chấm. Ngưỡng KHÔNG đặt tay mà lấy từ 480 tranh game đã phát hành (`style-baseline.json`): (a) khoảng cách của từng tranh tới art style game ≤ p95; (b) độ lệch chuẩn từng trục trong bộ so với 3.000 bộ ngẫu nhiên cùng cơ cấu bậc rút từ tranh game; điểm đồng nhất S là trung bình hạng phần trăm của 6 trục. **ĐẠT**: S ≤ 50 (không kém một bộ game điển hình), không trục nào quá p90, mọi tranh trong p95. **CHẤP NHẬN**: S ≤ 75, tối đa 1 trục quá p90, tối đa 10 % tranh ngoài p95.
- **Ảnh ghép** `set-collage.png`: các tranh của bộ cạnh nhau, để NHÌN đối chiếu (số đo không chấm đẹp / đúng chủ đề).
Giới hạn: tranh game không phải một phong cách duy nhất (độ lệch giữa các tranh game cũng lớn), nên "đồng nhất" ở đây nghĩa là KHÔNG kém tranh game; muốn chặt hơn thì hạ ngưỡng S trong `picture_set.cjs`.

Mẫu giao việc cho một agent thủ công (dán nguyên, thay phần in đậm)
```
Bạn là agent vẽ tranh pixel cho game Crystal Fill. Đọc kỹ /home/longvv/.t3/projects/crystalfill/tools/levelgen/picture-brief/BRIEF.md
(rồi BRIEF-ref.md, BRIEF-fix.md cùng thư mục khi cần) và làm đúng quy trình trong đó.
CHỦ ĐỀ: <cá koi bơi trong hồ sen>
CHI TIẾT: <2 con cá, lá sen, một bông sen hồng>            (có thể bỏ trống)
ĐỘ KHÓ: <Khó>                                              (Dễ | Thường | Khó | Siêu khó)
[TRANH MẪU: </đường/dẫn/mau.png>  GIỮ: <…>  ĐỔI: <…>]    (chỉ khi sửa từ tranh mẫu)
Ghi mọi file đầu ra vào <thư mục>; không sửa gì trong thư mục bộ công cụ; không commit; không chạy trình sinh màn.
Khi xong trả lời bằng "Báo cáo cuối" theo BRIEF-ref.md §F.
```

Bảo trì
- Đổi ngưỡng: sửa `picture-spec.json`, chạy `node build-brief.cjs`, `bash tests/selftest.sh`.
- `lib/region-dag.cjs`, `lib/metrics.cjs` là bản chép của `tools/studio/lib/v4-region-dag.cjs` (commit 375a5ad) và `tools/levelgen/lab/outline/picture-metrics.cjs`; số đo trùng bản lab 29.700 / 29.700 giá trị trên 300 tranh CF. Game đổi định nghĩa mảng / tầng thì chép lại và chạy lại đối chiếu.
- Gen thật để xác nhận một tranh: `node tools/levelgen/lab/v5-batch-pictures.mjs --from N --to N --tier <bậc> --source grids:DIR --tag X --mechProfile cart-puzzle --profile "CF n1 - free-move, nhiều xích và ẩn"` (DIR chứa đúng một `.grid.json` mỗi màn; chế độ thử, không ghi repo game).
- Cần Python 3 + Pillow, Node ≥ 18; không cần thư viện ngoài.
- Nội dung chỉ chứa số tổng hợp và mã của chúng ta; không chứa tranh của game khác, không chứa asset UI. Thống kê từng tranh của bộ `Paint` (kết quả kiểm 1.196 tranh × 4 bậc) và 3 ví dụ dựng từ bộ này để riêng ở `private/picture-brief-paint-examples/` (gitignore).
