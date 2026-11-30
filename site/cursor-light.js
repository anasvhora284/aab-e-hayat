// Desktop-only warm cursor light. Skipped on touch / coarse pointer / reduced motion.
(function () {
  try {
    var mq = matchMedia('(hover: none), (pointer: coarse), (prefers-reduced-motion: reduce)');
    var el, raf = 0, p = { x: -999, y: -999, rx: -999, ry: -999, init: false };
    var root = document.documentElement.style, body = document.body;

    function frame() {
      raf = 0;
      var dx = p.x - p.rx, dy = p.y - p.ry;
      p.rx += dx * 0.22; p.ry += dy * 0.22;
      root.setProperty('--mx', p.rx.toFixed(1) + 'px');
      root.setProperty('--my', p.ry.toFixed(1) + 'px');
      el.style.transform = 'translate3d(' + p.rx + 'px,' + p.ry + 'px,0) translate(-50%,-50%)';
      if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) start();
    }
    function start() { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); }
    function onMove(e) {
      if (!p.init) { p.rx = p.x = e.clientX; p.ry = p.y = e.clientY; p.init = true; }
      p.x = e.clientX; p.y = e.clientY;
      var t = e.target.closest ? e.target : e.target.parentElement;
      el.className = 'cc-light' +
        (t && t.closest('input, textarea') ? ' is-field' :
         t && t.closest('a, button, [role=button]') ? ' is-hover' :
         t && t.closest('.page-card') ? ' is-read' : '');
      start();
    }
    function onVis() { document.hidden ? (raf && cancelAnimationFrame(raf), raf = 0) : start(); }
    function hide() { el.classList.add('is-hidden'); }

    function on() {
      if (el) return;
      el = document.createElement('div');
      el.className = 'cc-light is-hidden';
      el.setAttribute('aria-hidden', 'true');
      body.appendChild(el);
      body.classList.add('has-cursor-light');
      addEventListener('mousemove', onMove, { passive: true });
      document.documentElement.addEventListener('mouseleave', hide);
      document.addEventListener('visibilitychange', onVis);
    }
    function off() {
      if (!el) return;
      removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', hide);
      document.removeEventListener('visibilitychange', onVis);
      cancelAnimationFrame(raf); raf = 0; p.init = false;
      el.remove(); el = null;
      body.classList.remove('has-cursor-light');
      root.removeProperty('--mx'); root.removeProperty('--my');
    }
    // User switch (theme menu). Shown only where the effect can run; choice kept in localStorage.
    var KEY = 'aab-cursor-light';
    var row = document.getElementById('cursorLightRow'), toggle = document.getElementById('cursorLightToggle');
    function pref() { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } }
    function sync() {
      try {
        if (row) row.hidden = mq.matches;
        if (toggle) toggle.setAttribute('aria-checked', String(pref()));
        mq.matches || !pref() ? off() : on();
      } catch (e) { off(); }
    }
    if (toggle) toggle.addEventListener('click', function () {
      try { localStorage.setItem(KEY, pref() ? 'off' : 'on'); } catch (e) {}
      sync();
    });
    sync();
    mq.addEventListener ? mq.addEventListener('change', sync) : mq.addListener(sync);
  } catch (e) { /* effect is optional */ }
})();
