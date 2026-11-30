import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import mongoose from 'mongoose';
import request from 'supertest';
import { clearAuthCollections, createAdminSession } from './helpers/adminSession.js';

let app;
let adminCookie;
let fetchSpy;
const sentryEnv = ['SENTRY_AUTH_TOKEN', 'SENTRY_ORG', 'SENTRY_BASE_URL'];
const originalEnv = Object.fromEntries(sentryEnv.map((key) => [key, process.env[key]]));

beforeAll(async () => {
  const { createApp } = await import('../createApp.js');
  app = await createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
});

beforeEach(async () => {
  await clearAuthCollections();
  adminCookie = await createAdminSession();
  process.env.SENTRY_AUTH_TOKEN = 'test-sentry-token';
  process.env.SENTRY_ORG = 'test-org';
  process.env.SENTRY_BASE_URL = 'https://sentry.example.com';
  fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({ data: [{ 'count()': 268 }] }),
  });
});

afterEach(() => {
  fetchSpy.mockRestore();
  for (const key of sentryEnv) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

describe('Analytics page views', () => {
  it('counts pageload spans for the requested period', async () => {
    const res = await request(app)
      .get('/api/analytics/visitors?period=30d')
      .set('Cookie', adminCookie);

    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const url = new URL(fetchSpy.mock.calls[0][0]);
    expect(url.searchParams.get('query')).toBe('span.op:pageload');
    expect(url.searchParams.get('field')).toBe('count()');
    expect(url.searchParams.get('statsPeriod')).toBe('30d');
    expect(url.searchParams.get('sort')).toBe('-count');
    expect(res.body).toEqual({ count: 268 });
  });

  it('rejects an invalid period', async () => {
    const res = await request(app)
      .get('/api/analytics/visitors?period=invalid')
      .set('Cookie', adminCookie);

    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated requests', async () => {
    const res = await request(app).get('/api/analytics/visitors?period=30d');

    expect(res.status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('defaults to seven days and zero when no count is returned', async () => {
    fetchSpy.mockResolvedValue({ ok: true, json: async () => ({ data: [] }) });
    const res = await request(app).get('/api/analytics/visitors').set('Cookie', adminCookie);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ count: 0 });
    expect(new URL(fetchSpy.mock.calls[0][0]).searchParams.get('statsPeriod')).toBe('7d');
  });

  it('returns 503 when Sentry is unconfigured', async () => {
    delete process.env.SENTRY_AUTH_TOKEN;
    const res = await request(app).get('/api/analytics/visitors').set('Cookie', adminCookie);

    expect(res.status).toBe(503);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns 502 when Sentry rejects the request', async () => {
    fetchSpy.mockResolvedValue({ ok: false });
    const res = await request(app).get('/api/analytics/visitors').set('Cookie', adminCookie);

    expect(res.status).toBe(502);
  });
});
