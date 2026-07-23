<script lang="ts">
  import AuthPageLayout from '#lib/components/layouts/AuthPageLayout.svelte';
  import { eventManager } from '#lib/managers/event-manager.svelte.ts';
  import { createPreloadedQuery } from '#lib/queries/client.ts';
  import { getPublicConfigQuery } from '#lib/queries/config-public.query.ts';
  import { getServerConfigQuery } from '#lib/queries/server-info.query.ts';
  import { Route } from '#lib/route.ts';
  import { oauth } from '#lib/utils.ts';
  import { getServerErrorMessage, handleError } from '#lib/utils/handle-error.ts';
  import { type LoginResponseDto } from '@immich/sdk';
  import { Alert, Button, Stack } from '@immich/ui';
  import { onMount } from 'svelte';
  import { t } from 'svelte-i18n';
  import { goto } from '$app/navigation';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();

  let oauthError = $state('');
  let loading = $state(false);
  let oauthLoading = $state(true);

  const queries = {
    publicConfig: createPreloadedQuery(getPublicConfigQuery),
    serverConfig: createPreloadedQuery(getServerConfigQuery),
  };

  const publicConfig = $derived(queries.publicConfig.data);
  const serverConfig = $derived(queries.serverConfig.data);

  const onSuccess = async (user: LoginResponseDto) => {
    await goto(data.continueUrl, { refreshAll: true });
    eventManager.emit('AuthLogin', user);
  };

  const onOnboarding = () => goto(Route.onboarding());

  const onLogin = async (user: LoginResponseDto) => {
    if (user.isAdmin && !serverConfig.isOnboarded) {
      await onOnboarding();
      return;
    }

    // change the user password before we onboard them
    if (!user.isAdmin && user.shouldChangePassword && publicConfig.passwordLogin.enabled) {
      await onFirstLogin();
      return;
    }

    // We want to onboard after the first login since their password will change
    // and handleLogin will be called again (relogin). We then do onboarding on that next call.
    if (!user.isOnboarded) {
      await onOnboarding();
      return;
    }

    await onSuccess(user);
  };

  onMount(async () => {
    if (!publicConfig.oauth.enabled) {
      oauthLoading = false;
      return;
    }

    if (oauth.isCallback(location)) {
      try {
        const user = await oauth.login(location);

        if (!user.isOnboarded) {
          await onOnboarding();
          return;
        }

        await onSuccess(user);
        return;
      } catch (error) {
        console.error('Error [login-form] [oauth.callback]', error);
        oauthError = getServerErrorMessage(error) || $t('errors.unable_to_complete_oauth_login');
        oauthLoading = false;
        return;
      }
    }

    try {
      if (
        (publicConfig.oauth.autoLaunch && !oauth.isAutoLaunchDisabled(location)) ||
        oauth.isAutoLaunchEnabled(location)
      ) {
        await goto(Route.login({ autoLaunch: 0 }), { replaceState: true });
        await oauth.authorize(location);
        return;
      }
    } catch (error) {
      handleError(error, $t('errors.unable_to_connect'));
    }

    oauthLoading = false;
  });


  const handleOAuthLogin = async () => {
    oauthLoading = true;
    oauthError = '';
    const success = await oauth.authorize(location);
    if (!success) {
      oauthLoading = false;
      oauthError = $t('errors.unable_to_login_with_oauth');
    }
  };

</script>

{#snippet divider()}
  <div class="my-4 inline-flex w-full items-center justify-center">
    <hr class="my-4 h-px w-3/4 border-0 bg-gray-200 dark:bg-gray-600" />
    <span
      class="absolute inset-s-1/2 -translate-x-1/2 bg-gray-50 px-3 font-medium text-gray-900 uppercase dark:bg-neutral-900 dark:text-white"
    >
      {$t('or')}
    </span>
  </div>
{/snippet}

<AuthPageLayout title={data.meta.title}>
  <Stack gap={4}>
    {#if publicConfig.server.loginPageMessage}
      <Alert color="primary" class="mb-6">
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        {@html publicConfig.server.loginPageMessage}
      </Alert>
    {/if}

    {#if oauthError}
      <Alert color="danger" title={oauthError} closable />
    {/if}
    {#if publicConfig.oauth.enabled}
      <Button
        shape="round"
        loading={loading || oauthLoading}
        disabled={loading || oauthLoading}
        size="large"
        fullWidth
        color="primary"
        onclick={handleOAuthLogin}
      >
        {publicConfig.oauth.buttonText}
      </Button>
    {:else}
      <Alert color="warning" title={$t('login_has_been_disabled')} />
    {/if}
  </Stack>
</AuthPageLayout>
