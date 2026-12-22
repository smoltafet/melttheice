import { formatDistanceToNow } from 'date-fns';
import { MAX_SIGHTING_AGE_MS } from './mapbox';

/**
 * Calculate opacity based on sighting age (0-4 hours)
 * Newer sightings are more opaque
 */
export function calculateOpacity(timestamp: number): number {
  // A missing/non-finite timestamp has no usable age; render nothing
  // rather than handing Mapbox a NaN opacity.
  if (!Number.isFinite(timestamp)) {
    return 0;
  }
  // Timestamps are stamped with the reporter's clock (Date.now() in
  // page.tsx), so a viewer whose clock is behind sees a sighting from
  // the "future". Clamp its age at zero: it is brand new, and the
  // unclamped negative age used to push opacity above 1.0, outside
  // the valid range for a Mapbox paint property.
  const age = Math.max(0, Date.now() - timestamp);

  // If older than max age, return 0
  if (age > MAX_SIGHTING_AGE_MS) {
    return 0;
  }

  // Linear decay from 1.0 to 0.3 over 4 hours
  const ratio = age / MAX_SIGHTING_AGE_MS;
  return 1.0 - (ratio * 0.7); // Decays from 1.0 to 0.3
}

/**
 * Check if a sighting has expired (older than 4 hours)
 */
export function isExpired(timestamp: number): boolean {
  // A non-finite timestamp can never age past the cutoff, so without
  // this check a malformed sighting would stay on the map forever.
  // Future timestamps (reporter clock ahead of the viewer's) are not
  // expired; they are as fresh as it gets.
  if (!Number.isFinite(timestamp)) {
    return true;
  }
  const age = Date.now() - timestamp;
  return age > MAX_SIGHTING_AGE_MS;
}

/**
 * Format timestamp to human-readable time
 */
export function formatTimestamp(timestamp: number): string {
  try {
    return formatDistanceToNow(timestamp, { addSuffix: true });
  } catch (error) {
    return 'Unknown time';
  }
}

/**
 * Get current user location using Geolocation API
 */
export function getCurrentLocation(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser'));
      return;
    }

    const options = {
      enableHighAccuracy: true,
      timeout: 10000, // Increased to 10 seconds
      maximumAge: 0,
    };

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (error) => {
        // If high accuracy fails or times out, try one more time without high accuracy
        if (error.code === error.TIMEOUT || error.code === error.POSITION_UNAVAILABLE) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              resolve({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
              });
            },
            (err) => reject(err),
            { ...options, enableHighAccuracy: false, timeout: 5000 }
          );
        } else {
          reject(error);
        }
      },
      options
    );
  });
}

/**
 * Convert hex color to RGBA
 */
export function hexToRgba(hex: string, alpha: number): string {
  // Accept the CSS shorthand (#RGB) as well as #RRGGBB, and clamp
  // alpha into [0, 1] (a non-finite alpha reads as fully opaque) so
  // the result is always a valid rgba() color for Mapbox.
  const digits = typeof hex === 'string' ? hex.replace(/^#/, '') : '';
  const expanded =
    digits.length === 3
      ? digits.split('').map((digit) => digit + digit).join('')
      : digits;
  const channel = (start: number): number => {
    const value = parseInt(expanded.slice(start, start + 2), 16);
    return Number.isFinite(value) ? value : 0;
  };
  const clampedAlpha = Number.isFinite(alpha)
    ? Math.min(1, Math.max(0, alpha))
    : 1;

  return `rgba(${channel(0)}, ${channel(2)}, ${channel(4)}, ${clampedAlpha})`;
}

/**
 * Calculate distance between two coordinates in kilometers (Haversine
 * formula). The implementation lives in ./geo so the client and the
 * alerts API route share a single copy; it is re-exported here to keep
 * the existing import path working.
 */
export { calculateDistance } from './geo';
