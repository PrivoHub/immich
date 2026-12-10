import request from 'supertest';
import { NotificationAdminController } from 'src/controllers/notification-admin.controller.js';
import { NotificationAdminService } from 'src/services/notification-admin.service.js';
import { factory } from 'test/small.factory.js';
import { ControllerContext, controllerSetup, mockBaseService } from 'test/utils.js';

describe(NotificationAdminController.name, () => {
  let ctx: ControllerContext;
  const service = mockBaseService(NotificationAdminService);

  beforeAll(async () => {
    ctx = await controllerSetup(NotificationAdminController, [
      { provide: NotificationAdminService, useValue: service },
    ]);
    return () => ctx.close();
  });

  beforeEach(() => {
    service.resetAllMocks();
    ctx.reset();
  });

  describe('POST /admin/notifications', () => {
    it('should be refused', async () => {
      const { status } = await request(ctx.getHttpServer())
        .post(`/admin/notifications`)
        .send({ title: 'Test', userId: factory.uuid(), readAt: null });
      expect(status).toBe(403);
      expect(service.create).not.toHaveBeenCalled();
    });

    it('should be refused before authentication', async () => {
      const { status } = await request(ctx.getHttpServer())
        .post(`/admin/notifications`)
        .send({ title: 'Test', userId: factory.uuid() });
      expect(status).toBe(403);
      expect(ctx.authenticate).not.toHaveBeenCalled();
    });
  });

  describe('POST /admin/notifications/test-email', () => {
    it('should be refused before authentication', async () => {
      const { status } = await request(ctx.getHttpServer()).post(`/admin/notifications/test-email`).send({});
      expect(status).toBe(403);
      expect(ctx.authenticate).not.toHaveBeenCalled();
    });
  });

  describe('POST /admin/notifications/templates/:name', () => {
    it('should be refused before authentication', async () => {
      const { status } = await request(ctx.getHttpServer())
        .post(`/admin/notifications/templates/welcome`)
        .send({ template: '' });
      expect(status).toBe(403);
      expect(ctx.authenticate).not.toHaveBeenCalled();
    });
  });

  describe('POST /admin/notifications/templates/:name/preview', () => {
    it('should be refused before authentication', async () => {
      const { status } = await request(ctx.getHttpServer())
        .post(`/admin/notifications/templates/welcome/preview`)
        .send({ template: '' });
      expect(status).toBe(403);
      expect(ctx.authenticate).not.toHaveBeenCalled();
    });
  });

  describe('POST /admin/notifications/test-apprise', () => {
    it('should be refused before authentication', async () => {
      const { status } = await request(ctx.getHttpServer()).post('/admin/notifications/test-apprise').send({});
      expect(status).toBe(403);
      expect(ctx.authenticate).not.toHaveBeenCalled();
    });
  });
});
