// Language switch (EN in the HTML, TR from window.TR), nav, reveal on scroll, lightbox.
(function () {
  const EN = new Map();
  let lang = localStorage.getItem('lang') || ((navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en');
  const btn = document.getElementById('langBtn');                 // single toggle (legacy)
  const segs = [...document.querySelectorAll('[data-lang]')];     // EN / TR segmented switch
  window.getLang = () => lang;

  function apply() {
    document.documentElement.lang = lang;
    const tr = window.TR || {};
    document.querySelectorAll('[data-i18n],[data-i18n-html]').forEach(el => {
      const html = el.hasAttribute('data-i18n-html');
      const key = html ? el.dataset.i18nHtml : el.dataset.i18n;
      if (!EN.has(el)) EN.set(el, html ? el.innerHTML : el.textContent);
      const val = lang === 'tr' && tr[key] ? tr[key] : EN.get(el);
      if (html) el.innerHTML = val; else el.textContent = val;
    });
    if (btn) btn.textContent = lang === 'en' ? 'TR' : 'EN';
    segs.forEach(b => {
      const on = b.dataset.lang === lang;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
  }
  const setLang = next => { if (next === lang) return; lang = next; localStorage.setItem('lang', lang); apply(); };
  if (btn) btn.addEventListener('click', () => setLang(lang === 'en' ? 'tr' : 'en'));
  segs.forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
  window.applyLang = apply;

  const burger = document.getElementById('burger'), links = document.getElementById('links');
  if (burger && links) {
    burger.addEventListener('click', () => links.classList.toggle('open'));
    links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => links.classList.remove('open')));
  }
  // active section in the nav
  const navLinks = [...document.querySelectorAll('.links a[href^="#"]')];
  if (navLinks.length && 'IntersectionObserver' in window) {
    const map = new Map(navLinks.map(a => [a.getAttribute('href').slice(1), a]));
    const so = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) navLinks.forEach(a => a.classList.toggle('on', a === map.get(e.target.id)));
    }), { rootMargin: '-45% 0px -50% 0px' });
    map.forEach((_, id) => { const s = document.getElementById(id); if (s) so.observe(s); });
  }

  window.observeReveal = function (root) {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: 0.06 });
    (root || document).querySelectorAll('.card, .fact, .xp-row, .skill, .feature, .label, h2, .panel, .gallery figure, .shot, .intro').forEach((el, i) => {
      if (el.classList.contains('reveal')) return;
      el.classList.add('reveal'); el.style.transitionDelay = `${(i % 4) * 60}ms`; io.observe(el);
    });
  };

  const lb = document.getElementById('lightbox');
  if (lb) {
    document.querySelectorAll('.gallery img, .shot img').forEach(img => img.addEventListener('click', () => {
      lb.querySelector('img').src = img.src; lb.hidden = false;
    }));
    lb.addEventListener('click', () => { lb.hidden = true; });
    addEventListener('keydown', e => { if (e.key === 'Escape') lb.hidden = true; });
  }
  apply();
  window.observeReveal();
})();
