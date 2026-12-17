# BRIEF — vẽ tranh Crystal Fill theo yêu cầu (dành cho agent)

Spec `2026-12-12.1` · file này (phần LÕI) + `BRIEF-ref.md` (tiêu chí từng bậc, công thức theo chủ đề, cạm bẫy, mẫu báo cáo) + `BRIEF-fix.md` (bảng sửa lỗi theo kết quả kiểm, ví dụ đã chạy). Cả hai do `build-brief.cjs` sinh từ `picture-spec.json`; đừng sửa tay các bảng.
Mỗi file ≤ ~20 KB; nếu công cụ đọc file của bạn giới hạn dung lượng, đọc theo đoạn (offset / limit). Nếu công cụ đọc file / log cắt cụt hoặc thay nội dung bằng gợi ý tìm kiếm: chuyển đầu ra vào file (`> out.txt`) rồi đọc theo đoạn; `prepare` đã ghi sẵn `DIR/prepare.txt` (cũng đọc theo đoạn). Đã có lưới `.grid.json` thì `prepare` nhận thẳng nó thay cho ảnh.

## 0. Việc của bạn

Giao **một tranh pixel** (lưới ô, mỗi ô một màu phẳng) đạt kiểm tra tự động của bậc độ khó được yêu cầu **và** nhìn ra đúng chủ đề, đẹp theo phong cách pixel 2D (§4b).
Tranh là nguyên liệu cho bộ sinh màn: một ô tranh = một ô chơi; mỗi mảng liền màu được tô bằng các "xe" cùng màu. Tranh càng nhiều màu / mảng / tầng thì màn càng dài và càng khó.

**Chế độ A — vẽ mới** (mẫu yêu cầu)
```
CHỦ ĐỀ: cá koi bơi trong hồ sen
CHI TIẾT: 2 con cá, lá sen, một bông sen hồng        (có thể bỏ trống)
ĐỘ KHÓ: Khó                                           (Dễ | Thường | Khó | Siêu khó; bỏ trống = Thường)
TUỲ CHỌN: tên file, kích thước W×H, phong cách        (có thể bỏ trống)
```
**Chế độ B — sửa từ tranh mẫu** (thêm các dòng)
```
TRANH MẪU: /đường/dẫn/mau.png                          (pixel-art nhỏ phẳng màu từng ô, hoặc minh hoạ nhiều chi tiết / độ phân giải cao)
GIỮ: dáng con nai, màu cam của thân, kiểu viền đen     (tuỳ chọn)
ĐỔI: thay nền bằng rừng hoàng hôn                      (tuỳ chọn)
```
Thiếu CHỦ ĐỀ (chế độ A) thì hỏi lại; ở chế độ B chủ đề lấy từ tranh mẫu. Thiếu ĐỘ KHÓ thì dùng Thường và nói rõ trong báo cáo.
Chỉ dùng tranh mẫu do người yêu cầu đưa và có quyền dùng; tranh của game khác chỉ để đo, không dùng để phát hành.
**Mô tả không khớp mẫu**: nếu GIỮ / ĐỔI nói về thứ không có trong tranh mẫu (nhầm file, mô tả sai), theo TRANH MẪU (chủ đề lấy từ mẫu), không bịa chi tiết mô tả mà mẫu không có; ghi chỗ lệch ở DÒNG ĐẦU của báo cáo để người yêu cầu quyết định (giao lại bản đúng mô tả bằng chế độ A nếu họ muốn).
**Các loại tranh mẫu** (công cụ tự nhận dạng ở bước `prepare`):
- *Pixel-art nhỏ, mỗi ô là một khối phẳng* — như bộ `Paint` (20–30 ô, 10 px/ô, ~7 màu, nền đặc hoặc **trong suốt**): đọc chính xác từng ô (`png2grid`); ô trong suốt = nền cần thiết kế lại. Pixel-art đã **phóng to rồi làm mềm / nén JPEG** (vd 1024 px của lưới 32×32) cũng được dò lại đúng lưới (lõi mỗi ô phẳng; lưới 8–48 ô mỗi cạnh).
- *Minh hoạ nhiều chi tiết / độ phân giải cao / ảnh chụp*: thu về lưới ≤ 48 ô bằng `ref2grid` (k-means màu + lấy đa số từng ô) thành **BẢN NHÁP**; hãy coi nó là hình mẫu để vẽ lại, không phải kết quả.
- *Vượt giới hạn của lưới* (nhiều hơn 16 màu, chi tiết mịn hơn 1 ô, hơn 48 ô mỗi cạnh): không giữ hết được. Giữ silhouette + 3–5 chi tiết nhận diện + màu chủ đạo; ghi vào báo cáo những chi tiết đã bỏ.

**Bạn phải giao** (thư mục do người yêu cầu chỉ định, mặc định `./picture-out/<tên>/`; `<tên>` = chữ thường không dấu nối gạch ngang, vd `ca-koi-ho-sen`):
1. `<tên>.grid.json` — bản chuẩn. 2. `<tên>.png` — ảnh 10 px / ô. 3. `<tên>.py` — mã vẽ (chế độ B: kèm `ref.png` của mẫu).
4. `<tên>.check.txt` — kết quả kiểm lần cuối: `c.check('hard', report='<tên>.check.txt')` hoặc `node $PACK/picture_check.cjs --grid <tên>.grid.json --tier hard > <tên>.check.txt`.
5. Báo cáo cuối theo mẫu ở `BRIEF-ref.md` §F.

## 1. Công cụ

`PACK=/home/longvv/.t3/projects/crystalfill/tools/levelgen/picture-brief` (Python 3 + Pillow, Node ≥ 18; không cần cài thêm).

