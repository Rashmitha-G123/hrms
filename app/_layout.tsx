import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { Text, TextInput, StyleSheet, Platform } from 'react-native';
import { AuthProvider } from '../src/context/AuthContext';
import { ensureLocationAndGpsEnabled } from '../src/services/locationService';
import {
  useFonts,
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
  DMSans_800ExtraBold,
  DMSans_900Black,
} from '@expo-google-fonts/dm-sans';

// ─── Icon font guard ──────────────────────────────────────────────────────────
const ICON_FONT_FAMILIES = [
  'MaterialIcons', 'MaterialCommunityIcons', 'Ionicons',
  'FontAwesome', 'FontAwesome5', 'FontAwesome5_Brands',
  'FontAwesome5_Regular', 'FontAwesome5_Solid',
  'AntDesign', 'Entypo', 'EvilIcons', 'Feather',
  'Foundation', 'Octicons', 'SimpleLineIcons', 'Zocial',
  'glyphicons', 'icomoon',
];

const isIconFont = (fontFamily: string): boolean => {
  if (!fontFamily) return false;
  return ICON_FONT_FAMILIES.some((icon) =>
    fontFamily.toLowerCase().includes(icon.toLowerCase())
  );
};

const getDMSansFontFamily = (fontWeight?: string | number): string => {
  const fw = String(fontWeight ?? '400');
  if (fw === '900') return 'DMSans_900Black';
  if (fw === '800') return 'DMSans_800ExtraBold';
  if (fw === 'bold' || fw === '700') return 'DMSans_700Bold';
  if (fw === '600') return 'DMSans_600SemiBold';
  if (fw === '500') return 'DMSans_500Medium';
  return 'DMSans_400Regular';
};

// ─── Web CSS injection (browser only) ────────────────────────────────────────
if (Platform.OS === 'web') {
  try {
    const styleEl = document.createElement('style');
    styleEl.type = 'text/css';
    styleEl.appendChild(
      document.createTextNode(`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;0,9..40,800;0,9..40,900&display=swap');
        body, p, span, h1, h2, h3, h4, h5, h6,
        label, button, input, textarea, select,
        div[class*="css-"] {
          font-family: 'DM Sans', sans-serif;
        }
      `)
    );
    document.head.appendChild(styleEl);
    console.log('✅ Web: DM Sans applied via CSS');
  } catch (err) {
    console.error('Failed to inject Web font CSS:', err);
  }
}

// ─── Mobile font injection (React 19 + RN 0.85 safe) ─────────────────────────
// React 19 ignores FunctionComponent.defaultProps and RN 0.85 Text/TextInput
// are function components (no .render). We expose a global resolver consumed by
// patches/react-native+0.85.3.patch inside Text.js & TextInput.js, and keep
// defaultProps as a fallback.

const resolveMobileFontStyle = (flatStyle: any) => {
  const existingFamily: string = flatStyle?.fontFamily ?? '';

  if (existingFamily && isIconFont(existingFamily)) {
    return null;
  }

  if (existingFamily && existingFamily.startsWith('DMSans_')) {
    return flatStyle?.fontWeight != null ? { fontWeight: undefined } : null;
  }

  if (existingFamily && !existingFamily.toLowerCase().includes('system')) {
    return null;
  }

  const fontFamily = getDMSansFontFamily(flatStyle?.fontWeight);
  return { fontFamily, fontWeight: undefined };
};

if (Platform.OS !== 'web') {
  (globalThis as any).__HRMS_RESOLVE_FONT_STYLE__ = resolveMobileFontStyle;

  try {
    (Text as any).defaultProps = (Text as any).defaultProps || {};
    (Text as any).defaultProps.style = { fontFamily: 'DMSans_400Regular' };

    (TextInput as any).defaultProps = (TextInput as any).defaultProps || {};
    (TextInput as any).defaultProps.style = { fontFamily: 'DMSans_400Regular' };
  } catch (err) {
    console.error('Failed to set defaultProps font:', err);
  }
}

// ─── Root Layout ─────────────────────────────────────────────────────────────

export default function RootLayout() {
  const [loaded, error] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    DMSans_800ExtraBold,
    DMSans_900Black,
  });

  if (loaded) {
    console.log('🎉 DM Sans fonts loaded successfully!');
  }

  useEffect(() => {
    if (loaded || error) {
      ensureLocationAndGpsEnabled({ promptSettingsOnDenied: false }).catch(() => {});
    }
  }, [loaded, error]);

  // Wait for fonts before rendering — prevents a flash of system font
  if (!loaded && !error) {
    return null;
  }

  return (
    <AuthProvider>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="auth/welcome" />
        <Stack.Screen name="auth/login" />
        <Stack.Screen name="auth/otp" />
        <Stack.Screen name="auth/forgot-password" />
        <Stack.Screen name="auth/biometric-auth" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="announcements/index" />
        <Stack.Screen name="notifications/index" />
        <Stack.Screen name="profile/index" />
        <Stack.Screen name="profile/personal" />
        <Stack.Screen name="profile/contact" />
        <Stack.Screen name="employees/index" />
        <Stack.Screen name="projects/index" />
        <Stack.Screen name="expenses/index" />
        <Stack.Screen name="payroll/index" />
        <Stack.Screen name="leaves/apply" />
        <Stack.Screen name="attendance/[id]" />
        <Stack.Screen name="settings/index" />
        <Stack.Screen name="leads/index" />
        <Stack.Screen name="leads/add" />
      </Stack>
    </AuthProvider>
  );
}