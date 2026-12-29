import { cloneDeep } from 'lodash-es';
import request from 'supertest';
import { ConfigAdminController } from 'src/controllers/config-admin.controller.js';
import { ConfigPublicController } from 'src/controllers/config-public.controller.js';
import { ConfigUserController } from 'src/controllers/config-user.controller.js';
import { defaults, mapPublicConfig, mapUserConfig } from 'src/dtos/config.dto.js';
import { StorageTemplateService } from 'src/services/storage-template.service.js';
import { SystemConfigService } from 'src/services/system-config.service.js';
import { errorDto } from 'test/medium/responses.js';
import { ControllerContext, controllerSetup, mockBaseService } from 'test/utils.js';

/** Returns a full config that passes Zod validation (required URLs and min lengths). */
function validConfig() {
  const config = cloneDeep(defaults) as typeof defaults & {
    oauth: { mobileRedirectUri: string };
    notifications: { smtp: { from: string; transport: { host: string } } };
    server: { externalDomain: string };
  };
  config.oauth.mobileRedirectUri ||= 'https://example.com';
  config.server.externalDomain ||= 'https://example.com';
  config.notifications.smtp.from ||= 'noreply@example.com';
  config.notifications.smtp.transport.host ||= 'localhost';
  return config;
}

describe('config controllers', () => {
  let ctx: ControllerContext;
  const service = mockBaseService(SystemConfigService);
  const storageTemplateService = mockBaseService(StorageTemplateService);

  beforeAll(async () => {
    ctx = await controllerSetup(
      [ConfigAdminController, ConfigUserController, ConfigPublicController],
      [
        { provide: SystemConfigService, useValue: service },
        { provide: StorageTemplateService, useValue: storageTemplateService },
      ],
    );
    return () => ctx.close();
  });

  beforeEach(() => {
    service.resetAllMocks();
    storageTemplateService.resetAllMocks();
    ctx.reset();
  });

  describe('GET /admin/config', () => {
    it('should return the full config', async () => {
      service.getAdminConfig.mockResolvedValue(validConfig());

      const { status, body } = await request(ctx.getHttpServer()).get('/admin/config');

      expect(status).toBe(200);
      expect(body.oauth.clientSecret).toBeDefined();
      expect(body.job.thumbnailGeneration).toBeDefined();
    });
  });

  describe('GET /admin/config/fields', () => {
    it('should be refused before authentication', async () => {
      const { status } = await request(ctx.getHttpServer()).get('/admin/config/fields');
      expect(status).toBe(403);
      expect(ctx.authenticate).not.toHaveBeenCalled();
    });
  });

  describe.each(['put', 'patch'] as const)('%s /admin/config', (method) => {
    it('should save only the editable settings and hide credentials', async () => {
      const current = validConfig();
      current.oauth.clientSecret = 'client-secret';
      service.getAdminConfig.mockResolvedValue(current);
      service.updateAdminConfig.mockImplementation((dto) => Promise.resolve(dto));
      const requested = validConfig();
      requested.map.enabled = !current.map.enabled;
      requested.passwordLogin.enabled = !current.passwordLogin.enabled;

      const { status, body } = await request(ctx.getHttpServer())[method]('/admin/config').send(requested);

      expect(status).toBe(200);
      const saved = service.updateAdminConfig.mock.calls[0][0];
      expect(saved.map.enabled).toBe(requested.map.enabled);
      expect(saved.passwordLogin.enabled).toBe(current.passwordLogin.enabled);
      expect(saved.oauth.clientSecret).toBe('client-secret');
      expect(body.oauth.clientSecret).toBe('');
    });
  });

  describe('PUT /admin/config', () => {
    it('should accept a valid config', async () => {
      service.updateAdminConfig.mockImplementation((dto) => Promise.resolve(dto));

      const { status } = await request(ctx.getHttpServer()).put('/admin/config').send(validConfig());

      expect(status).toBe(200);
    });

    it('should reject an invalid config', async () => {
      const config = validConfig();
      config.nightlyTasks.startTime = 'invalid';

      const { status, body } = await request(ctx.getHttpServer()).put('/admin/config').send(config);

      expect(status).toBe(400);
      expect(body).toEqual(
        errorDto.validationError([
          {
            path: ['nightlyTasks', 'startTime'],
            message: 'Invalid input: expected string in HH:MM format, received string',
          },
        ]),
      );
      expect(service.updateAdminConfig).not.toHaveBeenCalled();
    });
  });

  describe('POST /admin/config/storage-template/preview', () => {
    it('should be refused before authentication', async () => {
      const { status } = await request(ctx.getHttpServer())
        .post('/admin/config/storage-template/preview')
        .send({ template: '{{y}}/{{filename}}' });
      expect(status).toBe(403);
      expect(ctx.authenticate).not.toHaveBeenCalled();
    });
  });

  describe('GET /config', () => {
    it('should return the properties visible to logged in users', async () => {
      service.getUserConfig.mockResolvedValue(mapUserConfig(validConfig()));

      const { status, body } = await request(ctx.getHttpServer()).get('/config');

      expect(status).toBe(200);
      expect(body.image).toEqual({
        thumbnail: { size: defaults.image.thumbnail.size },
        preview: { size: defaults.image.preview.size },
        fullsize: { enabled: defaults.image.fullsize.enabled },
      });
      expect(body.oauth.clientSecret).toBeUndefined();
      expect(body.job).toBeUndefined();
    });
  });

  describe('GET /public/config', () => {
    it('should return the properties visible to everyone', async () => {
      service.getPublicConfig.mockResolvedValue(mapPublicConfig(validConfig()));

      const { status, body } = await request(ctx.getHttpServer()).get('/public/config');

      expect(status).toBe(200);
      expect(body.server).toEqual({ loginPageMessage: defaults.server.loginPageMessage });
      expect(body.oauth).toEqual({
        autoLaunch: defaults.oauth.autoLaunch,
        buttonText: defaults.oauth.buttonText,
        enabled: defaults.oauth.enabled,
      });
      expect(body.image).toBeUndefined();
      expect(body.trash).toBeUndefined();
    });
  });
});
