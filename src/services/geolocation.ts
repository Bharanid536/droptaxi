import { haversineMeters } from './trackingStorage';

export interface CityCoordinate {
  name: string;
  lat: number;
  lng: number;
}

// Accurate coordinates for all supported Avighna Travels service cities
export const SERVICE_CITY_COORDINATES: CityCoordinate[] = [
  { name: 'Chennai', lat: 13.0827, lng: 80.2707 },
  { name: 'Bangalore', lat: 12.9716, lng: 77.5946 },
  { name: 'Pondicherry', lat: 11.9416, lng: 79.8083 },
  { name: 'Coimbatore', lat: 11.0168, lng: 76.9558 },
  { name: 'Madurai', lat: 9.9252, lng: 78.1198 },
  { name: 'Trichy', lat: 10.7905, lng: 78.7047 },
  { name: 'Vellore', lat: 12.9165, lng: 79.1325 },
  { name: 'Mysore', lat: 12.2958, lng: 76.6394 },
  { name: 'Coorg', lat: 12.4244, lng: 75.7382 },
  { name: 'Ooty', lat: 11.4102, lng: 76.695 },
  { name: 'Tirupati', lat: 13.6288, lng: 79.4192 },
  { name: 'Rameshwaram', lat: 9.2876, lng: 79.3129 },
  { name: 'Kodaikanal', lat: 10.2381, lng: 77.4892 },
  { name: 'Mahabalipuram', lat: 12.6208, lng: 80.1945 },
  { name: 'Munnar', lat: 10.0889, lng: 77.0595 },
  { name: 'Salem', lat: 11.6643, lng: 78.146 },
  { name: 'Thanjavur', lat: 10.787, lng: 79.1378 },
  { name: 'Kanyakumari', lat: 8.0883, lng: 77.5385 },
];

export type GeolocationResult =
  | { status: 'detected'; city: string; distanceKm: number; coords: { lat: number; lng: number } }
  | { status: 'outside-area'; city: null; coords: { lat: number; lng: number } }
  | { status: 'denied' | 'unavailable' | 'unsupported'; city: null };

const MAX_MATCH_RADIUS_KM = 150;

export function findNearestServiceCity(
  lat: number,
  lng: number
): { city: string; distanceKm: number } | null {
  let closest: { city: string; distanceKm: number } | null = null;

  for (const entry of SERVICE_CITY_COORDINATES) {
    const distanceKm = haversineMeters({ lat, lng }, { lat: entry.lat, lng: entry.lng }) / 1000;
    if (!closest || distanceKm < closest.distanceKm) {
      closest = { city: entry.name, distanceKm };
    }
  }

  if (!closest || closest.distanceKm > MAX_MATCH_RADIUS_KM) {
    return null;
  }

  return closest;
}

export function detectUserLocation(): Promise<GeolocationResult> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return Promise.resolve({ status: 'unsupported', city: null });
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const match = findNearestServiceCity(latitude, longitude);
        if (match) {
          resolve({
            status: 'detected',
            city: match.city,
            distanceKm: Math.round(match.distanceKm),
            coords: { lat: latitude, lng: longitude },
          });
        } else {
          resolve({
            status: 'outside-area',
            city: null,
            coords: { lat: latitude, lng: longitude },
          });
        }
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          resolve({ status: 'denied', city: null });
        } else {
          resolve({ status: 'unavailable', city: null });
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 10 * 60 * 1000,
      }
    );
  });
}
