/* v0.9.180 đợt 12 (W11-A, D507) — KHOÁ TRANG: trang game không bao giờ cuộn / trôi trên điện thoại, ở mọi màn (Home, màn chơi, shop, sổ, mọi bảng, màn thắng, bảng thua + băng chuyền gói,
 * Settings, hướng dẫn, loading).
 * Người chơi (iPhone, Safari, bản online 0.9.179 — ảnh bảng No Ads Pack: cả trang bị đẩy lên ~118 điểm, đầu bảng chui dưới thanh trạng thái, dưới thanh điều hướng lộ dải tối = màu bóng
 * #home dưới lớp tối của bảng): "chơi trên điện thoại bị lỗi này (bản online nhé) tìm hiểu vì sao".
 * Nguyên nhân: tài liệu (document) dài + rộng hơn màn hình (Home 402 × 725: 878 × 435 — dải xanh sau thanh booster kéo xuống 40cw dưới đáy, dải HARD rộng 116 %…). #app position: absolute
 * không có khung cha định vị nên overflow: hidden của body không cắt; overflow: hidden của html không chặn được ngón tay kéo trang trên Safari iOS (Safari còn khôi phục chỗ cuộn cũ khi
 * tải lại) → trang trôi lên tới mức cuộn tối đa (878 + dải Safari trên ~55 + dải thanh công cụ dưới ~57 − màn hình 874 ≈ 118 điểm) và kẹt ở đó.
 * Sửa 2 lớp:
 *  1) css/style.css › #app { contain: layout } — phần tràn ra ngoài #app vẫn vẽ (tai thỏ, thanh home, sau thanh công cụ Safari) nhưng không làm tài liệu dài / rộng ra: hết chỗ để cuộn.
 *  2) file này — chốt chặn khi trình duyệt vẫn dời trang (Safari cũ chưa có contain, bàn phím, khôi phục chỗ cuộn, lệnh cuộn / focus trong code — như lỗi v0.9.20 ở js/ui.js › showLevels):
 *     - history.scrollRestoration = 'manual': tải lại trang không khôi phục chỗ cuộn cũ;
 *     - trang (cửa sổ / html / body / #app) bị cuộn → kéo về 0 ngay: sự kiện scroll, load, pageshow, resize, xoay máy, visualViewport (resize / scroll), nhả tay, rời ô gõ chữ.
 *       Để yên khi người chơi đang phóng to bằng 2 ngón (visualViewport.scale > 1 — main.js cũng bỏ qua lúc này) và khi đang gõ chữ (ô mật khẩu Dev Settings: không giành chỗ với bàn phím);
 *     - touchmove (passive: false, cấp document): chặn (preventDefault) trừ khi ngón tay nằm trong một phần tử cuộn được THẬT theo đúng hướng đang kéo — overflow auto / scroll và còn chỗ cuộn
 *       về phía đó (danh sách shop .cs-scroll, danh sách ngôn ngữ, Chọn màn, bảng .card, Bảng độ khó, công cụ Sửa màn…); tới mép danh sách thì chặn (không kéo lan ra cả trang).
 *       Hướng kéo tính từ chỗ chạm; chưa dời quá SLOP = 8 px (rung tay) mà đang ở trong khung cuộn được thì cho qua — không chặn nhầm cả lần cuộn dọc vì lần dời đầu lệch ngang 1 px.
 *       Kéo trong game dùng pointer events (canvas touch-action: none, băng chuyền gói, lia hàng xe, thanh âm lượng) — chặn touchmove không ảnh hưởng. Cử chỉ 2 ngón: để yên.
 * BR.ScrollLock: reset() (kéo trang về 0; true = vừa phải kéo), canScroll(phần tử, dx, dy) (có phần tử cuộn được theo hướng kéo), resets (số lần đã kéo về — autotest ?autotest=viewport). */
