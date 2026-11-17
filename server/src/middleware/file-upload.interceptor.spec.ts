import { BadRequestException, CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageCore } from 'src/cores/storage.core.js';
import { RouteKey } from 'src/enum.js';
import { FileUploadInterceptor } from 'src/middleware/file-upload.interceptor.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import { AssetMediaService } from 'src/services/asset-media.service.js';
import { resetUsageCache } from 'src/utils/privohub-quota.js';

const GB = 1000 ** 3;

const mockUsage = (totalBytes: number, usedBytes: number) =>
  vi.spyOn(fs, 'statfs').mockResolvedValue({
    bsize: 1,
    blocks: totalBytes,
    bavail: totalBytes - usedBytes,
  } as Awaited<ReturnType<typeof fs.statfs>>);

const setup = () => {
  const reflect = { get: vi.fn().mockReturnValue(RouteKey.Asset) } as unknown as Reflector;
  const assetService = {
    canUploadFile: vi.fn(),
    getUploadFolder: vi.fn(),
    getUploadFilename: vi.fn(),
    onUploadError: vi.fn(),
  };
  const storageRepository = { createWriteStream: vi.fn() };
  const logger = { setContext: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() };
  const interceptor = new FileUploadInterceptor(
    reflect,
    assetService as unknown as AssetMediaService,
    storageRepository as unknown as StorageRepository,
    logger as unknown as LoggingRepository,
  );
  return { interceptor, assetService, logger };
};

const contextFor = (request: object) =>
  ({
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
    getClass: () => class {},
  }) as unknown as ExecutionContext;

const next = { handle: vi.fn() } as unknown as CallHandler;

describe(FileUploadInterceptor.name, () => {
  beforeEach(() => {
    StorageCore.setMediaLocation('/data');
    resetUsageCache();
    vi.stubEnv('PRIVOHUB_QUOTA_BYTES', String(15 * GB));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('plan space, before anything is written', () => {
    it('refuses an upload larger than what is left, with the quota message', async () => {
      mockUsage(15 * GB, 14 * GB);
      const { interceptor, assetService } = setup();
      const request = { headers: { 'content-length': String(2 * GB) } };

      const result = interceptor.intercept(contextFor(request), next);

      await expect(result).rejects.toBeInstanceOf(BadRequestException);
      await expect(result).rejects.toThrow('Quota has been exceeded!');
      expect(assetService.getUploadFolder).not.toHaveBeenCalled();
    });

    it('refuses a chunked upload (no length) on a full dataset', async () => {
      mockUsage(15 * GB, 15 * GB);
      const { interceptor } = setup();

      await expect(interceptor.intercept(contextFor({ headers: {} }), next)).rejects.toThrow(
        'Quota has been exceeded!',
      );
    });

    it('lets an upload that fits through to the file handler', async () => {
      mockUsage(15 * GB, 14 * GB);
      const { interceptor } = setup();
      const requirePlanSpace = (
        interceptor as unknown as { requirePlanSpace: (r: object) => Promise<void> }
      ).requirePlanSpace.bind(interceptor);

      await expect(requirePlanSpace({ headers: { 'content-length': String(GB / 2) } })).resolves.toBeUndefined();
    });

    it('does nothing when the feature is off', async () => {
      vi.stubEnv('PRIVOHUB_QUOTA_BYTES', '');
      const statfs = mockUsage(15 * GB, 15 * GB);
      const { interceptor } = setup();
      const requirePlanSpace = (
        interceptor as unknown as { requirePlanSpace: (r: object) => Promise<void> }
      ).requirePlanSpace.bind(interceptor);

      await expect(requirePlanSpace({ headers: { 'content-length': String(20 * GB) } })).resolves.toBeUndefined();
      expect(statfs).not.toHaveBeenCalled();
    });
  });

  describe('a failed upload', () => {
    it('logs a failed cleanup instead of crashing on it', async () => {
      const { interceptor, assetService, logger } = setup();
      assetService.onUploadError.mockRejectedValue(new Error('ENOENT'));
      assetService.getUploadFolder.mockImplementation(() => {
        throw new Error('stop after registering the error handler');
      });
      const request = new EventEmitter();
      const handleFile = (
        interceptor as unknown as { handleFile: (r: object, f: object, cb: () => void) => void }
      ).handleFile.bind(interceptor);

      handleFile(request, { fieldname: 'assetData', stream: new EventEmitter() }, () => {});
      request.emit('error', new Error('EDQUOT'));
      await vi.waitFor(() => expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('ENOENT')));
    });
  });
});
