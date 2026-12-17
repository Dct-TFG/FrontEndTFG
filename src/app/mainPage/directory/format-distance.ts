export function formatDistance(km: number, locale: string): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(km)} km`;
}
