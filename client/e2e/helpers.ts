import { expect, type Page } from '@playwright/test';

/** Demo accounts created by `npm run db:seed` (server/prisma/seed.ts). */
export const DEMO_PASSWORD = 'Password@123';
export const ACCOUNTS = {
  admin: 'admin@evhub.com',
  evOwner: 'owner@evhub.com',
  stationOwner: 'stationowner@evhub.com',
  technician: 'tech@evhub.com',
  manager: 'manager@evhub.com',
} as const;

export async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

/** A station with normal ₹18 and peak ₹24 per kWh, open all day, one free 60 kW CCS2 charger. */
export function mockStation(overrides: Record<string, unknown> = {}) {
  return {
    id: 901,
    code: 'E2E-001',
    name: 'E2E Test Station',
    address: '1 Test Road',
    city: 'Testpur',
    latitude: 12.97,
    longitude: 77.59,
    opensAt: '00:00',
    closesAt: '23:59',
    isActive: true,
    ownerId: null,
    owner: { fullName: 'Test Owner', organization: 'Test Org' },
    availableCount: 1,
    approvalStatus: 'APPROVED',
    prices: [{ id: 1, stationId: 901, connectorType: 'CCS2', pricePerKwh: 18, peakPricePerKwh: 24 }],
    chargers: [{ id: 9001, code: 'E2E-001-C1', connectorType: 'CCS2', powerKw: 60, status: 'AVAILABLE', isActive: true, stationId: 901 }],
    ...overrides,
  };
}

/** Answer GET /api/stations (with any query string) with the given stations. */
export async function mockStations(page: Page, stations: unknown[]) {
  await page.route(/\/api\/stations(\?.*)?$/, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: stations }) : route.continue(),
  );
}
