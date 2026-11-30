# CrystalFill — benchmark IAA / IAP

Ngày 30/11/2026. Đánh giá nhánh tài liệu **start 600, thưởng 20/60/100**, giữ nguyên giá booster và các gói IAP. Game hiện vẫn chạy start400, thưởng40/60/100. Không thay config hay bật A/B.

**Kết luận:** hệ thống có khác biệt về tài nguyên và sự tiện lợi, đủ làm baseline cho camp nhỏ. Chưa có bằng chứng rằng khác biệt đó tạo nhu cầu mua lặp lại bền vững. No Ads có lợi ích riêng rõ nhất; Starter có giá trị mua lần đầu rõ; Grand/Venti phụ thuộc mạnh vào nhu cầu dùng booster và thời gian ∞ tim thực sự sử dụng. Rewarded revive có thể làm nhu cầu mua Gold yếu hơn vì vừa tránh chi Gold, vừa giữ nguyên khả năng nhận x2.

## 1. Phạm vi và giả định

Đây là benchmark nội bộ giữa các lựa chọn trong cùng hệ thống, không phải chuẩn giá của ngành. Chưa có telemetry về conversion, eCPM, quốc gia, số lần mua hay mức sẵn lòng trả tiền để chứng nhận giá USD tối ưu.

- Hoàn thành toàn bộ số màn trong lịch; nhận đủ Collection một lần: 1.200 Gold/12 trang, gồm trang cuối L100. Sau100 lặp31–100, Collection không lặp.
- Bảng nguồn chưa trừ bất kỳ chi tiêu nào. Không cộng giá trị booster vào ví Gold.
- Tỷ lệ x2 là tỷ lệ nhận thưởng kỳ vọng trên các màn đủ điều kiện từ L4, không phải telemetry. Tỷ lệ25/50% có thể có số video phân số. Chưa mô phỏng ưu tiên xem riêng Hard/Super.
- Giả định30giây/video, chưa gồm tải, end card và thao tác. Thời gian dưới đây chưa gồm ads revive và forced ads.
- IAA/IAP là hành vi có thể chồng nhau. Người mua vẫn xem rewarded; người không xem rewarded vẫn có thể tạo doanh thu forced ads. Không coi hai nhóm là loại trừ nhau.

## 2. Benchmark nguồn Gold

### Nhánh cân bằng, chưa chi tiêu

| Sau số màn thắng | Không x2 | x2 ở25% | x2 ở50% | x2 ở100% |
|---|---:|---:|---:|---:|
|15|1.000|1.060|1.120|1.240|
|30|1.740|1.935|2.130|2.520|
|50|2.660|3.035|3.410|4.160|
|100|5.000|5.785|6.570|8.140|

Mốc15 có900 từ start+thắng và100 Collection, tổng1.000 Gold.

Trong100 màn, full x2 tạo **3.140 Gold bổ sung qua97 video**:48,5phút ở30giây/video, hoặc24,25–72,75phút nếu video dài15–45giây. Xem ở50% màn đủ điều kiện cho thêm1.570 Gold, mất24,25phút video theo giả định.

Bonus riêng từng tier: Normal20, Hard60, Super100. Bình quân97 video theo mix100 màn đầu là32,37 Gold/video. Không tính cả thưởng thắng sẵn có vào lợi ích ads.

Bản live cũ có6.380 Gold không x2 và11.040 full x2. Nhánh mới giảm phần Gold thêm từ ads từ4.660 xuống3.140 (-32,6%). Cùng giá IAP sẽ mua được nhiều Gold hơn tương đối với nguồn miễn phí; chưa thể suy ra conversion tăng tương ứng.

### IAP không xem x2 so với user xem đủ x2

Cùng100 màn, cùng không chi; giả định gói đã mua và grant thành công trước mốc đo:

| Lựa chọn | Gold trong ví | Quà thêm do mua | So với8.140 full x2 |
|---|---:|---|---:|
|Không mua, không x2|5.000|—|-3.140|
|Coin1.000 /$1,99|6.000|—|-2.140|
|Starter /$1,99|6.500|mỗi booster×1;∞30phút|-1.640|
|No Ads Pack /$9,99|7.000|mỗi booster×3; tắt forced ads|-1.140|
|Mini /$9,99|12.000|∞60phút|+3.860|
|Grand /$19,99|15.000|mỗi booster×3;∞180phút|+6.860|
|Venti /$29,99|21.000|mỗi booster×6;∞360phút|+12.860|

Inventory khởi đầu và Collection chung cho hai đường không liệt kê lại. Người mua cộng full x2 có cùng nền8.140 rồi cộng Gold/quà của gói.

