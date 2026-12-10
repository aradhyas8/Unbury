/* Shared by dashboard.html and dashboard-tools.html. Load in <head>, no defer: the theme applies before first paint.
 * window.unbury: setTheme(t), toast(msg, {undo, error}), onKey({ key: fn(e) -> true if it acted }), keepFocus(el, fallback), showOnly(el, all)
 * Keys run only on <body data-keys="app">; other pages get u / Ctrl+Z undo alone.
 * Order: ignore typing, modifiers, open dialogs; pending g-chord; page handlers; g; / ? 1-5 u. preventDefault only when something acted.
 * Dialogs are native: <dialog closedby="any"><form method="dialog">; read dialog.returnValue on 'close'. */
(() => {
  const root = document.documentElement, KEY = 'unbury-theme';
  const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const mark = t => document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', b.dataset.themeSet === t));
  function setTheme(t) {
    if (t === 'light' || t === 'dark') root.dataset.theme = t; else { t = 'system'; delete root.dataset.theme; }
    try { t === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, t); } catch {}
    mark(t);
  }
  if (saved() === 'light' || saved() === 'dark') root.dataset.theme = saved();

  // ---- focus: call BEFORE hiding `el`. If it holds focus, move to the next visible sibling's target, else `fallback`.
  const FOCUSABLE = 'button:not(:disabled), a[href], input, select, textarea, [tabindex]';
  function keepFocus(el, fallback) {
    if (!el.contains(document.activeElement)) return;
    for (const dir of ['nextElementSibling', 'previousElementSibling'])
      for (let s = el[dir]; s; s = s[dir]) {
        const t = s.checkVisibility() && (s.matches(FOCUSABLE) ? s : s.querySelector(FOCUSABLE));
        if (t) return t.focus();
      }
    const f = typeof fallback === 'string' ? document.querySelector(fallback) : fallback;
    if (!f.matches(FOCUSABLE)) f.tabIndex = -1;
    f.focus();
  }
  // Show `on`, hide every other element of `all`. Focus inside a hidden one moves to `on`.
  function showOnly(on, all) {
    on.hidden = false;
    for (const p of all) if (p !== on && !p.hidden) { keepFocus(p, on); p.hidden = true; }
  }

  // ---- toast: one persistent live region, built once
  let box, msgEl, undoBtn, undoFn, timer, fade, raf;
  const arm = ms => { clearTimeout(timer); timer = setTimeout(hide, ms); };
  const hide = () => {
    clearTimeout(timer); undoFn = null; if (box.hidden || box.classList.contains('out')) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { box.hidden = true; return; }
    box.classList.add('out'); fade = setTimeout(() => { box.hidden = true; box.classList.remove('out'); }, 120); // = --dur-fast
  };
  const free = () => requestAnimationFrame(() => box.matches(':hover, :focus-within') || arm(2000));
  function build() {
    const region = document.createElement('div'); region.className = 'toast-region'; region.setAttribute('role', 'status');
    region.innerHTML = '<div class="toast" hidden><span></span><button class="link-btn" type="button" hidden>Undo <span class="kbd" aria-hidden="true">u</span></button></div>';
    box = region.firstElementChild; [msgEl, undoBtn] = box.children;
    undoBtn.onclick = undo; undoBtn.setAttribute('aria-keyshortcuts', 'u');
    box.addEventListener('pointerenter', () => clearTimeout(timer)); box.addEventListener('focusin', () => clearTimeout(timer));
    box.addEventListener('pointerleave', free); box.addEventListener('focusout', free);
    document.body.append(region);
  }
  function toast(msg, o = {}) {
    if (!box) build();
    undoFn = typeof o.undo === 'function' ? o.undo : null; undoBtn.hidden = !undoFn; clearTimeout(fade); box.classList.remove('out'); box.hidden = false;
    msgEl.textContent = ''; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => msgEl.textContent = msg); // clear then set, so identical text is announced again
    arm(undoFn ? 8000 : 4000); // time to Tab or press u to reach Undo (WCAG 2.2.1)
  }
  function undo() { const f = undoFn; if (!f) return false; keepFocus(box, 'main'); hide(); f(); return true; }

  // ---- keys
  const page = {}, TAB = ['dashboard.html#library', 'dashboard-tools.html#links', 'dashboard-tools.html#triage', 'dashboard-tools.html#rediscover', 'dashboard-tools.html#settings'];
  const GO = { l: TAB[0], t: TAB[2], r: TAB[3], s: TAB[4] };
  const go = u => /dashboard\.html$/.test(location.pathname) && u.startsWith('dashboard.html') ? location.hash = u.split('#')[1] : location.href = u;
  const typing = t => t.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
  let chord = 0;
  addEventListener('keydown', e => {
    const k = e.key;
    const nav = /^(Arrow(Up|Down)|[jk]|Home|End)$/.test(k); // held navigation keys repeat; actions fire once
    if ((e.repeat && !nav) || e.defaultPrevented) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k.toLowerCase() === 'z') { if (!typing(e.target) && !document.querySelector('dialog[open]') && undo()) e.preventDefault(); return; }
    if (e.ctrlKey || e.altKey || e.metaKey || typing(e.target) || document.querySelector('dialog[open]')) return;
    if (document.body.dataset.keys !== 'app') { if (k === 'u') undo(); return; }
    if (chord && e.timeStamp - chord < 1200) { chord = 0; if (GO[k]) go(GO[k]); return; }
    chord = 0;
    if (page[k]?.(e)) return e.preventDefault();
    if (k === 'g') chord = e.timeStamp;
    else if (k === '/') { const s = [...document.querySelectorAll('input[type=search]')].find(i => i.offsetParent); if (s) { e.preventDefault(); s.focus(); } }
    else if (k === '?') { const h = document.getElementById('help'); if (h) { h.showModal(); e.preventDefault(); } }
    else if (/^[1-5]$/.test(k)) go(TAB[k - 1]);
    else if (k === 'u') undo();
  });
  // Esc clears a search natively; Esc on an already empty one leaves it.
  addEventListener('keydown', e => { if (e.key === 'Escape' && e.target.type === 'search' && !e.target.value) e.target.blur(); });

  addEventListener('DOMContentLoaded', () => {
    mark(saved() === 'light' || saved() === 'dark' ? saved() : 'system');
    document.addEventListener('click', e => { const b = e.target.closest('[data-theme-set]'); if (b) setTheme(b.dataset.themeSet); });
    build();
  });
  window.unbury = { setTheme, toast, keepFocus, showOnly, onKey: m => Object.assign(page, m) };
})();
