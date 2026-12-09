/** UI-layer formatters. All numeric methods are guarded. */

/**
 * @param {unknown} v
 * @returns {v is number}
 */
function isNum(v) {
  return typeof v === 'number' && isFinite(v);
}

/**
 * @param {number} minutes
 * @returns {string} e.g. "45m", "2h 10m", "1d 3h"
 */
export function formatDuration(minutes) {
  if (!isNum(minutes) || minutes < 0) return '–';
  const m = Math.round(minutes);
  if (m >= 1440) {
    const d = Math.floor(m / 1440);
    const h = Math.floor((m % 1440) / 60);
    return h > 0 ? d + 'd ' + h + 'h' : d + 'd';
  }
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r > 0 ? h + 'h ' + r + 'm' : h + 'h';
  }
  return m + 'm';
}

/**
 * @param {number} minutes minutes since local midnight
 * @returns {string} "HH:MM"
 */
export function formatClock(minutes) {
  if (!isNum(minutes)) return '--:--';
  const h = Math.floor(minutes / 60) % 24;
  const m = Math.floor(minutes % 60);
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}
