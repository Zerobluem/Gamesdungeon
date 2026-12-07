import { describe, expect, it } from 'vitest';
import { CurrencyEstimatePipe } from './currency-estimate.pipe';

describe('CurrencyEstimatePipe', () => {
  const pipe = new CurrencyEstimatePipe();

  it('formats amounts and handles missing values', () => {
    expect(pipe.transform(null)).toBe('—');
    expect(pipe.transform(undefined)).toBe('—');
    expect(pipe.transform(12.5, 'USD')).toBe('$12.50');
  });

  it('falls back when the currency code is invalid', () => {
    expect(pipe.transform(3, 'NOT-A-CURRENCY')).toBe('3.00 NOT-A-CURRENCY');
  });
});
