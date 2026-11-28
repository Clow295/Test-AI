/* v0.9.180 đợt 14 (W22, D516; người chơi: "Có những lỗi nào sau test báo lại để opus phân model sửa theo wave song song" — W19 đo lần mở đầu trên máy TCL T442M: chờ Horus SDK khởi động
 * (sdk_init) 89–552 ms nằm trên đường găng, vì main.js chỉ gọi BR.Horus.start() sau DOMContentLoaded, lúc mọi file JS đã nạp xong; trong lúc chờ trang đứng không làm gì).
 * Nay: gọi HorusSDK.start ngay khi có danh sách gói (file này nạp ngay sau js/config.js; cả hai nạp trước three.js — index.html) — phần chờ app trả lời (thông tin app, Remote Config, bản lưu
 * dự phòng, cloud save) chồng lên lúc trang còn nạp / chạy three.js và các file JS còn lại (~1 s trên máy yếu). js/horus.js › start dùng lại đúng lời hứa này (SDK chỉ khởi động một lần); thứ tự sau đó y như cũ: restoreBackup → cloud.settleAtBoot
 * → đọc bản lưu (main.js › boot) → P.ready() đúng chỗ cũ. Lỗi lúc khởi động vẫn tới main.js như trước (Promise.all … .then(go, go)).
 * BR.sdkBoot = { p: lời hứa của HorusSDK.start, skus: danh sách gói đã gửi (= Horus.skus()), t0: lúc gọi, t1: lúc SDK xong (ms, performance.now) } — main.js đo sdk_init từ t0 như trước
 * (thời gian SDK tự khởi động, không tính lúc trang còn nạp file sau khi SDK đã xong). Trang không có SDK / không có config: không làm gì, Horus.start tự gọi SDK như cũ. */
(function () {
  const BR = (window.BR = window.BR || {});
  const SDK = window.HorusSDK;
  const C = BR.CONFIG;
  if (!SDK || !SDK.platform || !C) return;
  // (cùng danh sách với js/horus.js › skus — autotest ?autotest=boot22 so hai bên)
  const skus = C.coinPacks.map((p) => p.sku).concat(C.noAds.sku, C.removeAds.sku, C.bundles.map((b) => b.sku), C.failOffer.sku);
  const boot = { skus, t0: performance.now(), t1: 0, p: null };
  try {
    boot.p = Promise.resolve(SDK.start({ skus }));
  } catch (e) {
    boot.p = Promise.reject(e);
  }
  // ghi lúc xong; lời hứa gốc vẫn giữ nguyên kết quả / lỗi cho Horus.start (nhánh này chỉ để trình duyệt không báo "unhandled rejection" trước khi main.js kịp nhận)
  boot.p.then(() => (boot.t1 = performance.now()), () => (boot.t1 = performance.now()));
  BR.sdkBoot = boot;
})();
