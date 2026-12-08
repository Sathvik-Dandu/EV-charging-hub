import type { ConnectorType, Station, StationPrice } from '../api/types';
import { money } from './format';

/** Same values as server/src/common/business-rules.ts */
export const PRICING = {
  GST_PERCENT: 18,
  PEAK_START_HOUR: 18,
  PEAK_END_HOUR: 22,
  TIMEZONE: 'Asia/Kolkata',
  IDLE_GRACE_MINUTES: 10,
  IDLE_FEE_PER_MINUTE: 2,
} as const;

export const PEAK_LABEL = `${PRICING.PEAK_START_HOUR}:00–${PRICING.PEAK_END_HOUR}:00`;

export const priceFor = (station: Pick<Station, 'prices'>, type: ConnectorType): StationPrice | undefined =>
  station.prices?.find((p) => p.connectorType === type);

export const lowestPrice = (station: Pick<Station, 'prices'>): number | undefined =>
  station.prices?.length ? Math.min(...station.prices.map((p) => p.pricePerKwh)) : undefined;

/** "₹18/kWh · peak ₹24" */
export const priceLabel = (price: StationPrice) =>
  price.peakPricePerKwh > price.pricePerKwh
    ? `${money(price.pricePerKwh)}/kWh · peak ${money(price.peakPricePerKwh)}`
    : `${money(price.pricePerKwh)}/kWh`;

const hourFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: PRICING.TIMEZONE });
const hourOf = (date: Date) => Number(hourFormat.format(date)) % 24;
export const isPeakHour = (hour: number) => hour >= PRICING.PEAK_START_HOUR && hour < PRICING.PEAK_END_HOUR;

/** Estimated bill for charging that starts at `start` and takes `minutes`, delivering `energyKwh` evenly. */
export function estimateBill(start: Date, minutes: number, energyKwh: number, price: StationPrice) {
  let peakMinutes = 0;
  for (let i = 0; i < minutes; i++) if (isPeakHour(hourOf(new Date(start.getTime() + i * 60_000)))) peakMinutes++;
  const peakKwh = minutes > 0 ? (energyKwh * peakMinutes) / minutes : 0;
  const subtotal = (energyKwh - peakKwh) * price.pricePerKwh + peakKwh * price.peakPricePerKwh;
  return { peakKwh, total: subtotal * (1 + PRICING.GST_PERCENT / 100) };
}
