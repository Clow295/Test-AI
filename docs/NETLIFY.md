# Bản web chơi thử trên Netlify

`web/` là **site tĩnh dựng sẵn**: game Crystal Fill nạp tranh và thứ tự màn của Block Reveal! 1.4.5 (màn 1–350 theo BR, 351–630 là chuỗi Loop của BR, 631–1000 là lặp tiếp Loop, suy ra). Độ khó, cơ chế và bố cục xe là của máy tạo màn Crystal Fill, không phải dãy xe gốc của BR. `netlify.toml` ở gốc repo đặt `publish = "web"` và không có lệnh build, nên Netlify chỉ phát hành thư mục này.

## Nối Netlify với repo
Netlify → Add new site → Import an existing project → GitHub → chọn repo này. Không cần nhập gì thêm (đã có `netlify.toml`). Mỗi lần push lên `main` Netlify tự phát hành lại.

## Lưu ý
- **Repo phải để private.** `web/` chứa tranh và thứ tự màn của game bên thứ ba (BR) cùng mã game Crystal Fill của công ty. `web/_headers` và `web/robots.txt` đặt `noindex`, nhưng link Netlify vẫn mở được cho ai biết địa chỉ.
- `web/` là sản phẩm sinh ra, không sửa tay. Nguồn dựng nằm ngoài repo, trong `private/` (gitignore, chỉ có trên máy làm việc): `bash private/blockreveal-pack/scripts/build_web.sh` ghi ra `private/blockreveal-web/`, rồi chép sang `web/`.
- Đã kiểm trên server tĩnh: màn 1, 2, 7, 100, 200, 350, 351 đúng tranh BR, không lỗi console, chỉ tải tài nguyên cùng host; người chơi mới vào `/` thấy Level 1 kèm hướng dẫn. Chơi thẳng một màn: `/?play=N`.
