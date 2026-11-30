# Có nên giảm nhẹ đơn giá booster khi mua x3?

Ngày 30/11/2026. Quyết định hiện tại: **giữ nguyên giá booster và cách bán đang có**. Bài này phân tích để chủ dự án xem trước khi quyết định thử nghiệm sau, không sửa config hoặc triển khai A/B.

Phần yêu cầu kết thúc ở “so sánh lúc…” chưa đầy đủ. Phạm vi được dùng ở đây là so **không discount với discount nhẹ**, trên hai nền thưởng cũ/mới, và giữa **mua một lần cứu trợ ngay lúc cần với mua để dự trữ**.

## Kết luận

Discount nhẹ cho x3 có thể hợp lý khi người chơi đã hiểu booster, có nhu cầu dùng lặp lại và muốn dự trữ. Lợi ích là giảm chi phí mỗi lần hỗ trợ và tạo lý do chọn gói lớn. Nó không tự giải quyết việc người chơi thiếu Gold để mua cả gói, dùng booster không đúng lúc hoặc thấy booster tác động quá mạnh tới kết quả.

Crystal Fill hiện đã có discount ở Shuffle, Pick và Magnet. Chưa có bằng chứng cần chuẩn hóa cả bốn loại về một tỷ lệ. **Giữ giá hiện tại là lựa chọn phù hợp trong camp nhỏ**. Hand không discount chưa đủ để gọi là lỗi thiết kế; cần biết x3 có được mua, có dùng hết và có tạo giá trị tiện lợi hay không.

Nếu sau này muốn thử thêm lợi ích mua dự trữ, nên thử trên một booster có nhu cầu đủ rõ, giữ nguyên giá x1, độ mạnh, level, nguồn thưởng và ads. Không đồng thời đổi toàn bộ sang x3-only rồi quy mọi thay đổi hành vi cho discount.

## 1. Giá hiện tại đã giảm bao nhiêu?

Công thức: `discount = 1 − giá x3 / (3 × giá x1)`. Đây là mức tiết kiệm Gold so với ba lần mua lẻ, không phải dự báo mức tăng mua hoặc doanh thu.

| Booster | x1 | x3 hiện tại | Gold mỗi đơn vị trong x3 | Tiết kiệm mỗi gói so với 3 x1 | Discount |
|---|---:|---:|---:|---:|---:|
| Hand | 500 | 1.500 | 500 | 0 | 0% |
| Shuffle | 600 | 1.700 | 566,67 | 100 | 5,56% |
| Pick | 700 | 1.900 | 633,33 | 200 | 9,52% |
| Magnet | 1.000 tham chiếu | 2.900 | 966,67 | 100 tham chiếu | 3,33% tham chiếu |

Magnet hiện chỉ hiển thị gói x3. Dòng x1/1.000 là giá trị trong config, **không phải lựa chọn người chơi hiện có thể mua**. Vì vậy không nên quảng bá “tiết kiệm so với ba lần mua lẻ” mà không xác định cơ sở giá có ý nghĩa và cách trình bày phù hợp. Không coi discount tham chiếu là bằng chứng người chơi đã nhìn thấy hoặc cảm nhận được lợi ích đó.

## 2. Không discount, 5% và 10% khác nhau thế nào?

Các mức dưới đây chỉ là phép tính so sánh từ giá x1. **Không phải bảng giá mới được chốt** và không ghi đè giá hiện hành trong workbook cấu hình.

| Booster | x3 không discount | x3 theo 5% | x3 theo 10% | x3 hiện tại |
|---|---:|---:|---:|---:|
| Hand | 1.500 | 1.425 | 1.350 | 1.500 |
| Shuffle | 1.800 | 1.710 | 1.620 | 1.700 |
| Pick | 2.100 | 1.995 | 1.890 | 1.900 |
| Magnet | 3.000 | 2.850 | 2.700 | 2.900 |

Chuẩn hóa về 5% sẽ **tăng** giá Shuffle thêm 10 và Pick thêm 95 Gold so với hiện tại. Chuẩn hóa về 10% chỉ giảm Pick thêm 10 Gold nhưng giảm Magnet thêm 200 Gold. Cùng một tên gọi “discount nhẹ” có thể tạo thay đổi rất khác nhau theo từng booster.

Không discount giúp giữ nguyên chi phí mỗi đơn vị và dễ theo dõi sink. Gói x3 vẫn có thể có giá trị tiện mua, nhưng hiện shop thường mở khi inventory đã hết nên cần xác minh trải nghiệm này có thực sự thuận tiện cho việc dự trữ. Discount 5–10% là các mốc để tính độ nhạy, không có bằng chứng đây là khoảng tối ưu cho Crystal Fill.

