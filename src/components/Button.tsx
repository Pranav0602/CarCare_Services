import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, ViewStyle } from 'react-native';
import { colors } from '@/theme';

interface ButtonProps {
  title: string;
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'outline' | 'dark';
  style?: ViewStyle;
}

export function Button({ title, onPress, loading, disabled, variant = 'primary', style }: ButtonProps) {
  const bg =
    variant === 'primary'
      ? colors.brandOrange
      : variant === 'secondary'
        ? colors.navy
        : variant === 'dark'
          ? colors.navy
          : variant === 'danger'
            ? colors.danger
            : 'transparent';
  const isOutline = variant === 'outline';
  return (
    <TouchableOpacity
      style={[
        styles.button,
        style,
        {
          backgroundColor: bg,
          borderWidth: isOutline ? 1 : 0,
          borderColor: isOutline ? colors.border : 'transparent',
          opacity: disabled && !loading ? 0.45 : 1,
        },
        variant === 'primary' && !isOutline && styles.primaryShadow,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.88}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!loading }}
    >
      {loading ? <ActivityIndicator color={isOutline ? colors.textPrimary : '#FFFFFF'} size="small" /> : null}
      <Text style={[styles.label, isOutline && styles.labelOutline]}>{loading ? 'Working…' : title}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 20,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryShadow: {
    shadowColor: colors.brandOrange,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  label: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  labelOutline: { color: colors.textPrimary },
});