(function () {
  const BR = (window.BR = window.BR || {});
  const vv = window.visualViewport;
  try {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  } catch (e) {
    /* (trình duyệt cũ) */
  }
  // người chơi đang phóng to bằng 2 ngón: để trang yên cho họ kéo xem / thu nhỏ lại
  const zoomed = () => !!vv && vv.scale > 1.01;
  // đang gõ chữ (ô mật khẩu Dev Settings): bàn phím iOS tự dời trang cho thấy ô — không giành
  const editing = () => {
    const a = document.activeElement;
    return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  };
  const SCROLLS = /^(auto|scroll|overlay)$/;
  const SLOP = 8; // px ngón tay dời từ lúc chạm mà chưa tính là có hướng (rung tay; trình duyệt cũng chưa cuộn trước ngưỡng của nó)
  // các khung "trang": cuộn ở đây là trôi cả màn game
  const page = (t) => t === document || t === window || t === document.documentElement || t === document.body || (!!t && t.id === 'app');

  const Lock = {
    resets: 0,
    reset() {
      if (zoomed() || editing()) return false;
      let moved = false;
      if (window.scrollX || window.scrollY) {
        window.scrollTo(0, 0);
        moved = true;
      }
      for (const el of [document.scrollingElement, document.documentElement, document.body, document.getElementById('app')]) {
        if (el && (el.scrollTop || el.scrollLeft)) {
          el.scrollTop = 0;
          el.scrollLeft = 0;
          moved = true;
        }
      }
      if (moved) this.resets++;
      return moved;
    },
    // node hoặc một khung cha của nó (tới trước body) cuộn được theo hướng kéo: dx, dy = ngón tay dời từ lúc chạm (px, dương = sang phải / xuống → nội dung lùi về đầu).
    // Chưa dời quá SLOP (chưa rõ hướng): có khung cuộn được — chiều nào cũng được — là cho qua (không chặn nhầm cả lần cuộn vì rung tay 1 px theo chiều ngang)
    canScroll(node, dx, dy) {
      const any = Math.max(Math.abs(dx), Math.abs(dy)) < SLOP;
      const axes = any ? [true, false] : [Math.abs(dy) >= Math.abs(dx)]; // true = dọc
      for (let el = node && node.nodeType === 1 ? node : node && node.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const cs = getComputedStyle(el);
        for (const ver of axes) {
          if (!SCROLLS.test(ver ? cs.overflowY : cs.overflowX)) continue;
          const max = ver ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
          if (max < 1) continue;
          if (any) return true;
          const pos = ver ? el.scrollTop : el.scrollLeft;
          const d = ver ? dy : dx;
          if (d > 0 ? pos > 0.5 : d < 0 ? pos < max - 0.5 : true) return true;
        }
      }
      return false;
    },
  };
  BR.ScrollLock = Lock;

  const reset = () => Lock.reset();
  const later = () => {
    reset();
    setTimeout(reset, 120);
    setTimeout(reset, 500);
  };
  // (capture: bắt cả sự kiện scroll của body / #app — không nổi lên; cuộn của danh sách bên trong thì bỏ qua)
  document.addEventListener('scroll', (e) => {
    if (page(e.target)) reset();
  }, { capture: true, passive: true });
  window.addEventListener('load', later);
  window.addEventListener('pageshow', later);
  window.addEventListener('resize', reset);
  window.addEventListener('orientationchange', later);
  if (vv) {
    vv.addEventListener('resize', reset);
    vv.addEventListener('scroll', reset);
  }
  // rời ô gõ chữ: bàn phím đóng dần (Safari dời trang theo) — kéo về sau khi đóng xong
  document.addEventListener('focusout', () => setTimeout(later, 60), true);

  // touchmove: chặn kéo trang, trừ phần tử cuộn được thật theo hướng kéo
  let p0 = null; // chỗ chạm của ngón đầu tiên — hướng kéo tính từ đây
  const touch0 = (e) => (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || null;
  document.addEventListener('touchstart', (e) => {
    const t = touch0(e);
    p0 = t ? { x: t.clientX, y: t.clientY } : null;
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!e.cancelable || (e.touches && e.touches.length > 1) || zoomed() || editing()) return;
    const t = touch0(e);
    const dx = t && p0 ? t.clientX - p0.x : 0;
    const dy = t && p0 ? t.clientY - p0.y : 0;
    if (!Lock.canScroll(e.target, dx, dy)) e.preventDefault();
  }, { capture: true, passive: false });
  // nhả tay: trang lỡ bị dời trong lúc chạm (trình duyệt không báo scroll) thì kéo về
  document.addEventListener('touchend', reset, { capture: true, passive: true });

  reset();
})();
