import { activityCopy } from './activity';
import { analyticsCopy } from './analytics';
import { authCopy } from './auth';
import { commonCopy } from './common';
import { dashboardCopy } from './dashboard';
import { errorCopy, resolveCopyErrorMessage } from './errors';
import { profileCopy } from './profile';
import { recurringCopy } from './recurring';
import { splitsCopy } from './splits';

export const COPY = {
  common: commonCopy,
  errors: errorCopy,
  auth: authCopy,
  dashboard: dashboardCopy,
  activity: activityCopy,
  analytics: analyticsCopy,
  splits: splitsCopy,
  recurring: recurringCopy,
  profile: profileCopy,
} as const;

export { resolveCopyErrorMessage };
export type AppCopy = typeof COPY;
