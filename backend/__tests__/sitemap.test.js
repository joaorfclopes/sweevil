import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import mongoose from 'mongoose';
import request from 'supertest';
import Product from '../models/productModel.js';

let app;
const originalBooking = process.env.ENABLE_BOOKING;

beforeAll(async () => {
  const { createApp } = await import('../createApp.js');
  app = await createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
});

beforeEach(async () => {
  await Product.deleteMany({});
  process.env.ENABLE_BOOKING = 'false';
});

afterEach(() => {
  if (originalBooking === undefined) delete process.env.ENABLE_BOOKING;
  else process.env.ENABLE_BOOKING = originalBooking;
});

describe('Sitemap', () => {
  it('serves XML with public pages and visible products with last modification dates', async () => {
    const visible = await Product.create({
      name: 'Visible product',
      visible: true,
      slug: 'visible-product',
    });
    await Product.create({ name: 'Hidden product', visible: false, slug: 'hidden-product' });
    await Product.create({ name: 'No slug product', visible: true });
    await Product.create({ name: 'Empty slug product', visible: true, slug: '' });

    const res = await request(app).get('/sitemap.xml');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/xml/);
    expect(res.text).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    for (const path of [
      '/',
      '/shop',
      '/terms-and-conditions',
      '/privacy-policy',
      '/cookie-policy',
      '/right-of-withdrawal',
      '/returns-policy',
    ]) {
      expect(res.text).toContain(`<loc>https://localhost${path}</loc>`);
    }
    expect(res.text).toContain(
      `<url><loc>https://localhost/shop/product/visible-product</loc><lastmod>${visible.updatedAt.toISOString().slice(0, 10)}</lastmod></url>`
    );
    expect(res.text).not.toContain('hidden-product');
    expect(res.text).not.toContain('/shop/product/undefined');
    expect(res.text).not.toContain('/shop/product/</loc>');
    for (const path of ['/cart', '/admin', '/signin', '/booking']) {
      expect(res.text).not.toContain(path);
    }
  });

  it('includes booking only when explicitly enabled', async () => {
    process.env.ENABLE_BOOKING = 'true';
    const enabled = await request(app).get('/sitemap.xml');
    expect(enabled.status).toBe(200);
    expect(enabled.text).toContain('<loc>https://localhost/booking</loc>');

    process.env.ENABLE_BOOKING = '1';
    const disabled = await request(app).get('/sitemap.xml');
    expect(disabled.status).toBe(200);
    expect(disabled.text).not.toContain('/booking');
  });

  it('escapes XML special characters in product slugs', async () => {
    await Product.create({ name: 'Special slug', visible: true, slug: `a&b<c>d"e'f` });
    const res = await request(app).get('/sitemap.xml');

    expect(res.status).toBe(200);
    expect(res.text).toContain(
      '<loc>https://localhost/shop/product/a&amp;b&lt;c&gt;d&quot;e&apos;f</loc>'
    );
  });
});
