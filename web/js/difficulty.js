/* Độ khó 1000 màn: mỗi màn một số 0–100 = chiều cao thanh trong Bảng độ khó.
 * - Mặc định: js/difficulty-data.js (BR.DIFFICULTY_DATA). Chỉnh trong game được lưu trên máy (localStorage);
 *   "Xuất file" tải về difficulty-data.js mới → chép đè vào thư mục js/ để thành mặc định cho mọi máy.
 * - Phân loại (v0.5, theo yêu cầu thiết kế):
 *   · SIÊU DỄ = màn hướng dẫn: 6 màn đầu + màn giới thiệu từng cơ chế mới. Tranh thu nhỏ 10×10 → 16×16
 *     (có thể chữ nhật), luôn qua được (người chơi mô phỏng không thua ván nào). Khoá trên thanh.
 *   · Các màn khác: DỄ / THƯỜNG / KHÓ / SIÊU KHÓ theo chiều cao thanh (ngưỡng chỉnh được).
 *     Chỉ màn Khó và Siêu khó có thông báo trước khi vào.
 * - Cơ chế mở dần (mốc chỉnh được): Hidden box (khối "?"), Connected box (dây nối), Băng, Máy bắn.
 * - params(): độ khó → thông số tạo màn (generator.js). Đo thật bằng người chơi mô phỏng trong Bảng độ khó.
 */
