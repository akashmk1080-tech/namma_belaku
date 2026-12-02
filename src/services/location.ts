import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { showAlert } from '../utils/alert';

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  address: string;
  ward: string;
}

const DEFAULT_LOCATION: LocationData = {
  latitude: 12.9784,
  longitude: 77.6408,
  accuracy: 10,
  address: '100ft Road, Indiranagar, Bengaluru, Karnataka 560038',
  ward: 'Ward 112 - Indiranagar',
};

/**
 * Reverse-geocodes coordinates on Web using OpenStreetMap Nominatim (no native API required).
 */
async function reverseGeocodeWeb(lat: number, lng: number): Promise<{ address: string; ward: string }> {
  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
      { headers: { Accept: 'application/json' } }
    );
    if (resp.ok) {
      const data = await resp.json();
      const addr = data?.address || {};
      const parts = [
        addr.road || addr.pedestrian || addr.suburb,
        addr.neighbourhood || addr.quarter || addr.city_district,
        addr.city || addr.town || addr.state_district || 'Bengaluru',
        addr.state,
        addr.postcode,
      ].filter(Boolean);
      const areaName = addr.suburb || addr.neighbourhood || addr.city_district || 'Bengaluru';
      return {
        address: parts.length > 0 ? parts.join(', ') : data.display_name || `Coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        ward: `Ward - ${areaName}`,
      };
    }
  } catch (e) {
    console.warn('[Location] Web reverse geocode note:', e);
  }
  return {
    address: `Coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    ward: 'Ward 112 - Bengaluru',
  };
}

/**
 * Requests Android/iOS foreground GPS permissions (or checks browser geolocation on Web).
 */
export async function requestLocationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return typeof navigator !== 'undefined' && 'geolocation' in navigator;
  }

  try {
    const isServicesEnabled = await Location.hasServicesEnabledAsync();
    if (!isServicesEnabled) {
      showAlert(
        'GPS Disabled',
        'Please enable Location (GPS) in your phone settings to detect your exact street and ward address.'
      );
    }
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === 'granted';
  } catch (err) {
    console.warn('Permission request error:', err);
    return false;
  }
}

/**
 * Acquires high-precision live GPS coordinates and reverse-geocodes to full street address & ward
 */
export async function getCurrentUserLocation(): Promise<LocationData> {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return DEFAULT_LOCATION;
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const accuracy = pos.coords.accuracy;
          const geo = await reverseGeocodeWeb(lat, lng);
          resolve({
            latitude: lat,
            longitude: lng,
            accuracy,
            address: geo.address,
            ward: geo.ward,
          });
        },
        () => {
          resolve(DEFAULT_LOCATION);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
      );
    });
  }

  const granted = await requestLocationPermissions();
  if (!granted) {
    return DEFAULT_LOCATION;
  }

  try {
    const loc = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    const lat = loc.coords.latitude;
    const lng = loc.coords.longitude;
    const accuracy = loc.coords.accuracy;

    try {
      const places = await Location.reverseGeocodeAsync({
        latitude: lat,
        longitude: lng,
      });

      if (places && places.length > 0) {
        const p = places[0];
        const addressParts = [
          p.streetNumber,
          p.name,
          p.street,
          p.district || p.subregion,
          p.city,
          p.region,
          p.postalCode,
        ].filter(Boolean);

        const address =
          addressParts.length > 0
            ? addressParts.join(', ')
            : `Coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;

        const wardName = p.district
          ? `Ward - ${p.district}`
          : p.subregion
          ? `Ward - ${p.subregion}`
          : 'Ward 112 - Bengaluru';

        return {
          latitude: lat,
          longitude: lng,
          accuracy,
          address,
          ward: wardName,
        };
      }
    } catch (geoErr) {
      console.warn('Reverse geocoding error:', geoErr);
    }

    return {
      latitude: lat,
      longitude: lng,
      accuracy,
      address: `Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`,
      ward: 'Bengaluru Civic Zone',
    };
  } catch (err) {
    console.warn('Location fetch failed:', err);
    return DEFAULT_LOCATION;
  }
}
