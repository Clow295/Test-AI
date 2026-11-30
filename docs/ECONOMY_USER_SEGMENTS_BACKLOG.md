# Các vấn đề economy theo segment user để xử lý sau

Ngày ghi nhận: 2026-11-30. Game đang chạy test campaign nhỏ. Đây là danh sách vấn đề, bằng chứng và phép thử chuẩn bị cho quyết định sau; **không kích hoạt segment hay thay config đang chạy**.

## Quyết định hiện tại của chủ dự án

- Các level lệch tag/độ khó chỉ ghi riêng ở [backlog level](/home/longvv/.t3/projects/crystalfill/docs/LEVEL_DIFFICULTY_TAG_REVIEW_BACKLOG.md); chủ dự án sẽ sửa sau.
- Booster và prelose chỉ hỗ trợ một phần, vẫn cần người chơi quyết định; không dùng giá cao để hợp thức hóa một công cụ quá mạnh.
- Giữ setup AD/x2/hồi sinh hiện tại để quan sát có spam AD hồi sinh hay không. Chưa áp chống chồng AD, giới hạn mới hoặc đổi cooldown.
- Tương lai có thể gắn tag hành vi và nhiều config chiến lược theo tập user; chưa có số liệu để chốt ranh giới hay rollout.
- Giá booster, x1/x3, IAP và mục tiêu dài hạn đang nghiên cứu. Chỉ chuẩn bị đo thử theo nhiều mức nhu cầu; chủ dự án xem kết quả rồi mới A/B.

## Các vấn đề cần phân biệt

| Nhóm hành vi giả thuyết | Vấn đề economy | Bằng chứng hiện có | Cần đo trước khi quyết |
|---|---|---|---|
| Chơi giỏi, ít cần trợ giúp | Gold tích lũy nhưng thiếu nhu cầu dùng; giảm faucet chưa chắc tạo mục tiêu | Stress bot kỹ năng cao ở config mới vẫn dư Gold và hiếm hồi sinh | Clean first-attempt win, Gold net flow, booster dùng thực, động lực sưu tầm |
| Ưu tiên trả Gold để tiết kiệm thời gian | Thiếu tiền tại thời điểm muốn cứu dù ví cuối chặng có thể cao | Stress có thiếu900 tạm thời; không đồng nghĩa paywall/IAP conversion | Giá tại lúc cần, ví trước quyết định, mua/không mua, retry sau từ chối |
| Chấp nhận nhiều AD | Vừa tăng nguồn qua x2 vừa giảm tiêu qua AD hồi sinh, có thể dư Gold | Kịch bản nhận mọi AD là cận cực đoan; chưa là hành vi thật | AD request/start/complete/no-fill theo placement, thời gian video, số AD trong cùng màn |
| Ghét AD nhưng cũng không mua | Có thể retry/chờ hoặc dừng; không được suy ra sẽ mua NoAds | Chưa có dữ liệu chuyển đổi người thật | Tiếp tục chơi/chờ/quay lại sau decline, không chỉ nhấp offer |
| Chỉ cứu khi gần hoàn thành hoặc nhận thấy đường cứu | Mức hoàn thành không đủ mô tả lợi ích của thêm ô | Probe luật game cho thấy cứu giữa màn vẫn có ích; near-miss không phổ biến ở mọi level | Lần OOS đầu, slot occupancy, trạng thái xe, lý do chọn cứu, win/progress sau dùng |
| Mới chơi/chưa biết dùng booster | Dùng sai có thể thấy đắt hoặc hối tiếc dù công cụ mạnh | Chưa có calibration người thật | Tutorial hiểu đến đâu, chọn mục tiêu, tác dụng trực tiếp và kết quả sau dùng |
| Mua một lần và tích trữ | Không nên gộp với payer dùng thường xuyên; x3 có thể thành tồn kho | Hiện chưa đủ camp data | Tồn kho, mua x1/x3, lượt dùng trong các phiên sau, stockout và thời gian đến lần mua tiếp |
| Nhạy cảm mức tiền mua ban đầu | x3 có thể tốt mỗi lượt nhưng không đủ Gold mua cả gói | 500 x1 so1500 x3 khác ngưỡng chi ngay | Offer eligible→shown→affordable→bought→used; không chỉ so purchase rate |
| Chơi ngắn/quay lại sau nghỉ | Quà tim vô hạn có thể dùng không hết; giá trị gói khác người chơi dài | Thời lượng bot không đại diện lịch chơi thật | Phút infinity thực sử dụng, session length, return và lịch claim |

Các nhóm không loại trừ nhau: một user có thể giỏi, ghét AD và vẫn mua một booster. Dùng nhiều tag mô tả thay vì gán nhãn cứng “whale/nonpayer”.

## Những rủi ro đã ghi nhận, tạm giữ nguyên

