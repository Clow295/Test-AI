# Lựa chọn có ý nghĩa, không thay bằng mỏi tay

Ngày: 2026-11-30. Trạng thái: đặc tả thí nghiệm, **chưa phải bằng chứng cải thiện gameplay**.

## Vấn đề → cách xử lý → đánh đổi → khuyến nghị

- **Vấn đề:** giảm xe nhỏ chưa chắc giảm thao tác: một xe lớn có thể phải cất rồi đổ nhiều lần. Thắng/thua của bot cũng có thể chỉ phản ánh nước phí, không phải suy nghĩ giữa những lựa chọn hợp lý.
- **Cách xử lý:** giữ nguyên tranh, tối ưu phân bổ gem/xe; đo thao tác từng xe đồng thời đánh giá hậu quả của thứ tự chọn xe/đào cột. Tách thang độ khó khỏi thang công sức.
- **Đánh đổi:** gộp quá mạnh làm xe dư lâu trong ô chờ; làm tròn hoặc ép min có thể xung đột với mốc stuck, kệ/xích hoặc giới hạn max. Khi không cùng đạt, báo ràng buộc bất khả thi, không bù một mốc mất bằng một mốc khác.
- **Khuyến nghị:** ưu tiên giảm thao tác không có quyết định; chỉ tăng thao tác như yếu tố phụ sau khi thử tối ưu thứ tự xe/phân bổ và xác minh bằng cặp nhánh cụ thể.

## Những gì đã biết từ code/dữ liệu cũ

- `decisions.cjs` dùng rollout của một policy smart để ước lượng chênh lệch hậu quả, không chứng minh nhánh thua là vô nghiệm. Nó loại nước làm tăng số ô chờ trừ nước mẫu; vì vậy có thể bỏ sót hành động đầu tư hợp lý (chấp nhận cất một xe để mở cột). Tập lựa chọn cần có nhóm đầu tư này, không chỉ nước đổ sạch.
- `think()` cũ có thể gắn nhãn FATAL khi beam hết ngân sách. Không dùng nhãn đó để tuyên bố độ sâu puzzle (ERRORS #40).
- `Rules.moves` bao gồm tự sort; không tương đương số kéo-thả (ERRORS #45).
- Mẫu số xe hoàn tất và số input phải tách: xích có thể chạm nhiều xe trong một input, sweep hoàn tất xe mà không phát sinh kéo tay. Không lấy tổng moves/chia xe làm phép thay thế duy nhất cho phân bố từng xe.
- Cấu hình số ô khi chơi và khi sinh có thể khác; mọi báo cáo phải ghi cả hai, không hard-code 4 hoặc 5.

## Lý thuyết tham khảo và giới hạn

Truy vấn đọc notebook GD ngày 2026-11-30, chỉ mô tả puzzle chung, không tải dữ liệu dự án lên. Nguồn được NotebookLM dẫn: **The Design of Everyday Things** (Don Norman, chương 2: feedforward/feedback; chương 4: logical constraints), **Designing Noninteractive Play Spaces** (Brian Upton: consequence/predictability), **Puzzle Game Magic Secrets** (Brett Taylor: noise/solution sentences). [Notebook nguồn](https://notebook.google.com/notebook/41d7e087-dcbc-47b4-a1d8-a8fbead6e275).

Áp dụng: người chơi cần có dấu hiệu để dự đoán hậu quả; thao tác thừa không tự tạo chiều sâu. Đây là nguyên tắc định hướng, không phải ngưỡng cân bằng đã xác nhận cho game. Chưa kiểm trực tiếp trang/chương bản gốc; không dùng các số trang hay trích dẫn nguyên văn do NotebookLM tổng hợp làm chứng cứ độc lập.

**Không tiếp nhận máy móc** các ngưỡng NotebookLM đề xuất (3–5 lựa chọn, OPCO 1,5–2,5, greedy ≤20%/lookahead ≥75%). Hai lựa chọn vẫn có thể có ý nghĩa. Xe đổ hết một lần vẫn có thể nằm trong bài toán chọn thứ tự khó. Bot thông minh thắng hơn không đủ chứng minh người chơi có đủ thông tin; bot thua/search UNKNOWN cũng không chứng minh thiếu công bằng.

## Thiết kế thí nghiệm

1. **Cùng tập hành động:** greedy, lookahead 2/3 bước và rollout dùng cùng nước hợp lệ, cùng thông tin quan sát, ngân sách node và seed được ghi rõ. Không cho bot nhìn màu `?`/xe ẩn nếu báo là player-visible; oracle full-info phải mang nhãn riêng.
2. **Nhánh hợp lý:** (a) đổ tiến triển, (b) giải phóng ô chờ, (c) cất xe đầu cột để mở xe kế tiếp với chi phí ô chờ còn an toàn. Lọc nước tự thua ngay/đổ cực ít nếu có lựa chọn cùng màu tốt hơn, nhưng ghi số bị lọc.
3. **So từng nhánh:** lưu state trước nước, hành động, tiến triển, ô chờ sau 1/2/3 bước, đường thắng chứng kiến và chi phí thao tác. Gộp trạng thái thực sự tương đương, không chỉ gộp màu xe.
4. **Kết luận ba trạng thái:** `WIN_WITNESS` khi có replay thắng; `PROVEN_DEAD` chỉ khi duyệt cạn mọi nhánh hợp lệ theo luật đầy đủ; `UNKNOWN` khi giới hạn node/depth/time hoặc cắt tỉa. Exhaustive trên tập hành động đã lọc chỉ chứng minh vô nghiệm trong tập đó.
5. **Mật độ có hậu quả:** báo chênh lệch rollout và sai số, số bước đã lấy mẫu/tổng bước, cả nhóm cất chủ động. Gọi là độ nhạy với policy, không gọi là xác suất thật hoặc chứng minh phải nghĩ.
6. **Chấp nhận phương án:** giữ nguyên tranh và gem từng màu, mọi mốc stuck trước đó đã đạt, topology kệ/xích/cơ chế, lời giải replay được. Đồng thời so phân bố 1/2/3+ input/xe, p50/p90, xe chưa hoàn tất khi thua và tổng input. Không đạt UX thì không gọi tối ưu thành công chỉ vì số xe giảm.

## Hướng tạo lựa chọn không cần thêm thao tác

Ưu tiên thử **đổi thứ tự xe giữa các cột** để hai xe đều đổ được nhưng mở ra tương lai khác nhau; tiếp theo **phân bổ cùng tổng gem** để chọn xả ô chờ hay mở vùng mới. Giữ nguyên số xe/số input mẫu hoặc đặt trần tăng input để cô lập tác động suy nghĩ. Không thêm cơ chế mới hay sửa tranh ở thí nghiệm này.

Những hướng trên là giả thuyết. Chỉ đề xuất bật rộng sau khi có ví dụ cặp nhánh hiểu được bằng thông tin nhìn thấy và playtest người thật. Chưa tự áp toàn bộ level, chưa bake hay commit.
