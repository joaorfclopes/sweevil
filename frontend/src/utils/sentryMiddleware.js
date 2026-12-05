import * as Sentry from '@sentry/react';
import { PRODUCT_CATEGORY_DELETE_FAIL } from '../constants/productCategoryConstants';

export const sentryMiddleware = () => (next) => (action) => {
  if (typeof action.type === 'string' && action.type.endsWith('_FAIL') && action.payload) {
    if (
      action.statusCode !== 404 &&
      !(action.type === PRODUCT_CATEGORY_DELETE_FAIL && action.statusCode === 400)
    ) {
      Sentry.captureMessage(`Redux: ${action.type}`, {
        level: 'error',
        extra: { payload: action.payload },
      });
    }
  }
  return next(action);
};
