import { Route } from '#lib/route.ts';
import { test } from '#test/unit/fixtures.ts';
import { expect } from 'vitest';
import Page from './+page.svelte';
import { load } from './+page.ts';

test('opens without the closed passkey list', async ({ router, render, settle, api }) => {
  await router.goto(Route.userSettings());
  await render(Page, load);
  await settle();

  expect(api.getSessions).toHaveBeenCalled();
  expect(api.searchPasskeys).not.toHaveBeenCalled();
});
