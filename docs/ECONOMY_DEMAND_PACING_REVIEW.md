# Nhu cầu, pacing và sức mua — nghiên cứu trước A/B

Ngày 2026-11-30. **Không đổi config, level, ads hoặc triển khai A/B.**

## Ba lớp bằng chứng

1. [Probe sức mạnh booster](../private/economy/booster-review/booster-price-review.md): 11.520 attempt dùng rules hiện tại, so ghép seed; mỗi attempt tối đa một booster. Có baseline riêng, không dùng fail rate lịch sử để suy uplift.
2. [Stress gameplay trước đó](../private/economy/joint-review/review.md): thử retry, Gold/ads revive, max2 revive, hiệu lực cứu giả định và thời gian tim. Không mô phỏng booster.
3. Replay sổ tài nguyên lần này: **576 tổ hợp ×60 seed =34.560 replay**; ghép nguồn thưởng cũ/mới, nhu cầu và pack trên cùng băng attempt không hỗ trợ. Đây là kiểm tra khả năng đáp ứng nhu cầu, **không phải journey gameplay có booster/revive thật**.

## Đầu vào và giới hạn

- Fail rate lấy từ bot v2 lịch sử theo từng level, hai mode epsilon075/casual; retry độc lập không có học. Level sau100 loop31–100. Không sửa pacing level.
- Nhu cầu hiếm/vừa/thường xuyên: xác suất yêu cầu booster trên mỗi attempt đủ unlock =2%/10%/30%; xác suất yêu cầu một revive trên mỗi loss =10%/40%/80%. Booster được chọn đều trong loại đã mở. Đây là giả định để quét độ nhạy, không phải segment đo được.
- Pacing yêu cầu: uniform; spike (nhân2 nhu cầu booster tại level có fail≥20%, nhân0,5 chỗ khác); retry2 (chỉ yêu cầu sau ít nhất2 lần thua tại level). Không coi ba policy có cùng tổng nhu cầu.
- Tỷ lệ retry ngay giả định50%/90%; phần còn lại nghỉ rồi quay lại và cuối cùng chơi tiếp. Không mô phỏng thời gian nghỉ/churn; do đó khác biệt retry ngay không tự làm đổi wallet. Muốn đo retention phải dùng dữ liệu người thật.
- Ads=0 hoặc1 là hai biên: không lấy AD; hoặc mọi win đủ điều kiện đều x2, mọi revive đủ điều kiện đều dùng AD thành công. Chưa có no-fill/cooldown hoặc gián đoạn trong ledger này; stress trước có availability0/0,5/1.
- Pack current: mua x1 khi hết, Magnet x3-only; nhánh allx3: ép mọi loại x3. Giá hiện hành; mua trước dùng, trừ Gold một lần; start inventory2 và unlock topup max2; Collection claim ngay12trang một lần, booster đúng trang5/10. Không IAP hoặc daily.
- Khi yêu cầu không đủ Gold, ghi denied; không tự nạp, không coi là bỏ game. Assistance chỉ ghi khoản tiêu, **không thay đổi win/loss băng replay**, không cộng hiệu lực booster vào đây. Vì thế số use/lose bên dưới không dự báo outcome thực sau cứu.
- Ưu tiên xử lý yêu cầu booster trước revive trong băng replay; điều này có thể cạnh tranh Gold. Không mô phỏng lives/wait/infinity trong ledger; đọc mô hình stress gameplay để xem các yếu tố đó.
- Freshness: tham số economy đã so với config hiện tại và khớp. generator.js hiện khác fingerprint pure v2; giữ fail rate là baseline lịch sử. Probe booster tự chạy baseline hiện tại; 8 layout lấy pack, các hash rules/config/pack khớp lúc kiểm tra. Không khẳng định lịch sử là độ khó live hiện hành.

## Kết quả chọn lọc: 100 clear, epsilon075, không ads, pack hiện hành

Policy uniform; retry ngay90%. Trung bình60seed. Lose/attempt của băng cố định khoảng6%; có cùng băng cho cũ/mới.

