/* Danh mục Remote Config của game: MÔ TẢ từng khoá (nhãn, nhóm, kiểu, khoảng hợp lệ, ý nghĩa). KHÔNG chứa giá trị mặc định — mặc định lấy từ js/config.js (CONFIG) theo `path`, nên không bao giờ lệch code.
 * Không nạp trong index.html (game không cần): dùng bởi tools/remote-config-core.mjs (nạp qua vm cùng js/config.js) → tab "Remote Config" của tools/build-settings-tool.mjs + tools/remote-config-check.mjs.
 * Cơ chế thật ở js/horus.js › applyConfig: SDK.monetize.applyConfig ghép "<nhóm>_<trường>" vào MỌI trường có sẵn của 5 khối CONFIG (ads, noAdsOffer=offer, daily, notify, rateUs=rate) + winad_from + levels_on/check,
 * ép về kiểu của giá trị mặc định → khoá nào có ở đây với scope 'remote' đều đổi được từ xa, kể cả khi horus-game.json › remoteConfig chưa liệt kê. Giá trị đổi từ xa chỉ có tác dụng từ lần mở game thứ hai.
 * scope 'local' = chỉ để ghi chú / kiểm tra, KHÔNG đổi từ xa (không gửi Firebase, không nằm trong horus-game.json).
 * bound: 'code' = code đang kẹp đúng khoảng này (js/daily.js, js/notify.js) · 'proposed' = code CHƯA kẹp, khoảng là đề xuất để công cụ cảnh báo giá trị gõ nhầm.
 * Kiểu 'boolean' của cờ 0/1: CONFIG đang lưu số 1 / 0 và Remote Config gửi chuỗi '1' / '0' — công cụ tự đổi, không phải gõ 'true'. */
