import { Alert, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';

export interface EnsureLocationResult {
  granted: boolean;
  servicesEnabled: boolean;
}

let inFlightEnsure: Promise<EnsureLocationResult> | null = null;
let promptedSettingsThisSession = false;
let promptedGpsThisSession = false;

/**
 * Checks foreground location permission and whether device GPS / location services
 * are enabled. Prompts the user to allow location access and/or turn on GPS when disabled.
 */
export async function ensureLocationAndGpsEnabled(options?: {
  promptSettingsOnDenied?: boolean;
  forcePrompt?: boolean;
}): Promise<EnsureLocationResult> {
  const promptSettingsOnDenied = options?.promptSettingsOnDenied ?? true;
  const forcePrompt = options?.forcePrompt ?? false;

  if (Platform.OS === 'web') {
    const supported = typeof navigator !== 'undefined' && Boolean(navigator.geolocation);
    return { granted: supported, servicesEnabled: supported };
  }

  if (inFlightEnsure && !forcePrompt) {
    return inFlightEnsure;
  }

  const run = async (): Promise<EnsureLocationResult> => {
    try {
      // 1. Check / request foreground permission
      let perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        perm = await Location.requestForegroundPermissionsAsync();
      }

      if (perm.status !== 'granted') {
        if (promptSettingsOnDenied && (!promptedSettingsThisSession || forcePrompt)) {
          promptedSettingsThisSession = true;
          Alert.alert(
            'Location Permission Required',
            'Please allow location access ("While using the app") for accurate attendance check-in.',
            [
              { text: 'Not Now', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
            ]
          );
        }
        return { granted: false, servicesEnabled: false };
      }

      // 2. Check if GPS / device location services are turned on
      let servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        if (Platform.OS === 'android') {
          try {
            // Triggers Android's native "Turn on device location" dialog
            await Location.enableNetworkProviderAsync();
            servicesEnabled = await Location.hasServicesEnabledAsync();
          } catch {
            servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => false);
          }
        }

        if (!servicesEnabled && (!promptedGpsThisSession || forcePrompt)) {
          promptedGpsThisSession = true;
          Alert.alert(
            'Enable GPS Location',
            'Your device GPS is turned off. Please enable Location Services for accurate attendance tracking.',
            [
              { text: 'Not Now', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
            ]
          );
        }
      }

      return { granted: true, servicesEnabled };
    } catch (err) {
      console.warn('Location permission/GPS check failed:', err);
      return { granted: false, servicesEnabled: false };
    } finally {
      inFlightEnsure = null;
    }
  };

  inFlightEnsure = run();
  return inFlightEnsure;
}

/**
 * Reverse-geocodes coordinates using the HRMS reverse-geocode API.
 */
export async function reverseGeocodeCoords(
  latitude: number,
  longitude: number
): Promise<string> {
  try {
    const res = await fetch(
      `https://api.4ceps.com/api/location/reverse-geocode?lat=${latitude}&lng=${longitude}`
    );
    if (res.ok) {
      const data = await res.json();
      const address =
        data.formatted_address ||
        data.details?.address ||
        [data.details?.area, data.details?.city, data.details?.state].filter(Boolean).join(', ') ||
        data.display_name ||
        '';
      const shortAddress = String(address).split(',').slice(0, 3).join(',').trim();
      if (shortAddress) return shortAddress;
    }
  } catch {
    // ignore and fall back to coordinates string
  }
  return `Coords: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
}

/**
 * Gets current device GPS position via expo-location on native platforms.
 */
export async function getNativeGpsCoords(options?: {
  forcePrompt?: boolean;
}): Promise<{ latitude: number; longitude: number } | null> {
  if (Platform.OS === 'web') return null;

  const { granted, servicesEnabled } = await ensureLocationAndGpsEnabled({
    promptSettingsOnDenied: Boolean(options?.forcePrompt),
    forcePrompt: options?.forcePrompt,
  });

  if (!granted || !servicesEnabled) return null;

  try {
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 9000)),
    ]);

    if (pos && pos.coords) {
      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
    }

    const lastKnown = await Location.getLastKnownPositionAsync();
    if (lastKnown?.coords) {
      return {
        latitude: lastKnown.coords.latitude,
        longitude: lastKnown.coords.longitude,
      };
    }
  } catch (err) {
    console.warn('getNativeGpsCoords error:', err);
  }
  return null;
}
