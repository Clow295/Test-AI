# BRIEF-fix — sửa lỗi theo kết quả kiểm + ví dụ đã chạy

Spec `{{SPEC_VERSION}}` · quy trình ở `BRIEF.md`, tiêu chí / công thức / cạm bẫy / mẫu báo cáo ở `BRIEF-ref.md`.

## D. Sửa lỗi theo kết quả kiểm

{{FIX_TABLE}}

### D2. Hiểu các chỉ số "cấu trúc" (agent nào cũng vướng ở đây)
- **Sóng mở khoá** (`--waves`): sóng 0 = các mảng chạm hai hàng đáy; sóng k = các mảng kề (8 hướng) một mảng sóng k−1 chưa thuộc sóng nhỏ hơn. `Lmax` = sóng sâu nhất. `minCutW` = số mảng ÍT NHẤT trong các sóng 1 … Lmax−1: chỉ nhỏ khi có chuỗi lồng sâu ở cuối (con ngươi trong vòng mắt trong đầu; hố trong mặt trăng). Thêm / bớt một chi tiết chạm dải nền có thể làm cả chuỗi sóng dịch một nấc và `minCutW` nhảy mạnh: đổi MỘT thứ mỗi vòng.
- **Viền đen của chủ thể chạm hai hàng đáy** (thân cây chạm đất) → cả khối viền thành sóng 0 và `Lmax` / `mMean` tụt (viền nối mọi chi tiết). Cách sửa: dừng thân cây trên đất rồi phủ hai hàng đáy bằng cỏ / đất; vật "nhấc khỏi đáy" đẩy mảng lên sóng cao hơn.
- **`sameNb3CellShare`** (`--nb3` liệt kê mảng bị đếm): viền đen liền mạch bao chủ thể luôn kề ≥ 3 mảng, nên mẫu viền dày có "chi phí cố định" ≈ 0,15–0,20 trong ngân sách 0,28. Nhiều vệt cùng màu trên một dải cũng làm tăng chỉ số: ít vệt LỚN tốt hơn nhiều vệt nhỏ; ngược chiều với lời khuyên sửa `top1` / `maxRegShare`, nên cân cả hai. `--nb3` in cả toạ độ các mảng kề. Hay gặp: **một màu bị chủ thể cắt thành ≥ 3 mảng** (bụi / đồi / tường bị thân cây, chủ thể chia ra) thì mảng nền kề ≥ 3 mảng cùng màu — nối các mảng lại (để chủ thể chia đúng 2 bên), đổi màu bớt một mảng, hoặc bỏ vệt nhỏ rắc trong dải. Mọi ô của mảng bị đếm đều tính vào chỉ số nên mảng to kề nhiều mảng cùng màu tốn nhất. Chỉ số rất nhạy với hình học nền (đổi số múi / góc xoay làm nó dao động 0,3–0,4 với cùng chủ thể): đổi MỘT thông số mỗi vòng. Vòng viền kín 1 ô quanh chủ thể thêm một tầng cho `Lmax` nhưng tự nó kề nhiều mảng — đo lại sau khi thêm. **Hàng rào / cọc rời** là bẫy phổ biến (cọc rời làm chỉ số vọt 0,18 → 0,48): vẽ hàng rào dạng lược MỘT mảng (cọc nối với thanh ngang) thì chỉ còn ~0,17.
- **`sliceOverlap`** (`--slices` in từng lát): Jaccard giữa tập màu hai lát liền nhau. Một màu có mặt ở CẢ hai lát kéo chỉ số lên, nên cách giảm là bớt màu chung (lát trên cùng chỉ trời + mây; lát đáy thêm màu riêng của đất), không phải thêm màu. Chủ thể cao hơn ~60 % khung thì gần như không đạt được (lát nào cũng chứa mọi màu của chủ thể): chấp nhận thiếu tiêu chí này. Số đo thực nghiệm: chủ thể rộng, nhiều màu (con bướm ~57 % khung, các hàng giữa trùng 100 % bộ màu) dù nền mỗi độ cao có bộ màu riêng chỉ kéo chỉ số từ 0,87 (mẫu) xuống 0,63–0,72.
- **`band(wobble > 0)` có thể để lại đuôi 1–2 ô nhô** nối với mảng lớn (bộ kiểm không bắt vì chúng vẫn thuộc mảng lớn): xem bằng mắt hoặc dùng `wobble=0` cho mép cần thẳng.
- **Giá trị sát ngưỡng**: bộ kiểm in tới 4 chữ số thập phân (ví dụ `0,5202` so với ngưỡng 0,52 vẫn là ✘).
- **`cleanup(min_region=4)` âm thầm xoá chi tiết nhỏ của mẫu** (mắt 1×2, chấm lẻ). Chế độ B: gọi `L.report(c)` với `c` là bản đã cleanup — dòng "màu" và danh sách "ô chủ thể đổi màu / bị nuốt" lộ ra chi tiết bị mất (toạ độ theo khung hiện tại). Muốn GIỮ chi tiết có chủ đích: `c.cleanup(4, keep=[(x, y), …])` (hoặc hộp `(x0,y0,x1,y1)`) tha các mảng chứa ô đó — miễn tổng mảnh vụn còn trong ngân sách (≤ 5 % và ≤ 48 ô; > 2 % thì ghi số ô vào báo cáo). Hoặc vẽ lại chi tiết thành khối ≥ 2×2 rồi kiểm lại.
- **Bản nháp `ref2grid` có thể mất chấm nhấn nhỏ** (vài ô xanh lá trên nền hồng) khi phải cắt về `--colors` màu hoặc khi chấm dưới 8 ô: nhìn ảnh mẫu gốc và vẽ lại chúng bằng tay ở bước sửa.
- **`shade` trước, chi tiết sau**: mọi ô khác màu nền của mảng được coi là biên (kể cả mắt, mõm đã vẽ) nên đổ bóng sau khi vẽ chi tiết sẽ viền tối quanh chi tiết; mảng cao 1–2 ô bị tô hết sáng / tối (dùng `box=` loại chân, chi tiết hẹp).

## E. Ví dụ đã chạy

| Ví dụ | Bậc | Khung · màu | Kiểm | Gen thật bằng v5-RDT (thử, không ghi game) |
|---|---|---|---|---|
{{EXAMPLES}}

Gen thật (chỉ người bảo trì): `node tools/levelgen/lab/v5-batch-pictures.mjs --from N --to N --tier <bậc> --source grids:DIR --tag X --mechProfile cart-puzzle --profile "CF n1 - free-move, nhiều xích và ẩn"` (chế độ thử, không ghi repo game; DIR chứa đúng 1 file `.grid.json` cho mỗi màn).
"Đạt chuẩn": Khó = D★ ≥ 0,7 · thời gian ≥ 270 s · f0 ≥ 0,1; Siêu khó = D★ ≥ 0,9 · ≥ 270 s · f0 ≥ 0,5; Thường = ok · ≥ 120 s (và D★ ≥ 0,45 để không "quá dễ").

