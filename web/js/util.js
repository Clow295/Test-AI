/* Tiện ích chung: RNG có seed, easing, tween bằng Promise. */
(function () {
  const BR = (window.BR = window.BR || {});

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const randInt = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
  const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function shuffleInPlace(rng, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  const ease = {
    linear: (t) => t,
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    outBack: (t) => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
    inBack: (t) => 2.70158 * t * t * t - 1.70158 * t * t,
  };

  // Tween dùng chung một đồng hồ để có thể tua nhanh khi tự kiểm tra.
  const Tween = {
    list: [],
    timeScale: 1,
    run(duration, onUpdate, easing) {
      const fn = easing || ease.linear;
      return new Promise((resolve) => {
        this.list.push({ t: 0, d: Math.max(1e-4, duration), onUpdate, fn, resolve });
      });
    },
    wait(seconds) {
      return this.run(seconds, () => {});
    },
    tick(dtReal) {
      const dt = dtReal * this.timeScale;
      const list = this.list;
      for (let i = list.length - 1; i >= 0; i--) {
        const tw = list[i];
        tw.t += dt;
        const k = Math.min(1, tw.t / tw.d);
        if (tw.onUpdate) tw.onUpdate(tw.fn(k), k);
        if (k >= 1) {
          list.splice(i, 1);
          tw.resolve();
        }
      }
    },
    clear() {
      for (const tw of this.list) tw.resolve();
      this.list.length = 0;
    },
  };

  BR.util = { mulberry32, hashString, randInt, pick, clamp, lerp, shuffleInPlace, ease };
  BR.Tween = Tween;
})();
