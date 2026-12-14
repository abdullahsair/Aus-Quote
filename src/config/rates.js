/**
 * FY27 ADHOC Rate Table & Configuration for EON Protection Guard Quote Builder.
 * Rates include first aid allowances, exclude GST, and are fixed until 30 June 2027.
 * Update this file when annual rates change.
 */

export const SSIA_LEVELS = [
  { id: 'SSIA 1', label: 'SSIA 1', multiplier: 1.0 },
  { id: 'SSIA 2', label: 'SSIA 2', multiplier: 1.045 },
  { id: 'SSIA 3', label: 'SSIA 3', multiplier: 1.09 },
  { id: 'SSIA 4', label: 'SSIA 4', multiplier: 1.14 },
  { id: 'SSIA 5', label: 'SSIA 5', multiplier: 1.19 },
];

export const TIERS = [
  {
    id: 'tier1',
    label: 'Tier 1 · 10%',
    margin: 10,
    description: '> 1m multi year existing customer',
  },
  {
    id: 'tier2',
    label: 'Tier 2 · 15%',
    margin: 15,
    description: 'Government | 500k to 1m existing customer',
  },
  {
    id: 'tier3',
    label: 'Tier 3 · 20%',
    margin: 20,
    description: '< 500k p.a. existing customer, recurring ADHOC',
  },
  {
    id: 'tier4',
    label: 'Tier 4 · 25%',
    margin: 25,
    description: 'ADHOC event / non existing customer',
  },
];

export const SHIFT_PATTERNS = [
  { id: 'mf_day', name: 'Monday to Friday day shift', window: '0600 to 1800', baseRate: 51.42 },
  { id: 'mf_night', name: 'Monday to Friday night shift', window: '1800 to 0600', baseRate: 60.05 },
  { id: 'saturday', name: 'Saturday', window: '0001 to 2359', baseRate: 71.31 },
  { id: 'sunday', name: 'Sunday', window: '0001 to 2359', baseRate: 91.21 },
  { id: 'public_holiday', name: 'Public holiday', window: '0001 to 2359', baseRate: 111.09 },
  { id: 'ot_150', name: 'Overtime 150%', window: 'OT150', baseRate: 62.95 },
  { id: 'ot_200', name: 'Overtime 200%', window: 'OT200', baseRate: 80.50 },
  { id: 'ot_250', name: 'Overtime 250%', window: 'OT250', baseRate: 98.05 },
];

export const DEFAULT_ROWS = {
  mf_day: { guards: 2, hours: '8.5' },
  mf_night: { guards: 2, hours: '12' },
  saturday: { guards: 2, hours: '12' },
  sunday: { guards: 2, hours: '12' },
  public_holiday: { guards: 0, hours: '0' },
  ot_150: { guards: 0, hours: '0' },
  ot_200: { guards: 0, hours: '0' },
  ot_250: { guards: 0, hours: '0' },
};

/**
 * Parse hours string supporting decimal ("8.5", "12.45") or colon ("12:45" -> 12.75).
 */
export function parseHours(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.max(0, value) : 0;
  const str = String(value ?? '').trim();
  if (!str) return 0;

  if (str.includes(':')) {
    const [hPart, mPart] = str.split(':');
    const h = parseFloat(hPart) || 0;
    const m = parseFloat(mPart) || 0;
    return Math.max(0, h + m / 60);
  }

  const num = parseFloat(str);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

export function formatCurrency(amount) {
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
}
