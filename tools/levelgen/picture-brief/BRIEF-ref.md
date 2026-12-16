# BRIEF-ref — bảng tra cho agent vẽ tranh Crystal Fill

Spec `2026-12-12.1` · phần LÕI (quy trình, luật vẽ, phong cách) ở `BRIEF.md`; bảng sửa lỗi + ví dụ ở `BRIEF-fix.md`. File này do `build-brief.cjs` sinh từ `picture-spec.json`.

## A. Tiêu chí từng bậc

**Dễ (`easy`)** — tranh nhỏ, dễ đọc: nền phẳng được, mảng to, ít màu. Chưa đo bằng bot; mốc suy từ giai đoạn đầu của game tham chiếu.

BẮT BUỘC theo bậc: số ô 150–600 · 3–6 màu · ≥ 6 mảng ≥ 3 ô

NÊN (cần ≥ 1/2 để ĐẠT):
- `feed14` — ≥ 2 mảng ≥ 14 ô chạm 2 hàng đáy
- `maxRegShare` — mảng lớn nhất ≤ 45 % số ô
- (cảnh báo, không tính điểm) `fragmentsClean` — ≤ 2 % ô trong mảng ≤ 3 ô (không cần tô trước thủ công)

**Thường (`normal`)** — cổng đã đo (diện tích ≥ 600, K ≥ 6, R3 ≥ 14) + R3 ≥ 24 để màn Thường KHÔNG quá dễ (trong cổng: R3 ≥ 24 → 94 % màn có D★ ≥ 0,45; R3 20–25 → 26 % quá dễ; R3 ≥ 30 → 100 %); phần mềm là mốc thiết kế (mảng sạch, có vùng lớn mở sẵn), chưa đo riêng.

BẮT BUỘC theo bậc: số ô 600–1.300 (nên 800–1.100 để ≈ 2 phút) · 6–10 màu · ≥ 24 mảng ≥ 3 ô (nên ≥ 28; dưới 24 màn Thường hay quá dễ)

NÊN (cần ≥ 3/4 để ĐẠT):
- `feed16` — ≥ 3 mảng ≥ 16 ô chạm 2 hàng đáy
- `maxRegShare` — mảng lớn nhất ≤ 35 % số ô
- `Lmax` — ≥ 3 tầng mở khoá (Lmax ≥ 2)
- `top1` — màu lớn nhất ≤ 40 % số ô
- (cảnh báo, không tính điểm) `fragmentsClean` — ≤ 2 % ô trong mảng ≤ 3 ô (không cần tô trước thủ công)

**Khó (`hard`)** — cổng đã kiểm đối chứng (3SETS); 8 tiêu chí mềm dò trên 300 tranh (trong cổng: 0–2 tiêu chí → 53 % đạt chuẩn, 3–4 → 81 %, 5–6 → 80 %, 7–8 → 100 %).

BẮT BUỘC theo bậc: số ô 900–1.800 (nên 1.300–1.600 để ≥ 270 s) · 8–14 màu (nên 10–12) · ≥ 24 mảng ≥ 3 ô (nên 28–36)

NÊN (cần ≥ 5/8 để ĐẠT):
- `top1` — màu lớn nhất ≤ 22 % số ô
- `effK` — số màu hiệu dụng effK ≥ 8,5
- `maxRegShare` — mảng lớn nhất ≤ 20 % số ô
- `Lmax` — ≥ 5 tầng mở khoá (Lmax ≥ 4)
- `sliceOverlap` — sliceOverlap ≤ 0,62 (lát ngang liền nhau ít màu chung)
- `sameNb3CellShare` — sameNb3CellShare ≤ 0,28
- `minCutW` — cổ chai minCutW ≤ 4 (cần có tầng giữa: minCutW ≥ 0)
- `mMean` — tầng trung bình mMean ≥ 1,0
- (cảnh báo, không tính điểm) `feed14` — ≥ 3 mảng ≥ 14 ô chạm 2 hàng đáy; `openColors` — ≤ 4 màu chạm 2 hàng đáy; `hueFamilies` — ≥ 5 họ màu; `fragmentsClean` — ≤ 2 % ô trong mảng ≤ 3 ô (không cần tô trước thủ công)