1. **Khác nhau giữa thưởng và nhu cầu:** Normal mới thưởng20, bonus x2 thêm20; revive900. Đây là quan hệ giá danh nghĩa, không phải45video bắt buộc vì còn Collection, thưởng tier khác và lựa chọn chơi lại.
2. **AD hồi sinh lặp:** ghi nhận số lần trong một attempt, cả level và phiên; AD có thể có ích nhưng user phải thấy tiến bộ sau cứu. Không gọi việc lựa chọn nhiều AD là spam nếu chưa biết mục tiêu, kết quả và mức tự nguyện.
3. **AD chồng bảng thắng:** probe cơ chế ghi nhận bấm x2 sau lần kiểm inter có thể nhận cả hai. Chủ dự án tạm giữ nguyên để quan sát; chưa áp giải pháp.
4. **Giá trị IAP khác nhau theo nhu cầu:** starter, fail offer và NoAds có công dụng khác. Không lấy thiếu Gold làm xác suất mua và không dùng số payer giả định trong persona làm doanh thu dự báo.
5. **Mục tiêu sau100màn:** loop31–100 tiếp tục thưởng thắng, Collection đã claim không thưởng lại. Có thể thiếu mục tiêu mới; chưa quyết thêm meta/event/cosmetic hoặc sink.
6. **Pacing và tag:** các Normal spike cùng giá thưởng thấp có thể khuếch đại áp lực chi; đã tách backlog, hoãn sửa. Không nerf/tăng giá chỉ vì bot thấy công cụ cứu được nhiều ván.

## Bộ tag hành vi dự kiến để nghiên cứu

| Trục | Dữ liệu đầu vào | Điều kiện kiểm soát |
|---|---|---|
| Skill/pacing exposure | Clean first attempt, attempts/clear, tier và cơ chế đã gặp | Tách hỗ trợ/freebie; không coi revive win là clean win |
| AD preference và availability | Lượt được offer, request, có fill, start, complete, decline | Không gán “ghét AD” cho user gặp no-fill/lỗi mạng |
| Resource demand | Gold/booster/revive use trên100clear và trên100OOS | Theo kho và eligibility; dùng ít không đồng nghĩa không muốn |
| Inventory/affordability | Gold trước offer, số lượt từng booster, quà còn miễn phí | Phân biệt hết booster, không đủ mua x3, và không có nhu cầu |
| Purchase pattern | First purchase, repeat, SKU, x1/x3 và actual use | Không đổi config ngay trong một attempt hoặc sau khi vừa mua |
| Session/context | Độ dài phiên, số lần bị ngắt, gap, mục tiêu sưu tầm | Không suy ra sở thích từ một phiên ngắn |

Chưa chốt ngưỡng số cho tag. Khi dữ liệu đủ: tính trên cửa sổ quá khứ có minimum exposure, giữ config/experiment assignment ổn định trong phiên và thời gian thử; ghi tag version, config version và lý do assignment. Có nhóm “chưa đủ dữ liệu”.

## Quốc gia và hành vi không phải cùng một trục

Giá tiền thật theo store/quốc gia khác giá Gold, số lượng x1/x3 và sức mạnh công cụ. Khác screenshot/currency giữa hai nước chưa chứng minh publisher phân phối pack theo vùng. Theo dõi geo như chiều phân tích; chỉ mở nhánh chiến lược riêng khi có đủ mẫu và khác biệt còn tồn tại sau khi xét skill, payer history, AD fill và pacing. Hiện camp nhỏ nên chưa chia hàng loạt ô country×payer×skill×pack.

Xem [nghiên cứu thị trường x1/x3](/home/longvv/.t3/projects/crystalfill/docs/ECONOMY_X1_X3_MARKET_RESEARCH.md) để phân biệt điều đã xác minh với phương án đề xuất.

## Thiết kế đo và A/B sau khi chủ dự án xem kết quả

- Ghi `config_version`, `experiment_id`, `assignment`, source của Gold/booster (free/tutorial/Collection/exchange/IAP), phiên bản level và trạng thái lần OOS đầu.
- Funnel booster: available→eligible→shop_shown→pack_affordable→purchase→use→direct effect→win/loss/retry. Revive tương tự, có loại free/AD/Gold và thứ tự lần cứu.
- Báo cáo lose/attempt, retry/terminal fail, assisted/clear, booster uses/clear, Gold spent/clear, AD seconds/session và sau decline. Không chỉ lấy tổng purchase hoặc tỷ lệ thắng chung.
- Phân biệt **chính sách nhu cầu đặt vào mô phỏng**, **kết quả luật game đo được**, **hành vi người thật đã quan sát**. Không dùng mô phỏng làm bằng chứng về willingness/churn.
- Giữ nhánh control. Thử sức mạnh/giá/pack/pacing riêng để xác định nguyên nhân. Nếu sức mạnh vi phạm mục tiêu hỗ trợ một phần thì thử sửa công cụ riêng trước khi tối ưu giá.
- Camp nhỏ: ưu tiên thống kê mô tả, khoảng bất định, quan sát chơi thật và giả thuyết tiếp theo. Chưa chốt winner/revenue uplift từ cohort rất ít lượt mua. Cỡ mẫu và thời gian chạy phải tính từ baseline/effect cần phát hiện.

## Trạng thái

Đã ghi backlog và chuẩn bị nghiên cứu. Chưa đổi economy, booster, prelose, level, tag, AD, offer hoặc kích hoạt A/B/segment. Các đề xuất trước về sửa level/AD nay là hạng mục hoãn theo quyết định chủ dự án.
