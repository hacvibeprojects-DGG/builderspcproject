import { PAKISTAN_CITIES } from '../../utils/validators';

export const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
export const GMP_MAP_ID = 'DEMO_MAP_ID';

export const PAKISTAN_CITY_CENTERS: Record<string, { lat: number; lng: number; zoom: number }> = {
  Islamabad: { lat: 33.6844, lng: 73.0479, zoom: 12 },
  Lahore: { lat: 31.5204, lng: 74.3587, zoom: 12 },
  Karachi: { lat: 24.8607, lng: 67.0011, zoom: 12 },
  Rawalpindi: { lat: 33.5651, lng: 73.0169, zoom: 12 },
  Faisalabad: { lat: 31.4504, lng: 73.135, zoom: 12 },
  All: { lat: 30.3753, lng: 69.3451, zoom: 5 },
};

export function getCityCenter(city?: string): { lat: number; lng: number; zoom: number } {
  if (city && PAKISTAN_CITY_CENTERS[city]) {
    return PAKISTAN_CITY_CENTERS[city];
  }
  return PAKISTAN_CITY_CENTERS.Islamabad;
}

export function matchPakistaniCityFromText(text: string): string | undefined {
  const lower = text.toLowerCase();
  return PAKISTAN_CITIES.find((c) => lower.includes(c.toLowerCase()));
}

export function calculateHaversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Number((2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))).toFixed(1));
}

export function isMapsQuotaError(err: unknown): boolean {
  if (!err) return false;
  const msg =
    typeof err === 'string'
      ? err
      : err instanceof Error
      ? err.message
      : JSON.stringify(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}

export function triggerMapsQuotaBannerIfNeeded(err: unknown): boolean {
  if (isMapsQuotaError(err)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}
