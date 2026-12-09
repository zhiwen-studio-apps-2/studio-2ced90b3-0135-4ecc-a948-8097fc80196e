import './styles.css';
import { MARKETS, computeMarketState, marketForInstrument } from './markets.js';
import { formatDuration, formatClock } from './format.js';
import { initFdc3 } from './fdc3.js';

/** @typedef {import('./markets.js').MarketState} MarketState */

const TICK_MS = 30000;

const panels = {
  loading: document.getElementById('state-loading'),
  empty: document.getElementById('state-empty'),
  error: document.getElementById('state-error'),
  data: document.getElementById('state-data'),
};
const listEl = document.getElementById('market-list');
const summaryEl = document.getElementById('summary');
const heroCountEl = document.getElementById('hero-count');
const heroNextEl = document.getElementById('hero-next');
const focusEl = document.getElementById('focus-note');

/** @type {string | null} */
let focusMarketId = null;
/** @type {string | null} */
let lastInstrumentKey = null;
/** @type {ReturnType<typeof setInterval> | undefined} */
let timer;

/** @param {'loading'|'empty'|'error'|'data'} state */
function showState(state) {
  Object.entries(panels).forEach(([key, el]) => {
    if (el) el.classList.toggle('is-visible', key === state);
  });
}

/** @param {MarketState['status']} status */
function statusLabel(status) {
  if (status === 'open') return 'Open';
  if (status === 'break') return 'Break';
  return 'Closed';
}

/** @param {MarketState} s */
function detailText(s) {
  const d = formatDuration(s.nextChangeMinutes);
  return s.nextType === 'close' ? 'closes in ' + d : (s.status === 'break' ? 'reopens in ' : 'opens in ') + d;
}

function render() {
  const now = new Date();
  /** @type {Array<{name: string, id: string, state: MarketState}>} */
  const rows = [];
  for (const m of MARKETS) {
    const state = computeMarketState(m, now);
    if (state) rows.push({ name: m.name, id: m.id, state });
  }
  if (rows.length === 0) {
    showState('empty');
    return;
  }

  const openCount = rows.filter((r) => r.state.status === 'open').length;
  const countText = openCount + ' of ' + rows.length + ' open';
  summaryEl.textContent = countText;
  heroCountEl.textContent = countText;

  const soonest = rows.reduce((a, b) => (b.state.nextChangeMinutes < a.state.nextChangeMinutes ? b : a));
  heroNextEl.textContent = 'Next: ' + soonest.name + ' ' + (soonest.state.nextType === 'open' ? 'opens' : 'closes') + ' in ' + formatDuration(soonest.state.nextChangeMinutes);

  const focusRow = rows.find((r) => r.id === focusMarketId);
  focusEl.textContent = focusRow ? 'Instrument trades in ' + focusRow.name : '';
  focusEl.classList.toggle('is-visible', Boolean(focusRow));

  listEl.replaceChildren();
  for (const r of rows) {
    const li = document.createElement('li');
    li.className = 'row status-' + r.state.status;
    if (r.id === focusMarketId) {
      li.classList.add('is-focus');
      li.setAttribute('aria-current', 'true');
    }

    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = r.name;

    const clock = document.createElement('span');
    clock.className = 'clock';
    clock.textContent = formatClock(r.state.localMinutes);

    const status = document.createElement('span');
    status.className = 'status';
    const strong = document.createElement('strong');
    strong.textContent = statusLabel(r.state.status);
    const detail = document.createElement('span');
    detail.className = 'detail';
    detail.textContent = ' · ' + detailText(r.state);
    status.append(strong, detail);

    li.append(dot, name, clock, status);
    listEl.append(li);
  }
  showState('data');
}

function start() {
  showState('loading');
  if (timer) clearInterval(timer);
  try {
    render();
    timer = setInterval(safeRender, TICK_MS);
  } catch {
    showState('error');
  }
}

function safeRender() {
  try {
    render();
  } catch {
    showState('error');
  }
}

/** @param {{id?: {ticker?: unknown, BBG?: unknown}}} ctx */
function onInstrument(ctx) {
  const id = ctx && ctx.id;
  const key = id ? String(id.ticker || '') + '|' + String(id.BBG || '') : '';
  if (key === lastInstrumentKey) return; // duplicate context guard
  lastInstrumentKey = key;
  focusMarketId = marketForInstrument(ctx);
  safeRender();
}

// Register FDC3 listeners at init, before any async/render work.
initFdc3(onInstrument);

// Theme switching: styling is CSS-variable driven; re-render on runtime changes.
if (typeof window.matchMedia === 'function') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', safeRender);
}
new MutationObserver(safeRender).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

document.querySelectorAll('[data-action="retry"]').forEach((btn) => btn.addEventListener('click', start));
window.addEventListener('pagehide', () => {
  if (timer) clearInterval(timer);
});

start();