| File | Việc |
|---|---|
| `$PACK/picture_kit.py` | vẽ bằng mã: `Canvas` (get / set(x, y, 'tên'), rect, ellipse, ellipse_rot, poly, line, flood, band, patches, leaf, cloud, crescent, plus, dashes, outline, shade, mirror, replace, cleanup(min_region, keep=[(x,y)|hộp]), ascii, check(bậc, report, quiet, extra=['--nb3']), save), `ramp()`, `palette_report()` (cả rule màu dễ nhầm), `plan_palette(K, seeds)` (lập bảng K màu đạt rule màu), `color_rule_report(PAL)`. Toạ độ ô GỒM CẢ BIÊN (`band(y0, y1)`, `rect(x0,y0,x1,y1)` tô cả hàng/cột cuối); tên màu = khoá trong bảng màu của bạn |
| `$PACK/picture_check.cjs` | kiểm tranh: `node $PACK/picture_check.cjs --grid x.grid.json --tier easy\|normal\|hard\|super [--waves] [--slices] [--nb3]` (mã thoát 0 ĐẠT · 1 CHẤP NHẬN · 2 KHÔNG ĐẠT · 3 lỗi đầu vào; ba cờ in sóng mở khoá / lát ngang / mảng bị đếm `sameNb3`) |
| `$PACK/picture_layers.py` | chế độ B: `prepare` (nạp mẫu, kiểm, tách lớp; `--show-mask`, `--box`, `--bg-colors`, `--bg-through`, `--resample`; ghi `DIR/prepare.txt`), `segment` (boxes, bg_colors, bg_through, fg_colors, fg_boxes, exclude…), `Layered` (hai lớp nền / chủ thể; `reframe`, `scale`, `extend`, `crop`, `name(hex)`, `names_table`, `compose`, `report(c)`, `preview_layers`) |
| `$PACK/ref2grid.py`, `png2grid.py` | đổi ảnh minh hoạ / ảnh pixel-art phẳng màu thành `.grid.json` |
| `$PACK/picture-spec.json` | ngưỡng từng bậc (nguồn duy nhất) |
| `$PACK/examples/` | ví dụ chạy được (ĐỌC TRƯỚC khi vẽ). Chế độ A: `ca-koi-ho-sen.hard.py`, `cu-meo-dem.hard.py`, `thuyen-buom-hoang-hon.super.py`, `dau-tay.normal.py`, `meo-cua-so.normal.py`. Chế độ B: `modeB-template.py` (khung trống), `modeB-nai-hoang-hon.hard.py`, `modeB-koala-bach-dan.hard.py` (pixel-art mẫu), `modeB-hoa-hong.hard.py` (JPEG 1024 px mềm của lưới 32×32 → `prepare` dò lại đúng lưới; chủ thể chạm mép khung → `boxes` phủ cả khung), `modeB-o-bien-nang.super.py` (mẫu làm mờ, qua `ref2grid`). Ví dụ nội bộ dựng từ bộ Paint (mặt nạ lan từ biên khi nền trùng màu chủ thể; nền TRONG SUỐT → Siêu khó; sửa tối thiểu cho Thường) để riêng ở `/home/longvv/.t3/projects/crystalfill/private/picture-brief-paint-examples/` — chỉ đọc, đừng chép ra ngoài |

```python
import sys; sys.path.insert(0, '/home/longvv/.t3/projects/crystalfill/tools/levelgen/picture-brief')
from picture_kit import Canvas, ramp, palette_report, plan_palette
PAL = {'nen': '#f7ecd4', ...}            # TÊN → #rrggbb
palette_report(PAL)                       # kiểm màu gần nhau + RULE MÀU DỄ NHẦM TRƯỚC khi vẽ (liệt kê cặp vi phạm theo tên)
# bí? lập bảng đạt rule rồi gán tên: cols = plan_palette(12, seeds=['#34b454', '#0d285c'])   # giữ nguyên seeds
c = Canvas(32, 45, PAL, fill='nen')       # w, h; x → phải, y ↓ xuống, gốc ở góc trái-trên
c.band(...); c.ellipse(...); c.poly(...); c.outline(...); c.shade(...); c.cleanup(min_region=4)
c.save('ten', 'picture-out/ten'); code = c.check('hard', report='picture-out/ten/ten.check.txt')   # 0 ĐẠT · 1 CHẤP NHẬN · 2 KHÔNG ĐẠT
```

## 2. Bậc độ khó → yêu cầu

| Bậc | Mức bằng chứng | Khung gợi ý | Số ô (bắt buộc) | Số màu K (bắt buộc) | R3 ≥ (bắt buộc) | Tiêu chí NÊN: ĐẠT khi ≥ … / CHẤP NHẬN khi ≥ … |
|---|---|---|---|---|---|---|
| **Dễ** (`easy`) | D | 12×14 đến 22×26 | 150–600 | 3–6 | 6 | 1 / 2 (chấp nhận 0) |
| **Thường** (`normal`) | C | 28×32 đến 34×36 (≈ 900–1.100 ô) | 600–1300 | 6–10 | 24 | 3 / 4 (chấp nhận 2) |
| **Khó** (`hard`) | A (cổng) + B/C (tiêu chí mềm) | 32×42 đến 36×46 (≈ 1.300–1.600 ô) | 900–1800 | 8–14 | 24 | 5 / 8 (chấp nhận 3), mục tiêu 6 |
| **Siêu khó** (`super`) | A (cổng) + B/C (tiêu chí mềm) | 32×42 đến 36×46 (≈ 1.300–1.600 ô) | 900–1800 | 9–15 | 22 | 5 / 8 (chấp nhận 3), mục tiêu 6 |

Khó và Siêu khó là hai bậc đã đo kỹ (cổng đã kiểm đối chứng; tiêu chí mềm dò trên 300 tranh). Thường chỉ đo cổng; Dễ chưa đo.
**ĐẠT** = đủ mọi mục BẮT BUỘC + số tiêu chí NÊN ≥ "cần". **CHẤP NHẬN** = đủ BẮT BUỘC, thiếu NÊN nhưng ≥ "chấp nhận". Mục tiêu của bạn là ĐẠT, tốt nhất đạt "mục tiêu".
**ĐẠT chưa phải xong**: bộ kiểm không chấm được chủ đề và vẻ đẹp; bước 5 §3 là bắt buộc, thường cần thêm 1–3 vòng sau khi đã ĐẠT. Chi tiết từng tiêu chí và ràng buộc chung: `BRIEF-ref.md` §A.

