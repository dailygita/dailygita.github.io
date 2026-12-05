// Behaviour for the reading pages. No dependencies; everything degrades to plain links and text.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const body = document.body;

  // ---- toast + clipboard ----
  const toastEl = $('[data-toast]');
  let toastTimer;
  const toast = (msg) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 2200);
  };
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    }
  };
  const pageUrl = () => location.href.split('#')[0];

  $$('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    if (await copy(`${b.dataset.copy}\n${pageUrl()}`)) toast(body.dataset.copied);
  }));
  $$('[data-share]').forEach((b) => b.addEventListener('click', async () => {
    const data = { title: b.dataset.title, text: b.dataset.text, url: b.dataset.url };
    if (navigator.share) {
      try { await navigator.share(data); } catch {}
      return;
    }
    if (await copy(data.url)) toast(body.dataset.linkCopied);
  }));
  $$('[data-copy-link]').forEach((b) => b.addEventListener('click', async () => {
    const url = pageUrl() + b.dataset.copyLink;
    history.replaceState(null, '', b.dataset.copyLink);
    if (await copy(url)) toast(body.dataset.linkCopied);
  }));

  // ---- language tabs (verse page) ----
  $$('[data-tabs]').forEach((wrap) => {
    const tabs = $$('[role="tab"]', wrap);
    const select = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
        $(`#${t.getAttribute('aria-controls')}`).hidden = !on;
      });
      if (focus) tab.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (d) { e.preventDefault(); select(tabs[(i + d + tabs.length) % tabs.length], true); }
        if (e.key === 'Home') { e.preventDefault(); select(tabs[0], true); }
        if (e.key === 'End') { e.preventDefault(); select(tabs[tabs.length - 1], true); }
      });
    });
  });

  // ---- chapter page ----
  const list = $('[data-cv-list]');
  if (list) {
    const verses = $$('.cv', list);

    // Sanskrit on/off, remembered.
    const saToggle = $('[data-sa-toggle]');
    const KEY = 'dg-hide-sa';
    const applySa = (show) => body.classList.toggle('no-sa', !show);
    try { if (localStorage.getItem(KEY) === '1') { saToggle.checked = false; applySa(false); } } catch {}
    saToggle?.addEventListener('change', () => {
      applySa(saToggle.checked);
      try { localStorage.setItem(KEY, saToggle.checked ? '0' : '1'); } catch {}
    });

    // Find in chapter: words in any script, the transliteration without accents, or a verse number.
    const find = $('[data-find]');
    const none = $('[data-no-match]');
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
    find?.addEventListener('input', () => {
      const q = norm(find.value);
      const num = /^\d+$/.test(q);
      let shown = 0;
      verses.forEach((li) => {
        const hit = !q || (num ? li.id === q : q.split(/\s+/).every((w) => li.dataset.q.includes(w)));
        li.hidden = !hit;
        if (hit) shown++;
      });
      $$('.sp-change, .cv-promo', list).forEach((s) => { s.hidden = !!q; });
      none.hidden = shown > 0;
    });
    find?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const first = verses.find((v) => !v.hidden);
      if (!first) return;
      first.scrollIntoView({ behavior: 'smooth', block: 'start' });
      first.classList.remove('is-flash');
      void first.offsetWidth;
      first.classList.add('is-flash');
    });

    // Sticky bar: appears after the hero, shows which verse you're on and how far through.
    const bar = $('[data-ch-bar]');
    const hero = $('[data-ch-hero]');
    const pos = $('[data-pos]');
    const prog = $('[data-progress]');
    let ticking = false;
    const update = () => {
      ticking = false;
      const heroBottom = hero.getBoundingClientRect().bottom;
      bar.classList.toggle('is-on', heroBottom < 0);
      const r = list.getBoundingClientRect();
      const pct = Math.min(1, Math.max(0, (innerHeight * 0.35 - r.top) / r.height));
      prog.style.width = `${pct * 100}%`;
      let cur = null;
      for (const v of verses) {
        if (v.hidden) continue;
        if (v.getBoundingClientRect().top < innerHeight * 0.35) cur = v;
        else break;
      }
      pos.textContent = cur ? pos.dataset.tpl.replace('{v}', cur.id) : '';
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener('resize', update);
    update();
  }

  // ---- phone bar: a small, dismissible nudge after some reading; hidden near the app section ----
  const appBar = $('[data-app-bar]');
  const appSec = $('#app');
  if (appBar) {
    const KEY = 'dg-bar-closed';
    let closed = false;
    try { closed = Date.now() - Number(localStorage.getItem(KEY) || 0) < 7 * 864e5; } catch {}
    if (!closed) {
      appBar.hidden = false;
      let secInView = false;
      const sync = () => {
        const far = scrollY > Math.min(900, document.documentElement.scrollHeight * 0.2);
        appBar.classList.toggle('is-on', far && !secInView && !closed);
      };
      if (appSec && 'IntersectionObserver' in window) {
        new IntersectionObserver(([e]) => { secInView = e.isIntersecting; sync(); }, { rootMargin: '0px 0px 100px 0px' }).observe(appSec);
      }
      addEventListener('scroll', sync, { passive: true });
      $('[data-app-bar-x]', appBar).addEventListener('click', () => {
        closed = true;
        appBar.classList.remove('is-on');
        try { localStorage.setItem(KEY, String(Date.now())); } catch {}
      });
    }
  }

  // ---- one-minute pause (topic pages) ----
  const dlg = $('[data-pause]');
  if (dlg && typeof dlg.showModal === 'function') {
    const word = $('[data-breath-word]', dlg);
    const sub = $('[data-breath-sub]', dlg);
    const lines = $$('[data-line]', dlg);
    const time = $('[data-pause-time]', dlg);
    const barEl = $('[data-pause-bar]', dlg);
    const again = $('[data-pause-again]', dlg);
    const appNote = $('[data-pause-app]', dlg);
    const hint = $('[data-pause-hint]', dlg);
    const TOTAL = 60;
    let start = 0, raf = 0, lastSec = -1;

    const tick = () => {
      const el = (performance.now() - start) / 1000;
      if (el >= TOTAL) return finish();
      const sec = Math.floor(el);
      barEl.style.width = `${(el / TOTAL) * 100}%`;
      if (sec !== lastSec) {
        lastSec = sec;
        const left = TOTAL - sec;
        time.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        const breath = Math.floor(sec / 4);
        word.textContent = breath % 2 === 0 ? dlg.dataset.in : dlg.dataset.out;
        sub.textContent = String(4 - (sec % 4));
        const shown = Math.min(lines.length, Math.floor(breath / 2) + 1);
        lines.forEach((l, i) => l.classList.toggle('is-lit', i < shown));
      }
      raf = requestAnimationFrame(tick);
    };
    const begin = () => {
      cancelAnimationFrame(raf);
      lastSec = -1;
      again.hidden = true;
      appNote.hidden = true;
      hint.hidden = false;
      dlg.classList.remove('is-running');
      void dlg.offsetWidth;
      dlg.classList.add('is-running');
      lines.forEach((l) => l.classList.remove('is-lit'));
      start = performance.now();
      tick();
    };
    const finish = () => {
      cancelAnimationFrame(raf);
      dlg.classList.remove('is-running');
      lines.forEach((l) => l.classList.add('is-lit'));
      word.textContent = dlg.dataset.done;
      sub.textContent = '';
      time.textContent = '0:00';
      barEl.style.width = '100%';
      again.hidden = false;
      appNote.hidden = false;
      hint.hidden = true;
    };
    const stop = () => { cancelAnimationFrame(raf); dlg.classList.remove('is-running'); };

    $('[data-pause-open]')?.addEventListener('click', () => { dlg.showModal(); begin(); });
    $('[data-pause-close]', dlg).addEventListener('click', () => dlg.close());
    again.addEventListener('click', begin);
    dlg.addEventListener('close', stop);
  } else {
    $('[data-pause-open]')?.remove();
  }
})();
