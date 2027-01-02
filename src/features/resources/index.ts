// Shared option lists (legacy store/resources/v2). Supporting data only: never main page data.
export { fetchStores, storesQueryKey, type StoreOption } from './api/stores';
export {
  acquisitionSourcesQueryKey,
  citiesQueryKey,
  fetchAcquisitionSources,
  fetchCities,
  fetchProvinces,
  provincesQueryKey,
  type PlaceOption,
} from './api/places';
export { fetchTrackerSources, trackerSourcesQueryKey } from './api/tracker-sources';
export {
  brandsQueryKey,
  fetchBrands,
  fetchOrderTypes,
  fetchPlatforms,
  orderTypesQueryKey,
  platformsQueryKey,
  type BrandOption,
  type PlatformOption,
} from './api/sales-options';
