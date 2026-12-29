import { authManager } from '#lib/managers/auth-manager.svelte.ts';
import { queryClient } from '#lib/queries/client.ts';
import { getPublicConfigQuery } from '#lib/queries/config-public.query.ts';
import { getServerConfigQuery } from '#lib/queries/server-info.query.ts';
import { Route } from '#lib/route.ts';
import { test } from '#test/unit/fixtures.ts';
import { expect } from 'vitest';
import Page from './+page.svelte';
import { load } from './+page.ts';

test('redirects to registration when the server is not initialized', async ({ data, router, render }) => {
  data.serverConfig.isInitialized = false;
  await queryClient.refetchQueries({ queryKey: getServerConfigQuery().queryKey, exact: true });
  await router.goto(Route.login());

  await expect(render(Page, load)).rejects.toThrow(`redirected to ${Route.register()}`);
});

test('redirects an authenticated user to the continue url', async ({ router, render }) => {
  await authManager.load();
  await router.goto(Route.login({ continue: '/albums' }));

  await expect(render(Page, load)).rejects.toThrow(`redirected to ${location.origin}${Route.albums()}`);
});

test('finishes an OAuth login from the callback url', async ({ data, router, render, settle, api }) => {
  data.publicConfig.oauth.enabled = true;
  await queryClient.refetchQueries({ queryKey: getPublicConfigQuery().queryKey, exact: true });
  const path = location.pathname;
  history.replaceState({}, '', '?code=oauth-code&state=oauth-state');

  try {
    await router.goto(Route.login());
    await render(Page, load);
    await settle();

    expect(api.finishOAuth).toHaveBeenCalledWith({ body: { url: location.href } });
    expect(router.url.pathname).toBe(Route.photos());
  } finally {
    history.replaceState({}, '', path);
  }
});

test('shows an error when the OAuth login cannot start', async ({ data, router, render, settle, api, app, logger }) => {
  data.publicConfig.oauth.enabled = true;
  await queryClient.refetchQueries({ queryKey: getPublicConfigQuery().queryKey, exact: true });
  api.on({ startOAuth: () => ({ status: 500, json: { message: 'Server error', statusCode: 500 } }) });
  await router.goto(Route.login());
  await render(Page, load);

  await app.auth.button(data.publicConfig.oauth.buttonText).click();
  await settle();

  expect(api.startOAuth).toHaveBeenCalled();
  expect(logger.error).toHaveBeenCalledWith(/handleError/);
  await expect.element(app.auth.text('errors.unable_to_login_with_oauth')).toBeVisible();
  expect(router.url.pathname).toBe(Route.login());
});

test('shows the error when the OAuth callback fails', async ({ data, router, render, settle, api, app }) => {
  data.publicConfig.oauth.enabled = true;
  await queryClient.refetchQueries({ queryKey: getPublicConfigQuery().queryKey, exact: true });
  api.on({ finishOAuth: () => ({ status: 401, json: { message: 'Invalid OAuth state', statusCode: 401 } }) });
  const path = location.pathname;
  history.replaceState({}, '', '?code=oauth-code&state=oauth-state');

  try {
    await router.goto(Route.login());
    await render(Page, load);
    await settle();

    expect(api.finishOAuth).toHaveBeenCalled();
    await expect.element(app.auth.text('Invalid OAuth state')).toBeVisible();
    expect(router.url.pathname).toBe(Route.login());
  } finally {
    history.replaceState({}, '', path);
  }
});

test('sends a user who is not onboarded to onboarding after an OAuth login', async ({
  data,
  router,
  render,
  settle,
  api,
}) => {
  data.publicConfig.oauth.enabled = true;
  data.isOnboarded = false;
  await queryClient.refetchQueries({ queryKey: getPublicConfigQuery().queryKey, exact: true });
  const path = location.pathname;
  history.replaceState({}, '', '?code=oauth-code&state=oauth-state');

  try {
    await router.goto(Route.login());
    await render(Page, load);
    await settle();

    expect(api.finishOAuth).toHaveBeenCalled();
    expect(router.url.pathname).toBe(Route.onboarding());
  } finally {
    history.replaceState({}, '', path);
  }
});

test('offers no password form', async ({ data, router, render, app }) => {
  data.publicConfig.oauth.enabled = true;
  await queryClient.refetchQueries({ queryKey: getPublicConfigQuery().queryKey, exact: true });
  await router.goto(Route.login());
  await render(Page, load);

  await expect.element(app.auth.button(data.publicConfig.oauth.buttonText)).toBeVisible();
  await expect.element(app.auth.input('password')).not.toBeInTheDocument();
});