**Siêu khó (`super`)** — như Khó nhưng nghiêng về nhiều màu đều (top1, top3, effK). Trong cổng: 0–2 tiêu chí → 46 % đạt chuẩn, 3–4 → 76 %, 5–6 → 80 %, 7–8 → 100 %.

BẮT BUỘC theo bậc: số ô 900–1.800 (nên 1.300–1.600 để ≥ 270 s) · 9–15 màu (nên 11–13) · ≥ 22 mảng ≥ 3 ô (nên ≥ 28)

NÊN (cần ≥ 5/8 để ĐẠT):
- `top1` — màu lớn nhất ≤ 22 % số ô
- `top3` — ba màu lớn nhất ≤ 52 % số ô
- `effK` — số màu hiệu dụng effK ≥ 8,5
- `maxRegShare` — mảng lớn nhất ≤ 18 % số ô
- `Lmax` — ≥ 5 tầng mở khoá (Lmax ≥ 4)
- `sliceOverlap` — sliceOverlap ≤ 0,62
- `laneUpShare` — đường thẳng lên đỉnh laneUpShare ≤ 0,10
- `nReg18` — ≥ 15 mảng ≥ 18 ô
- (cảnh báo, không tính điểm) `feed14` — ≥ 3 mảng ≥ 14 ô chạm 2 hàng đáy; `openColors` — ≤ 4 màu chạm 2 hàng đáy; `hueFamilies` — ≥ 5 họ màu; `fragmentsClean` — ≤ 2 % ô trong mảng ≤ 3 ô (không cần tô trước thủ công)


**Ràng buộc chung (mọi bậc, BẮT BUỘC)**
- Mỗi cạnh 8–48 ô — game từ chối tranh > 48 ô một chiều (js/level-json.js MAX_SIDE).
- Bảng màu ≤ 16 màu, không màu thừa — Level Studio nhập ảnh tối đa 16 màu (convert.mjs maxColors).
- Không dùng #1f1f1f — #1f1f1f là màu TƯỜNG của bộ sinh: ô màu này bị coi là tường (tô đen sẵn), không phải ô chơi.
- Mọi cặp màu: RGB L1 ≥ 60 và OKLab ≥ 0,06 — Level Studio gộp hai màu có RGB L1 ≤ 40 làm một khi nhập ảnh; chừa lề lên 60; game gộp hai màu cách nhau < 0,05 OKLab; chừa lề lên 0,06.
- Không mảng ≤ 2 ô; ô thuộc mảng ≤ 3 ô ≤ 5 % — mảnh ≤ 3 ô không có xe riêng (xe ≥ 5 gem): bộ sinh / người dùng phải 'Tô trước chấm lẻ' (Level Studio): trần 5 % số ô và ≤ 48 ô (vượt 8 % lint bắt vẽ lại).
- Mỗi màu có ≥ 8 ô — màu chỉ vài ô là nhiễu, không phải màu thật của tranh.
- **Rule màu dễ nhầm (BẮT BUỘC, mức tạm ổn)**: hai màu KHÁC họ sắc (lệch sắc LCh ≥ 25°) luôn đạt. Hai màu CÙNG họ sắc phải cách xa đủ phân biệt: ΔE2000 ≥ 15.7 VÀ chênh độ sáng L* ≥ 10 (xám / trắng / đen so với nhau ≥ 15). Mù màu chỉ cảnh báo. Mức KHUYẾN NGHỊ (cảnh báo `colorStrict`, không bắt buộc) là config đã siết của game: họ sắc rộng 60°, ΔE 32→20 theo số màu, L* ≥ 25. Vì vậy ramp "tối / vừa / sáng" của một màu cần cách nhau rõ về độ sáng (≥ 10 L*, nên ≥ 15–25). Lập bảng màu mới bằng `plan_palette(K, seeds)` (đạt cả mức khuyến nghị) hoặc `node $PACK/picture_color.cjs plan --k K`; kiểm bằng `palette_report(PAL)`.

