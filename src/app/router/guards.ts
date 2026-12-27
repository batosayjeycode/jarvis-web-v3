import { isNavigationFailure, NavigationFailureType, type Router } from 'vue-router';
import { canEnterRoute } from '@/platform/rbac';
import type { SessionStore } from '@/app/session';

/**
 * Fail-closed (D-01): every navigation waits for the session, then checks `meta.permission`.
 * Logged-out users stay on the URL and App renders the login form (legacy semantics: no /login route).
 */
export function installGuards(router: Router, session: SessionStore): void {
  router.beforeEach(async (to) => {
    session.navigationStarted();
    session.setPendingRoute(to);
    try {
      await session.ready();
    } finally {
      session.setPendingRoute(undefined);
    }
    if (!session.state.loggedin) return true;
    return canEnterRoute(to.meta.permission, session.state.session) ? true : { path: '/404' };
  });

  router.afterEach((to, _from, failure) => {
    session.navigationEnded(isNavigationFailure(failure, NavigationFailureType.cancelled));
    if (to.query['isLoadAllData'] !== 'true') session.onNavigated();
  });
}
