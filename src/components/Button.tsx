import { TouchableOpacity, Text, StyleSheet } from 'react-native';

interface ButtonProps {
  title: string;
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'outline';
  style?: any;
}

export function Button({ title, onPress, loading, disabled, variant = 'primary', style }: ButtonProps) {
  const bg =
    variant === 'primary'
      ? '#2563EB'
      : variant === 'secondary'
        ? '#D97706'
        : variant === 'danger'
          ? '#DC2626'
          : 'transparent';
  return (
    <TouchableOpacity
      style={[styles.button, style, { backgroundColor: bg, borderWidth: variant === 'outline' ? 1 : 0, borderColor: variant === 'outline' ? '#9CA3AF' : 'transparent', opacity: disabled ? 0.5 : 1 }]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
    >
      <Text style={styles.label}>{loading ? 'Working…' : title}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