Khác biệt cần nhớ: bảng màu khai báo ≤ 16 màu (giới hạn của bước nhập ảnh Level Studio) còn số màu CÓ MẶT K của bậc là 8–14 (Khó) / 9–15 (Siêu khó) — hai giới hạn khác nhau.
Các tiêu chí đánh dấu "cảnh báo" (feed14, openColors, hueFamilies) không tính điểm; chúng là khuyến nghị.

## B. Công thức theo loại chủ đề

| Loại | Nền (Khó / Siêu khó) | Chủ thể | Ngân sách màu (K = 11–13) |
|---|---|---|---|
| Con vật trong môi trường (cá, chim, mèo…) | 3–4 dải môi trường (nước / trời / cỏ / đất) + gợn; 2–3 vật phụ (lá, đá, cỏ) | 1–2 con, 30–45 % khung, lệch tâm; thân → đốm → mắt; viền | môi trường 4–5 · vật phụ 3 · con vật 4–5 |
| Vật thể đơn (trái cây, đồ dùng) | tường phía sau (2 dải) + mặt bàn / kệ (chạm đáy, ≥ 3 mảng); vật phụ nhỏ | 1 vật 45–60 % khung; sáng / tối / đổ bóng; chi tiết 2×2 | nền 4 · vật thể 5 · phụ 3 |
| Phong cảnh (biển, núi, rừng) | 4–6 dải theo chiều cao (trời, mây, núi xa, núi gần, cây, đất / nước); mỗi dải bộ màu riêng | điểm nhấn (thuyền, nhà, cây lớn) 20–30 % khung, có thể 2 điểm nhấn | mỗi dải 2 màu; điểm nhấn 3–4 |
| Công trình / xe | trời + mây + mặt đất; vật phụ (cây, hàng rào) | nhiều khối (mái, tường, cửa, cửa sổ ≥ 2×2), cờ / đèn làm chi tiết nhấn | nền 4 · công trình 5–6 · nhấn 2 |
| Nhân vật | cảnh phía sau 2–3 vùng | đầu – thân – tay; tóc, mắt, trang phục nhiều mảng; viền | nền 4 · da 2 · tóc 2 · trang phục 3–4 |
| Hoa / cây | nền 2–3 dải + chậu / đất | cánh / lá nhiều mảng (mỗi màu ≥ 3 mảng), nhuỵ / gân là chi tiết lồng | nền 3 · lá 3 · hoa 4 · chậu 2 |

**Bậc Thường** (K 6–10): cùng khung ≈ 28×34 nhưng đơn giản hoá: 1 chủ thể lớn, nền 2 vùng (tường + bàn), chi tiết ≥ 2×2. Ngân sách chật: dùng lại một màu cho nhiều vai (mõm / yếm dùng màu khung; mắt dùng màu trời), bỏ `shade` / `outline` nếu hết màu, vẽ thẳng `rect` / `poly`. R3 ≥ 26 để màn không quá dễ.
**Bậc Dễ** (K 3–6): 1 chủ thể rất rõ, nền phẳng được, mảng to, khung 12×14 … 22×26.

