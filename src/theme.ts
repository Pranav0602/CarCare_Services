/**
 * AutoCare design tokens — ported from autocare_mobile_app_prototype.html
 * (Tailwind config: brand orange #FF5722 / orangeDark #E64A19 / blue #2563EB /
 * navy #0F172A, Inter, slate surfaces).
 */
export const colors = {
  brandOrange: '#FF5722',
  brandOrangeDark: '#E64A19',
  brandOrangeSoft: '#FFF3EE', // orange-50-ish
  brandBlue: '#2563EB',
  brandBlueSoft: '#EFF6FF',
  navy: '#0F172A',
  navySoft: '#1E293B',
  background: '#F8FAFC', // slate-50
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9', // slate-100 (inputs, pills)
  inputBackground: '#F8FAFC',
  border: '#E2E8F0',
  borderLight: '#F1F5F9',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  textMuted: '#94A3B8',
  success: '#059669',
  successSoft: '#ECFDF5',
  warning: '#D97706',
  warningSoft: '#FFFBEB',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  amber: '#F59E0B',
} as const;

export const radius = {
  sm: 10,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

/** Soft card shadow matching prototype `shadow-sm` on slate-100 borders. */
export const cardShadow = {
  shadowColor: '#0F172A',
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
} as const;

export const orangeShadow = {
  shadowColor: '#FF5722',
  shadowOpacity: 0.28,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 6 },
  elevation: 4,
} as const;
