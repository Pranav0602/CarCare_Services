import { Button } from './Button';

import { StyleSheet, Text, View, ScrollView, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ErrorText } from './ErrorText';

export interface PickableAsset {
  uri: string;
  type?: string;
  width?: number;
  height?: number;
}

interface PhotoPickerProps {
  assets: PickableAsset[];
  onChange: (assets: PickableAsset[]) => void;
  label?: string;
  max?: number;
  captureLabel?: string;
}

export function PhotoPicker({ assets, onChange, label = 'Upload photos', max = 4, captureLabel = 'Add photo' }: PhotoPickerProps) {
  const [error, setError] = useState<string | null>(null);

  const pick = async (mode: 'launchImageLibraryAsync' | 'requestCameraPermissionsAsync') => {
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        exif: false,
        allowsMultipleSelection: true,
        selectionLimit: max - assets.length,
      });
      if (result.canceled) return;
      const newAssets: PickableAsset[] = result.assets.map((a) => ({ uri: a.uri ?? '', type: a.mimeType ?? undefined }));
      onChange([...assets, ...newAssets].slice(0, max));
    } catch (err) {
      setError((err as Error).message ?? 'Failed to pick image');
    }
  };

  const remove = (index: number) => onChange(assets.filter((_, i) => i !== index));

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {assets.map((asset, index) => (
          <View key={index} style={styles.thumbWrap}>
            <Image source={{ uri: asset.uri }} style={styles.thumb} resizeMode="cover" />
            <View style={styles.removeWrap}>
              <Text style={styles.remove} onPress={() => remove(index)}>
                ✕
              </Text>
            </View>
          </View>
        ))}
        {assets.length < max ? (
          <View style={styles.addBox}>
            <Button title={captureLabel} variant="outline" onPress={() => pick('launchImageLibraryAsync')} />
          </View>
        ) : null}
      </ScrollView>
      {error ? <ErrorText text={error} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155' },
  row: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  thumbWrap: { width: 90, height: 90, borderRadius: 12, overflow: 'hidden' },
  thumb: { flex: 1, width: 90, height: 90 },
  removeWrap: { position: 'absolute', top: 2, right: 2 },
  remove: { color: '#FFFFFF', backgroundColor: '#DC2626', width: 24, height: 24, borderRadius: 999, textAlign: 'center', fontSize: 12 },
  addBox: { width: 90, height: 90, borderWidth: 2, borderColor: '#FF5722', borderStyle: 'dashed', borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF8F4' },
  hint: { fontSize: 12, color: '#6B7280' },
});