## 3. Lúc cần một lần hỗ trợ và lúc muốn dự trữ

| Bối cảnh | Không discount | Discount nhẹ | Điều cần quan sát |
|---|---|---|---|
| Cần đúng một lượt để xử lý thế kẹt | Nếu có x1, người chơi có thể mua vừa nhu cầu với số Gold thấp hơn | x3 rẻ mỗi đơn vị nhưng vẫn phải trả gần ba lần x1 ngay lập tức | Gold trước offer, có đủ mua x1/x3, chọn retry/ads/mua/nghỉ |
| Đã dùng thường xuyên, muốn có sẵn cho các level sau | x3 không tiết kiệm Gold; lợi ích chủ yếu là tiện mua | Có thể tạo lý do dự trữ và giảm chi phí của nhu cầu vốn có | Mua xong có dùng hết, thời gian đến lần dùng tiếp, tồn kho theo tuổi user |
| Chưa hiểu công cụ hoặc vừa unlock | Mua lẻ giúp giảm số Gold phải cam kết trước | Discount dễ làm gói lớn trông hấp dẫn trước khi biết có cần không | Hiểu tác dụng, hối tiếc sau dùng, tồn kho không sử dụng |
| Ít cần booster, nhận đủ quà miễn phí | Gói nào cũng có thể thiếu nhu cầu | Giá thấp hơn có thể chỉ chuyển Gold thành tồn kho | Tồn free/paid riêng, tỷ lệ thực dùng, động lực chơi tiếp |

Ví dụ Hand với giá hiện tại: người có 700 Gold mua được x1/500 nhưng không mua được x3/1.500. Ngay cả giả thuyết giảm x3 10% còn 1.350 vẫn không đáp ứng nhu cầu tức thời đó. **Vấn đề kích thước giao dịch và vấn đề đơn giá phải được đọc riêng.**

Ở ví dụ x3/1.425, nếu trong khoảng thời gian quan sát chỉ dùng một Hand thì đã chi 1.425 Gold để đáp ứng một lượt; dùng hai lượt tương đương 712,5 Gold mỗi lượt đã dùng; dùng cả ba mới đạt 475 Gold mỗi lượt. Hai booster chưa dùng vẫn là tồn kho có thể có giá trị sau này, không tự coi là mất trắng. Vì thế phải chọn cửa sổ quan sát đủ dài và theo dõi tồn kho, thay vì chỉ lấy số booster mua làm giá trị người chơi nhận được.

## 4. Đặt trên nguồn thưởng cũ và mới

Nền cũ đang được so là start 400, thắng Normal/Hard/Super Hard nhận 40/60/100. Nhánh cân bằng là start 600 và 20/60/100; đây là cấu hình tài liệu nghiên cứu, chưa có nghĩa đã áp vào game. Giá booster giữ nguyên.

| Booster x3 hiện tại | Giá | Số thắng Normal tương đương ở thưởng 40 | Số thắng Normal tương đương ở thưởng 20 |
|---|---:|---:|---:|
| Hand | 1.500 | 37,5 | 75 |
| Shuffle | 1.700 | 42,5 | 85 |
| Pick | 1.900 | 47,5 | 95 |
| Magnet | 2.900 | 72,5 | 145 |

Đây chỉ là quy đổi giá chia thưởng, không phải số level bắt buộc phải chơi: chưa cộng Gold khởi đầu, Collection, thưởng Hard/Super Hard, x2 hoặc IAP và chưa trừ các nhu cầu khác. Không dùng bảng này để kết luận paywall.

Start tăng 200 tạo thêm dư địa ở đầu hành trình. Nếu cùng đường đi và chưa chi tiêu, mỗi Normal lại giảm 20 Gold, nên lợi thế đó được bù hết sau **10 lần thắng Normal**, không nhất thiết tại level10. Sau đó nguồn thưởng mới tích lũy chậm hơn nền cũ. Hard/Super Hard không đổi.

Discount 5% từ giá niêm yết ba lần x1 tiết kiệm 75/90/105/150 Gold cho Hand/Shuffle/Pick/Magnet. Cùng một khoản tiết kiệm tương đương gấp đôi số thắng Normal khi thưởng giảm từ40 xuống20. Tuy vậy không nên dùng discount như cách bù tự động cho việc giảm faucet: người chơi ít dùng booster không hưởng lợi, trong khi người dùng thường xuyên hưởng nhiều hơn.

