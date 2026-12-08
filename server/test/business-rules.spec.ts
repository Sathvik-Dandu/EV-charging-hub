import { describe, expect, it } from 'vitest';
import { calculateBill, hourOf, isPeakHour, simulateEnergy } from '../src/sessions/billing';
import { distanceKm } from '../src/stations/geo';
import { overlaps, validateSlot } from '../src/bookings/booking.rules';

const at = (h: number, m = 0) => new Date(2026, 10, 25, h, m);

describe('Overlap detection (Rule 2)', () => {
  it('detects overlapping slots', () => {
    expect(overlaps(at(10), at(11), at(10, 30), at(11, 30))).toBe(true);
  });
  it('allows back-to-back slots', () => {
    expect(overlaps(at(10), at(11), at(11), at(12))).toBe(false);
  });
});

describe('Slot validation', () => {
  const station = { opensAt: '06:00', closesAt: '22:00' };
  const now = at(8);
  it('rejects invalid durations', () => {
    expect(validateSlot(at(10), 45, station, now)).toMatch(/duration/);
  });
  it('rejects past slots', () => {
    expect(validateSlot(at(7), 60, station, now)).toMatch(/past/);
  });
  it('rejects slots outside operating hours', () => {
    expect(validateSlot(at(21, 30), 60, station, now)).toMatch(/operates/);
  });
  it('accepts a valid slot', () => {
    expect(validateSlot(at(10), 60, station, now)).toBeNull();
  });
});

// A time in India (UTC+5:30) on 25 Nov 2026, independent of the machine's time zone
const ist = (h: number, m = 0) => new Date(Date.UTC(2026, 10, 25, h, m) - 330 * 60_000);
const prices = { pricePerKwh: 18, peakPricePerKwh: 24 };

describe('Peak hours: 18:00 to 22:00 India time', () => {
  it('starts at 18:00 and ends before 22:00', () => {
    expect([17, 18, 21, 22].map(isPeakHour)).toEqual([false, true, true, false]);
  });
  it('reads the hour in India time', () => {
    expect(hourOf(ist(18, 15))).toBe(18);
  });
});

describe('Billing: normal kWh x normal price + peak kWh x peak price + idle fee + 18% GST', () => {
  it('uses the normal price outside peak hours', () => {
    const bill = calculateBill({ startedAt: ist(10), durationMin: 60, energyKwh: 30, idleMinutes: 0, ...prices });
    expect(bill).toMatchObject({ normalKwh: 30, peakKwh: 0, energyCost: 540, peakCost: 0, idleFee: 0, taxAmount: 97.2, totalAmount: 637.2 });
  });

  it('uses the peak price inside peak hours', () => {
    const bill = calculateBill({ startedAt: ist(18, 30), durationMin: 60, energyKwh: 30, idleMinutes: 0, ...prices });
    expect(bill).toMatchObject({ normalKwh: 0, peakKwh: 30, peakCost: 720, taxAmount: 129.6, totalAmount: 849.6 });
  });

  it('splits a session that starts before peak hours', () => {
    const bill = calculateBill({ startedAt: ist(17, 30), durationMin: 60, energyKwh: 30, idleMinutes: 0, ...prices });
    expect(bill).toMatchObject({ normalKwh: 15, peakKwh: 15, energyCost: 270, peakCost: 360, totalAmount: 743.4 });
  });

  it('splits a session that runs past the end of peak hours', () => {
    const bill = calculateBill({ startedAt: ist(21, 30), durationMin: 60, energyKwh: 30, idleMinutes: 0, ...prices });
    expect(bill).toMatchObject({ normalKwh: 15, peakKwh: 15 });
  });

  it('gives 10 free idle minutes after the battery is full', () => {
    const bill = calculateBill({ startedAt: ist(10), durationMin: 60, energyKwh: 30, idleMinutes: 10, ...prices });
    expect(bill.idleFee).toBe(0);
  });

  it('charges ₹2 per idle minute after the 10 free minutes, with GST', () => {
    const bill = calculateBill({ startedAt: ist(10), durationMin: 60, energyKwh: 30, idleMinutes: 25, ...prices });
    expect(bill).toMatchObject({ idleMinutes: 15, idleFee: 30, taxAmount: 102.6, totalAmount: 672.6 });
  });

  it('charges nothing when no energy was delivered and the car left at once', () => {
    expect(calculateBill({ startedAt: ist(10), durationMin: 0, energyKwh: 0, idleMinutes: 0, ...prices }).totalAmount).toBe(0);
  });
});

describe('Simulated meter', () => {
  it('stops at 80% of the battery and counts the minutes after that as idle', () => {
    process.env.SIMULATION_SPEED = '1';
    const now = new Date(2026, 10, 25, 12, 0);
    const startedAt = new Date(now.getTime() - 60 * 60_000);
    // 50 kWh battery -> 40 kWh cap; 60 kW x 0.92 needs 44 minutes; plugged in for 60 -> 16 idle minutes
    expect(simulateEnergy(startedAt, 60, 50, now)).toEqual({ durationMin: 44, energyKwh: 40, batteryFull: true, idleMinutes: 16 });
  });
});

describe('Nearby search distance', () => {
  it('measures the distance between two points in km', () => {
    expect(distanceKm(12.9716, 77.5946, 12.9716, 77.5946)).toBe(0);
    // Bengaluru city centre to Mysuru is about 128 km in a straight line
    expect(distanceKm(12.9716, 77.5946, 12.2958, 76.6394)).toBeGreaterThan(120);
    expect(distanceKm(12.9716, 77.5946, 12.2958, 76.6394)).toBeLessThan(135);
  });
});
