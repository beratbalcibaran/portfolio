/* SERAVIP dashboard demo.
   Same front end as the greenhouse panel, driven by a generated stream so the page
   can be shown with the node powered off. Window size and packet period match the
   real endpoints: last 20 rows, one packet every 5 s (shortened here to 1.6 s). */
(function () {
  const WINDOW = 20;
  const PERIOD = 1600;                      // ms between generated packets in the demo
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const YELLOW = css('--yellow') || '#ffd23f';
  const CYAN = css('--cyan') || '#5ad1f5';
  const GREEN = css('--green') || '#4ade80';
  const LINE = css('--line') || '#23272e';
  const MUTED = css('--muted') || '#8a919c';

  // --- generated stream -----------------------------------------------------
  // Slow sinusoidal drift plus bounded noise, in the ranges the node reports.
  const RANGE = { t: [18, 28], h: [45, 65], n: [20, 50], p: [10, 30], k: [100, 200] };
  let phase = Math.random() * Math.PI * 2;
  const wander = (lo, hi, off, amp) => {
    const mid = (lo + hi) / 2, half = (hi - lo) / 2;
    const v = mid + Math.sin(phase + off) * half * amp + (Math.random() - 0.5) * half * 0.22;
    return Math.min(hi, Math.max(lo, v));
  };
  function packet() {
    phase += 0.14;
    return {
      t: wander(...RANGE.t, 0, 0.62),
      h: wander(...RANGE.h, 2.1, 0.55),
      n: Math.round(wander(...RANGE.n, 1.0, 0.5)),
      p: Math.round(wander(...RANGE.p, 3.4, 0.5)),
      k: Math.round(wander(...RANGE.k, 4.7, 0.5)),
    };
  }

  const rows = [];
  let count = 0, lastAt = Date.now();

  // --- tiles ----------------------------------------------------------------
  const el = id => document.getElementById(id);
  const pct = (v, [lo, hi]) => Math.round(((v - lo) / (hi - lo)) * 100);
  function paintTiles(r) {
    const set = (key, text) => { const n = el('v-' + key); if (n) n.textContent = text; };
    const bar = (key, v) => { const n = el('m-' + key); if (n) n.style.width = pct(v, RANGE[key]) + '%'; };
    set('t', r.t.toFixed(1)); bar('t', r.t);
    set('h', Math.round(r.h)); bar('h', r.h);
    for (const key of ['n', 'p', 'k']) { set(key, r[key]); bar(key, r[key]); }
  }

  // --- charts ---------------------------------------------------------------
  // The tiles and the status strip must keep working if the chart library is
  // blocked or slow, so everything below is optional.
  const npkLabels = { en: ['Nitrogen', 'Phosphorus', 'Potassium'], tr: ['Azot', 'Fosfor', 'Potasyum'] };
  const hasChart = typeof window.Chart === 'function';
  let line = null, bar = null;
  if (hasChart) {
  Chart.defaults.font.family = css('--mono') || 'monospace';
  Chart.defaults.font.size = 11;
  Chart.defaults.color = MUTED;

  const axis = extra => Object.assign({
    grid: { color: LINE, drawTicks: false }, border: { color: LINE }, ticks: { padding: 8 },
  }, extra);

  line = new Chart(el('ch1'), {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        { label: '°C', data: [], borderColor: YELLOW, backgroundColor: 'rgba(255,210,63,.10)', borderWidth: 2.2, fill: true, tension: 0.34, pointRadius: 0, yAxisID: 'y' },
        { label: '% RH', data: [], borderColor: CYAN, borderWidth: 1.8, borderDash: [5, 4], fill: false, tension: 0.34, pointRadius: 0, yAxisID: 'y1' },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 320 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { boxWidth: 12, boxHeight: 2, usePointStyle: false } },
        tooltip: { backgroundColor: '#15181d', borderColor: LINE, borderWidth: 1, padding: 10, displayColors: true },
      },
      scales: {
        x: axis({ ticks: { padding: 8, maxRotation: 0, autoSkipPadding: 18 } }),
        y: axis({ position: 'left', suggestedMin: RANGE.t[0] - 1, suggestedMax: RANGE.t[1] + 1, ticks: { padding: 8, callback: v => v + '°' } }),
        y1: axis({ position: 'right', suggestedMin: RANGE.h[0] - 5, suggestedMax: RANGE.h[1] + 5, grid: { drawOnChartArea: false }, ticks: { padding: 8, callback: v => v + '%' } }),
      },
    },
  });

  bar = new Chart(el('ch2'), {
    type: 'bar',
    data: { labels: npkLabels.en, datasets: [{ data: [0, 0, 0], backgroundColor: [GREEN, CYAN, YELLOW], borderRadius: 6, borderSkipped: false, barThickness: 34 }] },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false, animation: { duration: 320 },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: '#15181d', borderColor: LINE, borderWidth: 1, padding: 10, displayColors: false, callbacks: { label: c => c.parsed.x + ' mg/kg' } } },
      scales: { x: axis({ beginAtZero: true, suggestedMax: RANGE.k[1] }), y: axis({ grid: { display: false } }) },
    },
  });

  document.addEventListener('langchange', e => {
    bar.data.labels = npkLabels[e.detail] || npkLabels.en;
    bar.update('none');
  });
  } else {
    document.querySelectorAll('.chartbox .cv').forEach(c => {
      c.innerHTML = '<div class="loading" data-i18n="noch">Chart library unavailable</div>';
    });
    if (window.applyLang) window.applyLang();
  }

  // --- loop -----------------------------------------------------------------
  function tick() {
    const r = packet();
    rows.push(r);
    while (rows.length > WINDOW) rows.shift();
    count += 1; lastAt = Date.now();

    paintTiles(r);
    const pc = el('pkt'); if (pc) pc.textContent = count.toLocaleString();

    if (!line || !bar) return;
    line.data.labels = rows.map((_, i) => `−${(rows.length - 1 - i) * 5}s`);
    line.data.datasets[0].data = rows.map(x => +x.t.toFixed(2));
    line.data.datasets[1].data = rows.map(x => Math.round(x.h));
    line.update('none');

    bar.data.datasets[0].data = [r.n, r.p, r.k];
    bar.update('none');
  }

  // Seed the window so the chart opens full instead of drawing itself in.
  for (let i = 0; i < WINDOW; i++) tick();

  let timer = null;
  const running = () => document.visibilityState === 'visible';
  const start = () => { if (!timer && running()) timer = setInterval(tick, PERIOD); };
  const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
  document.addEventListener('visibilitychange', () => (running() ? start() : stop()));
  start();

  setInterval(() => {
    const a = el('age');
    if (a) a.textContent = ((Date.now() - lastAt) / 1000).toFixed(1) + ' s';
  }, 100);
})();
