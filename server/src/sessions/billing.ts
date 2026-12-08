import { BUSINESS_RULES } from '../common/business-rules';

const round = (value: number) => Math.round(value * 100) / 100;

const hourFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: BUSINESS_RULES.TIMEZONE });

/** Hour of the day (0-23) in India time, whatever the server's own time zone is. */
export function hourOf(date: Date): number {
  return Number(hourFormat.format(date)) % 24;
}

/** True from PEAK_START_HOUR (inclusive) to PEAK_END_HOUR (exclusive), e.g. 18:00-21:59. */
export function isPeakHour(hour: number): boolean {
  return hour >= BUSINESS_RULES.PEAK_START_HOUR && hour < BUSINESS_RULES.PEAK_END_HOUR;
}

export interface BillInput {
  startedAt: Date;
  /** Minutes the battery was actually taking energy. */
  durationMin: number;
  energyKwh: number;
  /** Minutes the car stayed plugged in after the battery was full. */
  idleMinutes: number;
  pricePerKwh: number;
  peakPricePerKwh: number;
  /** Real milliseconds per charging minute (60 000, or less when the simulation is sped up). */
  minuteMs?: number;
}

/**
 * Bill = normal kWh x normal price + peak kWh x peak price + idle fee, then 18% GST on the total.
 * Energy flows evenly over the charging minutes, so each minute delivers energyKwh / durationMin.
 * A minute counts as peak when it starts inside the peak hours.
 */
export function calculateBill({ startedAt, durationMin, energyKwh, idleMinutes, pricePerKwh, peakPricePerKwh, minuteMs = 60_000 }: BillInput) {
  let peakMinutes = 0;
  for (let i = 0; i < durationMin; i++) {
    if (isPeakHour(hourOf(new Date(startedAt.getTime() + i * minuteMs)))) peakMinutes++;
  }
  const peakKwh = durationMin > 0 ? round((energyKwh * peakMinutes) / durationMin) : 0;
  const normalKwh = round(energyKwh - peakKwh);
  const energyCost = round(normalKwh * pricePerKwh);
  const peakCost = round(peakKwh * peakPricePerKwh);
  const chargeableIdle = Math.max(0, idleMinutes - BUSINESS_RULES.IDLE_GRACE_MINUTES);
  const idleFee = round(chargeableIdle * BUSINESS_RULES.IDLE_FEE_PER_MINUTE);
  const subtotal = round(energyCost + peakCost + idleFee);
  const taxAmount = round((subtotal * BUSINESS_RULES.GST_PERCENT) / 100);
  return {
    pricePerKwh,
    peakPricePerKwh,
    normalKwh,
    peakKwh,
    energyCost,
    peakCost,
    idleMinutes: chargeableIdle,
    idleFee,
    taxAmount,
    totalAmount: round(subtotal + taxAmount),
  };
}

export function simulationSpeed(): number {
  const speed = Number(process.env.SIMULATION_SPEED ?? 1);
  return speed > 0 ? speed : 1;
}

/**
 * Simulated meter: energy = power x time x 0.92, stopping at 80% of the battery.
 * Minutes after that point, while the car is still plugged in, are idle minutes.
 */
export function simulateEnergy(startedAt: Date, powerKw: number, batteryKwh: number, now = new Date()) {
  const elapsedMin = Math.max(0, Math.floor(((now.getTime() - startedAt.getTime()) / 60_000) * simulationSpeed()));
  const capacity = batteryKwh * 0.8;
  const minutesToFull = Math.ceil((capacity * 60) / (powerKw * BUSINESS_RULES.CHARGING_EFFICIENCY));
  const durationMin = Math.min(elapsedMin, minutesToFull);
  const energyKwh = round(Math.min((powerKw * durationMin * BUSINESS_RULES.CHARGING_EFFICIENCY) / 60, capacity));
  const batteryFull = elapsedMin >= minutesToFull;
  return { durationMin, energyKwh, batteryFull, idleMinutes: batteryFull ? elapsedMin - minutesToFull : 0 };
}
