import { expect, test } from '@playwright/test';
import { ACCOUNTS, login, mockStation } from './helpers';

// New stations are checked by an admin or manager (4 PDF proofs + technical details) before drivers can see them.

const docs = ['IDENTITY_KYC', 'CHARGER_DATASHEET', 'ELECTRICAL_SAFETY', 'COMMISSIONING'].map((type, i) => ({
  id: i + 1,
  type,
  fileName: `${type.toLowerCase()}.pdf`,
  sizeBytes: 200_000,
  uploadedAt: new Date().toISOString(),
}));

const reviewStation = (overrides: Record<string, unknown> = {}) => ({
  ...mockStation({ approvalStatus: 'PENDING' }),
  owner: { fullName: 'Test Owner', organization: 'Test Org', email: 'owner@test.local', phone: null },
  reviewedBy: null,
  isOutdoor: true,
  ipRating: 'IP55',
  discomName: 'TGSPDCL',
  loadSanctionNo: 'TGSPDCL/HYD/2026/0001',
  sanctionedLoadKw: 100,
  meterNo: 'MTR-1001',
  hasEarthing: true,
  hasRccb: true,
  hasMcb: true,
  hasSurgeProtection: true,
  hasEmergencyStop: true,
  documents: docs,
  problems: [],
  ...overrides,
});

test('manager approves a complete station from the review queue', async ({ page }) => {
  let approved = false;
  await page.route('**/api/stations/reviews**', (route) => route.fulfill({ json: approved ? [] : [reviewStation()] }));
  await page.route('**/api/stations/901/approve', (route) => {
    approved = true;
    return route.fulfill({ json: { ...mockStation(), approvalStatus: 'APPROVED' } });
  });
  await login(page, ACCOUNTS.manager);
  await page.getByRole('navigation').getByRole('link', { name: 'Station reviews' }).click();

  await expect(page.getByText('E2E Test Station')).toBeVisible();
  await expect(page.getByText('100 kW / 60 kW')).toBeVisible(); // sanctioned load vs total charger power
  await expect(page.getByRole('button', { name: /^View / })).toHaveCount(4);
  await expect(page.getByText(/All documents and details are in place/)).toBeVisible();
  await page.getByRole('button', { name: 'Approve station' }).click();
  await expect(page.getByText('No stations are waiting for review.')).toBeVisible();
});

test('approve is disabled and the gaps are listed when something is missing', async ({ page }) => {
  const problems = ['Missing document: Commissioning records', 'Outdoor chargers need IP54 or higher (given IP44)'];
  await page.route('**/api/stations/reviews**', (route) =>
    route.fulfill({ json: [reviewStation({ ipRating: 'IP44', documents: docs.slice(0, 3), problems })] }),
  );
  let rejectBody: unknown;
  await page.route('**/api/stations/901/reject', async (route) => {
    rejectBody = route.request().postDataJSON();
    await route.fulfill({ json: { ...mockStation(), approvalStatus: 'REJECTED' } });
  });
  await login(page, ACCOUNTS.admin);
  await page.goto('/station-reviews');

  for (const p of problems) await expect(page.getByText(p)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve station' })).toBeDisabled();
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await page.getByLabel('Reason (the owner sees this)').fill('Upload the commissioning records and an IP54+ data sheet');
  await page.getByRole('button', { name: 'Reject station' }).click();
  await expect.poll(() => rejectBody).toEqual({ reason: 'Upload the commissioning records and an IP54+ data sheet' });
});

test('station owner sees the review status and the four documents to upload', async ({ page }) => {
  const pending = mockStation({ id: 902, code: 'E2E-002', approvalStatus: 'PENDING' });
  const rejected = mockStation({ id: 903, code: 'E2E-003', approvalStatus: 'REJECTED', rejectionReason: 'GST certificate is unreadable' });
  await page.route(/\/api\/stations(\?.*)?$/, (route) => route.fulfill({ json: [pending, rejected] }));
  await page.route('**/api/stations/902/documents', (route) => route.fulfill({ json: docs.slice(0, 1) }));
  await login(page, ACCOUNTS.stationOwner);
  await page.goto('/stations');

  await expect(page.getByText('Pending review')).toBeVisible();
  await expect(page.getByText('Rejected: GST certificate is unreadable')).toBeVisible();
  await page.getByRole('button', { name: 'Verification' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/Drivers can't see this station until it is approved/)).toBeVisible();
  await expect(dialog.getByText('PAN card, Aadhaar card (masked, last 4 digits visible) and GST registration, merged into one PDF')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Upload PDF' })).toHaveCount(3); // 1 of 4 already uploaded
  await expect(dialog.getByRole('button', { name: 'Replace' })).toHaveCount(1);
});

test('real API: drivers cannot open the review queue', async ({ page, request }) => {
  await login(page, ACCOUNTS.evOwner);
  const token = await page.evaluate(() => JSON.parse(localStorage.getItem('evhub.auth') ?? '{}').accessToken as string);
  const res = await request.get('http://localhost:4000/api/stations/reviews', { headers: { Authorization: `Bearer ${token}` } });
  expect(res.status()).toBe(403);
});
