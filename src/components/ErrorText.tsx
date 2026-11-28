import { Text, StyleSheet } from 'react-native';

export function ErrorText({ text, style }: { text: string; style?: any }) {
  return (
    <Text style={[styles.text, style]} testID="error-text">
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { color: '#DC2626', fontSize: 13 },
});
