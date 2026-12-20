// Small, dependency-free behaviour for the website.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cfg = JSON.parse($('#site-config').textContent);
  const daily = JSON.parse($('#daily-data').textContent);
  const moods = JSON.parse($('#mood-data').textContent);
  const cache = new Map();

  const getVerse = (id) => {
    if (!cache.has(id)) cache.set(id, fetch(`${cfg.data}v/${id}.json`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))));
    return cache.get(id);
  };
  const ref = (v) => `${cfg.names[v.sp] ?? cfg.names.krishna} · ${cfg.cv.replace('{c}', v.c).replace('{v}', v.v)} · ${cfg.chapters[v.c] ?? ''}`;
  const lines = (el, text) => {
    el.textContent = '';
    text.split('\n').forEach((line, i) => {
      if (i) el.append(document.createElement('br'));
      el.append(line);
    });
  };

  // ---- Gita Jayanti module: only for a week either side of the day ----
  (() => {
    const box = $('[data-jayanti]');
    if (!box) return;
    const now = new Date();
    const fest = daily.fest.find((f) => f.name.en === 'Gita Jayanti');
    const iso = fest && fest.dates[String(now.getFullYear())];
    if (!iso) return box.remove();
    const day = new Date(`${iso}T00:00:00`);
    const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - day) / 86400000);
    if (diff < -7 || diff > 7) return box.remove();
    const date = $('[data-jayanti-date]', box);
    if (date) date.textContent = day.toLocaleDateString(cfg.dateLocale, { day: 'numeric', month: 'long' });
  })();

  // ---- Today's verse: the same verse the app shows today (festival days included) ----
  const pad = (n) => String(n).padStart(2, '0');
  function todayId(d) {
    const year = String(d.getFullYear());
    const iso = `${year}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const fest = daily.fest.find((f) => f.dates[year] === iso);
    if (fest) return fest.verses[d.getFullYear() % fest.verses.length];
    const n = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    const L = daily.order.length;
    return daily.order[((n % L) + L) % L];
  }
  const today = $('[data-today]');
  if (today) {
    const now = new Date();
    const dateEl = $('[data-date]', today);
    try {
      dateEl.textContent = new Intl.DateTimeFormat(cfg.dateLocale, { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
    } catch {}
    today.classList.add('is-loading');
    getVerse(todayId(now))
      .then((v) => {
        lines($('[data-sa]', today), v.sa);
        const iast = $('[data-iast]', today);
        if (iast) lines(iast, v.iast);
        $('[data-meaning]', today).textContent = v[cfg.lang] || v.en;
        $('[data-ref]', today).textContent = ref(v);
      })
      .catch(() => {})
      .finally(() => today.classList.remove('is-loading'));
  }

  // ---- 8 scripts: one calm crossfade every few seconds; still grid if motion is reduced ----
  const list = $('[data-scripts]');
  if (list) {
    const items = $$('.script', list);
    const tabs = $$('.script-tab');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let i = 0, timer, userPicked = false, visible = false;
    const show = (n) => {
      i = n;
      items.forEach((el, k) => {
        el.classList.toggle('is-on', k === n);
        if (k === n) el.removeAttribute('aria-hidden');
        else el.setAttribute('aria-hidden', 'true');
      });
      tabs.forEach((t, k) => t.setAttribute('aria-pressed', String(k === n)));
    };
    const stop = () => clearInterval(timer);
    const start = () => {
      stop();
      if (userPicked || still.matches || !visible) return;
      timer = setInterval(() => show((i + 1) % items.length), 3600);
    };
    tabs.forEach((t, k) =>
      t.addEventListener('click', () => {
        userPicked = true;
        stop();
        // Announce the line only when someone chose it, never while it cycles by itself.
        list.setAttribute('aria-live', 'polite');
        list.classList.add('is-picked');
        show(k);
        t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      }),
    );
    // Pause while someone is pointing at or tabbing through the languages.
    const stage = $('[data-scripts-stage]');
    stage.addEventListener('pointerenter', stop);
    stage.addEventListener('pointerleave', start);
    stage.addEventListener('focusin', stop);
    stage.addEventListener('focusout', start);
    // Only cycle while the section is on screen.
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
      else stop();
    }).observe(list);
    still.addEventListener?.('change', start);
  }

  // ---- Moods ----
  const card = $('[data-mood-card]');
  if (card) {
    let mood = moods[0], idx = 0;
    const render = () => {
      const pick = mood.verses[idx % mood.verses.length];
      $('[data-mood-heading]', card).textContent = mood.heading;
      $('[data-mood-why]', card).textContent = pick.why;
      getVerse(pick.id).then((v) => {
        $('[data-mood-verse]', card).textContent = v[cfg.lang] || v.en;
        $('[data-mood-ref]', card).textContent = ref(v);
      }).catch(() => {});
    };
    $$('.chip').forEach((chip) =>
      chip.addEventListener('click', () => {
        $$('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
        mood = moods.find((m) => m.id === chip.dataset.mood);
        idx = 0;
        render();
      }),
    );
    $('[data-mood-next]', card).addEventListener('click', () => { idx++; render(); });
    render();
  }

  // ---- Contact: the address is only put together when someone asks for it ----
  $$('[data-contact]').forEach((b) =>
    b.addEventListener('click', () => {
      const a = `${cfg.contact.user}@${cfg.contact.host}`;
      const link = document.createElement('a');
      link.href = `mailto:${a}?subject=${encodeURIComponent('Bhagvad Gita Quotes')}`;
      link.textContent = a;
      b.replaceWith(link);
      link.focus();
      location.href = link.href;
    }),
  );

  // ---- iPhone notify me (posts to a Google Form) ----
  const form = $('[data-notify]');
  if (form) {
    const status = $('.ios-status', form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = form.elements.email;
      if (!input.checkValidity()) { input.reportValidity(); return; }
      const { action, field } = cfg.notify;
      try {
        if (!action || !field) throw new Error('Notify form is not set up yet (website/build.mjs).');
        const body = new URLSearchParams({ [field]: input.value.trim() });
        await fetch(action, { method: 'POST', mode: 'no-cors', body });
        form.classList.add('is-done');
        status.textContent = status.dataset.thanks;
      } catch (err) {
        console.warn(err);
        status.textContent = status.dataset.error;
      }
    });
  }
})();
