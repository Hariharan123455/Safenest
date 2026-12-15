import '@/global.css';
import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0F172A',
    textSecondary: '#64748B',
    background: '#F8FAFC',
    card: '#FFFFFF',
    primary: '#4F46E5', // Indigo
    primaryLight: '#EEF2FF',
    accent: '#10B981',  // Emerald Green for trust/verification
    warning: '#F59E0B', // Amber for notifications
    danger: '#EF4444',  // Red for Emergency SOS
    border: '#E2E8F0',
    indicator: '#CBD5E1'
  },
  dark: {
    text: '#F8FAFC',
    textSecondary: '#94A3B8',
    background: '#0F172A', // Slate 900
    card: '#1E293B',       // Slate 800
    primary: '#6366F1', // Light Indigo
    primaryLight: '#1E1B4B',
    accent: '#34D399',  // Light Emerald
    warning: '#FBBF24',
    danger: '#F87171',
    border: '#334155',
    indicator: '#475569'
  }
};

export const Fonts = Platform.select({
  ios: {
    sans: 'System',
    serif: 'Georgia',
    rounded: 'System',
    mono: 'Courier'
  },
  default: {
    sans: 'sans-serif',
    serif: 'serif',
    rounded: 'sans-serif',
    mono: 'monospace'
  }
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64
};

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
