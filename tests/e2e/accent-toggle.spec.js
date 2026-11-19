import { test, expect } from '@playwright/test';

const toggle = (page) => page.getByRole('checkbox', { name: 'Accented first beat' });
const accented = (page) => page.locator('.sidebar .marker__thumb--accented');
const firstThumb = (page) => page.locator('.sidebar .marker__thumb').first();

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the accent is on by default and marks the first beat', async ({ page }) => {
  await expect(toggle(page)).toBeChecked();
  await expect(accented(page)).toHaveCount(1);
  await expect(firstThumb(page)).toHaveClass(/marker__thumb--accented/);
});

test('turning the accent off makes all markers alike, and back on', async ({ page }) => {
  await page.locator('.accented-toggle').click();
  await expect(toggle(page)).not.toBeChecked();
  await expect(accented(page)).toHaveCount(0);

  await page.locator('.accented-toggle').click();
  await expect(toggle(page)).toBeChecked();
  await expect(accented(page)).toHaveCount(1);
});

test('the toggle works from the keyboard', async ({ page }) => {
  await toggle(page).focus();
  await page.keyboard.press('Space');
  await expect(accented(page)).toHaveCount(0);
});

test('the accent setting survives a time signature change', async ({ page }) => {
  await page.locator('.accented-toggle').click();
  await page.getByRole('combobox', { name: 'Time signature' }).selectOption('7/8');
  await expect(page.locator('.sidebar .marker')).toHaveCount(7);
  await expect(accented(page)).toHaveCount(0);
});
