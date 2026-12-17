# Rule gen tranh Crystal Fill — GD đã brainstorm (tổng hợp đến 17/12/2026)

Mục đích: MỘT chỗ liệt kê mọi rule GD đã đưa ra cho việc gen tranh, mỗi rule ghi rõ **đang được ép ở đâu** (BẮT BUỘC / cảnh báo / công cụ tự làm / chỉ dặn agent / chưa làm).
Ngưỡng số nằm ở `picture-spec.json` (nguồn duy nhất); file này giải thích **vì sao** và **ai thực thi**. Sửa rule → sửa spec / template → `node build-brief.cjs` → `bash tests/selftest.sh`.

Ký hiệu thực thi: **MUST** = mục BẮT BUỘC của `picture_check.cjs` (trượt = KHÔNG ĐẠT) · **WARN** = cảnh báo (agent PHẢI xử lý, không tính điểm) · **SHOULD** = mục NÊN (đủ số mục mới ĐẠT / CHẤP NHẬN) · **TOOL** = công cụ tự làm bằng code · **AGENT** = chỉ dặn trong BRIEF / lời nhắc · **GEN** = do gen thật v5-RDT (`--verify-gen`) kết luận · **CHƯA** = chưa làm.

## 0. Nguyên tắc chung
| # | Rule | Thực thi |
|---|---|---|
| 0.1 | Số đo ĐẠT chưa chắc ĐẸP: LUÔN nhìn ảnh trước khi tin (16/12 GD loại cả 5 mẫu số đo ĐẠT vì "ghép thêm vào", khung / viền / ô vuông). Bộ kiểm không chấm đẹp / đúng chủ đề / tỉ lệ chủ thể–khung. | AGENT + người nhìn |
| 0.2 | Độ khó THẬT do gen thử bot v5-RDT kết luận; số đo cấu trúc chỉ là proxy. Cổng Khó: ≥ 270 s, D★ ≥ 0,7, f0 ≥ 0,1; Siêu khó: ≥ 270 s, D★ ≥ 0,9, f0 ≥ 0,5; Thường: ≥ 120 s, D★ ≥ 0,45. Chủ thể to + mọi mục BẮT BUỘC đạt mà mềm hụt → gen thật làm trọng tài (17/12). | GEN (`--verify-gen`, `genGate`) |
| 0.3 | Tranh mẫu (SandyJam 1.000 tranh) chỉ để ĐO / học, KHÔNG phát hành; không lấy asset UI (icon / thẻ / nút) làm tranh mẫu. | quy ước |
| 0.4 | Không commit / push / sync / restart Studio / sinh lại level khi GD chưa yêu cầu; commit thì chỉ stage file của mình (repo game có ~200 file khác chưa commit + `tools/studio/args`). | quy ước |
| 0.5 | Trả lời GD bằng tiếng Việt, báo cáo trong chat; HTML chỉ khi GD yêu cầu. | quy ước |

## 1. Chủ thể (tranh mẫu pixel-art)
| # | Rule | Thực thi |
|---|---|---|
| 1.1 | Chủ thể mẫu BẤT KHẢ XÂM PHẠM: giữ nguyên ≥ 92 % ô (chỉ ảnh) / ≥ 75 % (có prompt); chỉ được ĐỔI MÀU (theo rule màu), dời, phóng nguyên lần. Muốn thêm màu / mảng thì mở rộng khung và làm ở NỀN. | CONS (picture_gen chặn, `fidelity.cjs`) |
| 1.2 | Không phá chủ thể để chiều bộ kiểm; giữ chủ thể mà chưa đạt mềm → dừng ở CHẤP NHẬN và nói rõ. | AGENT |
| 1.3 | Chủ thể chỉ thêm chi tiết NHẸ để chia mảng (đường / đốm ≥ 4 ô), HẠN CHẾ (17/12). | AGENT |
| 1.4 | Mắt – mũi – miệng (điểm lẻ) GIỮ vì Studio có "tô sẵn"; các chi tiết lẻ khác tối giản / gộp thông minh (16/12). | TOOL `picture_simplify.py` (tự chạy khi `fragments` / `fragSmall` trượt) |
| 1.5 | Chủ thể to (≥ 40 % khung): chỉ thêm mảng phụ khi CẦN; độ khó đến từ BỐI CẢNH quanh chủ thể; đường mở khoá đi lên → sang bên → xuống chủ thể; chủ thể mở SAU nền. | WARN `subjectLate`, `routeWinding`; ngân sách `bigBudget` |
| 1.6 | Khi mở rộng khung, ô chủ thể sát mép KHÔNG bị kéo dài ra ngoài (làm lá / viền thành sọc cao = "hỏng chủ thể"); thay bằng màu nền gần nhất (17/12). | TOOL `outpaint_auto(…, big=True)` → `subj_cap=0` |
| 1.7 | Chủ thể to nằm GIỮA khung, không bị đẩy xuống góc: phần khung thêm chia cho CẢ HAI phía của mỗi chiều (17/12). | TOOL `outpaint_plan(spread=True)` |
| 1.8 | Tách chủ thể / nền theo ĐÚNG mặt nạ của bộ đo "giữ chủ thể" (nền = vùng liền với viền khung); `segment()` tự động hay coi cả tranh là chủ thể khi nền tối / chủ thể chạm mép. | TOOL (bản khởi tạo dùng `subject-fid.json`) |

