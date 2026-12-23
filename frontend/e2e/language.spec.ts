import { test, expect } from './fixtures';

test.describe('Language toggle', () => {
  test('switches to Hungarian', async ({ authedPage }) => {
    await authedPage.goto('/');

    // Open language dropdown in desktop nav to switch to Hungarian
    const trigger = authedPage.locator('.nav .lang-selector .lang-toggle');
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await authedPage.getByRole('menuitemradio', { name: 'Magyar', exact: true }).click();

    // The trigger should now show "HU" and the dropdown should be closed
    await expect(trigger).toHaveText('HU');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(authedPage.getByRole('menu')).toHaveCount(0);
  });

  test('switches back to English', async ({ authedPage }) => {
    await authedPage.goto('/');

    const trigger = authedPage.locator('.nav .lang-selector .lang-toggle');

    // First switch to Hungarian
    await trigger.click();
    await authedPage.getByRole('menuitemradio', { name: 'Magyar', exact: true }).click();
    await expect(trigger).toHaveText('HU');

    // Then switch back to English
    await trigger.click();
    await authedPage.getByRole('menuitemradio', { name: 'English', exact: true }).click();

    // Should be back on English
    await expect(trigger).toHaveText('EN');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  test('switches to Slovak and shows Slovak UI labels', async ({ authedPage }) => {
    await authedPage.goto('/');

    const trigger = authedPage.locator('.nav .lang-selector .lang-toggle');
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await authedPage.getByRole('menuitemradio', { name: 'Slovenčina', exact: true }).click();

    // The trigger should now show "SK" and the dropdown should be closed
    await expect(trigger).toHaveText('SK');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(authedPage.getByRole('menu')).toHaveCount(0);

    // A Slovak UI label: the logout button in the desktop nav
    await expect(authedPage.locator('.nav .user-menu button')).toHaveText('Odhlásenie');
  });
});
