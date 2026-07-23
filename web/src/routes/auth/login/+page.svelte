<script lang="ts">
  import AuthPageLayout from '#lib/components/layouts/AuthPageLayout.svelte';
  import { eventManager } from '#lib/managers/event-manager.svelte.ts';
  import { createMutation, createPreloadedQuery } from '#lib/queries/client.ts';
  import { getPublicConfigQuery } from '#lib/queries/config-public.query.ts';
  import { finishOAuthMutation } from '#lib/queries/oauth.query.ts';
  import { Route } from '#lib/route.ts';
  import { oauth } from '#lib/utils.ts';
  import { getServerErrorMessage, handleError } from '#lib/utils/handle-error.ts';
  import type { LoginResponseDto } from '@immich/sdk';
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
  let oauthLoading = $state(true);

  const query = createPreloadedQuery(getPublicConfigQuery);
  const publicConfig = $derived(query.data);

  const oauthLogin = createMutation(() => ({
    ...finishOAuthMutation(),
    onSuccess: (user) => (user.isOnboarded ? onSuccess(user) : onOnboarding()),
    onError: (error) => {
      oauthError = getServerErrorMessage(error) || $t('errors.unable_to_complete_oauth_login');
      oauthLoading = false;
    },
  }));

  const onSuccess = async (user: LoginResponseDto) => {
    await goto(data.continueUrl, { refreshAll: true });
    eventManager.emit('AuthLogin', user);
  };

  const onOnboarding = () => goto(Route.onboarding());

  onMount(async () => {
    if (!publicConfig.oauth.enabled) {
      oauthLoading = false;
      return;
    }

    if (oauth.isCallback(location)) {
      oauthLogin.mutate([{ oAuthCallbackDto: { url: location.href } }]);
      return;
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
    const response = await oauth.authorize(location);
    if (!response) {
      oauthLoading = false;
      oauthError = $t('errors.unable_to_login_with_oauth');
    }
  };
</script>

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
        loading={oauthLoading}
        disabled={oauthLoading}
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
