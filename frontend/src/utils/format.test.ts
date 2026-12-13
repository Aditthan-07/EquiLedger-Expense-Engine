import { describe, expect, it } from 'vitest';
import { formatMinor, parseMajorToMinor } from './format';

describe('EquiLedger integer minor-unit formatters', () => {
  it('formats positive, negative, and zero minor units cleanly', () => {
    expect(formatMinor(1200050, 'INR')).toBe('₹12,000.50');
    expect(formatMinor(-450, 'USD')).toBe('-$4.50');
    expect(formatMinor(1500, 'JPY')).toBe('¥1,500');
  });

  it('parses major user inputs into exact minor units', () => {
    expect(parseMajorToMinor('125.50', 'INR')).toBe(12550);
    expect(parseMajorToMinor('33.33', 'USD')).toBe(3333);
    expect(parseMajorToMinor('1500', 'JPY')).toBe(1500);
    expect(parseMajorToMinor('-5', 'INR')).toBe(0);
  });
});
