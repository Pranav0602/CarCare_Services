import { forwardRef, useImperativeHandle, useRef } from 'react';
import { FlatList, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { GarageCard } from './GarageCard';
import { colors, spacing } from '@/theme';
import type { Garage } from '@/types';

export interface GarageCarouselHandle {
  scrollToGarage: (garageId: string) => void;
}

interface GarageCarouselProps {
  garages: Garage[];
  selectedGarageId?: string;
  /** Fired when the carousel settles on a card (map sync). */
  onSelectGarage?: (garage: Garage) => void;
  /** Card tap (defaults to navigating to the request flow). */
  onCardPress?: (garage: Garage) => void;
}

const ITEM_WIDTH = 290;
const GAP = 10;
const STRIDE = ITEM_WIDTH + GAP;

/**
 * Horizontal garage carousel synced with the discovery map: settling on a
 * card selects it on the map; `scrollToGarage` (imperative) scrolls here
 * when a map marker is tapped.
 */
export const GarageCarousel = forwardRef<GarageCarouselHandle, GarageCarouselProps>(function GarageCarousel(
  { garages, selectedGarageId, onSelectGarage, onCardPress },
  ref,
) {
  const listRef = useRef<FlatList<Garage>>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const garagesRef = useRef(garages);
  garagesRef.current = garages;

  useImperativeHandle(ref, () => ({
    scrollToGarage: (garageId: string) => {
      const index = garagesRef.current.findIndex((g) => g.id === garageId);
      if (index < 0) return;
      listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0 });
    },
  }));

  if (!garages.length) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No garages found near you</Text>
      </View>
    );
  }

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!onSelectGarage) return;
    const offsetX = event.nativeEvent.contentOffset.x;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const index = Math.round(offsetX / STRIDE);
      const garage = garagesRef.current[Math.min(Math.max(index, 0), garagesRef.current.length - 1)];
      if (garage && garage.id !== selectedGarageId) onSelectGarage(garage);
    }, 160);
  };

  return (
    <FlatList
      ref={listRef}
      data={garages}
      keyExtractor={(g) => g.id}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      snapToInterval={STRIDE}
      decelerationRate="fast"
      onScroll={handleScroll}
      scrollEventThrottle={16}
      getItemLayout={(_data, index) => ({ length: STRIDE, offset: STRIDE * index, index })}
      onScrollToIndexFailed={(info) => {
        listRef.current?.scrollToOffset({ offset: info.index * STRIDE, animated: true });
      }}
      renderItem={({ item }) => (
        <View style={styles.item}>
          <GarageCard garage={item} selected={selectedGarageId === item.id} onPress={onCardPress} />
        </View>
      )}
    />
  );
});

const styles = StyleSheet.create({
  row: { gap: GAP, paddingHorizontal: spacing.lg, paddingTop: 12, paddingBottom: 4 },
  item: { width: ITEM_WIDTH },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
});