**Starter không cần vượt tổng Gold của người chịu xem97 video mới có ích.** Gói mua1.500 Gold tức thời và4 booster; riêng Gold bằng75 bonus Normal hoặc46,3 video theo mix100 màn đầu. Đây là phép quy đổi tĩnh, không phải hứa có thể xem đúng số video đó ngay: còn phải thắng màn và có quảng cáo. Với user cần900 Gold ngay, IAP giải quyết thanh khoản; với user đang dư tài nguyên, lợi ích đó yếu hơn.

## 3. Rewarded revive mạnh hơn con số x2 gợi ý

Revive Gold900 và rewarded revive cùng mở thêm1slot trong attempt, tối đa2lần. Lần chết thật đầu miễn phí là lợi ích chung. Ads revive **không trao900 Gold vào ví**: nó tránh khoản chi900 chỉ khi người chơi cần cứu và nếu không có ads họ thực sự sẽ trả Gold.

| Placement | Lợi ích liên quan Gold | So với bonus Normal20 |
|---|---:|---:|
|Win x2 Normal|+20|1×|
|Win x2 Hard|+60|3×|
|Win x2 Super|+100|5×|
|Revive|Tránh chi900 tại đúng nhu cầu|45×, có điều kiện|

Nếu user có8 nhu cầu revive và chọn ads thay vì trả Gold, khoản chi tránh được là7.200. Không cộng7.200 vào bảng ví không chi ở trên, vì bảng đó đã không trừ khoản chi này. Không nhân mọi loss với900: user có thể retry, dùng free revive, hết hạn mức hoặc không định mua cứu trợ.

Vì vậy, đường IAA mạnh ở **giữ vốn**, bên cạnh kiếm thêm Gold. Gold IAP bán sự chủ động và tránh thời gian ads; không bán một kiểu revive khác. Khi ads luôn có và user chấp nhận xem, nhu cầu mua Gold để revive có thể thấp. Khi cần booster, không thích ads hoặc muốn chơi liền, IAP vẫn có vai trò. Không cần tăng khó để ép hai nhóm tách nhau.

## 4. Thang giá IAP có hợp lý không?

### Coin packs

| USD | Gold | Gold/USD | Hơn gói nhỏ nhất |
|---|---:|---:|---:|
|1,99|1.000|502,5|—|
|7,99|5.500|688,4|+37,0%|
|14,99|11.500|767,2|+52,7%|
|29,99|25.000|833,6|+65,9%|
|49,99|45.000|900,2|+79,1%|
|99,99|100.000|1.000,1|+99,0%|

Gold/USD tăng đều, không có bậc đứng yên hoặc giảm. Nhưng hiệu suất tốt không chứng minh nhu cầu: gói5.500 đã bằng1,72lần toàn bộ3.200 Gold thưởng thắng không ads của100 màn đầu. Gói100.000 bằng khoảng2.966 clear thưởng cơ bản tại mix loop hiện tại, chưa tính ads hay chi tiêu. Với user ít dùng trợ giúp, gói lớn dễ thành hàng tồn.

### Starter và Special Revive

**Starter$1,99:**1.500 Gold, mỗi booster×1,∞30phút. Tốt hơn coin1.000 cùng giá khi user đủ15wins và chưa mua Starter. Mua một lần, không thay mọi lần nạp về sau.

**Special Revive$1,99:**1.000 Gold, mỗi booster×1 và cứu ngay tại thất bại hợp lệ từL10; cửa sổ60phút/ngày, mua1lần/ngày. Không có∞tim. Ưu thế so với coin entry là có điều kiện, phù hợp offer theo ngữ cảnh; không tự động là lỗi phải tăng giá.

### No Ads

Remove Ads$5,99 và No Ads Pack$9,99 chỉ tắt forced ads. Rewarded vẫn là lựa chọn tự nguyện, không tự cấp thưởng miễn xem.

Chênh$4 của No Ads Pack thêm2.000 Gold và mỗi booster×3. Mua thay thế đủ số booster đó bằng các pack hiện có tốn **8.000 Gold**, không phải8.400 theo ba lần giá lẻ tham chiếu. Đó là inventory có giá trị nếu cần dùng, không phải Gold linh hoạt trong ví.

Code hiện mua một trong hai làm cả hai Purchased; chưa có đường nâng cấp Remove Ads lên No Ads Pack để lấy phần quà thêm. Đây là hạn chế trải nghiệm/upsell cần note, chưa sửa trong lượt này.

### Mini, Grand và Venti

| Gói | Điểm mạnh | Khi lợi ích yếu |
|---|---|---|
|Mini7.000/$9,99 +∞60m|Gold linh hoạt;700,7Gold/USD, hơn coin5.500/$7,99 khoảng1,8% về hiệu suất|Đã dư Gold, không thiếu tim hoặc không có thời gian chơi|
|Grand10.000/$19,99 +mỗi×3 +∞180m|Tiền và inventory cho người dùng booster|Chỉ cần Gold:500,3Gold/USD, thấp hơn coin packs trung/cao|
|Venti16.000/$29,99 +mỗi×6 +∞360m|Inventory lớn cho nhu cầu dùng nhiều|Chỉ cần Gold: ít hơn coin25.000 cùng giá9.000; buff6giờ khó dùng đủ|

