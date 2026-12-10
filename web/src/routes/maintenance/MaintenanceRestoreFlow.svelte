<script lang="ts">
  import RestoreFlowAutoSelectBackup from './RestoreFlowAutoSelectBackup.svelte';
  import RestoreFlowDetectInstall from './RestoreFlowDetectInstall.svelte';
  import RestoreFlowIntro from './RestoreFlowIntro.svelte';
  import RestoreFlowSelectBackup from './RestoreFlowSelectBackup.svelte';

  type Props = {
    end: () => void;
    expectedVersion: string;
  };

  const { end, expectedVersion }: Props = $props();

  let stage: 'overview' | 'detect-install' | 'auto-select-backup' | 'select-backup' = $state('overview');
</script>

{#if stage === 'overview'}
  <RestoreFlowIntro flowToDatabase={() => (stage = 'detect-install')} {end} />
{:else if stage === 'detect-install'}
  <RestoreFlowDetectInstall next={() => (stage = 'select-backup')} previous={() => (stage = 'overview')} />
{:else if stage === 'select-backup'}
  <RestoreFlowSelectBackup previous={() => (stage = 'detect-install')} {end} {expectedVersion} />
{:else if stage === 'auto-select-backup'}
  <RestoreFlowAutoSelectBackup selectAnother={() => (stage = 'select-backup')} {end} {expectedVersion} />
{/if}
