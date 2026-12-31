import type { Server } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from '../common/errors/index.js';
import { errorHandler, notFoundHandler } from './error-handler.js';
import { requestIdMiddleware } from './request-id.js';
import { validate } from './validate.js';

let server: Server;
let baseUrl = '';

beforeAll(async () => {
  const app = express();
  app.use(requestIdMiddleware);
  app.use(express.json());
  app.get('/app-error', () => {
    throw new AppError('DRIVE_NOT_FOUND', '行程不存在', 404, { driveId: 1 });
  });
  app.get('/zod', validate({ query: z.object({ from: z.string().min(1) }) }), (req, res) => {
    res.json({ validated: req.validated.query });
  });
  app.get('/boom', () => {
    throw new Error('unexpected');
  });
  app.use(notFoundHandler);
  app.use(errorHandler);

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('无法获取测试服务端口');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe('errorHandler', () => {
  it('将 AppError 转为统一失败响应', async () => {
    const response = await fetch(`${baseUrl}/app-error`);
    expect(response.status).toBe(404);
    const body = (await response.json()) as {
      code: string;
      message: string;
      details: { driveId: number };
    };
    expect(body.code).toBe('DRIVE_NOT_FOUND');
    expect(body.message).toBe('行程不存在');
    expect(body.details.driveId).toBe(1);
  });

  it('将 ZodError 转为 400 VALIDATION_ERROR', async () => {
    const response = await fetch(`${baseUrl}/zod`);
    expect(response.status).toBe(400);
    const body = (await response.json()) as { code: string; details: { issues: unknown[] } };
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.details.issues.length).toBeGreaterThan(0);
  });

  it('校验通过后写入 req.validated', async () => {
    const response = await fetch(`${baseUrl}/zod?from=2026-12-17T00:00:00Z`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { validated: { from: string } };
    expect(body.validated.from).toBe('2026-12-17T00:00:00Z');
  });

  it('将未知错误转为 500 INTERNAL_ERROR 且不泄露细节', async () => {
    const response = await fetch(`${baseUrl}/boom`);
    expect(response.status).toBe(500);
    const body = (await response.json()) as { code: string; message: string };
    expect(body.code).toBe('INTERNAL_ERROR');
    expect(body.message).not.toContain('unexpected');
  });
});