| Thưởng | Nhu cầu | Ví cuối | Booster muốn / dùng | Revive muốn / đáp ứng | Replay từng thiếu Gold | Mốc thiếu đầu, median trong nhóm thiếu |
|---|---|---:|---:|---:|---:|---:|
| old | rare | 5957 | 2.2 / 2.2 | 0.7 / 0.7 | 0% | — |
| old | situational | 2782 | 10.7 / 10.3 | 2.6 / 2.4 | 27% | 70.0 |
| old | frequent | 820 | 30.6 / 18.4 | 5.5 / 1.7 | 100% | 29.0 |
| new | rare | 4577 | 2.2 / 2.2 | 0.7 / 0.7 | 0% | — |
| new | situational | 2128 | 10.7 / 9.8 | 2.6 / 2.2 | 55% | 74 |
| new | frequent | 705 | 30.6 / 16.8 | 5.5 / 1.4 | 100% | 26.0 |

Mốc thiếu không phải ngày lạm phát hay paywall. Ví cuối có thể cao trong khi từng không đủ tiền mua Magnet2.900 tại lúc cần. Bộ policy frequent còn có yêu cầu tùy ý ngoài lúc thua; không coi nó là hành vi người chơi bình thường.

## Phân bố nhu cầu theo pacing

Cùng thưởng mới, epsilon075, nhu cầu vừa, không ads,100clear và pack hiện hành:

| Policy | Booster muốn / dùng | Từng thiếu Gold | Ví cuối |
|---|---:|---:|---:|
| uniform | 10.65 / 9.85 | 55% | 2128 |
| spike | 7.18 / 6.87 | 28% | 2805 |
| retry2 | 0.22 / 0.22 | 2% | 4685 |

Đây là thay policy yêu cầu, không sửa độ khó. Retry2 làm tổng nhu cầu thấp hơn nhiều; không kết luận pacing này tốt hơn chỉ từ wallet. Cần đo nhu cầu tự phát của người thật sau mỗi lose.

## Sau300 clear: cùng nhu cầu vừa, thưởng mới

| Ads biên | Pack | Ví cuối | Booster muốn / dùng | Từng thiếu Gold |
|---|---|---:|---:|---:|
| 0 | current | 782 | 32.8 / 22.1 | 100% |
| 0 | allx3 | 1175 | 32.8 / 18.3 | 100% |
| 1 | current | 5623 | 32.8 / 32.5 | 15% |
| 1 | allx3 | 4780 | 32.8 / 31.9 | 38% |

**Ý nghĩa:** allx3 có thể để lại ví cao hơn nhưng đáp ứng ít nhu cầu hơn do ngưỡng mua. Không nên dùng wallet cuối cao để kết luận economy khỏe hoặc user muốn mua IAP. Ads đầy đủ giải áp lực Gold nhưng đổi sang thời gian xem; cần đo mức tự nguyện và số lần cứu thực.

## Khi nào có nguy cơ tích lũy hoặc khó chịu?

- Nhu cầu thấp + loop tiếp tục trả Gold: tồn tài nguyên có thể tăng từ sớm và sau100 khi quà sưu tập đã hết. Đây là tích lũy nguồn vượt sink trong policy, chưa chứng minh giảm giá trị tiền cảm nhận hay lạm phát diện rộng.
- Nhu cầu vừa/cao + ưu tiên Gold + x3-only: nguy cơ thiếu thanh khoản xuất hiện trước khi ví cạn vĩnh viễn; nguồn thưởng Normal20 làm áp lực mạnh hơn. Cần xem thiếu theo level/attempt, không chỉ tổng thu chi.
- Spike hoặc retry nhiều: Gold/revive có thể bị dồn chi vào ít level. Tách lỗi level/tag, hiểu công cụ, hiệu quả cứu và khả năng mua trước khi gán vấn đề cho giá.
- Booster giúp ít hoặc dùng sai: giá thấp hơn chưa chắc làm dễ chịu. Booster giúp quá mạnh: giá cao hơn chưa trả lại vai trò giải đố. Đo khả năng giải thích tác dụng và các quyết định còn lại sau dùng.

