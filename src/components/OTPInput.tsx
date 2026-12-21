import { useRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

interface OTPInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
}

export function OTPInput({ value, onChange, length = 6, disabled }: OTPInputProps) {
  const inputs = useRef<any[]>([]);
  const code = value;

  const focusAt = (index: number) => {
    try {
      inputs.current[index]?.focus?.();
    } catch {
      /* noop */
    }
  };

  const setChar = (index: number, char: string) => {
    const next = (value.slice(0, index) + char + value.slice(index + 1)).slice(0, length);
    onChange(next);
    if (char && index < length - 1) focusAt(index + 1);
  };

  const handleChange = (index: number, text: string) => {
    const cleaned = text.slice(-1).replace(/\D/g, '');
    setChar(index, cleaned);
  };

  const handleBackspace = (index: number) => {
    const next = (value.slice(0, index - 1) + value.slice(index)).slice(0, length);
    onChange(next);
    if (index > 0) focusAt(index - 1);
  };

  return (
    <View style={styles.container}>
      {Array.from({ length }).map((_, index) => (
        <TextInput
          key={index}
          ref={(r) => {
            inputs.current[index] = r as any;
          }}
          style={styles.input}
          keyboardType="number-pad"
          maxLength={1}
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          editable={!disabled}
          value={code[index] ?? ''}
          onChangeText={(text) => (text === '' ? handleBackspace(index) : handleChange(index, text))}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  input: {
    width: 44,
    height: 52,
    borderWidth: 1.5,
    borderColor: '#FF5722',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
});
