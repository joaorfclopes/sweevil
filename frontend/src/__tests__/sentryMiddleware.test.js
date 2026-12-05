import * as Sentry from '@sentry/react';
import {
  PRODUCT_CATEGORY_DELETE_FAIL,
  PRODUCT_CATEGORY_UPDATE_FAIL,
} from '../constants/productCategoryConstants';
import { sentryMiddleware } from '../utils/sentryMiddleware';

vi.mock('@sentry/react', () => ({ captureMessage: vi.fn() }));

describe('sentryMiddleware', () => {
  const next = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('forwards category deletion failures with status 400 without reporting them', () => {
    const action = {
      type: PRODUCT_CATEGORY_DELETE_FAIL,
      payload: 'Category is in use',
      statusCode: 400,
    };

    sentryMiddleware()(next)(action);

    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(action);
  });

  it.each([500, undefined])('reports category deletion failures with status %s', (statusCode) => {
    const action = { type: PRODUCT_CATEGORY_DELETE_FAIL, payload: 'Error', statusCode };

    sentryMiddleware()(next)(action);

    expect(Sentry.captureMessage).toHaveBeenCalledWith('Redux: PRODUCT_CATEGORY_DELETE_FAIL', {
      level: 'error',
      extra: { payload: 'Error' },
    });
  });

  it('reports other failures with status 400', () => {
    sentryMiddleware()(next)({
      type: PRODUCT_CATEGORY_UPDATE_FAIL,
      payload: 'Error',
      statusCode: 400,
    });

    expect(Sentry.captureMessage).toHaveBeenCalledWith('Redux: PRODUCT_CATEGORY_UPDATE_FAIL', {
      level: 'error',
      extra: { payload: 'Error' },
    });
  });

  it('does not report failures with status 404', () => {
    sentryMiddleware()(next)({
      type: PRODUCT_CATEGORY_UPDATE_FAIL,
      payload: 'Error',
      statusCode: 404,
    });

    expect(Sentry.captureMessage).not.toHaveBeenCalled();
  });
});