## 3. Quy trình chế độ A (làm đúng thứ tự)

1. **Phân tích yêu cầu.** Bậc → cỡ khung và số màu (bảng §2). Gạch ra từng CHI TIẾT; mỗi chi tiết phải thành **một mảng nhìn thấy được ≥ 12 ô** (chính) hoặc ≥ 8 ô (phụ), khác màu liền kề.
2. **Viết bản thiết kế TRƯỚC khi vẽ** (ghi vào báo cáo): (a) khung W×H; (b) **bảng màu**: tên, hex, vai trò (nền / chủ thể / bóng / sáng / nhấn / viền), diện tích dự kiến — lập bằng `plan_palette(K, seeds)` hoặc tự chọn rồi `palette_report()` cho tới khi KHÔNG còn cặp vi phạm rule màu (cặp cùng họ sắc phải cách ≥ 10 L* và ΔE ≥ 15,7; xem §4); (c) **vùng theo chiều cao** từ trên xuống (tên, màu, % chiều cao); (d) vị trí chủ thể (hộp toạ độ) và từng chi tiết.
3. **Vẽ bằng kit**: nền (dải / vùng) → vật phụ → chủ thể → chi tiết lồng → viền → bóng → `cleanup(min_region=4)`.
4. **Kiểm** `c.check('<bậc>')`: đọc từng dòng ✘, làm theo "→" và "kit:" (`BRIEF-fix.md` §D). Sửa một nhóm lỗi mỗi vòng. Tối đa 8 vòng; hết vòng mà chưa ĐẠT thì giao bản tốt nhất và nói rõ tiêu chí còn thiếu.
5. **Xem bằng mắt** (bắt buộc, kể cả khi đã ĐẠT): mở `<tên>.png` (hoặc `c.ascii()`). Nhận ra chủ đề trong 3 giây? đủ chi tiết yêu cầu? (Khó / Siêu khó) không còn nền phẳng? chủ thể không bị cắt xấu? đạt checklist phong cách §4b? Nếu chưa → chỉnh rồi **quay lại bước 4**.
6. **Giao** đủ 5 thứ ở §0.

## 3B. Quy trình chế độ B — từ tranh mẫu (tách chủ thể / nền, sửa từng phần)