**Grand so với2Mini:**$19,99 mua10.000 Gold+12booster+∞180m; $19,98 mua14.000 Gold+∞120m. Grand đổi4.000 Gold linh hoạt lấy inventory có replacement benchmark8.000 Gold và60phút∞thêm. Bỏ qua∞, phần inventory phải thay thế được nhu cầu mua trị giá ít nhất50% benchmark mới bù chênh Gold. Đây là sensitivity giá trị, không phải tỷ lệ dùng tối ưu. Nếu quà miễn phí vốn đã đủ, dùng booster từ gói chưa chắc tránh được chi tiêu nào.

**Venti so với coin25.000 cùng giá:** đổi9.000 Gold lấy24booster có replacement benchmark16.000 Gold và∞360m. Bỏ qua∞, cần ít nhất56,25% benchmark để bù Gold từ bỏ. Không đồng nghĩa dùng56,25% số lượt: giá từng loại khác nhau.

**Venti so với Grand+Mini:** thêm mỗi booster×3 và∞120m, đổi1.000 Gold và$0,01. Vai trò cần được giải thích bằng nhu cầu inventory/session, thay vì chỉ huy hiệu “must have”.

**∞tim không nên đổi thành một lượng Gold cố định để chứng minh gói tốt.** Collection vốn đã có180phút∞ một lần; còn5tim hồi10phút/tim và ads hồi tim. User không hết tim hoặc chỉ chơi15phút không dùng đủ lợi ích của6giờ. Cần đo phút chơi thực trong buff và số tim thực tránh mất, loại phần trùng với Collection.

## 5. Ghép với mô phỏng nhu cầu trước

Demand ledger có34.560 replay theo tape kết quả cố định; can thiệp tiêu tài nguyên nhưng **không đổi kết quả thắng**. Đó là mức phơi nhiễm thiếu tài nguyên theo giả định, không phải tỷ lệ người thật sẽ mua/churn.

- 100clear, ε=.075, uniform, immediate-retry.9, không ads: nhu cầu hiếm kết ví4.576,7 và không từ chối yêu cầu; situational có55% journey từng bị từ chối ít nhất một yêu cầu; frequent100%.
- 300clear, situational: không ads dùng22,07/32,77 yêu cầu booster; full ads dùng32,52/32,77, dù vẫn15% journey từng gặp từ chối. Điều này hỗ trợ giả thuyết nhiều ads có thể đáp ứng phần lớn nhu cầu đã giả định.
- Probe gameplay trước cho thấy Magnet và revive có thể thay đổi khả năng thắng mạnh ở một số level. Mục tiêu “chỉ hỗ trợ một phần” chưa được xác nhận chỉ vì giữ giá. Power, giá và pacing cần đánh giá riêng; level/tag mismatch tiếp tục để backlog.

Ba vùng cần quan sát: **ít nhu cầu** dễ dư tài nguyên và không cần mua; **nhu cầu vừa** có lý do mua tiện lợi; **nhu cầu cao nhưng không chấp nhận ads** dễ thiếu liên tục và khó chịu. Không nên làm level khó hơn để tạo nhu cầu cho vùng cuối.

Chưa kết luận “lạm phát tạiLx”. Sau100, nguồn bình quân33,71 Gold/clear không ads hoặc67,43 full x2 đủ chi900 khoảng3,75/7,49lần mỗi100clear **nếu chỉ chi revive**. Khi revive chuyển sang ads, sink Gold giảm. Cần quan sát nguồn vượt chi kéo dài, tồn kho tăng và nhu cầu tiêu/mua suy yếu; số dư ví đơn lẻ không đủ chứng minh lạm phát.

## 6. Đối chiếu tài liệu monetization

