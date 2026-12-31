import { describe, expect, it } from 'vitest';
import { AppError } from '../../common/errors/index.js';
import { TeslaMateApiClient } from './client.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('TeslaMateApiClient', () => {
  it('requests vehicle status with bearer token', async () => {
    let seenUrl = '';
    let seenAuth: string | null = null;
    const client = new TeslaMateApiClient({
      baseUrl: 'http://teslamate.local:4000/',
      token: 'secret-token',
      fetchImpl: (async (
        input: Parameters<typeof fetch>[0],
        init?: Parameters<typeof fetch>[1],
      ) => {
        seenUrl = String(input);
        seenAuth = new Headers(init?.headers).get('authorization');
        return jsonResponse({ state: 'online' });
      }) as typeof fetch,
    });

    await expect(client.getVehicleStatus(7)).resolves.toEqual({ state: 'online' });
    expect(seenUrl).toBe('http://teslamate.local:4000/api/v1/cars/7/status');
    expect(seenAuth).toBe('Bearer secret-token');
  });

  it('maps network failure to UPSTREAM_UNAVAILABLE (502)', async () => {
    const client = new TeslaMateApiClient({
      baseUrl: 'http://teslamate.local:4000',
      fetchImpl: (async () => {
        throw new TypeError('fetch failed');
      }) as typeof fetch,
    });

    await expect(client.getVehicleStatus(1)).rejects.toMatchObject({
      code: 'UPSTREAM_UNAVAILABLE',
      httpStatus: 502,
    });
  });

  it('maps non-2xx to UPSTREAM_UNAVAILABLE', async () => {
    const client = new TeslaMateApiClient({
      baseUrl: 'http://teslamate.local:4000',
      fetchImpl: (async () => jsonResponse({ error: 'nope' }, 503)) as typeof fetch,
    });

    const error = await client.getVehicleStatus(1).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('UPSTREAM_UNAVAILABLE');
    expect((error as AppError).details).toMatchObject({ status: 503 });
  });

  it('maps invalid JSON to UPSTREAM_UNAVAILABLE', async () => {
    const client = new TeslaMateApiClient({
      baseUrl: 'http://teslamate.local:4000',
      fetchImpl: (async () => new Response('not-json', { status: 200 })) as typeof fetch,
    });

    await expect(client.getVehicleStatus(1)).rejects.toMatchObject({
      code: 'UPSTREAM_UNAVAILABLE',
    });
  });
});

describe('TeslaMateApiClient.sendCommand', () => {
  it('posts command path with JSON body', async () => {
    let seenUrl = '';
    let seenMethod = '';
    let seenBody = '';
    const client = new TeslaMateApiClient({
      baseUrl: 'http://teslamate.local:4000',
      fetchImpl: (async (
        input: Parameters<typeof fetch>[0],
        init?: Parameters<typeof fetch>[1],
      ) => {
        seenUrl = String(input);
        seenMethod = String(init?.method ?? '');
        seenBody = String(init?.body ?? '');
        return jsonResponse({ response: { result: true } });
      }) as typeof fetch,
    });

    await expect(client.sendCommand(1, 'set_charge_limit', { limit: 80 })).resolves.toEqual({
      response: { result: true },
    });
    expect(seenUrl).toBe('http://teslamate.local:4000/api/v1/cars/1/command/set_charge_limit');
    expect(seenMethod).toBe('POST');
    expect(JSON.parse(seenBody)).toEqual({ limit: 80 });
  });

  it('maps timeout to UPSTREAM_UNAVAILABLE with timeout reason', async () => {
    const client = new TeslaMateApiClient({
      baseUrl: 'http://teslamate.local:4000',
      fetchImpl: (async () => {
        const error = new Error('The operation timed out');
        error.name = 'TimeoutError';
        throw error;
      }) as typeof fetch,
    });

    const error = await client.sendCommand(1, 'lock').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('UPSTREAM_UNAVAILABLE');
    expect((error as AppError).details).toMatchObject({ reason: 'timeout' });
  });
});
