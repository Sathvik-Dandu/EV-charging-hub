import { expect, test } from '@playwright/test';
import { ACCOUNTS, login } from './helpers';

// Each role signs in and sees only its own menu items (role-based access).
const cases = [
  { email: ACCOUNTS.admin, sees: ['Users', 'Account requests'], hidden: ['My vehicles'] },
  { email: ACCOUNTS.evOwner, sees: ['My vehicles', 'Bookings', 'Invoices'], hidden: ['Users', 'Reports'] },
  { email: ACCOUNTS.stationOwner, sees: ['My stations'], hidden: ['Users', 'My vehicles'] },
  { email: ACCOUNTS.technician, sees: ['My work queue'], hidden: ['Users', 'Invoices'] },
  { email: ACCOUNTS.manager, sees: ['Reports', 'Enquiries'], hidden: ['Users', 'My vehicles'] },
];

for (const c of cases) {
  test(`${c.email} sees the right menu`, async ({ page }) => {
    await login(page, c.email);
    const nav = page.getByRole('navigation');
    for (const item of c.sees) await expect(nav.getByRole('link', { name: item, exact: true })).toBeVisible();
    for (const item of c.hidden) await expect(nav.getByRole('link', { name: item, exact: true })).toHaveCount(0);
  });
}

test('wrong password is rejected', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(ACCOUNTS.evOwner);
  await page.getByRole('textbox', { name: 'Password' }).fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