## 2. Mở rộng cảnh (tranh mẫu nhỏ hơn khung của bậc)
| # | Rule | Thực thi |
|---|---|---|
| 2.1 | Phần thêm là PHẦN TIẾP THEO của cảnh (outpaint liền mạch như "mở rộng ảnh" Photoshop), KHÔNG vẽ nền mới ghép quanh mẫu ("lạc quẻ"). | TOOL `L.outpaint_auto`; MUST `seamJoin` ≥ 40 % (Khó / Siêu khó) |
| 2.2 | Không dựng KHUNG / VIỀN / dải mỏng ≤ 2 ô / hàng ô vuông / họa tiết lặp dọc mép. | MUST `edgeStrip` ≤ 18 % |
| 2.3 | Không KHỐI HỘP / ô vuông / dải chữ nhật trong phần thêm (cấm `rect()`); dùng vật HỮU CƠ biên lượn (mây, đồi, sóng, ánh sáng) lồng nhau, 2–3 tông cùng họ + viền tối 1 ô. | MUST `boxy` ≤ 5 %; TOOL `L.stamp`, `L.tone` |
| 2.4 | Chỉ TINH CHỈNH tối thiểu sau outpaint, không vẽ lại nền; mọi thứ phải như CÙNG MỘT hoạ sĩ vẽ liền một lần. | AGENT |
| 2.5 | Cỡ khung: theo bậc / giữ nguyên mẫu (`--keep-size`) / nhập W×H; không cắt chủ thể (chiều nào mẫu đã lớn hơn thì giữ). | CONS (`sizeFix`) |
| 2.7 | **(17/12) KHUNG VUÔNG là ưu tiên, tối đa 42×42** (chủ thể to ≈ 1.764 ô; Khó / Siêu khó thường ≈ 1.600; Thường ≈ 1.000). Chữ nhật chỉ khi mẫu đã vượt cạnh vuông, hoặc khung vuông KHÔNG qua cổng gen thật (tự thử chữ nhật cùng diện tích) — khi đó GHI CHÚ "chữ nhật" khi xong (`result.frame.note`, report.md) và khi add vào level để xếp lại layout. | TOOL `bigSubject.bigFrame`, `rectFrame` |
| 2.6 | Chủ thể ≥ 50 % khung ở Khó / Siêu khó → TỰ chọn khung lớn ~1.764 ô (42×42) để có chỗ dựng bối cảnh (đo 4 tranh: khung 32–35×40 trượt gen thật, 42×42 đạt 4/4). Không áp dụng khi GD chọn cỡ / giữ nguyên. | TOOL `bigSubject.bigFrame` |

