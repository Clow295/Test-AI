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
- Bộ kiểm không chấm đẹp / đúng chủ đề: NHÌN `final.png` (hoặc `gallery.html`) trước khi dùng. Gen thật ở thang bot, ngưỡng từ 13 tranh (`picture-spec.json › genGate`); bậc Dễ chưa có cổng.
- Agent chạy với danh sách lệnh được phép (python3, node, ls, cat…) và chỉ ghi trong thư mục `--out`; nên chạy trên máy dev của bạn.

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
