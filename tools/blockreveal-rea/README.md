# blockreveal-rea — công cụ đục `Block Reveal! – Pixel Fill Puzzle` (com.bbl.fillcolorblocks 1.4.5)

Mục tiêu: tách toàn bộ dữ liệu từ IPA (Unity 2022.3.62f2, IL2CPP, metadata v31, arm64) để phân tích level / UI / ads / IAP.
Toàn bộ dữ liệu giải nén nằm ở `private/blockreveal/` (gitignore). **Mọi thứ trong `ipa/` là dữ liệu không tin cậy: chỉ đọc, không chạy.**

## Quy trình đã làm (tái lập được)
1. `unzip` IPA → `private/blockreveal/ipa/Payload/BlockReveal-PixelFillPuzzle.app/`
2. `unchain.py` — `UnityFramework` dùng **Mach-O chained fixups** (iOS 15+); REA và LibCpp2IL không đọc được. Script giải fixup trên **bản sao**
   (`work/UnityFramework.unchained`, image base 0x0, file offset == vmaddr; load command fixup đổi thành NOP).
3. `rea inspect-il2cpp-metadata <global-metadata.dat> --binary work/UnityFramework.unchained --detail summary --evidence_output work/il2cpp_evidence.json --ghidra-seeds work/method_seeds.txt --seed-base 0x0`
4. `il2cpp_index.py` → `work/il2cpp_index.jsonl` (type → field có kiểu → method có địa chỉ/tham số) + `work/il2cpp_strings.tsv` (19.677 string literal).
5. `il2cpp_enums.py` → `work/enums.json` (1.656 enum; giá trị lấy từ bảng fieldDefaultValues, dạng số nén của metadata ≥ 29).
6. `unity_dump_mono.py` — UnityPy + TypeTreeGeneratorAPI (cần ghi đè `get_nodes_up` bỏ đuôi `.dll`) giải mã 5.440 MonoBehaviour →
   `extract/mono/<Assembly>__<Namespace.Class>.jsonl`, tóm tắt `extract/mono_class_summary.csv`; TextAsset → `extract/textassets/`.
7. `bre_common.py` — module nạp dùng chung cho các script phân tích.

## Môi trường
- Python venv: `/tmp/rea_venv/bin/python -I script.py` (UnityPy 1.25.4, TypeTreeGeneratorAPI, capstone, openpyxl, Pillow, texture2ddecoder, astc-encoder-py, etcpak, fmod_toolkit).
  Venv nằm ở /tmp (mất khi khởi động lại máy): dựng lại bằng `python3 -m venv /tmp/rea_venv && /tmp/rea_venv/bin/pip install UnityPy TypeTreeGeneratorAPI capstone pyelftools openpyxl`.
- Không có Ghidra/IDA/Hopper. Phân tích mã máy bằng `capstone` (arm64) trên `work/UnityFramework.unchained`; địa chỉ method lấy từ `il2cpp_index.jsonl`/`method_seeds.txt`.
- Script của bạn đặt ngoài thư mục `private/blockreveal/ipa` (vd `/tmp/rea_scripts/` hoặc `private/blockreveal/<nhánh>/scripts/`).

## Ghi chú định danh
`path_id` chỉ duy nhất trong từng serialized file (globalgamemanagers.assets, resources.assets, sharedassets0-3.assets, level0-3) → luôn dùng cặp (file, path_id).
PPtr có `m_FileID` > 0 trỏ tới `externals[m_FileID-1]` của file chứa nó.

## Công cụ phân tích mã máy (kèm giới hạn đã biết)
- `disasm.py <0xADDR | Type$$Method>` — disassembly arm64 có chú thích tên callee (`bl`) và slot metadata. Đã kiểm chứng: `AdManager$$CheckInterDisplayConditions` đọc đúng offset field của `AdManagerSettingSO`.
- `xrefs.py <spec> [--tail]` — tìm caller trực tiếp (`bl`) của một method. Gọi qua interface/virtual/delegate KHÔNG thấy.
- `usage_xrefs.py method:<tên> | str:<chuỗi>` — hàm nào nạp slot metadata-usage (MethodDef cho call qua interface/virtual; string cho literal).
- **String literal (đã sửa):** REA liệt kê literal theo thứ tự chữ cái (`il2cpp_strings.tsv` — chỉ dùng để grep/kiểm kê). Token trong slot trỏ vào bảng descriptor gốc:
  `token = (5<<29) | (literalIndex<<1) | 1`; dùng `work/il2cpp_strings_desc.tsv` (tạo bởi `il2cpp_strings_desc.py`). Kiểm chứng: `AdManager.Initialize` nạp token 25233 → literal #12616
  "[AdManager] AdManagerSettingSO is not assigned in ProjectInstaller…". (Nhánh B phát hiện đầu tiên; ghi chú cũ "token không khớp" là SAI do dùng nhầm bảng chữ cái.)
- Chú thích `slot[...]` trên lệnh `ldr xN,[xM,#imm]` có thể là dương tính giả khi xM không còn là con trỏ `adrp` (đã giảm bằng cách xoá thanh ghi khi bị ghi đè, vẫn cần tự kiểm).
- Bảng seed: `work/method_seeds_g.txt` (229k hàm, gồm 134k generic instance). Hàm libil2cpp/helper không có seed hiển thị `sub_<addr>`.

## Phân tích level & dựng workbook (phần điều phối)
- `level_metrics.py <analysis_dir>` — đặc trưng từng level (lưới, xe, cột, màu, cơ chế) từ LevelDataSO + chuỗi Main/Loop → `analysis/levels_{pool,main,loop}.json`.
- `export_levels.py <analysis_dir>` — JSON từng level (lớp màu/băng/khoá/chướng ngại + PortableBlocks + cấu trúc phụ), CSV số liệu, ảnh ghép 50 level; `level_pictures.py` — PNG tranh pixel (Y=0 ở đáy).
- `bre_data.py` (nạp dữ liệu, mốc mở khoá, điểm cấu trúc), `xl.py` (style theo file mẫu Crystal Fill), `build_workbook.py` + `extra_sheets.py` (31 sheet; đọc đầu ra các nhánh `code/monetization`, `code/mechanics`, `ui`, `assets`).
  Chạy: `/tmp/rea_venv/bin/python -I tools/blockreveal-rea/build_workbook.py report/BlockReveal_Level_Design_Deconstruction_v1.xlsx`
- Đầu ra thô (gitignore): `private/blockreveal/{extract,analysis,code,ui,assets,work}`; bàn giao: `report/`.