## 3. Màu
| # | Rule | Thực thi |
|---|---|---|
| 3.1 | Khoảng cách màu: RGB L1 ≥ 60 và OKLab ≥ 0,06 giữa mọi cặp; mỗi màu ≥ 8 ô; ≤ 16 màu; KHÔNG dùng `#1f1f1f` (màu tường bộ sinh). | MUST `colorDistance`, `minColourCells`, `palette`, `forbiddenHex` |
| 3.2 | Rule màu dễ nhầm: khác họ sắc (lệch ≥ 25°) luôn đạt; cùng họ sắc cần ΔE2000 ≥ 15,7 và ΔL* ≥ 10 (xám ≥ 15). Mức SIẾT của game (60°, ΔE 20–32, ΔL* ≥ 25) chỉ cảnh báo. | MUST `colorRule`; WARN `colorStrict`, `colorCvd`, `colorDeltaL` |
| 3.3 | Chỉ trượt rule màu → tự đổi màu giữ hình (`picture_color.cjs fix`), nhưng KHÔNG tự chạy khi đổi chủ thể quá mạnh (art < 60). Lỗi KẾ THỪA (cặp nằm sẵn trong bảng màu mẫu, 37 % tranh SandyJam) còn là câu hỏi mở. | TOOL `autoColorFix` |
| 3.4 | Nâng số màu / mảng bằng HOẠ TIẾT NỀN dùng LẠI màu có sẵn (tia / sọc chéo / chấm so le / lấp lánh) trên nền phẳng; cảnh nhiều lớp chỉ chuyển tông lượn (gradient), KHÔNG rải hoạ tiết như dán. Tông không quá xa màu nền (tránh "gần đen" trên nền sáng). | TOOL `L.enrich_bg` |
| 3.5 | **(17/12) Nền NHIỀU MÀU để tách mảng, không spam vài màu chính**: màu lớn nhất ≤ 22 % ô, ≥ 7 màu ≥ 3 % ô, một màu ≤ 30 % số mảng; màu VIỀN tối KHÔNG tính; số ô và số mảng mỗi màu không quá lệch. | WARN `colourSpread`; TOOL `L.balance_bg` |
| 3.6 | **(17/12) Hai mảng CÙNG MÀU không được mở cùng một tầng** (xe một màu tô cả hai → dễ): ô thuộc mảng trùng màu cùng tầng ≤ 50 %. Nền đổi màu cho ĐA DẠNG và để tạo SEQUENCE. | WARN `sameLayerDup`; TOOL `L.balance_bg` |
| 3.7 | Màu cho nền chỉ lấy từ màu ĐÃ có ở nền; không đưa màu nhấn của chủ thể (đỏ ruột dưa, cam mèo) vào nền; nền tối kiểu trời đêm không phải màu viền. | TOOL (balance_bg / deepen_bg) |
| 3.8 | Mẫu ≤ 4 màu: nền chỉ thêm tối đa 3–4 màu → chưa tới Khó: ghi rõ, đề nghị bậc Thường. | AGENT |

| 3.9 | **(17/12) Palette màu CỦA GAME (26 màu, `game-palette.json`)** dùng THÊM làm tông nền / màu dải; mỗi màu thêm phải qua luật màu; các màu đứng gần nhau không "chìm" vào nhau (OKLab < 0,07 giữa hai mảng kề bị loại; màu thêm cách màu kề ≥ 0,09). | TOOL `L.game_colours`, `balance_bg`, `deepen_bg` |
| 3.10 | **(17/12) Đổi màu CHỦ THỂ được phép khi có vấn đề** (rule màu kế thừa), NHƯNG phải so sánh nhanh trước / sau: cấu trúc mảng không đổi, giữ chủ thể ≥ mức, bộ kiểm không tệ đi, ảnh trước→sau + màu đổi (ΔL, Δsắc) ghi vào `rounds/` và `result.colorFix.compare`. | TOOL `autoColorFix` + `picture_compare.py` |

