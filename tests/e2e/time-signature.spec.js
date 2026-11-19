import { test, expect } from '@playwright/test';

// затверджений Kyrylo список: прості на чверть і складні на восьму, без x/16 (це «Потім», разом із групуванням)
const APPROVED = ['2/4', '3/4', '4/4', '5/4', '7/4', '5/8', '6/8', '7/8', '9/8', '12/8'];

const select = (page) => page.getByRole('combobox', { name: 'Time signature' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the select offers exactly the approved time signatures', async ({ page }) => {
  const values = await select(page).locator('option').evaluateAll((options) => options.map((o) => o.value));
  expect(values).toEqual(APPROVED);
});

test('4/4 is selected by default', async ({ page }) => {
  await expect(select(page)).toHaveValue('4/4');
});
