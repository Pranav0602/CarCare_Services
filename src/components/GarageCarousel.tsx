import { ScrollView, StyleSheet, View, Text } from 'react-native';
import { GarageCard } from './GarageCard';
import type { Garage } from '@/types';

interface GarageCarouselProps {
  garages: Garage[];
  style?: any;
}

export function GarageCarousel({ garages, style }: GarageCarouselProps) {
  if (!garages.length) {
    return (
      <View style={[styles.empty, style]}>
        <Text style={styles.emptyText}>No garages found near you</Text>
      </View>
    );
  }
  return (
    <ScrollView style={[styles.carousel, style]} showsHorizontalScrollIndicator={false} horizontal contentContainerStyle={styles.row}>
      {garages.map((garage) => (
        <View key={garage.id} style={styles.item}>
          <GarageCard garage={garage} />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  carousel: { flex: 1 },
  row: { gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  item: { width: 290 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { color: '#6B7280', fontSize: 14, textAlign: 'center' },
});
