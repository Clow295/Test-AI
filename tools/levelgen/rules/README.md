# Bộ rule level "br-style" (nội bộ)

`br-style.rules.json` — rule kiểm tranh + layout xe + cơ chế + độ khó bot, sinh từ dữ liệu BR (350 màn) làm mẫu cho Crystal Fill. **Chưa nối vào generator của game**: hiện dùng để kiểm và gợi ý núm chỉnh.

- Sinh lại: `node tools/levelgen/lab/rules/build-rules.cjs` (cần `private/pacing-fdd/data/layout-features-br.json`, `scaling-laws.json`, `br-hard-deltas.json` — chạy `build-dataset.cjs`, `scaling.cjs` trước).
- Kiểm: `node tools/levelgen/lab/rules/check.cjs [--levels 1-30] [--json out.json]` (thoát mã 1 nếu có lỗi mức error).
- Giải thích, bảng dải, kết quả kiểm project: `private/LEVEL_RULEBOOK.md (sổ rule) và private/LEVEL_RULESET_BR_STYLE_DATA.md (số liệu nền)`.
