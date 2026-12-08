import { expect, test } from '@playwright/test';
import { ACCOUNTS, login, mockStation } from './helpers';

// "Available now only" and "Near me" filters send the right query to the API and show the distance.
test.describe('station search filters', () => {
  test.use({ geolocation: { latitude: 12.9716, longitude: 77.5946 }, permissions: ['geolocation'] });

  test('available-only and near-me filters', async ({ page }) => {
    const queries: URLSearchParams[] = [];
    await page.route(/\/api\/stations(\?.*)?$/, async (route) => {
      const params = new URL(route.request().url()).searchParams;
      queries.push(params);
      const near = params.has('lat');
      await route.fulfill({ json: [mockStation(near ? { distanceKm: 2.4 } : {})] });
    });

    await login(page, ACCOUNTS.evOwner);
    await page.goto('/stations');
    await expect(page.getByText('E2E Test Station')).toBeVisible();

    // Available now only
    await page.getByLabel('Available now only').check();
    await expect.poll(() => queries.some((q) => q.get('availableOnly') === 'true')).toBe(true);

    // Near me: browser location → lat/lng/radius sent, distance chip shown
    await page.getByRole('button', { name: 'Near me' }).click();
    await expect.poll(() => queries.some((q) => q.get('lat') === '12.9716' && q.get('lng') === '77.5946' && q.get('radiusKm') === '10')).toBe(true);
    await expect(page.getByText('2.4 km')).toBeVisible();

    // Change the radius
    await page.getByLabel('Within').click();
    await page.getByRole('option', { name: '25 km' }).click();
    await expect.poll(() => queries.some((q) => q.get('radiusKm') === '25')).toBe(true);

    // Clear location goes back to a normal search
    await page.getByRole('button', { name: 'Clear location' }).click();
    await expect(page.getByRole('button', { name: 'Near me' })).toBeVisible();
  });

  test('real API: nearby search returns distance and respects the radius', async ({ page, request }) => {
    await login(page, ACCOUNTS.evOwner);
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('evhub.auth') ?? '{}').accessToken as string);
    const headers = { Authorization: `Bearer ${token}` };

    const all = await (await request.get('http://localhost:4000/api/stations', { headers })).json();
    test.skip(!all.length, 'No stations in the database');
    const s = all[0];

    const near = await (await request.get(`http://localhost:4000/api/stations?lat=${s.latitude}&lng=${s.longitude}&radiusKm=5`, { headers })).json();
    expect(near[0].distanceKm).toBe(0);
    for (let i = 1; i < near.length; i++) expect(near[i].distanceKm).toBeGreaterThanOrEqual(near[i - 1].distanceKm);
    for (const st of near) expect(st.distanceKm).toBeLessThanOrEqual(5);

    const available = await (await request.get('http://localhost:4000/api/stations?availableOnly=true', { headers })).json();
    for (const st of available) expect(st.availableCount).toBeGreaterThan(0);

    const bad = await request.get('http://localhost:4000/api/stations?lat=500&lng=0', { headers });
    expect(bad.status()).toBe(400);
  });
});

test('guest can filter the public charger finder by availability', async ({ page }) => {
  const queries: URLSearchParams[] = [];
  await page.route(/\/api\/stations(\?.*)?$/, async (route) => {
    queries.push(new URL(route.request().url()).searchParams);
    await route.fulfill({ json: [mockStation()] });
  });
  await page.goto('/#find');
  await expect(page.getByText('E2E Test Station')).toBeVisible();
  await page.getByLabel('Available now only').check();
  await expect.poll(() => queries.some((q) => q.get('availableOnly') === 'true')).toBe(true);
});
