import express from 'express';
import expressAsyncHandler from 'express-async-handler';
import { isAdmin, isAuth } from '../utils.js';

const VALID_PERIODS = new Set(['1h', '24h', '7d', '14d', '30d']);

const analyticsRouter = express.Router();

/**
 * @swagger
 * /analytics/visitors:
 *   get:
 *     summary: Get page views for a period (admin only)
 *     tags: [Analytics]
 *     parameters:
 *       - in: query
 *         name: period
 *         schema: { type: string, enum: [1h, 24h, 7d, 14d, 30d], default: 7d }
 *         description: Time period for counting page views
 *     responses:
 *       200:
 *         description: Page view count
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 count: { type: integer, example: 268 }
 *       400:
 *         description: Invalid period
 *       503:
 *         description: Sentry not configured
 *       502:
 *         description: Sentry request failed
 */
analyticsRouter.get(
  '/visitors',
  isAuth,
  isAdmin,
  expressAsyncHandler(async (req, res) => {
    const period = req.query.period ?? '7d';

    if (!VALID_PERIODS.has(period)) {
      return res.status(400).json({ error: 'Invalid period' });
    }

    const { SENTRY_AUTH_TOKEN, SENTRY_ORG, SENTRY_BASE_URL } = process.env;

    if (!SENTRY_AUTH_TOKEN || !SENTRY_ORG || !SENTRY_BASE_URL) {
      return res.status(503).json({ error: 'Sentry not configured' });
    }

    const url = new URL(`${SENTRY_BASE_URL}/api/0/organizations/${SENTRY_ORG}/events/`);
    url.searchParams.set('dataset', 'spans');
    url.searchParams.set('field', 'count()');
    url.searchParams.set('per_page', '50');
    url.searchParams.set('project', '-1');
    url.searchParams.set('query', 'span.op:pageload');
    url.searchParams.set('statsPeriod', period);
    url.searchParams.set('sort', '-count');
    url.searchParams.set('sampling', 'NORMAL');

    const response = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${SENTRY_AUTH_TOKEN}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      return res.status(502).json({ error: 'Sentry request failed' });
    }

    const data = await response.json();
    const count = data?.data?.[0]?.['count()'] ?? 0;
    res.json({ count });
  })
);

export default analyticsRouter;
