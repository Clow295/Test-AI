# Cất đi (2026-11-25)
`editor/` = Level Editor chạy trên bản tải về `.cache/site` (server + panel tiêm vào trang game). **Tạm không dùng nữa**: thuật toán sinh màn được đưa thẳng vào công cụ của game thật (`/home/longvv/Project/crystal-fill-sort-puzzle`, `js/levelgen.js` + tab trong `js/edit-tool.js`).
Chạy lại khi cần: `mv _shelved/editor editor` (đường dẫn `../../playtest/...` trong code giữ nguyên). `lib/custom.cjs`, `lib/swap.cjs`, `test-custom.cjs`, `test-swap.cjs` vẫn ở chỗ cũ (chỉ editor dùng).