## 5. Discount có làm giảm sink và gây tích trữ?

Với cùng số đơn vị mua, giảm đơn giá khiến lượng Gold bị rút khỏi economy thấp hơn. Để giữ lượng Gold chi bằng trường hợp không discount, số đơn vị mua phải tăng khoảng **5,26% ở mức giảm5%**, hoặc **11,11% ở mức giảm10%**. Đây là đồng nhất thức `1 / (1 − discount) − 1`, không phải mức tăng mua dự báo.

Người chơi có thể chuyển từ mua lẻ sang gói, mua sớm hơn hoặc tăng tồn kho mà chưa tăng lượng thực dùng. Khi đó Gold chi/ngày đầu có thể tăng, nhưng thời gian đến lần mua tiếp cũng dài hơn. Chưa thể kết luận discount tạo sink bền vững từ một ngày doanh thu hoặc một giao dịch lớn.

Ngược lại, đơn giá thấp hơn có thể khiến người vốn dè sẻn bắt đầu dùng một công cụ phù hợp và chơi thoải mái hơn. Đây là giả thuyết có ích để kiểm chứng. Nó chỉ hỗ trợ thiết kế puzzle khi booster vẫn để lại quyết định có ý nghĩa; discount không sửa được một booster quá mạnh hoặc khó hiểu.

[Probe booster hiện có](/home/longvv/.t3/projects/crystalfill/private/economy/booster-review/booster-price-review.md) cho thấy Magnet có thể nâng tỷ lệ thắng bot mạnh ở một số level sau một lần dùng. Vì vậy không ưu tiên làm Magnet rẻ hơn chỉ để tạo lý do mua x3 trước khi đã hiểu tác động sử dụng lặp lại. Hand/Pick phụ thuộc cách chọn và thời điểm; giá rẻ hơn cũng không tự tạo trải nghiệm tốt nếu người chơi chưa hiểu.

## 6. Gold mua IAP và thời gian xem ads cũng có thể bị thay thế

Gold giảm giá không đồng nghĩa doanh thu tiền thật tăng. Một người đang dùng Gold miễn phí có thể mua nhiều booster hơn mà không mua IAP; người vốn mua IAP có thể cần nạp ít hơn; người đã thiếu Gold có thể thấy gói vừa sức hơn. Chưa biết hướng nào chiếm ưu thế nếu không có dữ liệu exposure và hành vi thực.

Booster dự trữ còn có thể thay thế một phần revive bằng Gold hoặc AD. Nếu người chơi tránh được một lần thua, họ có thể giảm số AD hồi sinh; nếu booster khuyến khích chơi thêm, số cơ hội AD có thể tăng. Không quy đổi Gold discount thành doanh thu AD bằng một tỷ giá cố định. Nên đọc đồng thời Gold, booster, thời gian chơi, phút rewarded và IAP.

Revive900, giá booster và nguồn free/IAP đang cạnh tranh trong cùng ví. Người muốn giữ900 dự phòng có thể từ chối gói1.500 dù tổng ví đủ trả. Đó có thể là lựa chọn quản lý tài nguyên hợp lý, chưa phải booster không có giá trị.

## 7. Mô phỏng hiện có nói được gì?

[Nghiên cứu nhu cầu/pacing](/home/longvv/.t3/projects/crystalfill/docs/ECONOMY_DEMAND_PACING_REVIEW.md) đã thử576tổ hợp, tổng34.560replay sổ tài nguyên. Với thưởng mới, nhu cầu vừa, không ads,300clear, nhánh mua hiện hành đáp ứng trung bình22,1 trong32,8yêu cầu booster; ép toàn bộ sangx3 đáp ứng18,3. Ví cuối tương ứng khoảng782 và1.175Gold.

Kết quả minh họa rằng ví cuối cao hơn vẫn có thể đi cùng ít nhu cầu được đáp ứng hơn vì ngưỡng mua. **Phép thử đó thay cách mua, không cô lập discount**, nên không chứng minh discount5% hoặc10% tốt hay xấu.

Ledger dùng băng outcome không hỗ trợ cố định, giả định nhu cầu và không cho booster/revive thay đổi kết quả thắng thua. Các số trên không dự báo playtest người thật, mức khó chịu, conversion hoặc churn. Cũng chưa thể lấy ít nhu cầu được đáp ứng làm bằng chứng sẽ phát sinh mua IAP.

## 8. Tham khảo đối thủ

