import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'currencyEstimate', standalone: true })
export class CurrencyEstimatePipe implements PipeTransform {
  transform(amount: number | null | undefined, currency = 'USD'): string {
    if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency || 'USD',
        maximumFractionDigits: 2,
      }).format(amount);
    } catch {
      return `${amount.toFixed(2)} ${currency}`;
    }
  }
}