## Playtest và dữ liệu trước khi owner quyết định A/B

Cho người chơi ở nhiều mức kỹ năng thử các chặng có nhịp dễ–khó khác nhau, giữ cấu hình hiện tại; ghi hiểu booster, tự chọn thời điểm, cảm giác công bằng, lý do retry/nghỉ/ads/mua. Không ép mức dùng giả định lên người chơi. Nhóm thử offline khác giá chỉ là bản nghiên cứu được owner duyệt sau.

Ghi lose/attempt, retry ngay và quay lại sau nghỉ, Gold/booster/revive use trên100attempt và100win; nguồn inventory, Gold trước offer, offer exposure/affordable/bought/used, trạng thái trước/sau cứu, win sau dùng và AD lặp từng attempt. So toàn cohort cùng tuổi và pacing, không so thô nhóm tự chọn dùng booster với nhóm không dùng.

## Lý thuyết tham khảo

Đối chiếu *Puzzle Game Magic Secrets* (Brett Taylor: lựa chọn và phần suy nghĩ của puzzle), *The Design of Everyday Things* (Don Norman: mô hình hiểu công cụ và khả năng điều khiển), *Balance for 1,000 Levels: What the Sine Formulas Actually Draw* và shop teardowns Cake Sort/Match Factory (nhịp demand/reward, mua theo ngữ cảnh và dự trữ), trong [GD notebook](https://notebook.google.com/notebook/41d7e087-dcbc-47b4-a1d8-a8fbead6e275). Truy vấn chỉ dùng mô tả cơ chế chung, không gửi dữ liệu dự án. Các nguồn cung cấp khung tư duy; không dùng các ngưỡng winlift, near-miss, discount hay mẫu N mà câu trả lời NotebookLM đưa ra như quy luật đã được kiểm chứng.

## Tái lập và kiểm tra

`python3 tools/economy-sheet/demand_ledger.py`; kết quả `private/economy/demand-ledger/summary.json` có576case, hash nguồn và drift. Bảo toàn Gold và inventory kiểm tra từng clear; 11 nhóm regression harness PASS; probe một seed L40 từng booster kiểm tra lại độc lập PASS. So sánh lịch sử và hiện tại phải giữ đúng provenance.

Các tài liệu liên quan: [level/tag backlog](LEVEL_DIFFICULTY_TAG_REVIEW_BACKLOG.md), [segment backlog](ECONOMY_USER_SEGMENTS_BACKLOG.md), [nghiên cứu x1/x3](ECONOMY_X1_X3_MARKET_RESEARCH.md), [giá/sức mạnh booster](../private/economy/booster-review/booster-price-review.md).

## Bổ sung: một lần hồi sinh so với hai lần

Probe mới7.200attempt (6level ×2bot ×3policy ×200seed), cùng rules hiện tại, không booster/Gold/first-free; AD luôn sẵn. Policy once từ chối lần cứu thứ hai, không sửa game/config file. Cả ba policy ghép seed; invariant/guard/noMove PASS.

| Level, epsilon075 | Không cứu /200 | Tối đa1lần | Tối đa2lần |
|---|---:|---:|---:|
| 17 | 189 | 199 | 200 |
| 27 | 185 | 200 | 200 |
| 40 | 94 | 158 | 182 |
| 43 | 96 | 178 | 194 |
| 65 | 132 | 195 | 198 |
| 70 | 103 | 139 | 167 |

Thêm một ô vẫn có thể quyết định nhiều ván ở nút nghẽn; không tự động là “hỗ trợ nhỏ” chỉ vì thêm1ô. Chưa kết luận cảm giác người thật hoặc đổi giá900/cap/ads. Đánh giá theo trạng thái được cứu, lựa chọn còn lại và hiệu ứng cộng dồn. Kết quả gốc `private/economy/booster-review/rescue-one-vs-two.json`; script `tools/economy-sheet/probe_rescue_one_vs_two.cjs`.
