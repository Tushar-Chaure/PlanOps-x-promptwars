const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/**
 * Format a numeric value in INR.
 * @param {number | string | undefined} value
 * @returns {string}
 */
export function formatINR(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return inrFormatter.format(num);
}

/**
 * Get local today's date in YYYY-MM-DD.
 * @returns {string}
 */
export function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Add days to an ISO YYYY-MM-DD string.
 * @param {string} isoDate
 * @param {number} days
 * @returns {string}
 */
export function addDaysIso(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}
