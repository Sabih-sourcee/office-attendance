/** Star City Mobile Mall — from https://maps.app.goo.gl/dgeDMzh38DnEV8vK8 */
export const OFFICE_LOCATION = {
  lat: 24.8641572,
  lng: 67.0258401,
  name: "Star City Mobile Mall",
  mapsUrl: "https://maps.app.goo.gl/dgeDMzh38DnEV8vK8",
} as const;

/** Auto time-out when this far from the office. */
export const GEOFENCE_RADIUS_M = 100;

/** Earth radius in meters (WGS84 mean). */
const EARTH_RADIUS_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Great-circle distance between two WGS84 points in meters. */
export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return "—";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export type GeofencePermission = "prompt" | "granted" | "denied" | "unsupported";

export type GeofenceStatus = {
  permission: GeofencePermission;
  watching: boolean;
  inside: boolean | null;
  distanceM: number | null;
  accuracyM: number | null;
  error: string | null;
  lastUpdated: number | null;
};
