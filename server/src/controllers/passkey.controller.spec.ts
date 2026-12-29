import request from 'supertest';
import { PasskeyController } from 'src/controllers/passkey.controller.js';
import { PasskeyService } from 'src/services/passkey.service.js';
import { factory } from 'test/small.factory.js';
import { ControllerContext, controllerSetup, mockBaseService } from 'test/utils.js';

describe(PasskeyController.name, () => {
  let ctx: ControllerContext;
  const service = mockBaseService(PasskeyService);

  beforeAll(async () => {
    ctx = await controllerSetup(PasskeyController, [{ provide: PasskeyService, useValue: service }]);
    return () => ctx.close();
  });

  beforeEach(() => {
    service.resetAllMocks();
    ctx.reset();
  });

  it.each([
    ['post', '/passkeys/registration/start'],
    ['post', '/passkeys/registration/finish'],
    ['post', '/passkeys/authentication/start'],
    ['post', '/passkeys/authentication/finish'],
    ['get', '/passkeys'],
    ['get', `/passkeys/${factory.uuid()}`],
    ['patch', `/passkeys/${factory.uuid()}`],
    ['delete', `/passkeys/${factory.uuid()}`],
  ] as const)('should refuse %s %s before authentication', async (method, path) => {
    const { status } = await request(ctx.getHttpServer())[method](path);
    expect(status).toBe(403);
    expect(ctx.authenticate).not.toHaveBeenCalled();
  });
});
