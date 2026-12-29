import request from 'supertest';
import { AssetUploadController } from 'src/controllers/asset-upload.controller.js';
import { AssetUploadService } from 'src/services/asset-upload.service.js';
import { factory } from 'test/small.factory.js';
import { ControllerContext, controllerSetup, mockBaseService } from 'test/utils.js';

describe(AssetUploadController.name, () => {
  let ctx: ControllerContext;
  const service = mockBaseService(AssetUploadService);

  beforeAll(async () => {
    ctx = await controllerSetup(AssetUploadController, [{ provide: AssetUploadService, useValue: service }]);
    return () => ctx.close();
  });

  beforeEach(() => {
    service.resetAllMocks();
    ctx.reset();
  });

  it.each([
    ['options', '/uploads'],
    ['post', '/uploads'],
    ['get', `/uploads/${factory.uuid()}`],
    ['patch', `/uploads/${factory.uuid()}`],
    ['put', `/uploads/${factory.uuid()}/sidecar`],
    ['delete', `/uploads/${factory.uuid()}`],
  ] as const)('should refuse %s %s before authentication', async (method, path) => {
    const { status } = await request(ctx.getHttpServer())[method](path);
    expect(status).toBe(403);
    expect(ctx.authenticate).not.toHaveBeenCalled();
  });
});
