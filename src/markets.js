/**
 * Market session logic. Pure functions returning raw numbers and enums only —
 * all formatting lives in the UI layer.
 */

/**
 * @typedef {Object} Market
 * @property {string} id            Stable identifier.
 * @property {string} name          Display name.
 * @property {string} tz            IANA timezone of the exchange.
 * @property {Array<[number, number]>} sessions  Trading sessions as [openMinute, closeMinute] of local day, Mon-Fri.
 * @property {string[]} suffixes    Ticker / Bloomberg suffixes that map an instrument to this market.
 */

/**
 * @typedef {Object} MarketState
 * @property {string} id                     Market id.
 * @property {'open'|'break'|'closed'} status  Current status.
 * @property {'open'|'close'} nextType       Type of the next status change.
 * @property {number} nextChangeMinutes      Whole minutes until the next change.
 * @property {number} localMinutes           Minutes since local midnight (0-1439).
 */

/** @type {Market[]} Regular trading hours; exchange holidays are not reflected. */
export const MARKETS = [
  { id: 'nyse', name: 'New York', tz: 'America/New_York', sessions: [[570, 960]], suffixes: ['US', 'UN', 'UW', 'UQ', 'N', 'O', 'OQ'] },
  { id: 'lse', name: 'London', tz: 'Europe/London', sessions: [[480, 990]], suffixes: ['L', 'LN'] },
  { id: 'xetra', name: 'Frankfurt', tz: 'Europe/Berlin', sessions: [[540, 1050]], suffixes: ['DE', 'GR', 'F'] },
  { id: 'tse', name: 'Tokyo', tz: 'Asia/Tokyo', sessions: [[540, 690], [750, 930]], suffixes: ['T', 'JT'] },
  { id: 'hkex', name: 'Hong Kong', tz: 'Asia/Hong_Kong', sessions: [[570, 720], [780, 960]], suffixes: ['HK'] },
  { id: 'asx', name: 'Sydney', tz: 'Australia/Sydney', sessions: [[600, 960]], suffixes: ['AX', 'AU'] },
];

const WEEK_MINUTES = 7 * 1440;
const DAY_INDEX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/** @type {Map<string, Intl.DateTimeFormat>} */
const formatters = new Map();
/** @type {Map<string, Array<{t:number, type:'open'|'close'}>>} */
const boundaryCache = new Map();

/** @param {string} tz */
function getFormatter(tz) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    formatters.set(tz, f);
  }
  return f;
}

/**
 * @param {Date} date
 * @param {string} tz
 * @returns {{day:number, minutes:number}|null} day 0=Mon..6=Sun; minutes since local midnight.
 */
function localParts(date, tz) {
  const parts = getFormatter(tz).formatToParts(date);
  let day = -1;
  let hour = NaN;
  let minute = NaN;
  for (const p of parts) {
    if (p.type === 'weekday') day = DAY_INDEX[p.value] ?? -1;
    else if (p.type === 'hour') hour = Number(p.value) % 24;
    else if (p.type === 'minute') minute = Number(p.value);
  }
  if (day < 0 || !Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return { day, minutes: hour * 60 + minute };
}

/** @param {Market} market */
function getBoundaries(market) {
  let b = boundaryCache.get(market.id);
  if (b) return b;
  b = [];
  for (let day = 0; day < 5; day++) {
    for (const [o, c] of market.sessions) {
      b.push({ t: day * 1440 + o, type: /** @type {'open'} */ ('open') });
      b.push({ t: day * 1440 + c, type: /** @type {'close'} */ ('close') });
    }
  }
  b.sort((x, y) => x.t - y.t);
  boundaryCache.set(market.id, b);
  return b;
}

/**
 * @param {Market} market
 * @param {Date} [date]
 * @returns {MarketState | null} null when the local time cannot be resolved.
 */
export function computeMarketState(market, date = new Date()) {
  const local = localParts(date, market.tz);
  if (!local) return null;
  const w = local.day * 1440 + local.minutes;
  const isTradingDay = local.day < 5;

  let isOpen = false;
  if (isTradingDay) {
    for (const [o, c] of market.sessions) {
      if (local.minutes >= o && local.minutes < c) isOpen = true;
    }
  }
  const firstOpen = market.sessions[0][0];
  const lastClose = market.sessions[market.sessions.length - 1][1];
  /** @type {'open'|'break'|'closed'} */
  let status = 'closed';
  if (isOpen) status = 'open';
  else if (isTradingDay && local.minutes > firstOpen && local.minutes < lastClose) status = 'break';

  const boundaries = getBoundaries(market);
  let next = boundaries.find((x) => x.t > w);
  let delta;
  if (next) {
    delta = next.t - w;
  } else {
    next = boundaries[0];
    delta = next.t + WEEK_MINUTES - w;
  }
  return { id: market.id, status, nextType: next.type, nextChangeMinutes: delta, localMinutes: local.minutes };
}

/**
 * Maps an FDC3 instrument context to a market id by ticker / Bloomberg suffix.
 * @param {{id?: {ticker?: unknown, BBG?: unknown}} | null | undefined} ctx
 * @returns {string | null} market id, or null when unknown.
 */
export function marketForInstrument(ctx) {
  const id = ctx && ctx.id;
  if (!id) return null;
  /** @type {string[]} */
  const candidates = [];
  if (typeof id.ticker === 'string' && id.ticker.length <= 32) {
    const dot = id.ticker.lastIndexOf('.');
    if (dot > 0) candidates.push(id.ticker.slice(dot + 1).toUpperCase());
  }
  if (typeof id.BBG === 'string' && id.BBG.length <= 64) {
    const tokens = id.BBG.trim().split(/\s+/);
    if (tokens.length >= 2) candidates.push(tokens[1].toUpperCase());
  }
  for (const s of candidates) {
    const m = MARKETS.find((mk) => mk.suffixes.includes(s));
    if (m) return m.id;
  }
  return null;
}