## C. Cạm bẫy thường gặp
- **y đi xuống**: `Canvas` có gốc ở góc trái-trên; "đáy tranh" là `y = h-1`.
- **Hai hàng đáy** quyết định cấu trúc, đừng bỏ phí: đặt đất / nước sâu / mặt bàn ở đáy, ≥ 3 mảng lớn chạm đáy.
- **`cleanup` xoá chi tiết nhỏ** (mắt, hạt, sao, đốm phải ≥ 4 ô, khối 2×2). Vẽ chi tiết nhỏ SAU `cleanup` thì phải tự kiểm không có mảng ≤ 2 ô rồi chạy `cleanup` lần nữa.
- **Mảng tính 8 hướng**: hai ô chéo nhau cùng màu là một mảng (bộ kiểm và `cleanup` cùng quy tắc).
- **Chủ thể bị cắt ở mép khung của mẫu** (đỉnh hoa, cánh chạm mép): viền hở ở mép; khép lại bằng `L.fg.outline([màu_chủ_thể], 'vien', diag=True)` sau `reframe` / `extend` (khung mới có chỗ cho viền).
- **Tỉ lệ chủ thể / khung** không được bộ kiểm chấm: chủ thể > 60 % khung vẫn ĐẠT nhưng nền thưa — `L.report(c)` in lưu ý; xem bằng mắt.
- **Đường tròn bán kính nhỏ** vẽ ra mảnh vụn: dùng `ellipse` với rx, ry ≥ 2.
- **`ramp` hai bậc quá gần** sau khi kẹp màu: luôn chạy `palette_report`. **Rule màu dễ nhầm (`colorRule`)**: cặp cùng họ sắc cần ≥ 10 L* chênh và ΔE ≥ 15,7 (khác họ sắc luôn đạt); ramp 3–4 bậc phải cách nhau rõ, hoặc dùng `plan_palette`. Tranh mẫu có màu vi phạm: `node $PACK/picture_color.cjs fix --grid … --out …` đổi màu (giữ hình) hoặc khoá màu chủ thể `--lock #hex`.
- **`patches(over=…)`** in cảnh báo khi không ô nào khớp `over` và trả về số ô đã vẽ; `outline(over=…)` chỉ có tác dụng với `side='outside'`. `patches` ra khối bầu dục; vệt nắng / bọt sóng nên dùng `c.dashes(y, x0, x1, màu)`.
- **`picture_check.cjs --waves`** in từng sóng mở khoá (để hiểu `minCutW`), **`--slices`** in từng lát ngang và Jaccard với lát dưới (để sửa `sliceOverlap`).
- **Nhiều vệt cùng màu trên một dải** làm tăng `sameNb3CellShare`; ít vệt LỚN tốt hơn nhiều vệt nhỏ. Cân bằng với `top1` / `maxRegShare`.
- **Ảnh từ mô hình vẽ ảnh** (răng cưa, chuyển sắc) không dùng trực tiếp được: `ref2grid.py` chỉ cho bản nháp, phải chỉnh lại.
- Level Studio khi nhập có thể in cảnh báo "> 11 màu" hoặc "lưới > 33 ô": cảnh báo cũ của Studio; game chấp nhận tới 48×48 và 52 màu, bộ tranh hiện có đã dùng tới 40×40 / 17 màu. Với Khó / Siêu khó cứ nhập.
- **Siêu khó có thể cần ô thứ 6**: gen thật có thể cho "giải được ở 6 ô, không ở 5 ô" (cứu bằng ô quảng cáo, trong dung sai của bậc). Nếu không giải được ngay cả ở 6 ô thì tranh / màn lỗi — báo người bảo trì.
- Đừng hạ ngưỡng để "cho qua": KHÔNG ĐẠT mà tranh đã đẹp thì báo cáo trung thực và đề xuất.

(Mục D — bảng sửa lỗi theo kết quả kiểm — và mục E — ví dụ đã chạy — nằm ở `BRIEF-fix.md`.)

## F. Báo cáo cuối (mẫu)

```
[Chế độ B, nếu mô tả GIỮ / ĐỔI không khớp tranh mẫu: DÒNG ĐẦU ghi chỗ lệch và bạn đã theo mẫu]
Yêu cầu: <chủ đề> · <chi tiết> · <bậc>   [chế độ B: tranh mẫu <đường dẫn>; GIỮ …; ĐỔI …]
Giao: <đường dẫn 4 file (+ ref.png ở chế độ B)>
Khung: W×H = <ô>, K = <số màu>
Kết quả kiểm: <ĐẠT/CHẤP NHẬN/KHÔNG ĐẠT> — BẮT BUỘC a/b, NÊN c/d (cần N). Tiêu chí còn thiếu: <liệt kê hoặc "không">
Chi tiết yêu cầu → vị trí trong tranh: <chi tiết 1: vùng x..y, màu #…> …
Bản thiết kế: <bảng màu + vùng theo chiều cao, vài dòng>
Chế độ B thêm: <bảng "mẫu → bản cuối": số đo hai bản; L.report(): kept %, grown %; điều đã GIỮ; điều đã ĐỔI; cách tách lớp (boxes / màu nền)>
Tự đánh giá bằng mắt + checklist phong cách §4b: <nhận ra chủ đề? điểm yếu?>
Số vòng sửa: <n>. File phụ đã tạo ngoài các file giao: <liệt kê hoặc "không">. Ghi chú / đề xuất: <…>
```