[Toon Blast Help Center](https://peakgames.helpshift.com/hc/en/4-toon-blast/faq/49-what-are-coins-and-how-do-i-get-them/) và [hướng dẫn booster Candy Crush Solitaire](https://community.king.com/en/candy-crush-solitaire/discussion/485886/which-boosters-can-i-find-in-the-game/p1) xác nhận các đường mua theo ngữ cảnh bằng coin và bundle trong shop. [King Community Manager](https://community.king.com/en/candy-crush-saga/discussion/512384/can-we-have-less-expensive-gold-bar-and-booster-options-back) công khai nói team thử bundle size và giá.

Các nguồn này hỗ trợ việc xem mua tức thời và dự trữ là hai nhu cầu cần kiểm chứng. **Chưa xác minh được bằng chứng chính thức cho đúng x1+x3 cùng booster hiện hành, tỷ lệ discount tối ưu hoặc quy tắc chia pack theo quốc gia.** Chi tiết và giới hạn nguồn nằm trong [nghiên cứu thị trường](/home/longvv/.t3/projects/crystalfill/docs/ECONOMY_X1_X3_MARKET_RESEARCH.md).

Khung đánh giá giữ lại từ *Puzzle Game Magic Secrets*, *The Design of Everyday Things* và các shop teardown Cake Sort/Match Factory đã được truy vấn trong [GD notebook](https://notebook.google.com/notebook/41d7e087-dcbc-47b4-a1d8-a8fbead6e275): công cụ cần dễ hiểu, vẫn để người chơi quyết định và phục vụ bối cảnh sử dụng. Đây là lý thuyết định hướng, không xác định một mức discount số học cho game này.

## 9. Điều kiện để thử sau khi chủ dự án xem

Giữ nguyên giá hiện tại làm control. Trước khi thử, xác định rõ muốn trả lời “x3 có tạo giá trị dự trữ không?” hay “giảm đơn giá có tăng sử dụng hữu ích không?”. Nếu thử discount, giữ nguyên pack size và khả năng mua x1 giữa các nhóm; nếu thử x1/x3-only, đó là một thử nghiệm kiến trúc mua riêng.

Ghi theo user, level/attempt và config version: offer eligible/rendered/opened, Gold và inventory trước mua, nguồn free/paid, pack quantity/price, mua thành công/thiếu Gold/từ chối, dùng thực, tồn kho và khoảng cách tới lần mua tiếp. Phân tích theo nhu cầu đã quan sát trước test, không tạo segment từ hành vi chịu tác động của variant rồi kết luận nhân quả.

| Câu hỏi đánh giá | Tín hiệu hỗ trợ giữ discount | Tín hiệu cần xem lại |
|---|---|---|
| Có phục vụ nhu cầu thật? | Lượt dùng phù hợp tăng, người chơi hiểu tác dụng và đánh giá đáng tiền | Lượng mua tăng nhưng phần lớn nằm trong tồn kho, hối tiếc sau dùng |
| Có giảm khó chịu? | Tiếp tục/retry sau thất bại ổn, giảm thiếu Gold ở đúng ngữ cảnh | Quit sau offer hoặc sau mất tài nguyên tăng, tiến trình phụ thuộc mua |
| Có giữ economy bền? | Gold và booster có vòng nhận–dùng hợp lý theo tuổi cohort | Tồn booster tăng kéo dài, lần mua tiếp xa hơn mà số dùng không tăng |
| Có lợi cho monetization tổng? | Giá trị IAP/IAA và thời gian chơi cải thiện cùng guardrail | Chỉ tăng Gold/giao dịch hoặc số booster bán, nhưng thay thế nguồn thu khác |
| Có giữ phần giải đố? | Sau dùng vẫn có lựa chọn và người chơi nhận thấy mình tự giải tiếp | Dùng liên tục trở thành đường thắng mặc định |

Chốt tiêu chí và mức thay đổi đáng triển khai trước khi đo; tính mẫu theo baseline và guardrail, không áp một số user/ngày phổ quát. Camp nhỏ hiện phù hợp để xác nhận telemetry và phỏng vấn cách hiểu giá trị. Chưa chia thêm nhiều segment hoặc vùng, chưa gọi một vài payer là kết quả A/B.

**Hướng hiện tại:** giữ bảng giá đang có, không thêm discount đồng loạt. Nếu dữ liệu sau này cho thấy x3 phục vụ nhu cầu dùng lặp lại nhưng chưa đủ hấp dẫn, thử điều chỉnh có mục tiêu. Nếu nguyên nhân là ngưỡng thanh toán cao hoặc booster khó hiểu, xử lý đúng vấn đề đó thay vì kỳ vọng discount nhẹ giải quyết mọi thứ.
