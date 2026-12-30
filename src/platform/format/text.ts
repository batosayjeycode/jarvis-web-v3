// Text helpers shared by features.

/** Legacy lodash `startCase` for labels made from raw values (`google_ads` → `Google Ads`, `operatingSystem` → `Operating System`). */
export function startCase(value: string): string {
  return value
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z\d]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
