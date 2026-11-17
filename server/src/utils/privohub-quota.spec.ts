import fs from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageCore } from 'src/cores/storage.core.js';
import { QUOTA_EXCEEDED_MESSAGE, exceedsQuota, getQuotaBytes, resetUsageCache } from 'src/utils/privohub-quota.js';

const GB = 1000 ** 3;

// statfs as the NFS mount of a ZFS dataset reports it: total = the refquota,
// avail = what the refquota leaves free.
const mockUsage = (totalBytes: number, usedBytes: number) =>
  vi.spyOn(fs, 'statfs').mockResolvedValue({
    bsize: 1,
    blocks: totalBytes,
    bavail: totalBytes - usedBytes,
  } as Awaited<ReturnType<typeof fs.statfs>>);

describe('privohub-quota', () => {
  beforeEach(() => {
    StorageCore.setMediaLocation('/data');
    resetUsageCache();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('keeps the message the mobile app matches on', () => {
    expect(QUOTA_EXCEEDED_MESSAGE).toBe('Quota has been exceeded!');
  });

  it('is off without PRIVOHUB_QUOTA_BYTES', async () => {
    vi.stubEnv('PRIVOHUB_QUOTA_BYTES', '');
    const statfs = mockUsage(15 * GB, 15 * GB);
    expect(getQuotaBytes()).toBe(0);
    await expect(exceedsQuota(10 * GB)).resolves.toBe(false);
    expect(statfs).not.toHaveBeenCalled();
  });

  it('allows what fits and refuses what does not', async () => {
    vi.stubEnv('PRIVOHUB_QUOTA_BYTES', String(15 * GB));
    mockUsage(15 * GB, 14 * GB);
    await expect(exceedsQuota(GB)).resolves.toBe(false);
    await expect(exceedsQuota(GB + 1)).resolves.toBe(true);
  });

  it('refuses even one byte on a full dataset', async () => {
    vi.stubEnv('PRIVOHUB_QUOTA_BYTES', String(15 * GB));
    mockUsage(15 * GB, 15 * GB);
    await expect(exceedsQuota(1)).resolves.toBe(true);
  });
});
