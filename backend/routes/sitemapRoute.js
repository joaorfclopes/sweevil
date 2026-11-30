import express from 'express';
import expressAsyncHandler from 'express-async-handler';
import Product from '../models/productModel.js';

const sitemapRouter = express.Router();

const escapeXml = (value) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&apos;',
      })[character]
  );

sitemapRouter.get(
  '/',
  expressAsyncHandler(async (_req, res) => {
    const baseUrl = `https://${process.env.APP_DOMAIN}`;
    const paths = [
      '/',
      '/shop',
      ...(process.env.ENABLE_BOOKING === 'true' ? ['/booking'] : []),
      '/terms-and-conditions',
      '/privacy-policy',
      '/cookie-policy',
      '/right-of-withdrawal',
      '/returns-policy',
    ];
    const products = await Product.find({
      visible: true,
      slug: { $exists: true, $nin: ['', null] },
    })
      .select('slug updatedAt')
      .lean();
    const urls = paths.map((path) => `<url><loc>${escapeXml(baseUrl + path)}</loc></url>`);
    for (const product of products) {
      urls.push(
        `<url><loc>${escapeXml(`${baseUrl}/shop/product/${product.slug}`)}</loc><lastmod>${product.updatedAt.toISOString().slice(0, 10)}</lastmod></url>`
      );
    }
    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`
      );
  })
);

export default sitemapRouter;
