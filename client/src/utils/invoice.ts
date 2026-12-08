import type { Invoice } from '../api/types';
import { money } from './format';
import { PEAK_LABEL, PRICING } from './prices';

/** Bill lines: normal energy, peak energy, idle fee, GST. Lines that are zero are left out. */
export function invoiceLines(inv: Invoice): [string, string][] {
  const lines: [string, string][] = [];
  if (inv.normalKwh > 0 || inv.peakKwh === 0) {
    lines.push([`Normal energy ${inv.normalKwh} kWh × ${money(inv.pricePerKwh)}`, money(inv.energyCost)]);
  }
  if (inv.peakKwh > 0) {
    lines.push([`Peak energy ${inv.peakKwh} kWh × ${money(inv.peakPricePerKwh)} (${PEAK_LABEL})`, money(inv.peakCost)]);
  }
  if (inv.idleFee > 0) {
    lines.push([`Idle fee ${inv.idleMinutes} min × ${money(PRICING.IDLE_FEE_PER_MINUTE)} (after ${PRICING.IDLE_GRACE_MINUTES} free min)`, money(inv.idleFee)]);
  }
  lines.push([`GST ${PRICING.GST_PERCENT}%`, money(inv.taxAmount)]);
  return lines;
}
