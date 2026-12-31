import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';

let server: Server;
let baseUrl = '';

beforeAll(async () => {
  const app = createApp();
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

describe('app', () => {
  it('GET /api/v1/health 返回统一成功包络与 requestId', async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      code: number;
      message: string;
      data: { status: string };
      requestId: string;
    };
    expect(body.code).toBe(0);
    expect(body.message).toBe('ok');
    expect(body.data.status).toBe('ok');
    expect(body.requestId).toBeTruthy();
    expect(response.headers.get('x-request-id')).toBe(body.requestId);
  });

  it('透传合法的 x-request-id', async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'x-request-id': 'test-request-0001' },
    });
    const body = (await response.json()) as { requestId: string };
    expect(body.requestId).toBe('test-request-0001');
  });

  it('未知路由返回 404 统一失败包络', async () => {
    const response = await fetch(`${baseUrl}/api/v1/not-exists`);
    expect(response.status).toBe(404);
    const body = (await response.json()) as { code: string; requestId: string };
    expect(body.code).toBe('NOT_FOUND');
    expect(body.requestId).toBeTruthy();
  });
});