Mục tiêu: giữ **nhận diện** của mẫu (chủ thể, màu chủ đạo, nét pixel 2D) nhưng sửa để đạt bậc yêu cầu.
1. **Nạp và chẩn đoán**: `python3 $PACK/picture_layers.py prepare MAU.png --tier <bậc> --out DIR` (tự chọn `png2grid` hoặc `ref2grid`; ép bản nháp: `--resample WxH|auto --colors K`). Đọc (cũng nằm trong `DIR/prepare.txt`): nguồn lưới, mẫu đang vi phạm gì, **bảng tên màu → hex** (tên mẫu là c0, c1…), bảng mảng lớn, **gợi ý khung mới** (`L.reframe`). Mở `DIR/ref.png` và cả **ảnh mẫu gốc** bằng công cụ xem ảnh (bản lưới làm mất chi tiết nhỏ; mẫu có nền trong suốt thì ô trong suốt được tô tạm xám `#cfd8dc` — không phải màu của tranh).
2. **Tách lớp**: xem `DIR/subject-mask.txt` (# = chủ thể), `bg-draft.png`, `fg-draft.png`. Tự động chỉ hợp tranh nền đơn giản; sai (hay gặp: nền nhiều sắc, nền trùng màu chủ thể, khung trang trí quanh tranh, chủ thể chạm mép khung) thì chỉ rõ: `segment(g, boxes=[(x0,y0,x1,y1)], bg_colors=['#…'])` (hộp quanh chủ thể + màu trời / đất), `bg_through=['#…']` (nền lan từ biên qua các màu này — giữ được ô cùng màu nằm TRONG chủ thể), `fg_colors` / `fg_boxes` (ép vào chủ thể), `exclude_boxes` (loại ô lạc). **Chỉ cần truyền một trong `boxes` / `bg_seeds` / `bg_colors` / `bg_through` là luật nền tự động tắt hẳn** (nền = đúng những gì bạn nêu); không truyền gì thì tự động coi mảng không tối chạm mép khung là nền — chủ thể chạm mép (đỉnh hoa bị cắt ở mép trên…) sẽ bị nuốt. Sau khi tách LUÔN xem `subject-mask.txt` (hoặc `prepare ... --show-mask`): `L.report` đo theo chính mặt nạ nên không báo mặt nạ sai. Tự dựng mặt nạ bằng vòng lặp rồi `Layered(g, mask, NAME)` cũng được. Viền đen liền mạch của cả tranh không được coi là nền.
3. **Quyết định GIỮ / ĐỔI** (ghi vào báo cáo) — **CHỦ THỂ LÀ BẤT KHẢ XÂM PHẠM MẶC ĐỊNH**. Mẫu pixel-art đã vẽ nhân vật xong: GIỮ NGUYÊN hình dáng, viền, mắt, chi tiết, mảng màu của chủ thể (công cụ ĐO "% ô chủ thể nguyên vẹn": ≥ 92 % khi chỉ có ảnh mẫu, ≥ 75 % khi có thêm yêu cầu; dưới mức đó bị trả lại). Được làm với chủ thể: (a) ĐỔI MÀU, không đổi hình (theo rule màu §4, `picture_color.cjs fix`), (b) dời chỗ / phóng nguyên lần (`reframe`), (c) nối phần bị cắt ở mép khung. KHÔNG làm với chủ thể TO / ÍT MÀU (chiếm ≥ 50 % khung, ≤ 8 màu): thêm đồng tử / đốm / bóng / viền, tách mảng lớn, làm méo — cố chiều các tiêu chí MỀM (top1, maxRegShare, effK…) bằng cách cắt chủ thể là SAI; chấp nhận **CHẤP NHẬN** và nói rõ trong báo cáo. Chỉ khi người yêu cầu ghi rõ (vd "vẽ thêm chi tiết lên con vật", "đổi kiểu") hoặc chủ thể NHỎ (< 40 % khung) mới được thêm viền / bóng / lồng chi tiết. Cách tăng số màu / số mảng / số tầng mở khoá một cách an toàn: **mở rộng khung và vẽ nền nhiều lớp, nhiều họ sắc quanh chủ thể** (trời nhiều dải, mây, nước, đất, vật phụ cỡ nhỏ ở nền — cùng chủ đề, cùng hướng sáng). Nền — phẳng thì THAY bằng cảnh nhiều vùng; đã giàu thì chỉ chia mảng quá lớn / đổi màu theo độ cao. Theo dòng GIỮ / ĐỔI của người yêu cầu nếu có.
4. **Cỡ khung**: mẫu nhỏ (20–30 ô) → `L.reframe(W, H, scale=k)` đặt chủ thể (phóng nguyên k lần) vào khung đúng ô của bậc rồi vẽ lại nền; hoặc `L.scale(k)` rồi MỞ RỘNG bằng **`L.outpaint_auto(TIER)`** (xem bước 4b) — KHÔNG `L.extend` rồi tự vẽ nền mới. Chủ thể nên chiếm 35–55 % khung (chủ thể TO thì bù bằng khung lớn hơn + nền nhiều lớp, KHÔNG cắt chủ thể): ×2 thường làm chủ thể chiếm gần hết khung (nền ít chỗ), ×1 cần thêm vật phụ + nền cảnh (mẫu 20 ô ở khung Siêu khó chỉ còn đường ×1, chủ thể sẽ < 35 % — bù bằng vật phụ lớn cùng chủ đề trong nền). Mẫu đã gần đủ ô và chủ thể gần kín khung (hạng Thường) → `L.extend(top=…, bottom=…)` thêm hàng nền. Mẫu quá lớn → cắt nền hoặc `ref2grid --size`. **BẮT BUỘC** là số ô của bậc (§2) và mỗi cạnh ≤ 48; "khung gợi ý" của `prepare` chỉ để tham khảo.
4b. **Mở rộng cảnh = outpaint, không vẽ nền mới** (GD 16/12; tranh mẫu là mảnh cắt của cảnh lớn hơn): `L.outpaint_auto(TIER)` phân tích mẫu (chủ thể / nền đã tách), chọn phía THOÁNG (ít chủ thể chạm mép; kín mép thì không mở rộng) rồi kéo dài dải màu sát mép ra ngoài tới cỡ khung của bậc — liền mạch tuyệt đối với mẫu (bản xem trước `DIR/outpaint.png`). Hoặc tự chọn: `L.outpaint(left=, top=, right=, bottom=)`. Sau đó **chỉ tinh chỉnh tối thiểu** phần mới, như hoạ sĩ vẽ tiếp bức tranh: nhìn mẫu xem cảnh có loại vật gì (mây, sóng, lưỡi lửa, lấp lánh, đồi, đá, ánh sáng…) rồi THÊM vài vật cùng loại có **biên lượn** (cloud / ellipse / ellipse_rot / leaf / band wobble ≥ 1,5 / patches), 2–3 tông cùng họ (`L.tone('tên')` trả màu tông đã thoả luật màu), đặt LỒNG NHAU để thành chuỗi mở khoá; hoặc sao chép nét vẽ của mẫu bằng `L.stamp(sx0,sy0,sx1,sy1,dx,dy,flip,recolour)` (`L.sample_box()` = khung mẫu). CẤM: `rect()` / dải / bậc / ô chữ nhật / hộp / ô vuông màu trong phần mới (đã từng ra "khối hộp ở đáy, ô vuông ở đầu tranh" và bị loại), nền khác bảng màu / khác thế giới với mẫu, vật lạ, đổi màu ở đường nối, viền / khung / dải mỏng / hàng ô vuông ở mép. Bộ kiểm: `boxy`, `seamJoin`, `edgeStrip` (BẮT BUỘC Khó / Siêu khó), `fragMid`.
4b-bis. **Nâng số màu / mảng bằng HOẠ TIẾT NỀN đúng kiểu bố cục của mẫu** (nghiên cứu 1.000 tranh pixel thương mại SandyJam, 16/12: trung vị 6 màu / 112 mảng; chỉ 4,7 % tranh ≥ 8 màu và chúng lên màu nhờ tông nền, hoạ tiết nền, lấp lánh dùng LẠI màu có sẵn — không nhờ vật lạ). MỘT lệnh: `L.enrich_bg(TIER)` (tự chọn theo bố cục; `style='rays'|'stripes'|'dots'|'auto'`; hoặc lắp tay `L.pattern(kind, màu_nền, [L.tone(nền), …])`, `L.sparkles(màu_sáng_có_sẵn, n=…)`):
   - Vật thể trên nền PHẲNG (≤ 2 màu nền, mảng nền ≥ 12 % khung): tia toả từ chủ thể / sọc chéo bản rộng / chấm so le bằng các tông của màu nền + sao lấp lánh màu sáng có sẵn. Hoạ tiết phủ cả nền mẫu lẫn phần mở rộng nên KHÔNG thành khung. Thử cả ba kiểu, chọn kiểu hợp tranh (tia hợp hào quang / hoàng hôn, sọc hợp kẹo / đồ ăn, chấm hợp dễ thương); sao lấp lánh nên có ở mọi kiểu.
   - CẢNH nhiều lớp (trời + mây + biển / đất…): KHÔNG rải hoạ tiết (nhìn như dán); `enrich_bg` chỉ chuyển tông lượn (gradient) trong mảng nền lớn chạm mép trên, phần còn lại do outpaint + vật hữu cơ (bước 4b).
   - Mẫu ≤ 4 màu: nền chỉ thêm tối đa 3–4 màu → chưa tới Khó (≥ 8 màu): ghi rõ trong báo cáo, đề nghị bậc Thường. Mẫu kín khung (chủ thể chạm cả 4 mép, không còn nền): không có chỗ cho hoạ tiết, giữ nguyên.
   - **Chi tiết vụn** (chủ thể phức tạp nhiều mảng ≤ 3–6 ô): `python3 $PACK/picture_simplify.py vao.grid.json ra.grid.json` (picture_gen tự chạy khi `fragments` / `fragSmall` trượt): chấm điểm quan trọng từng mảng nhỏ (tương phản, được bao kín, có song sinh đối xứng như cặp mắt), gộp mảng ÍT quan trọng nhất vào màu láng giềng GẦN MÀU NHẤT, trần 6 % ô đổi; chi tiết cố ý giữ thì `--keep x,y;x,y`.
   - **NỀN NHIỀU MÀU, MẢNG TO CẤT SÂU** (GD 17/12; bộ kiểm cảnh báo `colourSpread` / `sameLayerDup` / `bigDeep`, màu VIỀN tối không tính): (a) nền đổi NHIỀU màu để tách mảng, không spam vài màu chính — màu lớn nhất ≤ 22 % ô, ≥ 7 màu ≥ 3 % ô, số mảng của mỗi màu gần nhau; ví dụ xấu: 9 màu nhưng một màu xanh chiếm 39 % ô và 87 % ô thuộc mảng trùng màu với mảng khác cùng tầng. (b) hai mảng CÙNG MÀU không được mở cùng một tầng (xe một màu tô cả hai → dễ): `L.balance_bg(TIER)` ĐỔI MÀU các mảng nền (lấy từ bảng màu sẵn có, KHÔNG đổi hình / tầng mở khoá; mỗi mảng khác mọi mảng kề, ít trùng màu cùng tầng, không màu nào quá 22 %), gọi sau `enrich_bg` và sau mọi lần thêm vật nền. (c) mảng TO (chủ thể to hoặc mảng nền ≥ 3 % khung) phải mở SAU: bọc bằng 1–2 lớp mảng to màu khác (đồi / mây / dải lượn) hoặc CHÈN DẢI NGĂN CÁCH dài (rộng 3 ô, biên lượn, màu khác mọi mảng kề) xuyên qua mảng to — `L.deepen_bg(TIER)` làm tự động (thử nhiều hướng / vị trí, chỉ nhận cách cắt làm mảng to mở sau hơn mà không sinh mảng vụn; gọi TRƯỚC `balance_bg`); đổi màu MỘT PHẦN mảng có sẵn cũng được; không để mảng to chạm hai hàng đáy (trừ vài mảng tô tự do ở đáy); tăng số mảng TO (không phải mảng vụn) để che các mảng liền nhau cùng màu. (d) chủ thể chỉ thêm chi tiết NHẸ để chia mảng (đường / đốm ≥ 4 ô), hạn chế; mắt – mũi – miệng giữ nguyên (có chức năng tô sẵn).
   - **THỨ TỰ LÀM (GD 17/12): SỬA MÀU + CHIA MẢNG TRƯỚC, rồi mới thêm chi tiết nếu cần.** (1) outpaint; (2) chia mảng nền to (`L.deepen_bg`) và đổi màu nền (`L.balance_bg`); (3) CHỈ KHI còn thiếu màu / mảng mới thêm hoạ tiết (`L.enrich_bg`) rồi `balance_bg` lại; (4) vật / chi tiết tự vẽ là bước CUỐI và HẠN CHẾ: trước khi chèn phải biết nó ảnh hưởng gì — `build` TRƯỚC và SAU mỗi lần thêm, so số cảnh báo / mục NÊN; tăng thì BỎ chi tiết đó. Bản khởi tạo (draw.py) đã làm sẵn (1)–(3).
   - **PALETTE MÀU CỦA GAME** (26 màu, `game-palette.json`): được dùng THÊM làm tông nền / màu dải khi bảng màu tranh không đủ: `L.game_colours(gần_màu, avoid=[…], n=2)` (gần họ sắc, qua luật màu, cách màu kề ≥ 0,09 OKLab). Hai màu ĐỨNG GẦN NHAU không được "chìm" vào nhau (OKLab < 0,07 là chìm): `balance_bg` / `deepen_bg` đã tự tránh; màu tự thêm cũng phải cách màu kề ≥ 0,09.
   - **Đổi màu CHỦ THỂ khi có vấn đề (rule màu kế thừa) được phép, NHƯNG phải so sánh nhanh trước / sau**: `python3 $PACK/picture_compare.py truoc.grid.json sau.grid.json so-sanh.png` (cấu trúc mảng PHẢI giữ nguyên, danh sách màu đổi kèm ΔL / Δsắc, ảnh cạnh nhau); picture_gen tự làm khi tự sửa màu (`result.colorFix.compare`). Đổi chủ thể quá mạnh (điểm art < 50) hoặc làm mất chủ thể thì huỷ.
   - **KHUNG VUÔNG là ưu tiên** (tối đa 42×42; chủ thể to ≈ 1.764 ô): chỉ làm chữ nhật khi mẫu đã vượt cạnh vuông hoặc khung vuông không qua cổng gen thật; chữ nhật thì GHI CHÚ rõ trong báo cáo cuối (cần xếp lại layout khi add vào level).
5. **Sửa từng lớp** (`examples/modeB-template.py`): nền bằng `L.bg.*`, chủ thể bằng `L.fg.*` (ô trống = `_empty`, trong suốt). Giữ nhất quán: cùng hướng sáng, cùng độ dày viền, cùng mật độ pixel. Mẹo: tra màu **theo hex** (`L.name('#ff0000')`, `L.names_table()`), đừng đoán theo thứ tự c0, c1… (file ra sắp màu theo diện tích nên chữ cái trong `rows` ≠ thứ tự tên); `L.add_colours({...})` thêm màu mới; `reframe` / `extend` làm lớp chủ thể có phần trống — chủ thể bị cắt ở mép thì tự vẽ nối phần vai (sau `reframe` có `L.ox, L.oy, L.sw, L.sh` = vị trí hộp chủ thể); `L.fg.outline(..., diag=True)` viền liền ở góc chéo, mặc định chỉ viền lên ô trống (không ghi đè chủ thể); `c.dashes(...)` cho bọt sóng / vệt nắng, `c.shade(...)` đổ bóng liên tục dọc cạnh. `cleanup` nuốt chi tiết 1–3 ô của mẫu (mắt 1×2, tâm lấp lánh): muốn giữ thì `c.cleanup(4, keep=[(x, y), …])` trong ngân sách mảnh vụn (§4).
6. **Ghép và kiểm**: `c = L.compose(); c.cleanup(4); L.report(c); c.check('<bậc>')`. `report(c)` cho biết giữ bao nhiêu chủ thể (nên kept ≥ 92 %, thêm mới ≤ 40 %); số này chỉ có nghĩa khi mặt nạ đúng với chủ thể thật của mẫu (mặt nạ tự dựng thì kept luôn 100 %) và vật thêm ở lớp nền không tính vào "thêm mới". Cần xem bảng chẩn đoán: `c.check('<bậc>', extra=['--nb3', '--waves'])`.
7. **Xem bằng mắt + §4b**, rồi giao 5 thứ ở §0 kèm bảng "mẫu → bản cuối" (số đo hai bản) và danh sách điều đã GIỮ / đã ĐỔI.

## 4. Luật vẽ

**Khung.** Khó / Siêu khó: khung dọc 32×44 (1.300–1.600 ô); Thường: ≈ 28×34 (800–1.100 ô); Dễ: 12×14 … 22×26. Mỗi cạnh ≤ 48. Khó / Siêu khó cao ≥ 40 hàng để đủ ≥ 5 tầng. Thiết kế trên lưới nhỏ rồi nhân hệ số S là tuỳ chọn (ví dụ dâu tây); vẽ thẳng trên khung thật cũng được.

**Màu.**
- Chọn bảng màu TRƯỚC và PHẢI đạt rule màu dễ nhầm (mục check `colorRule`, BẮT BUỘC). `ramp(hex, 1, 1)` tạo biến thể cách nhau ~7–17 L*: có thể vẫn vi phạm (cần ≥ 10 L* và ΔE ≥ 15,7 giữa hai màu cùng họ sắc): đặt `step` lớn hơn, dùng `plan_palette(K, seeds)`, hoặc chọn tay các tông cách nhau rõ; thêm màu bằng họ sắc khác (khác họ sắc thì luôn đạt). Thêm 2–4 màu nhấn thuộc họ sắc khác. Một màu có thể đóng nhiều vai (mõm và yếm dùng lại màu khung) — nhất là bậc Thường, K ≤ 10.
- Mọi cặp màu cách nhau RGB L1 ≥ 60 và OKLab ≥ 0,06; biến thể sáng–tối cách nhau ≥ 0,07 OKLab (hai màu gần hơn bị Level Studio / game gộp làm một và phá cấu trúc mảng). Cách tách nhanh: đổi độ sáng ≥ 10 % hoặc đổi hue ≥ 15°.
- **Tuyệt đối không dùng `#1f1f1f`** (bộ sinh coi là tường). Viền / tối nhất dùng `#3b2419`, `#23262e`…
- Mỗi màu ≥ 8 ô. Khó / Siêu khó: không màu nào > 22 % số ô; ba màu lớn nhất ≤ 52 %; ≥ 7 màu mỗi màu ≥ 5 %. Gợi ý (không kiểm tự động): ≥ 5 họ màu, ≤ 4 màu cùng họ.
- **Chế độ B — đếm ngân sách màu trước khi thiết kế nền**: số màu CÓ MẶT K tối đa là 14 (Khó) / 15 (Siêu khó) / 10 (Thường). Màu giữ lại của chủ thể mẫu chiếm trước (bướm 9 màu → nền mới chỉ còn ~5–6 màu); thiếu thì cho nền dùng lại màu chủ thể cùng họ (trời lấy lại màu xanh của cánh…) hoặc gộp các biến thể sáng / tối của chủ thể.

**Mảng.** "Mảng" = các ô liền nhau cùng màu, tính cả đường chéo (8 hướng); `cleanup` và bộ kiểm dùng cùng quy tắc.
- **Mảnh vụn (mảng ≤ 3 ô):** tổng ≤ 5 % số ô và ≤ 48 ô — chúng không có xe riêng (xe ≥ 5 gem), người dùng phải chạy "Tô trước chấm lẻ" trong Level Studio. Mặc định dọn sạch: vẽ chi tiết ≥ 2×2 hoặc dấu cộng 5 ô rồi `c.cleanup(min_region=4)`; chỉ giữ chấm lẻ khi phong cách cần (điểm sáng trong mắt, lấp lánh kiểu kawaii). Giữ ≤ 2 % thì khỏi tô trước thủ công; vượt 2 % thì báo cáo ghi số ô chấm lẻ.
- Khó / Siêu khó: mảng lớn nhất ≤ 18–20 % số ô; nhiều mảng cỡ 8–42 ô; các mảng > 80 ô gộp ≤ 35 % diện tích; **mỗi màu xuất hiện ở ≥ 3 mảng tách rời** (nước có gợn, lá nhiều mảng, mây…).
- Không để một mảng chạy thẳng từ đáy lên quá 60 % chiều cao (Siêu khó có tiêu chí `laneUpShare`; Khó chỉ là khuyến nghị).
- **Gọn, không vụn (mục `fragSmall`):** ô thuộc mảng ≤ 6 ô ≤ 4 % số ô là sạch; **Khó / Siêu khó BẮT BUỘC ≤ 8 %** (các bậc khác chỉ cảnh báo). Mảng ≤ 6 ô là mảng li ti (đốm, lá lẻ, chấm sáng, sóng đứt đoạn): muốn thêm chi tiết nền thì vẽ **cụm LỚN ≥ 7 ô** (khối ≥ 3×3, lá cả chùm, đá cả tảng, sóng liền dải), ít mảng to thay vì nhiều mảng nhỏ; sau khi vẽ `c.cleanup(min_region=7)` ở NỀN / vật phụ. Có ảnh mẫu giữ chủ thể thì mảng của chủ thể không bị tính (bộ kiểm nhận `subject-ref.grid.json` cạnh lưới).

**Nền.** Khó / Siêu khó: **không nền phẳng** — nền là cảnh: ≥ 3 dải / vùng + gợn (nước, trời + mây, núi, đất, tường + kệ…); `band(..., wobble=0)` cho đường chân trời thẳng, `wobble` > 0 cho nước / đồi. Thường: nền ≤ 40 % và chia ≥ 2 vùng. Dễ: nền phẳng được.

**Chủ thể và tầng.** "Tầng" = số mảng phải tô trước khi tới mảng đó (2 hàng đáy mở sẵn). Muốn ≥ 5 tầng: **chồng lớp theo chiều cao** và **lồng chi tiết trong chi tiết** (thân → đốm → mắt 2×2; cánh hoa → nhuỵ → hạt); đặt chủ thể **trọn** trong một dải nền để phải tô dải đó trước. Chủ thể chiếm 35–55 % khung (Khó / Siêu khó có thể 2–3 chủ thể + vật phụ).
**Hai hàng đáy:** chỉ 3–4 màu và có ≥ 3 mảng lớn (≥ 14–16 ô) chạm đáy (đất, nước sâu, mặt bàn…): chỗ chuỗi mở màn "đóng trọn mảng".
**`sliceOverlap`** = chia tranh thành các lát ngang cao `round(H/10)` hàng (tối thiểu 2), lấy độ trùng Jaccard giữa tập màu của hai lát liền nhau rồi lấy trung bình: lát nào cũng dùng cùng vài màu thì vượt ngưỡng; hãy cho mỗi độ cao một bộ màu riêng (trời / núi / cây / đất). Chủ thể cao hơn ~60 % khung thì lát nào cũng chứa nhiều màu của chủ thể nên tiêu chí này gần như bất khả — chấp nhận thiếu nó (còn lại đủ NÊN là ĐẠT), đừng phá chủ thể để chiều nó.
**Đối xứng** không bắt buộc, không giúp độ khó. Dòng "lớp hình học" trong báo cáo kiểm chỉ để tham khảo, bỏ qua.

## 4b. Phong cách pixel 2D — ĐẸP và ĐỒNG ĐỀU (kiểm bằng mắt ở bước 5; bộ kiểm có cảnh báo `detailEven`)
Mục tiêu: nhìn vào là thấy MỘT họa sĩ vẽ cả tranh — chủ thể, vật phụ và môi trường cùng phong cách, cùng độ chi tiết. Bộ kiểm không chấm đẹp: bạn phải tự chấm bằng ảnh `final.png`.
- **Một hướng sáng** cho cả tranh (mặc định trái-trên): sáng ở cạnh trên-trái, tối ở dưới-phải; bóng đổ cùng hướng.
- **Viền thống nhất**: cùng một họ màu viền tối (nâu đậm / xanh đêm, không đen thuần), dày 1 ô, cho chủ thể VÀ vật ở nền gần; vật nền xa viền tối nhẹ hơn (cùng tông của chính nó) để lùi ra sau. Mẫu có viền thế nào thì vật mới viền y như vậy.
- **Mỗi vật 3–4 bậc tông** (tối – vừa – sáng + điểm nhấn), tông tối thiên lạnh, tông sáng thiên ấm; điểm sáng 1–2 ô ở phía nguồn sáng. Vật chỉ 1 tông = chưa xong.
- **Chi tiết đặc trưng của TỪNG vật**, không dùng hình học trơn: cây (tán nhiều cụm lá chồng nhau + thân có vân + chỗ tối dưới tán + rễ); đá (mặt sáng / mặt tối + vết nứt); nhà (mái, ngói / gạch, cửa, cửa sổ có khung + ánh sáng); nước (sóng 2 tông, phản chiếu, bọt); mây (2–3 tông, đáy xám xanh); cỏ / đất (đá nhỏ, cọng cỏ, vân); kim loại / kính (vệt sáng); lông / vảy / lá (hoạ tiết lặp có nhịp).
- **Đồng đều mật độ chi tiết**: không để nền chỉ là dải màu phẳng trong khi chủ thể nhiều chi tiết (và ngược lại). Mỗi vùng ~ 1/9 khung đều có vật hoặc kết cấu; mảng phẳng liền > 40 ô cần chia bằng tông / vân / vật nhỏ. Cảnh báo `detailEven` báo vùng nghèo nhất.
- **Chiều sâu**: 3 lớp (gần: viền đậm, tương phản cao, chi tiết nhiều → xa: viền nhạt, ít tương phản, màu nhạt / lạnh hơn) nhưng KHÔNG xa thì phẳng trơn.
- **Không dither, không chấm lốm đốm** (mảng ≤ 3 ô bị cấm): dùng dải và vệt. Đường cong sạch: tránh "bậc thang đôi", ưu tiên cạnh 45°; không ô lẻ.
- **Mật độ pixel đồng nhất** (không trộn ô 1×1 với khối 2×2 trong cùng một vật); chủ thể đọc được khi nhìn thu nhỏ; tương phản chủ thể – nền đủ.
- **Bảng màu hài hoà**: một tông chủ đạo + 1–2 màu nhấn; nền hợp ánh sáng của chủ thể; vật nền dùng lại / biến thể màu của chủ thể khi có thể.
- **Có ảnh mẫu**: lấy hồ sơ phong cách của mẫu (màu viền, độ dày, số tông, mật độ — công cụ in sẵn trong lời nhắc) làm chuẩn cho MỌI thứ bạn thêm vào.

## 4c. Chủ thể TO (≥ 40 % khung): ít thêm mảng phụ, độ khó đến từ bối cảnh (GD 15/12)
Khi chủ thể to (hoặc tranh mẫu có chủ thể to), cách làm đúng là **giữ chủ thể + dựng bối cảnh dẫn đường**, KHÔNG rắc thêm chi tiết lên chủ thể và KHÔNG rắc mảng phụ tràn lan:
1. **Ngân sách chi tiết** (công cụ tính sẵn trong lời nhắc): chỉ thêm phần bậc yêu cầu còn THIẾU so với chủ thể (số màu, số mảng ≥ 3 ô, số ô) cộng lề nhỏ. Mỗi mảng mới ≥ 7 ô; ưu tiên ít mảng LỚN. Mỗi chi tiết thêm phải trả lời được: "nó cần cho bậc hoặc cho đường đi?" — không thì bỏ.
2. **Đường mở khoá tới chủ thể** (người chơi tô từ dưới lên, mở mảng kề khi đã tô xong mảng trước): ĐÁY (≥ 3 hàng dưới chân chủ thể, mảng ≥ 16 ô, 2–3 màu) → lên → sang bên → xuống chủ thể mở cuối. Với tranh có mẫu, các tầng này lấy từ phần **outpaint** cộng vài vật hữu cơ lồng nhau của chính cảnh (mây / đồi / sóng / ánh sáng, biên lượn), mảng sau nằm sau lưng mảng trước; KHÔNG dùng dải / bậc chữ nhật (`boxy` chặn), KHÔNG thêm vật lạ không có trong cảnh mẫu. Phần mở rộng là outpaint liền mạch (L.outpaint_auto), không phải nền vẽ mới; chỉ tinh chỉnh: chia dải kéo dài thành bậc / dải to cùng họ màu, so le để mảng sau nằm sau lưng mảng trước. Đừng dựng viền, khung, dải mỏng hay hàng ô vuông ở mép.
3. **Mở rộng bằng outpaint, không dựng khung** (§3B bước 4b): `seamJoin` ≥ 40 %, `edgeStrip` ≤ 18 % và `boxy` ≤ 5 % (khối hộp / ô vuông trong phần thêm; BẮT BUỘC ở Khó / Siêu khó). Cạnh ≤ 48; chủ thể nên chiếm 40–55 % khung sau khi mở rộng.
4. **Bộ kiểm chủ thể muộn** (cảnh báo, ở chế độ có ảnh mẫu giữ chủ thể): `subjectLate` (ô chủ thể mở sớm không quá 2 %, tầng TB ≥ 0,45 × Lmax), `routeWinding` (≥ 3/4 dấu hiệu: chủ thể muộn, đường đi lên, sang bên, xuống chủ thể). Đây là số đo cấu trúc, không phải bot chơi: độ khó thật do `--verify-gen` kết luận.
5. Chưa đạt hết tiêu chí MỀM mà chủ thể phải giữ nguyên → dừng ở CHẤP NHẬN và nói rõ, KHÔNG sửa chủ thể.

## 4d. Nền là CHUỖI mảng to đan xen, chặn nhau (mọi chủ đề, bậc Thường / Khó / Siêu khó; GD 16/12)
Người chơi tô từ hai hàng **đáy** lên; mảng chỉ mở khi mảng kề bên dưới đã tô xong. Vì vậy bố cục nền làm như bố cục level: **chuỗi mảng to nối tiếp**, không phải khung viền, không phải đống mảng nhỏ song song.
1. **Đáy = vùng tô tự do**: ≤ 6 mảng (nên 2–4), mỗi mảng ≥ 16 ô và dày ≥ 4 ô, tổng ≥ 8 % số ô → người chơi tô liền mạch, không bị ngắt quãng.
2. **Chuỗi 6–10 mảng to** (≥ 25 ô, dày ≥ 4 ô) mở lần lượt: mỗi mảng chỉ chạm mảng ngay trước nó; mảng sau nằm **sau lưng** mảng trước. Dựng bằng vòm / đồi / tầng mây / sóng có **biên lượn** chồng lên nhau, so le trái–phải (rắn lượn); mảng này ôm một phần mảng kia. Không dùng `rect()` cho vật nền: ra khối hộp chữ nhật, xấu và bị `boxy` chặn khi có tranh mẫu.
3. **Không tầng mở khoá nào chứa > 38 % số ô hoặc > 14 mảng** (bộ kiểm: `startBlock`, `waveSpread`, `waveWidth`, in bảng "tầng: số mảng / số ô"). Cấm: dải viền mỏng ≤ 2 ô dọc mép tranh, khung ảnh bốn phía, rắc nhiều mảng nhỏ làm hoa văn (hoa văn = vài mảng ≥ 7 ô nằm BÊN TRONG mảng to).
4. **Lập kế hoạch trước khi vẽ**: dòng đầu `draw.py` ghi `# CHUỖI: A(đáy) → B → C → …` (thứ tự mở khoá) rồi vẽ đúng thứ tự. Vật dựng từng chặng theo chủ đề (bảng §4c); mọi vật cùng thế giới, ánh sáng, bảng màu.
5. **Tránh chi tiết quá vụn**: ô nền thuộc mảng ≤ 12 ô ≤ 10 % (`fragMid`); họa tiết lặp (ô cửa sổ, gạch, hàng ô vuông, bảng màu, đốm rải) dùng vài mảng ≥ 16 ô; mỗi vật nền là một khối to 2–3 tông.
6. Đây là số đo cấu trúc (cảnh báo, PHẢI xử lý ở lượt chỉnh phong cách); độ khó thật do gen thử (`--verify-gen`) kết luận.

## 5. Giới hạn của bộ chuẩn (đọc trước khi tin tuyệt đối)
- Mọi số là **thang bot**, chưa có người chơi. Ngưỡng Khó / Siêu khó dò trên 300 tranh (ngoài mẫu chưa kiểm); Thường chỉ có cổng; Dễ chưa đo.
- Bộ kiểm **không chấm được thẩm mỹ và chủ đề**; ĐẠT mà xấu / không ra chủ đề là chưa xong.
- Tranh ĐẠT chưa đảm bảo màn giải được hay đúng thời lượng: bước gen thật (`BRIEF-fix.md` §E) mới xác nhận; số ví dụ gen thật còn ít.
- Đừng hạ ngưỡng để "cho qua": KHÔNG ĐẠT mà tranh đã đẹp thì báo cáo trung thực và đề xuất, đừng sửa `picture-spec.json`.
