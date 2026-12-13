const CURRENCY_META: Record<string, { symbol: string; minorUnits: number }> = {
  INR: { symbol: '₹', minorUnits: 2 },
  USD: { symbol: '$', minorUnits: 2 },
  EUR: { symbol: '€', minorUnits: 2 },
  GBP: { symbol: '£', minorUnits: 2 },
  JPY: { symbol: '¥', minorUnits: 0 },
};

export function getCurrencyMeta(code: string) {
  return CURRENCY_META[code?.toUpperCase()] ?? CURRENCY_META.INR;
}

export function formatMinor(minor: number, currency: string = 'INR'): string {
  const { symbol, minorUnits } = getCurrencyMeta(currency);
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(Math.round(minor));
  if (minorUnits === 0) {
    return `${sign}${symbol}${abs.toLocaleString('en-IN')}`;
  }
  const divisor = 10 ** minorUnits;
  const major = Math.floor(abs / divisor);
  const rem = abs % divisor;
  return `${sign}${symbol}${major.toLocaleString('en-IN')}.${String(rem).padStart(minorUnits, '0')}`;
}

export function parseMajorToMinor(value: string, currency: string = 'INR'): number {
  const cleaned = Number(value);
  if (!Number.isFinite(cleaned) || cleaned <= 0) return 0;
  const { minorUnits } = getCurrencyMeta(currency);
  return Math.round(cleaned * 10 ** minorUnits);
}
