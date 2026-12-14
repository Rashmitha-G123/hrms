// Genmindz HRMS — Design Tokens
export const Colors = {
  // Primary Brand — modern violet matching web app
  primary: '#7C3AED',
  primary1: '#8B5CF6',
  primaryLight: '#DDD6FE',
  primaryDark: '#6D28D9',
  primaryGradientStart: '#7C3AED',
  primaryGradientEnd: '#8B5CF6',

  // Accent — soft indigo-lavender
  accent: '#6366F1',
  accentLight: '#EDE9FE',

  // Semantic
  success: '#10B981',
  successLight: '#ECFDF5',
  successDark: '#059669',

  warning: '#F59E0B',
  warningLight: '#FFFBEB',
  warningDark: '#D97706',

  danger: '#EF4444',
  dangerLight: '#FEF2F2',
  dangerDark: '#DC2626',

  info: '#3B82F6',
  infoLight: '#EFF6FF',

  // Neutrals — crisp cool slates
  white: '#FFFFFF',
  black: '#0F172A',
  gray50: '#F8FAFC',
  gray100: '#F1F5F9',
  gray200: '#E2E8F0',
  gray300: '#CBD5E1',
  gray400: '#94A3B8',
  gray500: '#64748B',
  gray600: '#475569',
  gray700: '#334155',
  gray800: '#1E293B',
  gray900: '#0F172A',

  // Background
  background: '#F7F7FC',
  cardBg: '#FFFFFF',

  // kept for compat
  dark: '#1E1B4B',
  darkCard: '#312E81',
  darkBorder: '#4338CA',

  // Special
  checkIn: '#10B981',
  checkOut: '#EF4444',
  overlay: 'rgba(124,58,237,0.28)',
  overlayLight: '#F3EEFF',

  // Status
  active: '#10B981',
  pending: '#F59E0B',
  rejected: '#EF4444',
  approved: '#10B981',
  draft: '#94A3B8',
};

export const Typography = {
  fontFamily: {
    regular: 'DMSans_400Regular',
    medium: 'DMSans_500Medium',
    semiBold: 'DMSans_600SemiBold',
    bold: 'DMSans_700Bold',
    extraBold: 'DMSans_800ExtraBold',
  },
  fontSize: {
    xs: 11,
    sm: 13,
    base: 15,
    md: 17,
    lg: 19,
    xl: 22,
    '2xl': 26,
    '3xl': 30,
    '4xl': 34,
    '5xl': 42,
  },
  lineHeight: {
    tight: 1.3,
    normal: 1.5,
    relaxed: 1.75,
  },
};

export const Spacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  20: 80,
};

export const Radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
};

import { Platform } from 'react-native';

export const Shadow = {
  sm: Platform.OS === 'web'
    ? { boxShadow: '0px 2px 8px rgba(15, 23, 42, 0.04)' }
    : { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  md: Platform.OS === 'web'
    ? { boxShadow: '0px 6px 18px rgba(124, 58, 237, 0.08)' }
    : { shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 14, elevation: 4 },
  lg: Platform.OS === 'web'
    ? { boxShadow: '0px 10px 26px rgba(124, 58, 237, 0.14)' }
    : { shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.14, shadowRadius: 20, elevation: 8 },
};

export const BOTTOM_NAV_HEIGHT = 68;
export const HEADER_HEIGHT = 56;
export const STATUS_BAR_HEIGHT = 44;
export const MIN_TOUCH_TARGET = 44;

// ── Unified Icon Container ────────────────────────────────────────────────────
// One icon background style, one icon size system, used across the entire app.
export const IconBox = {
  bg: '#F1F5F9',
  size: 44,
  sizeSmall: 36,
  sizeLarge: 52,
  radius: 999,
  shadow: Platform.OS === 'web'
    ? { boxShadow: '0px 1px 4px rgba(0,0,0,0.07)' }
    : { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.07, shadowRadius: 4, elevation: 2 },
} as const;

// Icon color palette — matches Quick Actions reference
export const IconColors = {
  checkIn: '#34D399',
  leave: '#FBBF24',
  expense: '#4DA8DA',
  directory: '#56CCF2',
  payroll: '#F87171',
  chat: '#2E86B5',
  addLead: '#34D399',
  announcements: '#FF4D6D',
  tasks: '#4DA8DA',
  projects: '#2E86B5',
  profile: '#56CCF2',
  settings: '#78AECF',
  notifications: '#F87171',
} as const;