(function () {
  const BR = (window.BR = window.BR || {});
  const KEY = 'br_difficulty_v1';
  // 3 (v0.9.12): đường độ khó 100 màn đầu mới (thêm màn Thường) — bảng chỉnh trên máy bản trước được cất làm bản sao lưu
  // (localStorage br_difficulty_v1_backup_v2), game dùng bảng trong file
  // 4 (v0.9.134): phễu độ khó theo luật thiết kế màn của người chơi (rules) + điểm độ khó (scoring) + chỉnh số trên xe (gen)
  // 5 (onboarding 2026-11-17): mốc cơ chế 5 / 7 / 21, 4 màn hướng dẫn, luật spamSafeUpTo — bảng chỉnh trên máy bản trước cất làm bản sao lưu (br_difficulty_v1_backup_v4)
  // 6 (v0.9.181 đợt 15, D518): màn Khó đầu = 10 (rules.hardExtra), màn Khó 10 / 15 dịu hơn (softHardUpTo / softHardFail) — bảng chỉnh trên máy bản trước cất làm bản sao lưu
  const DATA_VERSION = 6;
  /* v0.9.134 luật thiết kế màn (người chơi: "20 level đầu tuyệt đối không đặt các màu gần tương đồng lại cùng 1 level và xếp xe đơn giản để đảm bảo user chơi qua màn,
   * 30 level tiếp theo hạn chế màu quá gần giống nhau · các level giới thiệu mechanic mới thì làm siêu dễ… các level sau thì tăng tần suất nhét mechanic mới vào để user tập
   * chơi nhưng độ khó vẫn vừa phải, sau đó tăng độ khó bằng cách kết hợp mechanic mới với cả mechanic cũ. Quy trình độ khó này loop lại theo mechanic mới · 50 level đầu các màn
   * hard, super hard sẽ rơi vào các level đuôi 5,0. Nhưng từ level 50 trở đi tạo thử thách hơn, các level khó và siêu khó đuôi 3,8,0"). Chỉnh trong tools/difficulty-tool.html. */
  const RULES_DEFAULT = {
    on: true,
    simpleUpTo: 20, // màn 1…20: xe xếp đơn giản (không gộp / đào, ít lộn xộn, lời giải cất ≤ 1 xe), không màn Khó
    spamSafeUpTo: 0, // (onboarding 2026-11-17, người chơi: "kéo bừa vẫn thắng tới màn 14") màn 1…N: luôn Dễ, mục tiêu thua 0, máy tạo màn chỉ nhận phương án bot ẩu + bot giỏi thua 0% (đo lại kỹ)
    colorStrictUpTo: 20, // màn ≤ 20: gộp mọi cặp màu gần hơn colorStrict (OKLab) → không còn màu gần giống
    colorStrict: 0.14,
    colorLimitUpTo: 50, // màn 21…50: hạn chế — gộp cặp màu gần hơn colorLimit
    colorLimit: 0.1,
    practice: 5, // số màn luyện tập ngay sau màn giới thiệu cơ chế: cơ chế mới luôn có, không màn Khó
    practiceLoop: 3, // vòng xoay sau cơ chế cuối: số màn luyện tập đầu mỗi vòng
    practiceOld: 0.2, // tỉ lệ màn luyện tập có thêm 1 cơ chế cũ
    focusAfter: 0.75, // sau luyện tập: tỉ lệ màn có cơ chế mới nhất
    combo: { easy: 0, normal: 1, hard: 2, super: 3 }, // số cơ chế cũ kết hợp thêm theo bậc của màn
    loopLen: 15, // sau cơ chế cuối: mỗi vòng 15 màn, cơ chế "chính" xoay vòng (luyện tập → kết hợp)
    earlyUpTo: 50, // màn ≤ 50: Khó / Siêu khó chỉ ở đuôi hardEndsEarly; sau đó đuôi hardEndsLate
    hardEndsEarly: [5, 0],
    hardEndsLate: [3, 8, 0],
    superMilestone: 50, // Siêu khó: màn chia hết cho 50 …
    superEvery: 20, // … và sau earlyUpTo: màn chia hết cho 20
    /* Tab "🏷 Tag độ khó" của Level Studio: Siêu khó chọn thẳng theo ĐUÔI SỐ (tập con của hardEnds*). null = giữ luật chia hết ở trên (mặc định).
     * Dạng đuôi số chỉ áp cho màn > max(simpleUpTo, softHardUpTo) (màn Khó đầu vẫn dịu). */
    superEndsEarly: null, // màn ≤ earlyUpTo
    superEndsLate: null, // màn > earlyUpTo
    /* v0.9.181 đợt 15 (D518, người chơi: "Hard levels at 10, 15, 20… The first two Hard levels (10, 15) are tuned softer: real-player win ≈ 70–75 %"):
     * hardExtra: màn được phép Khó dù nằm trong vùng xếp đơn giản / kéo bừa vẫn thắng / luyện tập (màn 10 — luyện tập xích, trước các màn 11–14 vẫn giữ nguyên luật cũ);
     * softHardUpTo / softHardFail: màn Khó ≤ softHardUpTo nhắm bot thua tối đa softHardFail (TB bot ẩu + bot giỏi; người thật thua ≈ 1,5 × số này — màn 15 cũ: bot 28 % → người 42 %). 0 = tắt. */
    hardExtra: [],
    softHardUpTo: 0,
    softHardFail: 0.18,
  };
  // điểm độ khó (chỉ dùng trong công cụ: đối chiếu thành phần màn với đường cong) — người chơi: "phân điểm độ khó của các mechanic… khi kết hợp các mechanic"
  const SCORING_DEFAULT = {
    carts: { from: 10, per: 1.2, max: 30 }, // số xe phải giải: (xe − from) × per
    tiny: { per: 0.5, max: 8 }, // xe tí hon (< boxMin gem): mỗi xe
    order: { slot: 7, park: 1.5, max: 30 }, // thứ tự xe: số xe lời giải phải cất cùng lúc × slot + số lần cất × park
    colors: { near: 0.14, per: 12, max: 20, from: 5, each: 1.5 }, // màu gần giống: (near − ΔE) / near × per mỗi cặp; số màu > from: mỗi màu each
    mech: { mystery: [5, 0.5], link: [7, 1.5], ice: [6, 2], blaster: [7, 2], shelf: [8, 3], lock: [9, 3] }, // [điểm có mặt, mỗi đơn vị thêm]
    combo: [0, 0, 5, 12, 20, 28, 36], // thưởng theo số cơ chế khác nhau trong màn (0, 1, 2, 3… cơ chế)
  };
  // chỉnh số trên xe (ghi đè CONFIG.gen; khoá màn đổi → màn tạo lại) — người chơi: "các số trên xe theo logic nào để tôi có thể chỉnh được"
  const GEN_KEYS = ['boxMin', 'boxMax', 'boxMaxHard', 'bigCartsUpTo', 'splitEasy', 'bundleMax', 'bundleMaxHard', 'evenChop', 'wholePool', 'blastExtra', 'cartsFrom', 'cartsTo'];
  const MECH_LETTER = { mystery: 'm', link: 'l', ice: 'i', blaster: 'b', shelf: 's', lock: 'k' };
  const TUT_VALUE = 3; // chiều cao (cố định) của thanh màn hướng dẫn
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  // nhiễu cố định theo số màn (−1…1)
  const noise = (n, salt) => {
    const s = Math.sin(n * 12.9898 + (salt || 0) * 78.233) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const chance = (n, salt) => (noise(n, salt) + 1) / 2; // 0…1 cố định theo màn

  // Cơ chế theo thứ tự giới thiệu: key trong unlock, tên hiển thị, biểu tượng.
  // v0.8.5: băng → hộp băng (asset hộp pha lê), máy bắn → máy hút (asset máy hút) — key giữ nguyên (dữ liệu, màn đã lưu).
  const MECHANICS = [
    { key: 'mystery', name: 'Hidden box', vi: 'Xe ẩn "?"', icon: '?', color: '#c6b3ff' },
    { key: 'link', name: 'Connected box', vi: 'Xe nối xích', icon: '🔗', color: '#ffe9a8' },
    { key: 'ice', name: 'Ice box', vi: 'Hộp băng', icon: '❄', color: '#9fe8ff' },
    { key: 'blaster', name: 'Vacuum', vi: 'Máy hút', icon: '🌀', color: '#ffb38a' },
    // v0.9.76 (người chơi: "làm theo cả 2 hướng bạn đề xuất đi, để có thêm 2 cơ chế mới"): kệ 2 tầng ở hàng xe, khoá màu trên tranh
    { key: 'shelf', name: 'Cart shelf', vi: 'Kệ 2 tầng', icon: '🗄', color: '#b8f0c0' },
    { key: 'lock', name: 'Color lock', vi: 'Khoá màu', icon: '🔒', color: '#ffd36e' },
  ];

  /* Mẫu đường cong — f(n, k, len, o, D): n = số màn, k = vị trí trong vùng áp dụng (0…len-1), o = tham số.
   * o.from / o.to: độ khó đầu/cuối vùng (đường nền) · o.cycle: chu kỳ đỉnh · o.spike: độ cao đỉnh · o.amp: độ rung. */
  const TEMPLATES = {
    f2p: {
      name: 'Răng cưa F2P',
      desc: 'Nền tăng dần (Dễ → Thường); mỗi chu kỳ một màn KHÓ, 5 chu kỳ một màn SIÊU KHÓ; giữa chu kỳ nhỉnh lên một chút, màn ngay sau đỉnh dễ thở.',
      defaults: { from: 12, to: 52, cycle: 10, spike: 26, amp: 3 },
      f(n, k, len, o, D) {
        const t = len > 1 ? k / (len - 1) : 0;
        const base = lerp(o.from, o.to, 1 - Math.pow(1 - t, 1.5));
        const c = Math.max(2, Math.round(o.cycle));
        const p = (k + 1) % c;
        let d = base;
        if ((k + 1) % (c * 5) === 0) d = Math.max(base + o.spike + 12, D.superFrom + 3);
        else if (p === 0) d = Math.max(base + o.spike, D.hardFrom + 3);
        else if (p === Math.round(c / 2)) d = base + o.spike / 2.5;
        else if (p === 1 && k > 0) d = base - o.spike / 3;
        return d + noise(n) * o.amp;
      },
    },
    linear: {
      name: 'Tăng đều',
      desc: 'Đường thẳng từ độ khó đầu tới độ khó cuối.',
      defaults: { from: 15, to: 70, cycle: 10, spike: 0, amp: 0 },
      f: (n, k, len, o) => lerp(o.from, o.to, len > 1 ? k / (len - 1) : 0) + noise(n) * o.amp,
    },
    steps: {
      name: 'Bậc thang',
      desc: 'Mỗi chu kỳ một bậc bằng phẳng, bậc sau cao hơn bậc trước.',
      defaults: { from: 15, to: 75, cycle: 25, spike: 0, amp: 2 },
      f(n, k, len, o) {
        const c = Math.max(1, Math.round(o.cycle));
        const steps = Math.max(1, Math.ceil(len / c) - 1);
        return lerp(o.from, o.to, Math.min(1, Math.floor(k / c) / steps)) + noise(n) * o.amp;
      },
    },
    wave: {
      name: 'Sóng',
      desc: 'Đường nền tăng dần, lên xuống đều theo chu kỳ (biên độ = độ cao đỉnh).',
      defaults: { from: 20, to: 65, cycle: 12, spike: 14, amp: 2 },
      f: (n, k, len, o) => lerp(o.from, o.to, len > 1 ? k / (len - 1) : 0) + Math.sin((k / Math.max(2, o.cycle)) * Math.PI * 2) * o.spike + noise(n) * o.amp,
    },
    flat: {
      name: 'Đặt bằng',
      desc: 'Mọi màn trong vùng = độ khó đầu.',
      defaults: { from: 40, to: 40, cycle: 10, spike: 0, amp: 0 },
      f: (n, k, len, o) => o.from + noise(n) * o.amp,
    },
    // v0.9.134 phễu theo luật thiết kế màn (RULES_DEFAULT): màn 1…20 Dễ tăng nhẹ; mỗi vòng cơ chế: giới thiệu (Siêu dễ) → luyện tập (vừa phải)
    // → kết hợp (tăng dần tới cuối vòng); màn Khó / Siêu khó đúng các đuôi số cho phép; màn ngay sau đỉnh dễ thở
    funnel: {
      name: 'Phễu theo luật',
      desc: 'Màn 1–20 Dễ (xếp đơn giản). Mỗi cơ chế: màn giới thiệu Siêu dễ → luyện tập vừa phải → kết hợp cơ chế mới + cũ, tăng dần. Khó / Siêu khó chỉ ở đuôi số cho phép (≤ 50: 5, 0 · sau: 3, 8, 0). Đầu = độ khó màn 7, Cuối = nền về lâu dài, Chu kỳ = mức tăng trong vòng, Đỉnh = độ khó màn Khó.',
      defaults: { from: 8, to: 52, cycle: 18, spike: 63, amp: 2 },
      f: (n, k, len, o, D) => funnelValue(n, D, o),
    },
  };

  // ---------- Vòng cơ chế (v0.9.134) ----------
  // Thứ tự giới thiệu cơ chế: [{key, at}] theo màn mở
  const introOrder = (D) => MECHANICS.map((m) => ({ key: m.key, at: D.unlock[m.key] })).sort((a, b) => a.at - b.at || 0);
  /* Vòng của màn n: {start, len, k (vị trí trong vòng), focus (cơ chế chính), virtual (vòng xoay sau cơ chế cuối)} — null trước cơ chế đầu.
   * Vòng thật: từ màn giới thiệu cơ chế tới màn giới thiệu kế. Sau cơ chế cuối: vòng thật dài loopLen, rồi các vòng xoay — cơ chế chính lần lượt
   * mystery → link → … (người chơi: "Quy trình độ khó này loop lại theo mechanic mới"). */
  function cycleOf(n, D) {
    const R = D.rules;
    const order = introOrder(D);
    let cur = -1;
    for (let i = 0; i < order.length; i++) if (order[i].at <= n) cur = i;
    if (cur < 0) return null;
    if (cur < order.length - 1) return { start: order[cur].at, len: order[cur + 1].at - order[cur].at, k: n - order[cur].at, focus: order[cur].key, virtual: false };
    const L = Math.max(4, Math.round(R.loopLen) || 15);
    const last = order[order.length - 1];
    const idx = Math.floor((n - last.at) / L);
    if (idx === 0) return { start: last.at, len: L, k: n - last.at, focus: last.key, virtual: false };
    const start = last.at + idx * L;
    return { start, len: L, k: n - start, focus: order[(idx - 1) % order.length].key, virtual: true };
  }
  // màn luyện tập: vòng thật màn 1…practice sau màn giới thiệu; vòng xoay: practice màn đầu vòng
  const isPractice = (c, R) => !!c && (c.virtual ? c.k < R.practiceLoop : c.k >= 1 && c.k <= R.practice);
  // đuôi số cho phép màn Khó / Siêu khó
  const hardEnding = (n, R) => (n <= R.earlyUpTo ? R.hardEndsEarly : R.hardEndsLate).includes(n % 10);
  const superAt = (n, R) => {
    const e = n <= R.earlyUpTo ? R.superEndsEarly : R.superEndsLate;
    if (Array.isArray(e)) return n > Math.max(R.simpleUpTo, R.softHardUpTo || 0) && e.includes(n % 10); // theo đuôi số (Tag độ khó)
    return (R.superMilestone > 0 && n % R.superMilestone === 0) || (n > R.earlyUpTo && R.superEvery > 0 && n % R.superEvery === 0);
  };
  // màn n là đỉnh (Khó / Siêu khó) của phễu: đúng đuôi, ngoài vùng xếp đơn giản, không phải màn giới thiệu / luyện tập
  function spikeAt(n, D) {
    const R = D.rules;
    if (hardExtraAt(n, D)) return true; // (v0.9.181 đợt 15: màn Khó thêm — rules.hardExtra)
    if (n <= Math.max(R.simpleUpTo, R.spamSafeUpTo) || isTut(n, D)) return false;
    return hardEnding(n, R) && !isPractice(cycleOf(n, D), R);
  }
  // v0.9.181 đợt 15 (D518): màn Khó thêm ngoài luật vùng đơn giản / kéo bừa / luyện tập (rules.hardExtra — màn 10), vẫn phải đúng đuôi và không phải màn hướng dẫn
  const hardExtraAt = (n, D) => !!D.rules.on && (D.rules.hardExtra || []).includes(n) && hardEnding(n, D.rules) && !isTut(n, D);
  const isTut = (n, D) => n <= D.tutorialCount || MECHANICS.some((m) => D.unlock[m.key] === n);
  function funnelValue(n, D, o) {
    const R = D.rules;
    const amp = noise(n, 9) * (o.amp || 0);
    if (n <= R.simpleUpTo) {
      const t = clamp((n - D.tutorialCount - 1) / Math.max(1, R.simpleUpTo - D.tutorialCount - 1), 0, 1);
      return clamp(lerp(o.from, o.from + 14, t) + amp, 1, D.normalFrom - 3);
    }
    const base = lerp(o.from + 14, o.to, 1 - Math.exp(-(n - R.simpleUpTo) / 160));
    const c = cycleOf(n, D);
    if (isPractice(c, R)) return clamp(base - 4 + amp, 1, D.normalFrom - 1);
    if (spikeAt(n, D)) {
      const g = clamp((n - R.simpleUpTo) / 600, 0, 1);
      return superAt(n, R) ? clamp(Math.max(D.superFrom + 3, o.spike + 20) + g * 10 + amp * 0.5, D.superFrom, 100) : clamp(Math.max(D.hardFrom + 2, o.spike) + g * 12 + amp * 0.5, D.hardFrom, D.superFrom - 1);
    }
    const pp = c && c.virtual ? R.practiceLoop : R.practice;
    const pos = c ? clamp((c.k - pp) / Math.max(1, c.len - pp), 0, 1) : 0.5;
    let v = base + o.cycle * pos + amp;
    if (spikeAt(n - 1, D)) v -= 8; // màn ngay sau đỉnh: dễ thở
    return clamp(v, 1, D.hardFrom - 2);
  }

  // Đường cong mặc định khi chưa có dữ liệu: phễu theo luật cho cả 1000 màn (v0.9.134; trước: răng cưa F2P) — màn hướng dẫn tự khoá Siêu dễ.
  function defaultCurve(count, D) {
    const out = new Array(count);
    const T = D.rules && D.rules.on ? TEMPLATES.funnel : TEMPLATES.f2p;
    for (let n = 1; n <= count; n++) out[n - 1] = Math.round(clamp(T.f(n, n - 1, count, T.defaults, D), 1, 100));
    return out;
  }

  // v0.9.134: luật / điểm / chỉnh số trên xe — thiếu khoá nào lấy mặc định, số kẹp trong khoảng hợp lý
  function normRules(r) {
    const s = r || {};
    const num = (k, a, b) => (Number.isFinite(+s[k]) ? clamp(+s[k], a, b) : RULES_DEFAULT[k]);
    const ends = (k) => (Array.isArray(s[k]) ? s[k].map((x) => Math.round(+x) % 10).filter((x) => x >= 0 && x <= 9) : RULES_DEFAULT[k].slice());
    const c = s.combo || {};
    const cn = (k) => (Number.isFinite(+c[k]) ? clamp(Math.round(+c[k]), 0, 5) : RULES_DEFAULT.combo[k]);
    return {
      on: s.on !== false,
      simpleUpTo: Math.round(num('simpleUpTo', 0, 200)),
      spamSafeUpTo: Math.round(num('spamSafeUpTo', 0, 200)),
      colorStrictUpTo: Math.round(num('colorStrictUpTo', 0, 1000)),
      colorStrict: num('colorStrict', 0, 0.4),
      colorLimitUpTo: Math.round(num('colorLimitUpTo', 0, 1000)),
      colorLimit: num('colorLimit', 0, 0.4),
      practice: Math.round(num('practice', 0, 30)),
      practiceLoop: Math.round(num('practiceLoop', 0, 30)),
      practiceOld: num('practiceOld', 0, 1),
      focusAfter: num('focusAfter', 0, 1),
      combo: { easy: cn('easy'), normal: cn('normal'), hard: cn('hard'), super: cn('super') },
      loopLen: Math.round(num('loopLen', 4, 100)),
      earlyUpTo: Math.round(num('earlyUpTo', 0, 1000)),
      hardEndsEarly: ends('hardEndsEarly'),
      hardEndsLate: ends('hardEndsLate'),
      superMilestone: Math.round(num('superMilestone', 0, 1000)),
      superEvery: Math.round(num('superEvery', 0, 1000)),
      superEndsEarly: Array.isArray(s.superEndsEarly) ? [...new Set(ends('superEndsEarly'))] : null,
      superEndsLate: Array.isArray(s.superEndsLate) ? [...new Set(ends('superEndsLate'))] : null,
      hardExtra: Array.isArray(s.hardExtra) ? s.hardExtra.map((x) => Math.round(+x)).filter((x) => x >= 1) : RULES_DEFAULT.hardExtra.slice(), // (v0.9.181 đợt 15)
      softHardUpTo: Math.round(num('softHardUpTo', 0, 1000)),
      softHardFail: num('softHardFail', 0, 0.6),
    };
  }
  /* Hồ sơ tạo màn theo bậc (tab "🏷 Tag độ khó" của Level Studio; chỉ dùng khi bấm áp dụng / sinh hàng loạt — không đổi màn gốc):
   *   tierGen[easy|normal|hard|super] = { diff: [lo, hi] (khoảng thanh độ khó), mech: { <cơ chế>: [min, max] } (số lượng đặt cho màn CÓ cơ chế đó),
   *   shape: { cartMin, cartMax, unlockMax, openMax } (độ phức tạp: cỡ xe, lan màu) }. Thiếu = không ép. */
  const TIER_KEYS = ['easy', 'normal', 'hard', 'super'];
  const TG_MECH_MAX = { mystery: 12, link: 6, ice: 8, blaster: 4, shelf: 1, lock: 6 };
  const MECH_OVERRIDE = { mystery: 'mystery', link: 'links', ice: 'ices', blaster: 'blasters', shelf: 'shelves', lock: 'locks' }; // cơ chế → khoá của LevelEdit.setMech
  const TG_SHAPE = { cartMin: [1, 60], cartMax: [2, 120], unlockMax: [1, 6], openMax: [1, 8] };
  const pairOf = (v, lo, hi) => {
    if (!Array.isArray(v) || !Number.isFinite(+v[0]) || !Number.isFinite(+v[1])) return null;
    let a = clamp(Math.round(+v[0]), lo, hi);
    let b = clamp(Math.round(+v[1]), lo, hi);
    if (a > b) [a, b] = [b, a];
    return [a, b];
  };
  function normTierGen(t) {
    const out = {};
    const src = t && typeof t === 'object' ? t : {};
    for (const k of TIER_KEYS) {
      const p = src[k];
      if (!p || typeof p !== 'object') continue;
      const o = {};
      const d = pairOf(p.diff, 0, 100);
      if (d) o.diff = d;
      if (p.mech && typeof p.mech === 'object') {
        const m = {};
        for (const mk of Object.keys(TG_MECH_MAX)) {
          const r = pairOf(p.mech[mk], 0, TG_MECH_MAX[mk]);
          if (r) m[mk] = r;
        }
        if (Object.keys(m).length) o.mech = m;
      }
      if (p.shape && typeof p.shape === 'object') {
        const sh = {};
        for (const sk of Object.keys(TG_SHAPE)) if (Number.isFinite(+p.shape[sk]) && +p.shape[sk] > 0) sh[sk] = clamp(Math.round(+p.shape[sk]), TG_SHAPE[sk][0], TG_SHAPE[sk][1]);
        if (sh.cartMin && sh.cartMax && sh.cartMax < sh.cartMin) sh.cartMax = sh.cartMin;
        if (Object.keys(sh).length) o.shape = sh;
      }
      if (Object.keys(o).length) out[k] = o;
    }
    return out;
  }
  function normScoring(sc) {
    const out = JSON.parse(JSON.stringify(SCORING_DEFAULT));
    const s = sc || {};
    for (const k of Object.keys(out)) {
      if (!s[k]) continue;
      if (Array.isArray(out[k])) out[k] = out[k].map((v, i) => (Number.isFinite(+s[k][i]) ? +s[k][i] : v));
      else for (const j of Object.keys(out[k])) {
        const v = s[k][j];
        if (Array.isArray(out[k][j])) out[k][j] = out[k][j].map((x, i) => (v && Number.isFinite(+v[i]) ? +v[i] : x));
        else if (Number.isFinite(+v)) out[k][j] = +v;
      }
    }
    return out;
  }
  function normGen(g) {
    const out = {};
    if (!g) return out;
    for (const k of GEN_KEYS) {
      if (g[k] == null) continue;
      if (typeof g[k] === 'boolean') out[k] = g[k];
      else if (Array.isArray(g[k])) out[k] = g[k].map((x) => +x).filter(Number.isFinite);
      else if (Number.isFinite(+g[k])) out[k] = +g[k];
    }
    return out;
  }

  function normalize(src) {
    const s = src || {};
    const count = BR.PICTURES ? BR.PICTURES.length - 1 : 1000;
    const u = s.unlock || {};
    const D = {
      version: DATA_VERSION,
      tutorialCount: clamp(Math.round(+s.tutorialCount || 6), 0, 50),
      normalFrom: clamp(Math.round(+s.normalFrom || 35), 1, 98),
      hardFrom: clamp(Math.round(+s.hardFrom || 60), 2, 99),
      superFrom: clamp(Math.round(+s.superFrom || 80), 3, 100),
      unlock: {
        mystery: clamp(Math.round(+u.mystery || 11), 1, count + 1),
        link: clamp(Math.round(+u.link || 21), 1, count + 1),
        ice: clamp(Math.round(+u.ice || 36), 1, count + 1),
        blaster: clamp(Math.round(+u.blaster || 51), 1, count + 1),
        shelf: clamp(Math.round(+u.shelf || 66), 1, count + 1), // v0.9.76
        lock: clamp(Math.round(+u.lock || 81), 1, count + 1),
      },
      // v0.8.8 (người chơi: "nên có level có 3–4 cột"): số cột xe theo bậc độ khó, chỉnh trong Bảng độ khó. Mặc định đề xuất:
      // Dễ 4 cột (nhiều lựa chọn, thư giãn — như bản gốc), Thường 3, Khó / Siêu khó 2 (ít lựa chọn → căng, giữ độ khó v0.8.1).
      cols: {
        easy: clamp(Math.round(+(s.cols && s.cols.easy) || 4), 1, 4),
        normal: clamp(Math.round(+(s.cols && s.cols.normal) || 3), 1, 4),
        hard: clamp(Math.round(+(s.cols && s.cols.hard) || 2), 1, 4),
        super: clamp(Math.round(+(s.cols && s.cols.super) || 2), 1, 4),
      },
      levels: null,
      rules: normRules(s.rules),
      scoring: normScoring(s.scoring),
      gen: normGen(s.gen),
      tierGen: normTierGen(s.tierGen),
    };
    if (D.hardFrom <= D.normalFrom) D.hardFrom = Math.min(99, D.normalFrom + 1);
    if (D.superFrom <= D.hardFrom) D.superFrom = Math.min(100, D.hardFrom + 1);
    const fb = defaultCurve(count, D);
    const arr = Array.isArray(s.levels) ? s.levels : [];
    D.levels = fb.map((v, i) => {
      const x = +arr[i];
      return Number.isFinite(x) ? clamp(Math.round(x), 0, 100) : v;
    });
    return D;
  }

  const Difficulty = {
    data: null,
    custom: false,
    listeners: [],
    TEMPLATES,
    MECHANICS,
    TUT_VALUE,

    load() {
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      } catch (e) {
        saved = null;
      }
      // Bảng lưu từ bản trước (cách phân loại cũ) → cất làm bản sao lưu, dùng bảng mới trong file.
      if (saved && saved.version !== DATA_VERSION) {
        try {
          localStorage.setItem(KEY + '_backup_v' + (saved.version || 1), JSON.stringify(saved));
          localStorage.removeItem(KEY);
        } catch (e) { /* bỏ qua */ }
        saved = null;
      }
      this.custom = !!(saved && Array.isArray(saved.levels));
      this.data = normalize(this.custom ? saved : BR.DIFFICULTY_DATA);
      this.applyGen();
      return this.data;
    },
    // v0.9.134: chỉnh số trên xe (data.gen) ghi đè CONFIG.gen — giữ bản gốc để bỏ chỉnh được
    applyGen() {
      const G = BR.CONFIG && BR.CONFIG.gen;
      if (!G || !this.data) return;
      if (!this.genBase) this.genBase = JSON.parse(JSON.stringify(G));
      for (const k of GEN_KEYS) {
        if (k in this.data.gen) G[k] = Array.isArray(this.data.gen[k]) ? this.data.gen[k].slice() : this.data.gen[k];
        else if (k in this.genBase) G[k] = Array.isArray(this.genBase[k]) ? this.genBase[k].slice() : this.genBase[k];
        else delete G[k];
      }
    },
    // chữ ký chỉnh số trên xe (vào khoá màn: đổi → màn tạo lại); '' khi không chỉnh gì
    genTag() {
      const g = this.ensure().gen;
      const keys = Object.keys(g).filter((k) => JSON.stringify(g[k]) !== JSON.stringify(this.genBase && this.genBase[k]));
      if (!keys.length) return '';
      const s = keys.sort().map((k) => k + '=' + JSON.stringify(g[k])).join(';');
      let h = 0;
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
      return (h >>> 0).toString(36);
    },
    rules() {
      return this.ensure().rules;
    },
    // ngưỡng gộp màu gần giống của màn n (OKLab; 0 = như cũ) — js/levels.js › fidelityColors
    colorMergeFor(n) {
      const R = this.ensure().rules;
      if (!R.on) return 0;
      if (n <= R.colorStrictUpTo) return R.colorStrict;
      if (n <= R.colorLimitUpTo) return R.colorLimit;
      return 0;
    },
    // ---------- v0.9.134 luật: vòng cơ chế, luyện tập, đuôi số màn Khó, độ khó hiệu lực ----------
    cycleOf(n) {
      return cycleOf(n, this.ensure());
    },
    // giai đoạn của màn n: 'tut' hướng dẫn / giới thiệu cơ chế · 'simple' xếp đơn giản · 'practice' luyện tập · 'combo' kết hợp · 'base' (chưa có cơ chế)
    phaseOf(n) {
      const D = this.ensure();
      if (this.isTutorial(n)) return 'tut';
      if (D.rules.on && n <= D.rules.simpleUpTo && !hardExtraAt(n, D)) return 'simple';
      const c = cycleOf(n, D);
      if (!c) return 'base';
      return isPractice(c, D.rules) ? 'practice' : 'combo';
    },
    hardAllowed(n) {
      const D = this.ensure();
      return !D.rules.on || hardExtraAt(n, D) || (n > Math.max(D.rules.simpleUpTo, D.rules.spamSafeUpTo) && hardEnding(n, D.rules) && !isPractice(cycleOf(n, D), D.rules));
    },
    superAllowed(n) {
      const D = this.ensure();
      return !D.rules.on || (this.hardAllowed(n) && superAt(n, D.rules));
    },
    spikeAt(n) {
      return spikeAt(n, this.ensure());
    },
    // độ khó lưu trong bảng (chưa áp luật)
    raw(n) {
      const L = this.ensure().levels;
      return L[clamp(n, 1, L.length) - 1];
    },
    // luật thắng bảng: màn xếp đơn giản ≤ Dễ, màn luyện tập ≤ Thường, màn Khó chỉ ở đuôi số cho phép (còn lại hạ về Thường cao nhất)
    capByRules(n, v) {
      const D = this.ensure();
      const R = D.rules;
      if (!R.on || this.isTutorial(n)) return v;
      if (hardExtraAt(n, D)) return v; // (v0.9.181 đợt 15: màn Khó thêm — giữ đúng số trong bảng)
      if (n <= R.simpleUpTo || n <= R.spamSafeUpTo) v = Math.min(v, D.normalFrom - 1);
      if (isPractice(cycleOf(n, D), R)) v = Math.min(v, D.hardFrom - 1);
      if (v >= D.hardFrom && !hardEnding(n, R)) v = D.hardFrom - 1;
      return v;
    },
    /* Cơ chế có trong màn n (màn thường, v0.9.134): luyện tập = cơ chế mới (+ 1 cơ chế cũ với tỉ lệ practiceOld); kết hợp = cơ chế mới (tỉ lệ
     * focusAfter) + combo[bậc] cơ chế cũ, ưu tiên cơ chế gần đây. Kệ 2 tầng cần ≥ 3 cột. Cố định theo số màn. */
    mechanicsFor(n, cols) {
      const D = this.ensure();
      const R = D.rules;
      const c = cycleOf(n, D);
      if (!c) return [];
      const unlocked = introOrder(D).filter((m) => m.at < n).map((m) => m.key);
      const can = (k) => unlocked.includes(k) && !(k === 'shelf' && cols < 3);
      const older = unlocked.filter((k) => k !== c.focus).sort((a, b) => D.unlock[b] - D.unlock[a]);
      const out = [];
      if (isPractice(c, R)) {
        if (can(c.focus)) out.push(c.focus);
        const old = older.find(can);
        if (old && chance(n, 21) < R.practiceOld) out.push(old);
        return out;
      }
      if (can(c.focus) && chance(n, 22) < R.focusAfter) out.push(c.focus);
      let want = R.combo[this.tier(this.get(n)).key] || 0;
      const pool = older.filter(can).map((k, i) => ({ k, w: (1 / (i + 1)) * (0.5 + chance(n, 30 + i)) })).sort((a, b) => b.w - a.w);
      for (const p of pool) {
        if (want <= 0) break;
        out.push(p.k);
        want--;
      }
      return out;
    },
    // cơ chế có trong màn n: hướng dẫn → cơ chế đang giới thiệu; luật bật → mechanicsFor; luật tắt → mọi cơ chế đã mở
    mechsOf(n) {
      const D = this.ensure();
      if (this.isTutorial(n)) { const m = this.introOf(n); return m ? [m.key] : []; }
      return D.rules.on ? this.mechanicsFor(n, this.colsFor(this.get(n))) : MECHANICS.filter((m) => n >= D.unlock[m.key]).map((m) => m.key);
    },
    // ---------- Tag độ khó (tab "🏷 Tag độ khó"): màn n là Khó / Siêu khó theo luật đuôi số ----------
    // 'tut' | 'super' | 'hard' | null (Dễ / Thường). Luật tắt → không có màn gắn tag.
    tagOf(n) {
      if (this.isTutorial(n)) return 'tut';
      if (!this.ensure().rules.on) return null;
      return this.superAllowed(n) ? 'super' : this.hardAllowed(n) ? 'hard' : null;
    },
    // dải thanh của bậc (easy / normal / hard / super): [từ, đến]
    bandOf(key) {
      const ts = this.tiers();
      const i = ts.findIndex((t) => t.key === key);
      return i < 0 ? [0, 100] : [ts[i].from, i + 1 < ts.length ? ts[i + 1].from - 1 : 100];
    },
    tierGenOf(key) {
      return this.ensure().tierGen[key] || null;
    },
    // đặt hồ sơ của một bậc (đã kẹp / bỏ rỗng như lúc nạp); obj rỗng / null = xoá hồ sơ. KHÔNG tự save().
    setTierGen(key, obj) {
      if (!TIER_KEYS.includes(key)) return null;
      const tg = this.ensure().tierGen;
      const v = normTierGen({ [key]: obj })[key];
      if (v) tg[key] = v;
      else delete tg[key];
      return v || null;
    },
    /* Hồ sơ tạo màn của màn n theo bậc: { tier, mech: { ices, locks, … } (chỉ cơ chế CÓ trong màn, số cố định theo màn), shape: {…}, diff } — null với màn hướng dẫn.
     * mech dùng khoá của LevelEdit.setMech; salt đổi số được chọn trong khoảng [min, max]. */
    profileFor(n, salt) {
      if (this.isTutorial(n)) return null;
      const key = this.tierOf(n).key;
      const p = this.tierGenOf(key);
      const out = { tier: key, mech: {}, shape: {}, diff: p && p.diff ? p.diff.slice() : null };
      if (!p) return out;
      if (p.mech) {
        const have = this.mechsOf(n);
        Object.keys(TG_MECH_MAX).forEach((mk, i) => {
          const r = p.mech[mk];
          if (!r || !have.includes(mk)) return;
          out.mech[MECH_OVERRIDE[mk]] = r[0] + Math.min(r[1] - r[0], Math.floor(chance(n, 40 + i + (salt || 0) * 7) * (r[1] - r[0] + 1)));
        });
      }
      if (p.shape) Object.assign(out.shape, p.shape);
      return out;
    },
    /* Kế hoạch đưa thanh độ khó về đúng tag + hồ sơ bậc cho màn a…b (KHÔNG ghi): [{ n, tag, from, to }].
     * Màn Khó / Siêu khó (theo đuôi số) phải nằm trong dải bậc; màn có hồ sơ diff thì đưa vào khoảng đó. Giá trị mới = đường phễu (đã theo tag mới) kẹp vào khoảng. */
    tierPlan(a, b) {
      const D = this.ensure();
      const T = TEMPLATES.funnel;
      const count = D.levels.length;
      const out = [];
      for (let n = Math.max(1, a || 1); n <= Math.min(count, b || count); n++) {
        if (this.isTutorial(n)) continue;
        const tag = this.tagOf(n);
        const key = tag || this.tier(this.get(n)).key;
        const band = this.bandOf(key);
        const p = this.tierGenOf(key);
        let lo = band[0];
        let hi = band[1];
        if (p && p.diff) {
          lo = Math.max(lo, p.diff[0]);
          hi = Math.min(hi, p.diff[1]);
          if (lo > hi) { lo = band[0]; hi = band[1]; }
        }
        const raw = D.levels[n - 1];
        // màn KHÔNG còn là Khó / Siêu khó mà thanh vẫn ≥ dải Khó (tag cũ): luật chỉ hạ về Thường cao nhất → nhô lên thành gai ở đỉnh Thường
        const stale = !tag && raw >= D.hardFrom;
        const cur = tag || stale ? raw : this.get(n);
        if (!stale && cur >= lo && cur <= hi) continue;
        let to;
        if (stale) {
          // lấy trung bình các màn lân cận không bị gai (tối đa 4 màn mỗi bên); không có thì dùng đường phễu
          const near = [];
          for (const dir of [-1, 1]) {
            for (let k = 1; k <= 4; k++) {
              const m = n + dir * k;
              if (m < 1 || m > count) break;
              if (this.isTutorial(m) || this.tagOf(m) || D.levels[m - 1] >= D.hardFrom) continue;
              near.push(D.levels[m - 1]);
              break;
            }
          }
          to = clamp(near.length ? Math.round(near.reduce((s, v) => s + v, 0) / near.length) : Math.round(T.f(n, n - 1, count, T.defaults, D)), lo, hi);
        } else to = clamp(Math.round(T.f(n, n - 1, count, T.defaults, D)), lo, hi);
        if (to !== raw) out.push({ n, tag: key, from: raw, to });
      }
      return out;
    },
    applyTierPlan(plan) {
      const L = this.ensure().levels;
      for (const c of plan) if (c.n >= 1 && c.n <= L.length && !this.isTutorial(c.n)) L[c.n - 1] = clamp(Math.round(c.to), 0, 100);
      this.save();
      return plan.length;
    },
    mechLetters(list) {
      return list.map((k) => MECH_LETTER[k] || k[0]).join('') || '0';
    },
    ensure() {
      if (!this.data) this.load();
      return this.data;
    },
    // Bảng trong file js/difficulty-data.js (không đụng localStorage) — dùng cho test.
    fromFile() {
      return normalize(BR.DIFFICULTY_DATA);
    },
    count() {
      return this.ensure().levels.length;
    },
    // Màn hướng dẫn: N màn đầu + màn giới thiệu mỗi cơ chế.
    isTutorial(n) {
      const D = this.ensure();
      if (n <= D.tutorialCount) return true;
      for (const m of MECHANICS) if (D.unlock[m.key] === n) return true;
      return false;
    },
    // Cơ chế được giới thiệu ở màn n (null nếu không phải màn giới thiệu).
    introOf(n) {
      const D = this.ensure();
      for (const m of MECHANICS) if (D.unlock[m.key] === n) return m;
      return null;
    },
    // độ khó hiệu lực của màn n (v0.9.134: sau luật — capByRules); bảng gốc: raw(n)
    get(n) {
      const L = this.ensure().levels;
      const k = clamp(n, 1, L.length);
      return this.isTutorial(k) ? TUT_VALUE : this.capByRules(k, L[k - 1]);
    },
    // Thanh màn hướng dẫn bị khoá (luôn Siêu dễ): bỏ qua.
    set(n, v) {
      const L = this.ensure().levels;
      if (n >= 1 && n <= L.length && !this.isTutorial(n)) L[n - 1] = clamp(Math.round(v), 0, 100);
    },
    unlock() {
      return this.ensure().unlock;
    },
    save() {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch (e) { /* bỏ qua */ }
      this.custom = true;
      this.listeners.forEach((f) => f());
    },
    // Bỏ chỉnh sửa trên máy, quay về file js/difficulty-data.js.
    resetToFile() {
      try {
        localStorage.removeItem(KEY);
      } catch (e) { /* bỏ qua */ }
      this.custom = false;
      this.data = normalize(BR.DIFFICULTY_DATA);
      this.applyGen();
      this.listeners.forEach((f) => f());
    },
    onChange(f) {
      this.listeners.push(f);
    },

    // Bậc theo chiều cao thanh (màn thường). Màn hướng dẫn luôn là bậc 'tut' — dùng tierOf(n).
    tiers() {
      const D = this.ensure();
      return [
        { key: 'easy', name: 'Dễ', color: '#5be37d', from: 0 },
        { key: 'normal', name: 'Thường', color: '#4c8dff', from: D.normalFrom },
        { key: 'hard', name: 'Khó', color: '#ffa62b', from: D.hardFrom },
        { key: 'super', name: 'Siêu khó', color: '#ff4d6d', from: D.superFrom },
      ];
    },
    TUT: { key: 'tut', name: 'Siêu dễ', color: '#b8f5d0', from: 0 },
    tier(d) {
      let out = null;
      for (const t of this.tiers()) if (d >= t.from) out = t;
      return out;
    },
    tierOf(n) {
      return this.isTutorial(n) ? this.TUT : this.tier(this.get(n));
    },
    // Số cột xe của màn có độ khó d (v0.8.8, theo bậc — Bảng độ khó › Cài đặt)
    colsFor(d) {
      const D = this.ensure();
      return D.cols[this.tier(d).key] || 3;
    },
    allTiers() {
      return [this.TUT].concat(this.tiers());
    },

    /* Độ khó → thông số tạo màn. t = d/100. Đo bằng tools/calibrate.html trên tranh 32×32 (v0.4):
     * - Độ dài màn: số khối mong muốn 14 → 40 (tranh nhỏ ít khối hơn) → cỡ khối trung bình. Thực tế còn tuỳ
     *   tranh: mỗi vùng liền màu cần ít nhất một khối.
     * - Đòn bẩy mạnh nhất trên tranh lớn là GỘP khối (khối to hơn mọi vùng đang mở → phần dư phải vào ô chờ rồi
     *   kéo ra nhiều lần) và ĐÀO khối tương lai lên sớm (màu chưa mở → phải cất). Bảng nhiều vùng mở nên chỉ
     *   lộn xộn thôi thì người chơi mô phỏng vẫn luôn tìm được đường.
     * - 3 cột khó hơn 4 cột (ít lựa chọn ở đầu cột hơn): màn dễ 2 cột, còn lại 3 cột.
     * - Cơ chế: chỉ có từ màn giới thiệu (unlock) trở đi; xuất hiện thường hơn / nặng hơn khi độ khó cao.
     * - Màn hướng dẫn: không gộp/đào/lộn xộn, khối = trọn vùng, chỉ có đúng cơ chế đang giới thiệu (nhẹ).
     * - v0.8: khối trong khoảng CONFIG.gen.boxMin–boxMax (5–40; vùng > 40 ô chia nhiều khối, kể cả màn hướng dẫn trừ
     *   màn chơi nhanh 1–5) → tranh 32×32 cần ≥ 26 khối, màn thường dài hơn trước một chút.
     * - targetFail: tỉ lệ thua mong muốn của người chơi mô phỏng (một nửa "ẩu", một nửa "giỏi"). */
    params(n, d, pic) {
      const cells = pic ? pic.W * pic.H : 1024;
      const u = this.unlock();
      // Cỡ khối (v0.8): hạn chế khối < boxMin, khối không quá boxMax (CONFIG.gen; xem generator.generateSequence)
      const G = BR.CONFIG.gen || {};
      const boxMin = G.boxMin || 0;
      const boxMax = G.boxMax || Infinity;
      if (this.isTutorial(n)) {
        const intro = this.introOf(n);
        const k = intro ? intro.key : null;
        // màn chơi nhanh 1–5: một vùng = một khối, không chia (giữ đúng số khối CONFIG.quickBoxes). v0.9.12 (người chơi: "Chú ý
        // tối ưu 100 level đầu"): màn hướng dẫn dùng tranh bộ vẽ sẵn to (màn 11: dâu 32×32 = 1.024 ô → 53 xe ≤ 40 gem, ~4 phút cho
        // một màn dạy) → xe tới gấp đôi boxMax cho màn ngắn lại
        // v0.9.13 (người chơi: "không bỏ đi chi tiết nào"): tranh không còn gộp vùng / thu nhỏ → màn hướng dẫn "một vùng = một xe"
        // (CONFIG.tutorial.wholeRegions — xe không chia nhỏ, ít xe nhất với đủ chi tiết, mỗi xe vừa khít vùng của nó); tắt thì xe tới
        // 2 × boxMax với tranh bộ vẽ sẵn (trước: chỉ tranh > 600 ô)
        const whole = (BR.Pictures && BR.Pictures.quickCap(n)) || !!(BR.CONFIG.tutorial && BR.CONFIG.tutorial.wholeRegions);
        const big = !!(pic && pic.set && (cells > 600 || BR.CONFIG.pictureColorExact > 0));
        const top = whole ? cells : Math.min(cells, boxMax * (big ? 2 : 1));
        // v0.8.5 hướng dẫn từng bước (js/tutorial.js): màn 2 dạy ô chờ, màn 3 dạy thua — bố cục sắp lại trong
        // generator.tutorialLayout (màn 3 chia thành CONFIG.tutorial.loseCarts xe, người chơi yêu cầu "> 5 xe")
        // v0.9.180 đợt 6 bố cục màn hướng dẫn theo cấu hình (CONFIG.tutorial.layouts: màn 3 'spread', màn 4 'park' — trước gắn cứng màn 2 'park', màn 3 'lose')
        const TL = (BR.CONFIG.tutorial && BR.CONFIG.tutorial.layouts) || {};
        const tl = intro ? (k === 'mystery' ? 'mystery' : null) : TL[n] || null;
        return {
          tutorial: true,
          // (onboarding 2026-11-17: màn hướng dẫn ≤ rules.spamSafeUpTo cũng đo lại kỹ phương án 0% — generator.generateBase)
          spamSafe: !!(this.ensure().rules.on && n <= (this.ensure().rules.spamSafeUpTo || 0)),
          tutLayout: tl,
          // v0.9.181 đợt 15 (D518): màn dải màu ('bands', màn 2) — số xe dải trên phải cất trước xe dải đáy (CONFIG.tutorial.bandParks; generator.tutorialLayout)
          bandParks: tl === 'bands' ? ((BR.CONFIG.tutorial && BR.CONFIG.tutorial.bandParks) || {})[n] || 0 : 0,
          tutCarts: tl === 'lose' ? (BR.CONFIG.tutorial && BR.CONFIG.tutorial.loseCarts) || 6 : (!intro && !tl && BR.CONFIG.tutorial && BR.CONFIG.tutorial.carts && BR.CONFIG.tutorial.carts[n]) || 0,
          // v0.9.180 (người chơi: "2 level đầu có bao nhiêu màu trên tranh thì cho bấy nhiêu xe thôi"): mỗi màu một xe (generator.colorCartsLayout) — màn 1 → CONFIG.tutorial.colorCartsUpTo
          colorCarts: !intro && tl !== 'lose' && n <= ((BR.CONFIG.tutorial && BR.CONFIG.tutorial.colorCartsUpTo) || 0),
          // v0.8.7 (người chơi đề xuất): màn 3 xếp thành MỘT cột xe, xe cam (màu đã mở) ở vị trí thứ 5 → bắt buộc cất 4 xe
          // v0.9.180 đợt 8 (người chơi: "level 3 đổi lại thành 1 hàng đi, thứ tự là màu xanh-> màu hồng -> màu xanh"): số cột theo CONFIG.tutorial.cols[n]
          cols: tl === 'lose' ? 1 : (!intro && BR.CONFIG.tutorial && BR.CONFIG.tutorial.cols && BR.CONFIG.tutorial.cols[n]) || (k === 'shelf' ? 3 : 2), // (v0.9.76 màn giới thiệu kệ 2 tầng: kệ 2 cột + 1 cột thường)
          minBlock: Math.max(2, boxMin),
          maxBlock: top,
          maxMerged: top,
          boxMin,
          splitChance: 0,
          disorder: 0,
          mergeChance: 0,
          advanceChance: 0,
          advanceMax: 0,
          // cặp nối dây thả chung một chỗ: cho lời giải dùng tạm ô chờ (không thì dây bị bỏ); màn 2 / 3 (v0.8.5) dạy cất xe:
          // lời giải cất 2 / 4 xe
          // (v0.9.11, 4 ô chờ: màn 3 cất slotCount − 1 = 3 xe — generator.tutorialLayout)
          // (v0.9.13 thử màn 2 tối đa 1 ô: bố cục dạy cất xe để CẢ HAI đầu cột là xe chưa có ô mở nên lời giải cần 2 ô → giữ 2;
          //  luật "ô chờ đầy là thua" vẫn còn 2 ô trống)
          planParks: k === 'link' ? 2 : tl === 'park' ? 2 : tl === 'lose' ? Math.max(1, (BR.CONFIG.slotCount || 5) - 1) : 0,
          linkRatio: k === 'link' ? 0.5 : 0,
          mysteryRatio: k === 'mystery' ? 0.35 : 0,
          ices: k === 'ice' ? 1 : 0,
          iceSize: Math.max(4, Math.round(cells / 28)),
          iceShape: 'wide', // (v0.9.94 màn giới thiệu hộp băng: dải ngang — tấm băng mới 2 nắp bạc trông rõ nhất)
          iceFrac: 0.25,
          blasters: k === 'blaster' ? 1 : 0,
          ammo: 5, // (v0.9.92 người chơi: "cho số trên máy hút nhiều chút" — trước 3)
          shelves: k === 'shelf' ? 1 : 0, // v0.9.76
          // v0.9.181 đợt 17 (D528, người chơi: "hạn chế tách thành các xe tí hon"): màn hướng dẫn từ màn 4 (trừ bố cục bài học riêng 'park' / 'bands' / 'spread') gom chi tiết cô lập
          // một màu (≥ CONFIG.gen.bundleMinDetails chi tiết, vd. 4 hạt dưa màn 5) thành MỘT xe cuối hàng — xe cuối bay lấp hết, không cần ô chờ (generator.bundleDetails; genKey #bt)
          bundleMax: n >= 4 && (!tl || tl === 'mystery') ? G.bundleTut || 0 : 0,
          locks: k === 'lock' ? 1 : 0,
          lockSize: Math.max(4, Math.round(cells / 28)),
          lockFrac: 0.25,
          targetFail: 0,
        };
      }
      const t = clamp(d / 100, 0, 1);
      /* v0.8.1 cân lại độ khó (người chơi: "màn khó dễ đi thật"): phần dư < 5 tự nhảy + khối ≤ 40 làm mất phần lớn phần
       * dư gây tràn ô chờ (bot thua TB 14% → 3%). Màn Khó / Siêu khó (≥ hardFrom): 2 cột (ít lựa chọn ở đầu cột), khối
       * nhỏ hơn (nhiều khối → gộp / đào được nhiều), khối gộp tới boxMaxHard; mọi màn (trừ Dễ < 10): gộp / đào mạnh hơn,
       * lời giải được dùng nhiều ô chờ hơn. Đo 23 màn × 60 ván bot: TB 13% (v0.7.1: 14%), không màn nào bot "giỏi" thua quá
       * nửa (generator.generate chọn lại kỹ). */
      const hard = d >= this.ensure().hardFrom;
      const colsNow = this.colsFor(d);
      const colsOld = d < 15 || hard ? 2 : 3; // cách chia cột trước v0.8.8 (để màn không đổi số cột giữ nguyên bố cục đã có)
      // (v0.9.134: số xe mong muốn chỉnh được — CONFIG.gen.cartsFrom / cartsTo, mặc định 14 → 40 theo độ khó)
      const want = lerp(G.cartsFrom || 14, G.cartsTo || 40, t) * Math.sqrt(cells / 1024) * (hard ? (cells < 600 ? 1.8 : 1.15) : 1);
      const avg = clamp(cells / Math.max(4, want), 3, 120);
      /* v0.9.12 (người chơi chọn phương án C: "ý 1 C nhé"): màn sớm (≤ 30) dùng tranh bộ vẽ sẵn to (> 600 ô — màn 12–19, tranh
       * exports 32×32) mà không phải màn Khó: xe tới 1,5 × boxMax (60 gem) → 33–38 xe còn ~22–30, tranh giữ nguyên. Màn hướng
       * dẫn (màn 11) đã có xe tới 2 × boxMax ở trên; màn Khó giữ cách cũ (thử 60 gem ở màn 20: bot giỏi thua 47%). */
      // v0.9.62 (người chơi: "nhiều xe lẻ gem… sửa lại số, vị trí xe… để phù hợp hơn với độ khó level"): xe tới 1,5 × boxMax cho mọi màn
      // Dễ / Thường tranh > 600 ô tới màn CONFIG.gen.bigCartsUpTo (100; trước: chỉ màn ≤ 30 dùng tranh bộ vẽ sẵn — phương án C)
      const bigUpTo = G.bigCartsUpTo != null ? G.bigCartsUpTo : 30;
      const boxCap = !hard && n <= bigUpTo && pic && cells > 600 ? Math.round(boxMax * 1.5) : boxMax;
      const minBlock = Math.min(Math.round(boxCap * 0.6), Math.max(2, boxMin, Math.round(avg * 0.4)));
      const maxBlock = Math.min(boxCap, Math.max(minBlock + 2, Math.round(avg * 1.6)));
      const easy = d < 10;
      const scale = Math.sqrt(cells / 1024);
      // v0.9.12 (người chơi: "dùng nhiều những feature xe hidden, xích, ect lên để có độ hay và thử thách"): hộp băng / máy hút
      // xuất hiện thường hơn (trước 30–85% / 25–75% số màn)
      // v0.9.134 (luật thiết kế màn): cơ chế có trong màn theo vòng cơ chế (mechanicsFor) — trước: mỗi cơ chế theo tỉ lệ riêng, xích + xe "?" có ở mọi màn sau khi mở
      const R = this.ensure().rules;
      const mix = R.on ? this.mechanicsFor(n, colsNow) : null;
      const has = (k) => mix.includes(k);
      const hasIce = mix ? has('ice') : n > u.ice && chance(n, 1) < lerp(0.45, 0.9, t);
      const hasBlaster = mix ? has('blaster') : n > u.blaster && chance(n, 2) < lerp(0.4, 0.85, t);
      // v0.9.76 kệ 2 tầng (cần ≥ 3 cột — generator.makeShelf), khoá màu: từ sau màn giới thiệu, thường hơn khi khó hơn
      const hasShelf = mix ? has('shelf') : n > u.shelf && chance(n, 3) < lerp(0.35, 0.6, t);
      const hasLock = mix ? has('lock') : n > u.lock && chance(n, 4) < lerp(0.35, 0.7, t);
      const hasLink = mix ? has('link') : n >= u.link;
      const hasMystery = mix ? has('mystery') : n >= u.mystery;
      const extra = hardExtraAt(n, this.ensure()); // (v0.9.181 đợt 15: màn Khó thêm — không áp luật xếp đơn giản / kéo bừa)
      const simple = R.on && n <= R.simpleUpTo && !extra; // màn 1…20: xếp đơn giản
      const out = {
        cols: colsNow,
        colsChanged: colsNow !== colsOld, // generator.genKey: chỉ màn đổi số cột mới tạo lại
        minBlock,
        maxBlock,
        boxMin,
        maxMerged: Math.min(hard ? G.boxMaxHard || boxMax : boxCap, Math.round(maxBlock * lerp(1.5, 4, t))),
        /* v0.9.62 (người chơi: "có nhiều xe lẻ gem (khiến user phải thao tác sort nhiều)"): màn Dễ / Thường ít chia đôi vùng vừa một xe
         * (CONFIG.gen.splitEasy, trước 20–55% như màn Khó); mọi màn: cỡ xe tính theo cả phần mảng nối đường gem (wholePool), xe màu máy
         * hút mang thêm số đạn (blastExtra), chi tiết cô lập cùng màu gom một xe cuối hàng (bundleMax / bundleMaxHard màu —
         * generator.bundleDetails; màn Khó / Siêu khó: màu khác giữ bẫy D88 c); màn Dễ: mảng to chia thành ít xe nhất (evenChop). */
        splitChance: hard || !G.splitEasy ? lerp(0.2, 0.55, t) : lerp(G.splitEasy[0], G.splitEasy[1], t),
        wholePool: G.wholePool !== false,
        // (chỉ màn Dễ: màn Thường cần xe nhỏ hơn cỡ gộp để gộp / đào tạo độ căng — xe chia đều sát cỡ tối đa thì không gộp được)
        evenChop: d < this.ensure().normalFrom && G.evenChop !== false,
        blastExtra: G.blastExtra !== false,
        bundleMax: (hard ? G.bundleMaxHard : G.bundleMax) || 0,
        disorder: lerp(0.1, 0.85, t),
        mergeChance: easy ? 0 : lerp(0.05, 0.9, Math.pow(t, 0.9)),
        advanceChance: easy ? 0 : lerp(0.1, 1, t),
        advanceMax: Math.round(lerp(3, 20, t)),
        // v0.9.11: lời giải không dùng quá số ô chờ thường (CONFIG.slotCount = 4; ô khoá quảng cáo không tính)
        // v0.9.13 (người chơi: "Luật là full 4 ô thì thua"): đầy là thua → tối đa slotCount − 1 = 3 xe cùng lúc trong ô chờ
        planParks: easy ? 0 : clamp(Math.round(lerp(1, 5.4, t)), 1, (BR.CONFIG.slotCount || 5) - (BR.CONFIG.fullSlotsLose ? 1 : 0)),
        /* v0.9.12 (người chơi: "xếp level đa dạng lên nhé, mình thấy các level có xe xích đang bị đứng cạnh nhau (có thể xích với
         * xe ở dưới, xe cách vài ô) dùng nhiều những feature xe hidden, xích, ect lên"): xích / xe "?" dày hơn (trước 10–35% /
         * 10–45%); từ màn giới thiệu xích + 3: thêm xích DỌC (xe ngay sau trong cùng cột, vertRatio ~ phần xích dọc) —
         * generator.buildLayout / decorate. (Xích XA — hai cột cách nhau 1–2 cột — đã thử rồi bỏ theo người chơi, xem dưới.) */
        // v0.9.12 (người chơi: "không cho trường hợp xe của cột 1 nối với xe cột 3 hay 4 nhé (chỉ cho xe của cột a nối với xe cột
        // a+1 hoặc a-1 thôi)"): bỏ xích xa (linkFar) — xích chỉ giữa hai cột cạnh nhau (cùng hàng hoặc lệch hàng) và xích dọc
        linkRatio: hasLink ? lerp(0.22, 0.45, t) : 0,
        vertRatio: hasLink && n >= u.link + 3 ? 0.3 : 0,
        linkFar: false,
        mysteryRatio: hasMystery ? lerp(0.2, 0.5, t) : 0,
        /* v0.9.94 (người chơi: "mình thấy game gốc có những màn dùng tận 4 mechanic băng / 1 tranh nhưng game mình không có để tạo độ khó… Bạn đề xuất xem có nên sửa tăng độ khó trên tranh không"):
         * số hộp băng / tranh theo độ khó — Thường 1 (độ khó ≥ 40: 2), Khó 3, Siêu khó 4 (đặt không đủ chỗ thì ít hơn — generator.placeObstacles); mỗi hộp ~2,2–3,2% số ô tranh (game gốc 1–4%),
         * hình đa dạng + số đếm so le (generator). Trước: 1 hộp (độ khó ≥ 75: 2), ~2% tranh, cùng số, vỡ cùng lúc — 1000 màn chỉ 27 màn có 2 hộp. */
        ices: hasIce ? (d >= 80 ? 4 : hard ? 3 : d >= 40 ? 2 : 1) : 0,
        iceSize: Math.max(4, Math.round(cells * lerp(0.022, 0.032, t))),
        iceFrac: lerp(0.12, 0.4, t),
        blasters: hasBlaster ? (d >= 80 ? 2 : 1) : 0,
        // v0.9.92 (người chơi: "logic máy hút thì đổi -> số gem tổng ở các xe không = số gem trên tranh… cho số trên máy hút nhiều chút"): số lượt hút ~1,5 lần (trước max(3, lerp(4, 18) × cỡ));
        // xe màu máy hút chở thêm đúng số đó + các ô dưới máy (máy đi thì các ô đó mở ra chưa tô — Rules.settleBoard)
        ammo: Math.max(5, Math.round(lerp(6, 27, t) * scale)),
        shelves: hasShelf && colsNow >= 3 ? 1 : 0, // (kệ cần ≥ 3 cột: còn cột thường để chọn)
        locks: hasLock ? (hard ? 2 : 1) : 0, // (v0.9.94 màn Khó / Siêu khó: 2 thùng khoá màu, 2 màu khác nhau — game gốc màn 103: 3 hộp khoá màu)
        lockSize: Math.max(4, Math.round(lerp(6, 20, t) * scale * scale * 1.6)),
        lockFrac: lerp(0.2, 0.45, t),
        // Đo v0.4 (8 tranh × 5 mức): bot thua TB 3% (d10) · 11% (d30) · 14% (d50) · 31% (d70) · 42% (d90)
        targetFail: 0.55 * Math.pow(t, 1.3),
        // v0.9.134: cơ chế của màn (chữ cái, vào khoá màn → đổi luật thì màn tạo lại) + chữ ký chỉnh số trên xe
        mix: mix ? this.mechLetters(mix) : undefined,
        genTag: this.genTag() || undefined,
      };
      // v0.9.134 màn 1…20 (luật "xếp xe đơn giản để đảm bảo user chơi qua màn"): không gộp / đào xe, ít lộn xộn, lời giải cất ≤ 1 xe, chia đều, tỉ lệ thua bot thấp
      if (simple) {
        out.disorder = Math.min(out.disorder, 0.12);
        out.mergeChance = 0;
        out.advanceChance = 0;
        out.advanceMax = 0;
        out.planParks = Math.min(out.planParks, 1);
        out.evenChop = G.evenChop !== false;
        out.splitChance = Math.min(out.splitChance, 0.1);
        out.targetFail = Math.min(out.targetFail, 0.03);
      }
      // (onboarding 2026-11-17, người chơi: "kéo bừa vẫn thắng tới màn 14"): màn ≤ rules.spamSafeUpTo — mục tiêu thua 0, generator.generateBase chọn như màn hướng dẫn
      if (R.on && n <= (R.spamSafeUpTo || 0) && !extra) {
        out.targetFail = 0;
        out.spamSafe = true;
      }
      // v0.9.181 đợt 15 (D518): màn Khó đầu (≤ softHardUpTo: 10, 15) dịu hơn — bot thua tối đa softHardFail (generator.genKey #sf: đổi số → màn tạo lại)
      if (R.on && hard && n <= (R.softHardUpTo || 0) && R.softHardFail > 0 && out.targetFail > R.softHardFail) {
        out.targetFail = R.softHardFail;
        out.softHard = Math.round(R.softHardFail * 100);
      }
      // v0.9.180 đợt 8 bố cục riêng cho màn thường theo CONFIG.tutorial.layouts (màn 9 'lid': xe màu chưa mở lên đầu cột — generator.tutorialLayout)
      const TLn = (BR.CONFIG.tutorial && BR.CONFIG.tutorial.layouts) || {};
      if (TLn[n] === 'lid') {
        out.tutLayout = 'lid';
        out.lidFront = Math.max(1, (BR.CONFIG.tutorial.lidAt || 3));
        out.preParked = (BR.CONFIG.tutorial.preParked || {})[n] || 0; // v0.9.180 đợt 8: số xe đỗ sẵn trong ô chờ lúc vào màn (genKey #lidp3)
        out.linkRatio = 0;
        out.vertRatio = 0;
        out.mysteryRatio = 0;
      }
      return out;
    },

    // Áp mẫu đường cong cho màn a…b (gồm cả hai đầu); màn hướng dẫn giữ nguyên (khoá).
    applyTemplate(key, a, b, o) {
      const T = TEMPLATES[key];
      if (!T) return;
      const D = this.ensure();
      const len = b - a + 1;
      for (let n = a; n <= b; n++) this.set(n, T.f(n, n - a, len, o, D));
    },
    previewTemplate(key, a, b, o) {
      const T = TEMPLATES[key];
      const D = this.ensure();
      const len = b - a + 1;
      const out = [];
      for (let n = a; n <= b; n++) out.push(this.isTutorial(n) ? TUT_VALUE : clamp(Math.round(T.f(n, n - a, len, o, D)), 0, 100));
      return out;
    },

    // ---------- Xuất / nhập ----------
    toJS() {
      const D = this.ensure();
      const rows = [];
      for (let i = 0; i < D.levels.length; i += 25) rows.push('      ' + D.levels.slice(i, i + 25).join(', ') + ',');
      const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const R = D.rules;
      const js = (v) => JSON.stringify(v).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ');
      return (
        '/* Bảng độ khó ' + D.levels.length + ' màn — xuất từ Crystal Fill › Công cụ độ khó (tools/difficulty-tool.html) lúc ' + stamp + ' (UTC).\n' +
        ' * Chép đè file này vào crystal-fill-sort-puzzle/js/difficulty-data.js để làm mặc định, rồi tạo lại gói màn: tools/bake-levels.ps1 -Levels 1-100.\n' +
        ' * levels[i] = độ khó màn i+1 (0–100): Dễ < ' + D.normalFrom + ' ≤ Thường < ' + D.hardFrom + ' ≤ Khó < ' + D.superFrom + ' ≤ Siêu khó.\n' +
        ' * Màn hướng dẫn (Siêu dễ, khoá): ' + D.tutorialCount + ' màn đầu + màn giới thiệu cơ chế: Xe "?" ' + D.unlock.mystery +
        ', Xe nối xích ' + D.unlock.link + ', Hộp băng ' + D.unlock.ice + ', Máy hút ' + D.unlock.blaster + ', Kệ 2 tầng ' + D.unlock.shelf + ', Khoá màu ' + D.unlock.lock + '.\n' +
        ' * rules (luật thiết kế màn, game áp khi chơi — js/difficulty.js): màn 1–' + R.simpleUpTo + ' xếp đơn giản, không Khó; ' + (R.spamSafeUpTo ? 'màn 1–' + R.spamSafeUpTo + ' kéo bừa vẫn thắng; ' : '') + 'màu gần hơn ' + R.colorStrict + ' gộp tới màn ' + R.colorStrictUpTo +
        ', gần hơn ' + R.colorLimit + ' gộp tới màn ' + R.colorLimitUpTo + '; ' + R.practice + ' màn luyện tập sau màn giới thiệu cơ chế; Khó / Siêu khó: đuôi ' + R.hardEndsEarly.join(', ') +
        ' (màn ≤ ' + R.earlyUpTo + '), đuôi ' + R.hardEndsLate.join(', ') + ' (sau đó). scoring: điểm độ khó (chỉ công cụ). gen: chỉnh số trên xe (ghi đè CONFIG.gen). */\n' +
        '(function () {\n  const BR = (window.BR = window.BR || {});\n  BR.DIFFICULTY_DATA = {\n' +
        '    version: ' + DATA_VERSION + ',\n    tutorialCount: ' + D.tutorialCount + ',\n' +
        '    normalFrom: ' + D.normalFrom + ',\n    hardFrom: ' + D.hardFrom + ',\n    superFrom: ' + D.superFrom + ',\n' +
        '    unlock: { mystery: ' + D.unlock.mystery + ', link: ' + D.unlock.link + ', ice: ' + D.unlock.ice + ', blaster: ' + D.unlock.blaster + ', shelf: ' + D.unlock.shelf + ', lock: ' + D.unlock.lock + ' },\n' +
        '    cols: { easy: ' + D.cols.easy + ', normal: ' + D.cols.normal + ', hard: ' + D.cols.hard + ', super: ' + D.cols.super + ' },\n' +
        '    rules: ' + js(R) + ',\n' +
        '    scoring: ' + js(D.scoring) + ',\n' +
        '    gen: ' + js(D.gen) + ',\n' +
        '    tierGen: ' + js(D.tierGen) + ',\n' +
        '    levels: [\n' + rows.join('\n') + '\n    ],\n  };\n})();\n'
      );
    },
    toCSV() {
      const D = this.ensure();
      const lines = ['level,difficulty,tier,picture,mechanics'];
      for (let n = 1; n <= D.levels.length; n++) {
        const pic = BR.Pictures && BR.Pictures.get(n);
        const intro = this.introOf(n);
        const mech = this.isTutorial(n) ? (intro ? intro.key : '') : D.rules.on ? this.mechanicsFor(n, this.colsFor(this.get(n))).join(' ') : MECHANICS.filter((m) => n >= D.unlock[m.key]).map((m) => m.key).join(' ');
        lines.push([n, this.isTutorial(n) ? TUT_VALUE : D.levels[n - 1], this.tierOf(n).name, pic ? pic.file + (pic.flag ? ' (' + pic.flag + ')' : '') : '', mech].join(','));
      }
      return '﻿' + lines.join('\r\n');
    },
    // Nhận file JS đã xuất, JSON, hoặc CSV (cột 1 = số màn, cột 2 = độ khó). Trả về số màn đọc được.
    fromText(text) {
      const D = this.ensure();
      const src = String(text || '').replace(/^﻿/, '').replace(/\/\*[\s\S]*?\*\//g, '');
      const tag = src.indexOf('DIFFICULTY_DATA');
      const brace = src.indexOf('{', tag >= 0 ? tag : 0);
      if (/DIFFICULTY_DATA|"levels"|levels\s*:/.test(src) && brace >= 0) {
        // khối { … } khớp ngoặc ngay sau "DIFFICULTY_DATA =" (file JS) hoặc khối đầu tiên (JSON)
        let depth = 0;
        let end = src.length - 1;
        for (let i = brace; i < src.length; i++) {
          if (src[i] === '{') depth++;
          else if (src[i] === '}' && --depth === 0) {
            end = i;
            break;
          }
        }
        const body = src.slice(brace, end + 1);
        let obj = null;
        try {
          obj = JSON.parse(body);
        } catch (e) {
          // file JS: khoá không có ngoặc kép, dấu phẩy thừa
          const json = body.replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":').replace(/,\s*([\]}])/g, '$1');
          obj = JSON.parse(json);
        }
        const inner = obj.levels ? obj : obj.DIFFICULTY_DATA || obj;
        this.data = normalize(inner);
        return inner.levels ? inner.levels.length : 0;
      }
      let got = 0;
      for (const line of src.split(/\r?\n/)) {
        const m = line.split(/[,;\t]/);
        const n = parseInt(m[0], 10);
        const v = parseFloat(m[1]);
        if (n >= 1 && n <= D.levels.length && Number.isFinite(v)) {
          if (!this.isTutorial(n)) this.set(n, v);
          got++;
        }
      }
      return got;
    },
  };

  BR.Difficulty = Difficulty;
})();