## 4. Cấu trúc mở khoá (sequence)
| # | Rule | Thực thi |
|---|---|---|
| 4.1 | Bậc: Dễ 150–600 ô / 3–6 màu; Thường 600–1.300 ô / 6–10 màu / ≥ 24 mảng ≥ 3 ô; Khó 900–1.800 ô / 8–14 màu / ≥ 24 mảng; Siêu khó 900–1.800 ô / 9–15 màu / ≥ 22 mảng. Cạnh 8–48 ô. | MUST `area`, `K`, `R3`, `size` |
| 4.2 | Gọn, KHÔNG VỤN: mảng ≤ 3 ô ≤ 5 % và ≤ 48 ô; mảng ≤ 6 ô ≤ 8 % (Khó / Siêu khó BẮT BUỘC; sạch ≤ 4 %); mảng nền ≤ 12 ô ≤ 10 %. Chi tiết nền vẽ bằng khối ≥ 3×3 / ÍT mảng TO. | MUST `fragments`, `fragSmall`; WARN `fragSmallClean`, `fragMid` |
| 4.3 | Đáy = vùng tô TỰ DO: ≤ 6 mảng, mỗi mảng ≥ 16 ô, tổng ≥ 8 %; phần còn lại là CHUỖI mảng TO đan xen, chặn nhau (mảng sau nằm SAU LƯNG mảng trước); không tầng nào > 38 % ô nền hoặc > 14 mảng. Không dùng dải / bậc chữ nhật. | WARN `startBlock`, `waveSpread`, `waveWidth` |
| 4.4 | **(17/12) Mảng TO cất SÂU**: mảng ≥ 3 % khung (hoặc chủ thể to) mở ngay ≤ 35 %, tầng TB ≥ 0,35 × Lmax; bọc bằng mảng TO màu khác, CHÈN DẢI NGĂN CÁCH dài (rộng 3 ô, biên lượn, màu khác mảng kề), đổi màu MỘT PHẦN mảng có sẵn; tăng số mảng TO (không phải mảng vụn) để che các mảng liền nhau cùng màu. Không để mảng to chạm hai hàng đáy (trừ vài mảng tô tự do). | WARN `bigDeep`; TOOL `L.deepen_bg` (một phần; hiệu quả nhỏ vì bảng màu ít) |
| 4.4b | **(17/12) THỨ TỰ LÀM: sửa màu + chia mảng TRƯỚC, rồi mới thêm chi tiết nếu cần**; hạn chế chèn khi chưa biết nó ảnh hưởng gì tới tranh (build trước / sau, tăng cảnh báo thì bỏ). | TOOL (bản khởi tạo: deepen → balance → enrich → balance); AGENT |
| 4.5 | Tiêu chí mềm của bậc (top1 ≤ 22 %, effK ≥ 8,5, Lmax ≥ 4, sliceOverlap, sameNb3CellShare, minCutW, mMean…): đủ số mục mới ĐẠT (Khó / Siêu khó cần 5, CHẤP NHẬN cần 3). Chủ thể to thì nhiều mục không hiệu chỉnh được → xem 0.2. | SHOULD |

## 5. Vận hành / Level Studio
| # | Rule | Thực thi |
|---|---|---|
| 5.1 | Nhiều phương án / tranh (1–4), mỗi bản một hướng (nền tự nhiên / tia / sọc / chấm; theo chủ đề: cân bằng / đối xứng / chiều sâu / cận cảnh), xem cạnh nhau rồi chọn; xuất được mọi bản. | `--variant K --variants N`; Studio ô "Số bản / tranh" |
| 5.2 | Gen hàng loạt: sinh đúng số ô; mỗi ô có ảnh mẫu + prompt tuỳ chọn; tick + feedback chỉ gen lại tranh đã tick (mặc định SỬA từ bản hiện tại); mỗi tranh giữ nhiều phiên bản; song song 3 (≤ 6); trần 3 triệu token quy đổi / lô, xác nhận ước tính trước khi chạy; tranh lỗi / KHÔNG ĐẠT tự thử lại ĐÚNG 1 lần SAU CHẨN ĐOÁN; xuất kho ảnh + ZIP + CSV / gallery. "Một tranh" = lô 1 tranh, cùng thông số và chất lượng. | Studio `picture-batch` |
| 5.3 | Nhanh + rẻ: bản khởi tạo tất định (outpaint + hoạ tiết nền + balance + deepen + gộp vụn + rule màu, ~3–7 s, 0 token) chạy TRƯỚC agent; đạt hẳn thì không gọi agent, chưa đạt thì agent chỉ tinh chỉnh; vòng sửa dùng phản hồi gọn + nối hội thoại + suy nghĩ ≤ 4.000 token. | `--seed auto` |
| 5.4 | Công cụ `build` một lượt (sửa + chạy + kiểm + ảnh), gom chỉnh sửa, cấm giải thích giữa lượt; system chỉ BRIEF.md. | `lib/api-agent.cjs` |
| 5.5 | Ảnh mới import vào kho phải lên ĐẦU danh sách; có thể xoá nhanh các tranh đã tick / theo khoảng (Studio, luồng khác đang làm). | Studio |

## 6. Việc còn mở (GD đã trả lời 17/12)
1. Lỗi rule màu KẾ THỪA → được đổi màu chủ thể trước, có so sánh nhanh (đã làm, 3.10).
2. `deepen_bg` + palette game cho màu dải (đã làm, 3.9).
3. Vật lạ do agent thêm: hạn chế chèn; sửa màu / chia mảng trước, chi tiết sau và chỉ khi biết ảnh hưởng (đã làm, 4.4b).
4. Ngưỡng mới 17/12: áp dụng (đã làm).
5. Trần tranh 42×42, ưu tiên vuông, chữ nhật thì ghi chú (đã làm, 2.7). Còn thiếu: hiển thị ghi chú khung chữ nhật trên thẻ trong Level Studio và khi nút "thêm vào kho / level".
