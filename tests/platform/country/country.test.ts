import fixture from '../../fixtures/legacy/country.json';
import {
  COUNTRY_CONFIG,
  businessUnitFinal,
  businessUnitScope,
  businessUnitsLabel,
  countryFromHost,
  countryKeySuffix,
  countryLabel,
  countryOptions,
  countryTimezone,
  isOfflineBusinessUnit,
  isOfflineStorePlatform,
  isOnlineBusinessUnit,
  remapBusinessUnit,
} from '@/platform/country';

describe('countries match legacy (country.json)', () => {
  it('COUNTRY_CONFIG and options', () => {
    expect(COUNTRY_CONFIG).toEqual(fixture.countryConfig);
    expect(countryOptions()).toEqual(fixture.countriesOption);
  });

  it.each(Object.entries(fixture.byHost))('host %s', (_k, row) => {
    const code = countryFromHost(row.host);
    expect(code).toBe(row.getCountry);
    expect(countryTimezone(code)).toBe(row.getTimezone);
    expect(countryLabel(code)).toBe(row.getCountryLabel);
    expect(countryLabel('vn')).toBe(row.countryLabelVn);
    expect(countryLabel('xx')).toBe(row.countryLabelUnknown);
  });

  it.each(fixture.countryKeySuffix)('countryKeySuffix(arg=$arg) with active=$routeCountry', (row) => {
    expect(countryKeySuffix(row.arg, row.routeCountry)).toBe(row.suffix);
  });
});

describe('business units match legacy', () => {
  it.each(fixture.businessUnitClassification)('classification of $code', (row) => {
    expect(isOfflineBusinessUnit(row.code)).toBe(row.isOffline);
    expect(isOnlineBusinessUnit(row.code)).toBe(row.isOnline);
  });

  it.each(fixture.offlineStorePlatform)('offline store platform $platform', (row) => {
    expect(isOfflineStorePlatform(row.platform)).toBe(row.isOfflineStorePlatform);
  });

  it.each(fixture.businessUnitsLabel)('labels for $country on $path ($section)', (row) => {
    const ctx = { country: row.country, path: row.path, section: row.section };
    // Order matters (it is the display order), so compare entries, not objects.
    expect(Object.entries(businessUnitsLabel(ctx))).toEqual(Object.entries(row.labels));
    expect(Object.entries(businessUnitsLabel(ctx, true))).toEqual(Object.entries(row.labelsShowAll));
  });

  it.each(fixture.businessUnitFinalSingle)('remap $input on $country', (row) => {
    expect(remapBusinessUnit(row.input, row.country)).toBe(row.output);
  });

  it.each(fixture.businessUnitPermissionFilter)('grant "$permission" on $country', (row) => {
    const ctx = { country: row.country, path: '/b2c-sociolla/sales-new', section: null };
    const scope = businessUnitScope(row.permission, ctx);
    expect(scope.permissions).toEqual(row.businessUnitPermissions);
    expect(scope.perm).toBe(row.businessUnitPerm);
    expect(scope.filter).toEqual(row.businessUnitsFilter);
    expect(businessUnitFinal(scope.permissions, ctx)).toEqual(row.businessUnitFinalArray);
    expect(businessUnitFinal(scope.permissions, ctx, true)).toEqual(row.businessUnitFinalArrayShowAll);
  });
});