Đã dùng $gd-assistant truy vấn đọc [Notebook GD](https://notebook.google.com/notebook/41d7e087-dcbc-47b4-a1d8-a8fbead6e275), không gửi bảng config hoặc dữ liệu dự án lên.

Truy vấn kiểm chứng tìm được các đoạn giới thiệu teardown trong mục **Shop Teardowns** của *Balance for 1,000 Levels: What the Sine Formulas Actually Draw* — Michael Khripin / New Perk. Đây là tóm tắt của nhà xuất bản, **chưa phải toàn văn ba teardown**:

- *Match Factory’s Shop: Royal Match, Divided by10*: đoạn nguồn mô tả coin pack€9,99 nằm ngay dưới bundle€9,99 có cùng coins cộng6booster. Bài học áp dụng: so các lựa chọn cùng hiện cho user và kiểm tra ưu thế có điều kiện. CrystalFill Starter có ưu thế nhưng bị giới hạn mua một lần.
- *What’s Wrong With Yarn Loop’s Game Shop?*: nguồn ghi Pack3 có cùng556coins/€ như Pack2. CrystalFill không mắc lỗi đứng yên Gold/USD này ở coin ladder.
- *What’s Wrong with Cake Sort’s Game Shop?*: nguồn mô tả Ultra bằng2×Super với2×giá. Đây là góc nhìn về động lực tăng giỏ hàng, không phải bằng chứng mọi gói lớn bắt buộc discount một tỷ lệ cố định.

Source ID: `f4642b45-598d-4328-a044-1b1485ab52df`; payload và đoạn nguồn lưu ở `outputs/f6a27efb-economy/monet-benchmark/notebook-source-check.json`.

Truy vấn tổng quan còn nhắc *The Design of Everyday Things* (Don Norman), *You Only Pitch Once* (Gregan Dunn) và các báo cáo sinh trước trong notebook, nhưng không trả excerpt/citation cho những phát biểu đó. Không dùng chúng làm bằng chứng độc lập cho tỷ giá∞tim, mức giá tối ưu, cỡ mẫu phổ quát hay conversion. Loại các con số near-miss90–95% và khẳng định “ads chắc chắn gây runaway inflation” khỏi kết luận dự án. Các suy luận về nhu cầu và cảm giác người chơi trong báo cáo này vẫn cần kiểm chứng.

## 7. Đánh giá và bước tiếp theo

| Thành phần | Đánh giá |
|---|---|
|Coin ladder|Hợp lý về số học; gói lớn chưa được xác nhận nhu cầu|
|Starter|Giá trị entry rõ, phù hợp mua lần đầu|
|Rewarded revive|Mục tiêu IAA rõ, chồng tiện ích với Gold revive|
|No Ads|Khác biệt IAP rõ nhất; note giới hạn upgrade|
|Mini|Vai trò Gold/session dễ hiểu;∞có thể dư|
|Grand/Venti|Có giá trị với người dùng trợ giúp; yếu hơn khi chỉ cần Gold|
|Mục tiêu dài hạn và repeat pay|Chưa đủ bằng chứng; chủ yếu dựa cứu trợ/inventory|
|Cảm giác công bằng|Cần playtest theo lose/retry; bot không đại diện cảm xúc|

**Giữ config đã chốt để đo trước:**

1. Đối soát nguồn/chi Gold và inventory; tách free/ad/Gold/IAP revive. Chụp ví khi show offer, thất bại, mua và sau mua. Không quy avoided Gold thành doanh thu bị mất.
2. Theo dõi exposure → click → payment success → grant → dùng quà trong10/30clear tiếp theo và theo thời gian. Đo thiếu tài nguyên sau mua, tồn booster, phút buff thực chơi và thay đổi rewarded.
3. Phân tích đồng thời payer/nonpayer và mức xem rewarded, có kiểm soát tiến trình, loss, nhu cầu, quốc gia và ad availability. Chưa triển khai config segment. Không so payer/nonpayer thô vì hai nhóm tự chọn hành vi khác nhau.
4. Đo ad revenue + net IAP cùng retention D1/D7, quay lại session, chuỗi retry và phản hồi “bị ép”. Cần số tiền thực từ store và eCPM; không đổi900Gold sang USD theo coin pack để tính thiệt hại doanh thu.
5. Note kiểm tra fulfillment revive khi thanh toán delay/restore: code nối cứu trợ với callback của ván thua; khi ván không còn, cần bảo đảm lời hứa mua được xử lý đúng. Note thêm upgrade No Ads. Chưa tự sửa hoặc phát hành.

Nếu sau đó A/B, chỉ thay một trục đã được user duyệt và giữ các yếu tố còn lại để phân biệt tác động nguồn Gold với pacing. Mục tiêu là mua được sự tiện lợi, chủ động và nhịp chơi phù hợp, đồng thời rewarded vẫn tự nguyện.

## Tái lập

- Chạy `python3 tools/economy-sheet/benchmark_monet.py`.
- Output tại `outputs/f6a27efb-economy/monet-benchmark/`: JSON và CSV cho48mốc tiến trình,6coin pack,6bundle/offer.
- Script đọc lại config và đối chiếu snapshot, kiểm tra4tổng Gold100clear và97video; không ghi vào game.
- Level là snapshot đã dùng cho workbook cùng thread; hash lưu trong JSON. Cần xuất lại snapshot khi level thay đổi; đọc config mới không đồng nghĩa audit lại level live.
- Mô phỏng cũ: `private/economy/demand-ledger/summary.json`; probe `private/economy/booster-review/booster-value.json`, `rescue-one-vs-two.json`.