(function () {
  const BR = (window.BR = window.BR || {});

  const groupPath = { ads: 'ads', winad: 'winAd', offer: 'noAdsOffer', daily: 'daily', notify: 'notify', rate: 'rateUs', levels: 'levelsOnline', remote: 'remote' };
  const groupLabels = {
    remote: 'Kiểm tra (remote_)',
    ads: 'Quảng cáo xen giữa (ads_)',
    winad: 'Quảng cáo ×2 coin bảng thắng (winad_)',
    offer: 'Bảng No Ads tự mở (offer_)',
    daily: 'Daily Reward (daily_)',
    notify: 'Thông báo nhắc chơi (notify_)',
    rate: 'Rate Us (rate_)',
    levels: 'Level online (levels_)',
  };

  const params = [];
  /* p('ads_cooldown', 'Nhãn', 'number', { ... }) — key = <nhóm>_<trường>; path suy ra từ groupPath */
  const p = (key, label, type, o) => {
    const i = key.indexOf('_');
    const group = key.slice(0, i);
    const field = key.slice(i + 1);
    params.push(Object.assign({ key, label, group, type, scope: 'remote', path: groupPath[group] + '.' + field, bound: 'proposed' }, o));
  };
  const flag = (key, label, note, o) => p(key, label, 'boolean', Object.assign({ note, bound: 'code' }, o));

  // ---- ads_ : quảng cáo xen giữa (js/horus.js › interRule / interDue, luật SDK monetize.interDue). Code không kẹp → khoảng là đề xuất ----
  p('ads_interFromRun', 'Màn bắt đầu inter', 'number', { int: true, min: 1, max: 100000, unit: 'màn', note: 'Quảng cáo xen giữa đầu tiên hiện ở lần thắng màn này (số màn vừa thắng).' });
  p('ads_interEvery', 'Cách nhau tối thiểu', 'number', { int: true, min: 1, max: 1000, unit: 'màn', note: 'Hai quảng cáo xen giữa cách nhau ít nhất chừng này màn.' });
  p('ads_interCooldown', 'Cooldown thường', 'number', { int: true, min: 0, max: 3600, unit: 'giây', note: 'Giây tối thiểu giữa hai quảng cáo xen giữa (trước màn lateFrom).' });
  p('ads_sessionWarmup', 'Chờ đầu phiên', 'number', { int: true, min: 0, max: 3600, unit: 'giây', note: 'Không hiện inter trong chừng này giây đầu mỗi lần mở game.' });
  p('ads_rewardedGrace', 'Chặn sau quảng cáo thưởng', 'number', { int: true, min: 0, max: 3600, unit: 'giây', note: 'Không hiện inter trong chừng này giây sau khi người chơi xem quảng cáo thưởng.' });
  flag('ads_interOnX2Skip', 'Chỉ khi không xem ×2', 'Bật: bảng thắng mà người chơi đã xem quảng cáo ×2 thì không có inter. Hiện tắt (inter đến trước lựa chọn ×2).', { bound: 'proposed' });
  p('ads_lateFrom', 'Màn bắt đầu cooldown muộn', 'number', { int: true, min: 1, max: 100000, unit: 'màn', note: 'Từ màn lớn hơn mốc này dùng cooldown muộn (interCooldownLate).' });
  p('ads_interCooldownLate', 'Cooldown muộn', 'number', { int: true, min: 0, max: 3600, unit: 'giây', note: 'Cooldown giữa hai inter khi đã qua màn lateFrom.' });
  p('ads_failFrom', 'Luật thua: từ màn', 'number', { int: true, min: 1, max: 100000, unit: 'màn', note: 'Luật tính cooldown theo lần thua chỉ áp dụng từ màn này.' });
  p('ads_failStreak', 'Luật thua: số lần liên tiếp', 'number', { int: true, min: 1, max: 20, unit: 'lần', note: 'Thua liên tiếp chừng này lần ở cùng một màn thì bắt đầu tính cooldown cho inter lần thắng kế tiếp.' });
  p('ads_failCooldown', 'Luật thua: cooldown', 'number', { int: true, min: 0, max: 3600, unit: 'giây', note: 'Cooldown áp dụng sau chuỗi thua (quảng cáo vẫn chỉ hiện lúc thắng).' });
  flag('ads_firstForce', 'Inter đầu tiên bỏ qua luật phụ', 'Bật: quảng cáo xen giữa đầu tiên của bản lưu chỉ cần màn đủ, chưa mua No Ads và quảng cáo sẵn sàng (bỏ qua chờ đầu phiên, chặn sau reward, màn kế có hướng dẫn).', { bound: 'proposed' });
  p('ads_interAfterFx', 'Chờ hết hiệu ứng thắng', 'number', { min: 0, max: 30, unit: 'giây', note: 'Giây từ lúc bảng thắng hiện tới lúc hết hiệu ứng = lúc kiểm và hiện inter.' });
  p('ads_rvBackup', 'Inter dự phòng khi reward lỗi', 'string', { pattern: '^[a-z0-9_]*(,[a-z0-9_]+)*$', patternHint: 'danh sách chỗ đặt quảng cáo thưởng cách nhau bằng dấu phẩy (ví dụ win_coins_x3,extra_life); để trống = tắt', note: 'Chỗ đặt quảng cáo thưởng được hiện inter dự phòng khi quảng cáo thưởng không có hoặc lỗi. Chỉ win_coins_x3 và extra_life có tác dụng.' });

  // ---- winad_ ----
  p('winad_from', 'Màn bắt đầu nút ×2 coin', 'number', { int: true, min: 1, max: 100000, unit: 'màn', note: 'Nút xem quảng cáo nhân coin ở bảng thắng chỉ có từ màn này (màn tự nhận ≤ winAuto.upTo vẫn không có).' });
  p('winad_mult', 'Hệ số nhân coin', 'number', { scope: 'local', int: true, min: 1, max: 10, note: 'KHÔNG đổi từ xa: phải khớp nhãn "x2" vẽ sẵn trong assets/win/btn-ad.png; đổi thì sửa CONFIG.winAd và dựng lại ảnh.' });

  // ---- offer_ : bảng No Ads tự mở sau inter (js/horus.js › NOADS_OFFER). Code không kẹp ----
  flag('offer_on', 'Bật bảng No Ads tự mở', '0 = tắt bảng No Ads tự mở sau quảng cáo xen giữa.');
  p('offer_firstAt', 'Lần mở thứ nhất', 'number', { int: true, min: 1, max: 100, unit: 'inter', note: 'Ngày 1–3: mở ở quảng cáo xen giữa thứ N trong ngày (tối đa 1 lần/ngày).' });
  p('offer_secondAt', 'Lần mở thứ hai', 'number', { int: true, min: 1, max: 100, unit: 'inter', note: 'Từ ngày rampDay: lần thứ hai mở ở quảng cáo xen giữa thứ N trong ngày.' });
  p('offer_rampDay', 'Ngày bắt đầu 2 lần/ngày', 'number', { int: true, min: 1, max: 365, unit: 'ngày', note: 'Từ ngày này (tính từ ngày đầu chơi) bảng No Ads được mở tối đa 2 lần/ngày.' });

  // ---- daily_ : js/daily.js › cfg kẹp lại (bound: code) ----
  const stepNote = 'Định dạng <coins|hand|shuffle|pick|fill>:<số>; "shuffle|pick:1" = đổi loại theo ngày (chẵn / lẻ). coins 1–100000, booster 1–10.';
  const stepPattern = '^\\s*(coins|hand|shuffle|pick|fill)(\\|(coins|hand|shuffle|pick|fill))*\\s*:\\s*\\d+\\s*$';
  flag('daily_on', 'Bật Daily Reward', '0 = tắt (ẩn nút ở Home).');
  p('daily_fromLevel', 'Hiện từ màn', 'number', { int: true, min: 1, max: 100000, unit: 'màn', bound: 'code', note: 'Daily Reward hiện khi người chơi đã thắng màn fromLevel − 1.' });
  p('daily_free', 'Coin miễn phí mỗi ngày', 'number', { int: true, min: 1, max: 100000, unit: 'coin', bound: 'code', note: 'Quà miễn phí mỗi ngày (không cần xem quảng cáo).' });
  for (const [i, def] of [['1', 'coins:75'], ['2', 'hand:1'], ['3', 'shuffle|pick:1'], ['4', 'coins:250']]) {
    p('daily_s' + i, 'Nấc xem quảng cáo ' + i, 'string', { pattern: stepPattern, patternHint: 'ví dụ coins:75 · hand:1 · shuffle|pick:1', bound: 'code', note: stepNote + ' (mặc định ' + def + ')' });
  }
  p('daily_lockedCoins', 'Coin thay booster chưa mở', 'number', { int: true, min: 1, max: 100000, unit: 'coin', bound: 'code', note: 'Nấc ghi booster mà người chơi chưa mở booster đó thì nhận chừng này coin.' });

  // ---- notify_ : js/notify.js › cfg kẹp lại (bound: code). horus-game.json hiện chỉ liệt kê 5 khoá; các khoá còn lại vẫn đổi được từ xa ----
  flag('notify_on', 'Bật thông báo nhắc chơi', '0 = tắt mọi nhắc (tim đầy, Daily Reward, quay lại).');
  p('notify_askAfterLevel', 'Xin quyền sau màn', 'number', { int: true, min: 0, max: 1000, unit: 'màn', bound: 'code', note: 'Xin quyền thông báo đúng một lần sau khi thắng màn này; 0 = không xin.' });
  p('notify_nightFrom', 'Đêm từ giờ', 'number', { int: true, min: 0, max: 23, unit: 'giờ', bound: 'code', note: 'Không gửi nhắc trong khoảng [nightFrom, nightTo) giờ máy.' });
  p('notify_nightTo', 'Đêm đến giờ', 'number', { int: true, min: 0, max: 23, unit: 'giờ', bound: 'code', note: 'Hết khoảng đêm.' });
  p('notify_wakeAt', 'Giờ đẩy nhắc ban đêm', 'number', { int: true, min: 0, max: 23, unit: 'giờ', bound: 'code', note: 'Nhắc tim đầy / quay lại rơi vào ban đêm thì đẩy sang giờ này.' });
  p('notify_dailyAt', 'Giờ nhắc Daily (sáng)', 'number', { int: true, min: 0, max: 23, unit: 'giờ', bound: 'code', note: 'Giờ nhắc Daily Reward sáng mai (hoặc khi nhắc tối bị chặn).' });
  p('notify_dailyEve', 'Giờ nhắc Daily (tối)', 'number', { int: true, min: 0, max: 23, unit: 'giờ', bound: 'code', note: 'Giờ nhắc tối nay khi quà miễn phí hôm nay chưa nhận.' });
  flag('notify_dailyDone', 'Vẫn nhắc khi đã nhận hết Daily', '1 = vẫn nhắc sáng mai dù hôm nay đã nhận hết Daily.');
  p('notify_minLead', 'Đặt trước tối thiểu', 'number', { int: true, min: 0, max: 600, unit: 'phút', bound: 'code', note: 'Nhắc phải cách hiện tại ít nhất chừng này phút mới được đặt.' });
  flag('notify_livesOn', 'Nhắc tim đầy', '0 = tắt loại nhắc "tim đầy lại".');
  flag('notify_dailyOn', 'Nhắc Daily Reward', '0 = tắt loại nhắc Daily Reward.');
  flag('notify_comebackOn', 'Nhắc quay lại', '0 = tắt loại nhắc "quay lại chơi".');
  p('notify_days', 'Ngày nhắc quay lại', 'string', { list: { min: 1, max: 30, maxItems: 4 }, bound: 'code', patternHint: 'tối đa 4 số nguyên 1–30 cách nhau bằng dấu phẩy, ví dụ 1,3,7', note: 'Các ngày sau lúc ra nền sẽ nhắc quay lại.' });
  p('notify_gapMin', 'Cách nhau tối thiểu', 'number', { int: true, min: 0, max: 1440, unit: 'phút', bound: 'code', note: 'Hai nhắc cách nhau dưới chừng này thì giữ nhắc ưu tiên cao hơn (daily > tim > quay lại).' });
  p('notify_perDay', 'Tối đa mỗi ngày', 'number', { int: true, min: 1, max: 10, unit: 'nhắc', bound: 'code', note: 'Số nhắc tối đa mỗi ngày.' });
  p('notify_quiet', 'Bỏ qua sau N lần liền', 'number', { int: true, min: 1, max: 100, unit: 'lần', bound: 'code', note: 'Người chơi bỏ qua chừng này nhắc liền nhau thì chỉ còn 1 nhắc/ngày và bỏ nhắc tim.' });
  p('notify_respond', 'Cửa sổ phản hồi', 'number', { int: true, min: 0, max: 1440, unit: 'phút', bound: 'code', note: 'Mở app trong chừng này phút sau nhắc thì tính là người chơi đã phản hồi.' });

  // ---- rate_ : js/offers.js › rateCfg trả thẳng CONFIG.rateUs (code không kẹp) ----
  flag('rate_on', 'Bật Rate Us', '0 = tắt lời mời đánh giá.');
  p('rate_mode', 'Kiểu Rate Us', 'string', { enum: ['store', 'review'], note: 'store = nút mở trang game trên Google Play (url); review = hộp đánh giá trong app của SDK (SDK khuyên không gắn vào nút nên mặc định store).' });
  p('rate_afterLevel', 'Mời từ màn', 'number', { int: true, min: 1, max: 100000, unit: 'màn', note: 'Lần đầu mời sau khi thắng màn này trở đi.' });
  p('rate_max', 'Số lần mời tối đa', 'number', { int: true, min: 0, max: 100, unit: 'lần', note: 'Tối đa số lần mời cả đời bản lưu (bấm Rate Us một lần là thôi mãi).' });
  p('rate_gapDays', 'Cách nhau', 'number', { int: true, min: 0, max: 365, unit: 'ngày', note: 'Hai lần mời cách nhau ít nhất chừng này ngày.' });
  p('rate_url', 'Link trang đánh giá', 'string', { pattern: '^https?://\\S+$', patternHint: 'link https:// của game trên store', note: 'Nút Rate Us mở link này khi mode = store.' });

  // ---- levels_ : chỉ on / check nhận Remote Config (js/horus.js › levelsBoot) ----
  flag('levels_on', 'Bật Level online', '0 = tắt level online cả game (dùng màn có sẵn).');
  flag('levels_check', 'Cho phép hỏi bộ mới', '0 = không hỏi bộ level mới (giữ bộ đang dùng).');
  for (const [k, label, note, o] of [
    ['app', 'Tên gói (Android)', 'Tên gói trên trang admin Level online.', { type: 'string' }],
    ['appIos', 'Tên gói (iOS)', 'Tên gói iOS trên trang admin Level online.', { type: 'string' }],
    ['lockUpTo', 'Khoá màn hướng dẫn tới màn', 'Màn 1..N luôn chơi màn có sẵn, file online của chúng bị bỏ qua.', { type: 'number', int: true, min: 0, max: 1000, unit: 'màn' }],
    ['bootWaitMs', 'Chờ lúc mở app', 'Chờ tối đa chừng này để đọc bộ online đang dùng trước màn đầu.', { type: 'number', int: true, min: 0, max: 60000, unit: 'ms' }],
    ['waitMs', 'Chờ khi vào màn', 'Vào màn chưa đọc xong thì chờ tối đa chừng này rồi chơi màn có sẵn.', { type: 'number', int: true, min: 0, max: 60000, unit: 'ms' }],
  ]) {
    const { type, ...rest } = o;
    p('levels_' + k, label, type, Object.assign({ scope: 'local', note: note + ' (không nhận Remote Config)' }, rest));
  }

  // ---- remote_ : khoá thử duy nhất — đổi số trên Firebase, mở phiên mới, xem máy đã nhận chưa (CONFIG.remote.test). Không ảnh hưởng gameplay ----
  p('remote_test', 'Kiểm tra nhận remote', 'number', { min: 0, max: 1000000, int: true, note: 'Đổi số trên Firebase, mở phiên mới, xem Dev Settings / Game Log nhận được chưa; không ảnh hưởng gameplay.' });

  BR.REMOTE_DEFS = { groupPath, groupLabels, params };
})();
