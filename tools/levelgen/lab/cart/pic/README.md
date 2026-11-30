# Đo ảnh hưởng của cỡ tranh lên xe và độ dài màn Crystal Fill

Mọi lệnh dưới đây chạy từ thư mục này. Cần Node.js có thể dùng loader của workspace và Python 3. Game repo được đọc qua VM. Mặc định `--src` là `/home/longvv/Project/crystal-fill-sort-puzzle`. Có thể dùng đường dẫn khác cho các lệnh Node. Game repo thay thế cần có cùng API và các tệp JS mà loader yêu cầu.

## Chạy lại

```bash
node survey.cjs --src /home/longvv/Project/crystal-fill-sort-puzzle
node pixsnap.cjs --src /home/longvv/Project/crystal-fill-sort-puzzle
node sweep.cjs --list --src /home/longvv/Project/crystal-fill-sort-puzzle
```

`--list` in màn tham chiếu và tranh nguồn được chọn, đồng thời lưu `out/design.json`. Dùng nhãn mới khi chạy lại vì mỗi worker **ghi nối tiếp** vào `out/parts/<label>-<worker>.jsonl`. Dùng `--sources` và `--sizes` để chọn tập con, mặc định lấy đủ 10 tranh × 17 cỡ. Ví dụ chạy đủ với tám worker, chờ xong rồi tổng hợp.

```bash
for worker in {0..7}; do
  node sweep.cjs --src /home/longvv/Project/crystal-fill-sort-puzzle \
    --label rerun --workers 8 --worker "$worker" --tutorial 1,2,3,4,5,7 \
    > "out/rerun-$worker.log" 2>&1 &
done
wait
python3 summarize.py rerun
node test.cjs --src /home/longvv/Project/crystal-fill-sort-puzzle
```

Chia worker theo chỉ số cỡ, tranh và bậc nên mỗi tổ hợp chỉ được sinh một lần. Lần đo trong báo cáo chạy theo ba nhóm `core`, `extra-size` và `extra-source`. Các nhóm chỉ khác tập cỡ hoặc nguồn, dùng cùng cấu hình và cùng khóa seed cho một tổ hợp. `python3 summarize.py core extra-size extra-source` gộp chúng, đối chiếu danh sách tổ hợp trong design và tạo lại REPORT, CSV, JSON và biểu đồ. Nếu dùng generator mới, chạy đủ các bước Node với cùng `--src` và dùng nhãn của lần chạy mới khi tổng hợp. Với bản đổi công thức `want`, cập nhật hàm `want()` trong `sweep.cjs` để phép đối chiếu theo mã vẫn có nghĩa.

## Đầu ra

- `out/survey.json` lưu số ô từng màu theo chỉ số trong `palette`, cận dưới xe lẻ mod 5/10 và số mảng liền 8 hướng của từng màn.
- `out/snap.json` lưu màu giữ dư `anchor`, số ô sau đổi màu, danh sách ô đổi (`i = y*W+x`, gốc dưới trái), khoảng cách OKLab cộng dồn, cận dưới khi bỏ qua biên và kết quả kiểm tra biên. Hình `out/snap-*.png` có ba ô từ trái sang phải theo thứ tự gốc, sau đổi, bản đồ khác biệt.
- `out/design.json` lưu nguồn, bậc tham chiếu, kích cỡ, tham số đo. `out/sweep.json` giữ các chỉ số đầy đủ, bao gồm đối tượng bot và think. `out/sweep.csv` trải phẳng các trường tương ứng, tỷ lệ ở dạng 0–1, còn `gap` có thể âm.
- `out/parts/` và log worker là kết quả ghi theo lượt, có thể dùng kiểm tra lỗi hoặc tổng hợp lại. `out/chart.html` là biểu đồ từ số liệu đã tổng hợp.

## Quy ước và khác biệt API

- Đọc `BR.builtinLevelDef` để bỏ bố cục chỉnh tay. Tất cả tranh trong census hiện tại đều kín, nhưng thống kê P chỉ đếm chỉ số màu thực sự được dùng. Bộ resize dùng riêng cho nguồn kín đã chọn.
- `colors` bắt đầu từ đáy, còn chuỗi `rows` bắt đầu từ đỉnh. Resize viết lại cả hai, giữ bảng màu và nội suy độc lập theo hai trục để đạt đúng kích cỡ; màu rất hiếm có thể mất khi thu nhỏ.
- Bậc tham chiếu đều có bốn cột. Màn 12 bật `spamSafe`, do đó `generateBase` tự tăng tối thiểu lên 120 mô phỏng trong phần này. `candidates: 4` là số lần thử chính được truyền vào API. Các nhánh cứu hộ và lựa chọn nội bộ vẫn hoạt động.
- Khi `d >= hardFrom`, `want` trong `Difficulty.params` thêm hệ số 1,8 dưới 600 ô và 1,15 từ 600 ô. Giá trị dùng để ra ngưỡng cỡ xe, còn số xe thật đo từ bố cục.
- Màn 6 thuộc bậc Easy. Sáu ca bổ sung dùng tutorial 1–5 và 7 với luật gốc. Màn 7 có xe nối nên một nước kéo có thể tính cho nhiều xe.
- `fullRow` lấy lời giải mẫu từ `Rules.solve`; `parks` đếm thao tác cất chủ động, còn số lần kéo có thể gồm kéo xe dư từ ô chờ nhiều lần. `thinkMs` là ngân sách kiểm tra bước, thuật toán có thể hoàn thành bước đang chạy sau mốc. Cột `think.analyzed` cho biết mẫu số thật. Cảnh báo Node về `localStorage` là do truy cập thuộc tính môi trường, loader VM dùng bộ nhớ riêng.
