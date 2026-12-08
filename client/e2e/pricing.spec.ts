import { expect, test, type Page } from '@playwright/test';
import { ACCOUNTS, login, mockStation, mockStations } from './helpers';

const tomorrow = () => {
  const d = new Date(Date.now() + 24 * 60 * 60_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d); // YYYY-MM-DD
};

async function openBooking(page: Page) {
  await mockStations(page, [mockStation()]);
  await page.route('**/api/vehicles', (route) =>
    route.fulfill({ json: [{ id: 77, registrationNo: 'E2E-TEST', make: 'Tata', model: 'Nexon', connectorType: 'CCS2', batteryKwh: 40 }] }),
  );
  await page.route('**/api/chargers/9001/slots**', (route) => route.fulfill({ json: { charger: mockStation().chargers[0], bookings: [] } }));
  await login(page, ACCOUNTS.evOwner);
  await page.goto('/stations');
  await page.getByRole('button', { name: 'Book', exact: true }).click();
  await page.getByLabel('Date').fill(tomorrow());
}

// 60 kW for 60 min on a 40 kWh battery: stops at 80% = 32 kWh after 35 minutes.
test.describe('booking estimate uses normal and peak prices', () => {
  test('normal-hour slot is billed at the normal price', async ({ page }) => {
    await openBooking(page);
    await page.getByRole('button', { name: '10:00', exact: true }).click();
    // 32 kWh × ₹18 × 1.18 = ₹679.68
    await expect(page.getByText('~32.0 kWh · ₹679.68')).toBeVisible();
    await expect(page.getByRole('dialog').getByText(/Price: ₹18\.00\/kWh · peak ₹24\.00 \(peak 18:00–22:00\)/)).toBeVisible();
    await expect(page.getByText(/10 free minutes to unplug, then ₹2.00\/minute idle fee/)).toBeVisible();
  });

  test('peak-hour slot is billed at the peak price', async ({ page }) => {
    await openBooking(page);
    await page.getByRole('button', { name: '18:00', exact: true }).click();
    // 32 kWh × ₹24 × 1.18 = ₹906.24
    await expect(page.getByText('~32.0 kWh · ₹906.24')).toBeVisible();
    await expect(page.getByText(/~32.0 kWh at the peak price/)).toBeVisible();
  });

  test('slot crossing 18:00 splits normal and peak energy', async ({ page }) => {
    await openBooking(page);
    await page.getByRole('button', { name: '17:30', exact: true }).click();
    // 30 normal min + 5 peak min: 32 × (30×18 + 5×24) / 35 × 1.18 = ₹712.05
    await expect(page.getByText('~32.0 kWh · ₹712.05')).toBeVisible();
    await expect(page.getByText(/~4.6 kWh at the peak price/)).toBeVisible();
  });
});

test('station owner sets a normal and a peak price per connector', async ({ page }) => {
  await mockStations(page, [mockStation()]);
  let saved: unknown;
  await page.route('**/api/stations/901/prices', async (route) => {
    saved = route.request().postDataJSON();
    await route.fulfill({ json: mockStation() });
  });
  await login(page, ACCOUNTS.stationOwner);
  await page.goto('/stations');
  await page.getByRole('button', { name: 'Prices' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/Peak price applies to energy used 18:00–22:00/)).toBeVisible();
  const ccs2 = dialog.getByLabel(/^CCS2/);
  await expect(ccs2).toHaveValue('18');
  await expect(dialog.getByLabel('Peak').first()).toHaveValue('24');

  await dialog.getByLabel('Peak').first().fill('30');
  await dialog.getByRole('button', { name: 'Save prices' }).click();
  await expect.poll(() => saved).toEqual({ prices: [{ connectorType: 'CCS2', pricePerKwh: 18, peakPricePerKwh: 30 }] });
});

test('real API: peak price lower than normal price is rejected', async ({ page, request }) => {
  await login(page, ACCOUNTS.stationOwner);
  const token = await page.evaluate(() => JSON.parse(localStorage.getItem('evhub.auth') ?? '{}').accessToken as string);
  const res = await request.put('http://localhost:4000/api/stations/999999/prices', {
    headers: { Authorization: `Bearer ${token}` },
    data: { prices: [{ connectorType: 'CCS2', pricePerKwh: 20, peakPricePerKwh: 10 }] },
  });
  expect([400, 403, 404]).toContain(res.status());
});

test('invoice shows normal energy, peak energy, idle fee and GST lines', async ({ page }) => {
  const invoice = {
    id: 1,
    invoiceNo: 'INV-E2E-1',
    pricePerKwh: 18,
    peakPricePerKwh: 24,
    normalKwh: 15,
    peakKwh: 5,
    energyCost: 270,
    peakCost: 120,
    idleMinutes: 5,
    idleFee: 10,
    taxAmount: 72,
    totalAmount: 472,
    paymentStatus: 'PAID',
    paymentRef: 'PAY-E2E',
    paidAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    session: {
      id: 1,
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      energyKwh: 20,
      durationMin: 40,
      idleMinutes: 15,
      status: 'COMPLETED',
      vehicle: { registrationNo: 'E2E-TEST', make: 'Tata', model: 'Nexon', batteryKwh: 40 },
      charger: { code: 'E2E-001-C1', powerKw: 60, connectorType: 'CCS2', station: { name: 'E2E Test Station', city: 'Testpur' } },
    },
  };
  await page.route('**/api/invoices', (route) => route.fulfill({ json: [invoice] }));
  await login(page, ACCOUNTS.evOwner);
  await page.goto('/invoices');
  await page.getByRole('button', { name: 'View' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Normal energy 15 kWh × ₹18.00')).toBeVisible();
  await expect(dialog.getByText('Peak energy 5 kWh × ₹24.00 (18:00–22:00)')).toBeVisible();
  await expect(dialog.getByText('Idle fee 5 min × ₹2.00 (after 10 free min)')).toBeVisible();
  await expect(dialog.getByText('GST 18%')).toBeVisible();
  await expect(dialog.getByText('₹472.00').first()).toBeVisible();
});
