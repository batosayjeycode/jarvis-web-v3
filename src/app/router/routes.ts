import type { RouteComponent, RouteRecordRaw } from 'vue-router';
import type { PermissionPair } from '@/platform/rbac';
import { homeView } from '@/features/home';
import { changePasswordView } from '@/features/auth';
import { contributionDashboardView } from '@/features/contribution-dashboard';
import { sameStoreSalesGrowthView } from '@/features/same-store-sales-growth';
import { socoProductView } from '@/features/soco-product';
import { productWishlistView } from '@/features/product-wishlist';
import { sinclairFootfallView } from '@/features/sinclair-footfall';
import { socoDashboardView } from '@/features/soco-dashboard';
import { searchReportView } from '@/features/search-report';
import { exportReportView } from '@/features/export-report';
import { rolePermissionMenuView } from '@/features/role-permission-menu';
import { permissionView } from '@/features/permission';
import { googleServiceView } from '@/features/google-service';
import { b2cSalesView } from '@/features/b2c-sales';
import table from './route-table.generated.json';

export interface Breadcrumb {
  name: string;
  link?: string;
}

declare module 'vue-router' {
  interface RouteMeta {
    /** null/[] = any logged-in user; otherwise any-of (spec 02 §4). */
    permission?: readonly PermissionPair[] | null;
    breadcrumb?: readonly Breadcrumb[];
    /** Not rebuilt in v3 yet: opens in the legacy app. */
    legacy?: boolean;
  }
}

/** Route names rebuilt in v3. Everything else opens in the legacy app (coexistence, ADR-009). */
const REBUILT: Readonly<Record<string, () => Promise<RouteComponent>>> = {
  home: homeView,
  ChangePassword: changePasswordView,
  ContributionDashboard: contributionDashboardView,
  SameStoreSalesGrowth: sameStoreSalesGrowthView,
  SocoProduct: socoProductView,
  B2CProductWishlist: productWishlistView,
  SinclairFootfall: sinclairFootfallView,
  SocoDashboard: socoDashboardView,
  AllSociollaSearchReport: searchReportView,
  AllSociollaExportReport: exportReportView,
  GcUserRolePermissionMenu: rolePermissionMenuView,
  GcPermission: permissionView,
  GoogleService: googleServiceView,
  B2CSociollaSalesNew: b2cSalesView,
};

interface TableRoute {
  name: string | null;
  path: string;
  permission: string[][] | null;
  breadcrumb: Breadcrumb[];
  redirect: { path: string; query?: Record<string, string> } | null;
  redirectPreservesQuery: boolean;
}

const legacyRedirect = (): Promise<RouteComponent> => import('./LegacyRedirect.vue');
const notFound = (): Promise<RouteComponent> => import('@/app/shell/NotFoundPage.vue');

export function buildRoutes(routes: readonly TableRoute[] = table.routes): RouteRecordRaw[] {
  return routes.map((r): RouteRecordRaw => {
    if (r.path === '*') return { path: '/:pathMatch(.*)*', name: r.name ?? 'notFound', component: notFound };
    if (r.redirect) {
      const target = r.redirect;
      return {
        path: r.path,
        redirect: (to) => ({
          path: target.path,
          query: { ...(r.redirectPreservesQuery ? to.query : {}), ...target.query },
        }),
      };
    }
    const view = r.name ? REBUILT[r.name] : undefined;
    return {
      path: r.path,
      ...(r.name ? { name: r.name } : {}),
      component: view ?? legacyRedirect,
      meta: {
        permission: r.permission as PermissionPair[] | null,
        breadcrumb: r.breadcrumb,
        legacy: !view,
      },
    };
  });
}
