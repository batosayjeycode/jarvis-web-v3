// B2C Product Wishlist feature (P3-PAGE-15). The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const productWishlistView = (): Promise<RouteComponent> => import('./views/ProductWishlistPage.vue');
