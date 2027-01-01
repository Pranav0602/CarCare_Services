import { StyleSheet, Text, View, ScrollView, TouchableOpacity, ActivityIndicator, TextInput, Alert } from 'react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';

import { GarageMap, type GarageMapHandle } from '@/components/GarageMap';
import { GarageCarousel, type GarageCarouselHandle } from '@/components/GarageCarousel';
import { EmptyState } from '@/components/EmptyState';
import type { Region } from 'react-native-maps';
import { distanceMetersBetween } from '@/utils/geo';
import { Button } from '@/components/Button';
import { ManualLocationFallback } from '@/components/ManualLocationFallback';
import { PackageSheet } from '@/components/PackageSheet';
import { CartSheet } from '@/components/CartSheet';
import { VehicleSwitcherSheet } from '@/components/VehicleSwitcherSheet';
import { useUserLocation } from '@/hooks/useUserLocation';
import { useNearbyGarages, useVehicles } from '@/hooks/queries';
import { useMapStore, RADIUS_OPTIONS } from '@/store/map.store';
import { useActiveVehicleStore, resolveActiveVehicle } from '@/store/active-vehicle.store';
import { useCartStore } from '@/store/cart.store';
import { useBookingStore } from '@/store/booking.store';
import { addressesApi } from '@/api/endpoints';
import { HOME_SERVICES, RECOMMENDED_PACKAGES, type RecommendedPackage } from '@/constants/prototype';
import { formatINR } from '@/utils/formatters';
import type { Garage } from '@/types';
import { colors, radius, cardShadow } from '@/theme';

const RADIUS_LABELS: Record<number, string> = { 2500: '2.5 km', 5000: '5 km', 10000: '10 km', 25000: '25 km' };

export default function Discover() {
  const { location, error: locationError, status: locationStatus, fetch: fetchLocation, retry, setLocation } = useUserLocation();
  const map = useMapStore();
  const { data: vehicles } = useVehicles();
  const { data: addresses } = useQuery({ queryKey: ['addresses'], queryFn: addressesApi.list });
  const activeVehicleId = useActiveVehicleStore((s) => s.activeVehicleId);
  const setActiveVehicleId = useActiveVehicleStore((s) => s.setActiveVehicleId);
  const cartItems = useCartStore((s) => s.items);
  const cartClear = useCartStore((s) => s.clear);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPackage, setSelectedPackage] = useState<RecommendedPackage | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [vehicleSheetOpen, setVehicleSheetOpen] = useState(false);
  const [confirmingCart, setConfirmingCart] = useState(false);
  const [selectedGarageId, setSelectedGarageId] = useState<string | null>(null);
  const [showSearchThisArea, setShowSearchThisArea] = useState(false);

  const scrollRef = useRef<any>(null);
  const garagesY = useRef(0);
  const mapRef = useRef<GarageMapHandle>(null);
  const carouselRef = useRef<GarageCarouselHandle>(null);
  const pendingSearchCenter = useRef<{ latitude: number; longitude: number } | null>(null);

  const {
    data: garages,
    isLoading,
    error: queryError,
    refetch,
    isFetching,
  } = useNearbyGarages({
    latitude: map.latitude ?? null,
    longitude: map.longitude ?? null,
    radiusMeters: map.radiusMeters,
    category: map.category,
    available: map.availableOnly ? true : undefined,
    minRating: map.minRating ?? undefined,
  });

  // Kick off location once on mount.
  useEffect(() => {
    void fetchLocation();
  }, [fetchLocation]);

  // Map ↔ carousel selection sync (marker tap scrolls the carousel to the
  // card; carousel settle flies the map to the garage; card tap navigates).
  const selectGarage = (garage: Garage, from: 'map' | 'carousel') => {
    setSelectedGarageId(garage.id);
    if (from === 'carousel') mapRef.current?.animateToGarage(garage);
    if (from === 'map') carouselRef.current?.scrollToGarage(garage.id);
  };

  const onPressGarage = (garage: Garage) => selectGarage(garage, 'map');

  const handleRegionChangeComplete = (region: Region) => {
    if (map.latitude == null || map.longitude == null) return;
    const center = { latitude: region.latitude, longitude: region.longitude };
    const moved = distanceMetersBetween(center, { latitude: map.latitude, longitude: map.longitude });
    if (moved > 400) {
      pendingSearchCenter.current = center;
      setShowSearchThisArea(true);
    }
  };

  const searchThisArea = () => {
    const center = pendingSearchCenter.current;
    if (!center) return;
    map.setLocation(center.latitude, center.longitude, { source: 'search', label: 'Searched area' });
    setShowSearchThisArea(false);
  };

  const recenterOnUser = () => {
    void (async () => {
      const loc = await fetchLocation();
      if (loc) {
        map.setLocation(loc.latitude, loc.longitude, { source: 'gps', label: 'Current location' });
        mapRef.current?.recenter(loc);
      } else if (displayLocation) {
        mapRef.current?.recenter(displayLocation);
      }
    })();
  };

  const radiusLabel = RADIUS_LABELS[map.radiusMeters] ?? `${Math.round(map.radiusMeters / 1000)} km`;
  const hasLocation = map.latitude != null && map.longitude != null;
  const locationDenied = locationStatus === 'permission-denied';
  const locationUnavailable = locationStatus === 'unavailable';
  const locationLoading = locationStatus === 'loading';
  const displayLocation = location ?? (hasLocation ? { latitude: map.latitude!, longitude: map.longitude! } : null);
  const allGarages = useMemo(() => garages ?? [], [garages]);

  const q = searchQuery.trim().toLowerCase();
  const filteredGarages = useMemo(
    () =>
      q
        ? allGarages.filter(
            (g) =>
              g.name.toLowerCase().includes(q) ||
              (g.address ?? '').toLowerCase().includes(q) ||
              (g.city ?? '').toLowerCase().includes(q) ||
              (g.services ?? []).some((s) => (s.name ?? '').toLowerCase().includes(q)),
          )
        : allGarages,
    [allGarages, q],
  );
  const filteredServices = q ? HOME_SERVICES.filter((s) => s.title.toLowerCase().includes(q)) : HOME_SERVICES;
  const filteredPackages = q
    ? RECOMMENDED_PACKAGES.filter(
        (p) => p.title.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q),
      )
    : RECOMMENDED_PACKAGES;

  const activeVehicle = resolveActiveVehicle(vehicles, activeVehicleId);
  const defaultAddress = addresses?.find((a) => a.isDefault) ?? addresses?.[0];
  const addressLabel = defaultAddress?.label?.trim() || 'Home';
  const addressSub = defaultAddress
    ? `${defaultAddress.addressLine1.split(',')[0]}, ${defaultAddress.city}`.slice(0, 28)
    : 'Set your address';

  const cartTotal = cartItems.reduce((sum, i) => sum + i.price, 0);

  const scrollToGarages = () => {
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: Math.max(0, garagesY.current - 8), animated: true }));
  };

  const onServicePress = (serviceId: string) => {
    const service = HOME_SERVICES.find((s) => s.id === serviceId);
    if (!service) return;
    if (serviceId === 'wash') {
      const wash = RECOMMENDED_PACKAGES.find((p) => p.id === 'pkg-wash');
      if (wash) setSelectedPackage(wash);
      return;
    }
    if (serviceId === 'periodic') {
      const std = RECOMMENDED_PACKAGES.find((p) => p.id === 'pkg-standard');
      if (std) setSelectedPackage(std);
      return;
    }
    if (service.categoryId) {
      map.setCategory(map.category === service.categoryId ? undefined : service.categoryId);
    }
    scrollToGarages();
  };

  const onConfirmCart = () => {
    const garage = filteredGarages[0] ?? allGarages[0];
    if (!garage) {
      setCartOpen(false);
      Alert.alert(
        'No garage available yet',
        'Set your location so we can find a nearby garage for these packages, then try again.',
        [{ text: 'OK', onPress: scrollToGarages }],
      );
      return;
    }
    if (!activeVehicle) {
      setCartOpen(false);
      Alert.alert('Add a vehicle first', 'Add a vehicle from the Vehicles tab so the garage knows what to service.', [
        { text: 'OK', onPress: () => router.push('/(tabs)/vehicles') },
      ]);
      return;
    }
    setConfirmingCart(true);
    const draft = useBookingStore.getState();
    draft.setGarage(garage);
    draft.setVehicleId(activeVehicle.id);
    draft.setServiceType('PACKAGE');
    draft.setServicePackage(cartItems.map((i) => i.title).join(', '));
    const partsNotes = cartItems
      .filter((i) => i.partsNote.trim())
      .map((i) => `${i.title}: ${i.partsNote.trim()}`)
      .join('\n');
    if (partsNotes) draft.setNotes(partsNotes);
    cartClear();
    setCartOpen(false);
    setConfirmingCart(false);
    router.push({ pathname: '/request/new', params: { garageId: garage.id, garageName: garage.name } });
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.headerSafe}>
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <TouchableOpacity style={styles.addressBtn} onPress={() => router.push('/addresses')} accessibilityLabel="Saved addresses">
              <View style={styles.addressIcon}>
                <Ionicons name="location-outline" size={16} color={colors.brandOrange} />
              </View>
              <View style={styles.addressTextBlock}>
                <View style={styles.addressLabelRow}>
                  <Text style={styles.addressLabel}>{addressLabel}</Text>
                  <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
                </View>
                <Text style={styles.addressSub} numberOfLines={1}>
                  {addressSub}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.vehiclePill}
              onPress={() => setVehicleSheetOpen(true)}
              accessibilityLabel="Switch vehicle"
              activeOpacity={0.9}
            >
              <Ionicons name="car-outline" size={14} color={colors.brandOrange} />
              <Text style={styles.vehiclePillText} numberOfLines={1}>
                {activeVehicle ? `${activeVehicle.make ?? ''} ${activeVehicle.model ?? ''}`.trim() || 'Vehicle' : 'Add vehicle'}
              </Text>
              <Ionicons name="chevron-down" size={12} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search AC service, oil change, car wash..."
              placeholderTextColor={colors.textMuted}
              returnKeyType="search"
              accessibilityLabel="Search services and garages"
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </SafeAreaView>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Location status (compact, prototype-blue banner) */}
        {locationLoading ? (
          <View style={styles.banner}>
            <ActivityIndicator color={colors.brandBlue} size="small" />
            <Text style={styles.bannerText}>Acquiring your location…</Text>
          </View>
        ) : null}
        {locationDenied || locationUnavailable ? (
          <View style={styles.bannerWarn}>
            <Text style={styles.bannerText}>
              {locationDenied
                ? 'Location permission denied. Retry below or set your location manually.'
                : `Location unavailable${locationError ? `: ${locationError}` : ''}. Retry or set it manually.`}
            </Text>
          </View>
        ) : null}

        {/* Hero promo banner */}
        {!q ? (
          <View style={styles.hero}>
            <View style={[styles.heroGlow, styles.heroGlowTop]} />
            <Ionicons name="construct-outline" size={88} color="rgba(255,255,255,0.14)" style={styles.heroWatermark} />
            <View style={styles.heroContent}>
              <Text style={styles.heroBadge}>Up to 40% Off</Text>
              <Text style={styles.heroTitle}>Periodic Service</Text>
              <Text style={styles.heroSub}>Free pickup & drop • Genuine spares • 1-month warranty</Text>
              <TouchableOpacity
                style={styles.heroCta}
                onPress={() => {
                  const std = RECOMMENDED_PACKAGES.find((p) => p.id === 'pkg-standard');
                  if (std) setSelectedPackage(std);
                }}
                activeOpacity={0.9}
                accessibilityRole="button"
              >
                <Text style={styles.heroCtaText}>Book Now</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.brandOrange} />
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Popular services grid */}
        {filteredServices.length ? (
          <View>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Popular Services</Text>
              {activeVehicle?.make ? <Text style={styles.sectionHint}>For {activeVehicle.make}</Text> : null}
            </View>
            <View style={styles.servicesGrid}>
              {filteredServices.map((service) => (
                <TouchableOpacity
                  key={service.id}
                  style={styles.serviceItem}
                  onPress={() => onServicePress(service.id)}
                  accessibilityRole="button"
                  accessibilityLabel={service.title}
                  activeOpacity={0.85}
                >
                  {service.badge ? (
                    <Text style={styles.serviceBadge}>{service.badge}</Text>
                  ) : null}
                  <View style={[styles.serviceTile, { backgroundColor: service.tintBg }]}>
                    <Ionicons name={service.icon} size={22} color={service.tintFg} />
                  </View>
                  <Text style={styles.serviceLabel} numberOfLines={2}>
                    {service.title}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}

        {/* Recommended packages */}
        {filteredPackages.length ? (
          <View style={styles.gap12}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Recommended Packages</Text>
              <Text style={styles.sectionCount}>{filteredPackages.length} plans</Text>
            </View>
            {filteredPackages.map((pkg) => {
              const inCart = cartItems.some((i) => i.id === pkg.id);
              return (
                <View key={pkg.id} style={styles.packageCard}>
                  <View style={styles.packageTop}>
                    <View style={styles.flex}>
                      <View style={styles.packageTagRow}>
                        <Text style={styles.packageTag}>{pkg.tag}</Text>
                        <View style={styles.ratingRow}>
                          <Ionicons name="star" size={12} color={colors.amber} />
                          <Text style={styles.ratingText}>
                            {pkg.rating} ({pkg.reviews})
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.packageTitle}>{pkg.title}</Text>
                      <Text style={styles.packageSub}>
                        {pkg.subtitle} • {pkg.duration}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setSelectedPackage(pkg)} accessibilityLabel={`Details for ${pkg.title}`}>
                      <Text style={styles.detailsLink}>Details</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.packageFooter}>
                    <View style={styles.priceRow}>
                      <Text style={styles.packagePrice}>{formatINR(pkg.price + (pkg.requiresParts ? pkg.partsCost : 0))}</Text>
                      <Text style={styles.packageOriginal}>{formatINR(pkg.originalPrice)}</Text>
                      {pkg.requiresParts ? <Text style={styles.partsIncl}>Parts incl.</Text> : null}
                    </View>
                    <TouchableOpacity
                      style={[styles.selectBtn, inCart && styles.selectBtnAdded]}
                      onPress={() => setSelectedPackage(pkg)}
                      activeOpacity={0.88}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.selectBtnText, inCart && styles.selectBtnTextAdded]}>{inCart ? '✓ Added' : 'Select'}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {/* Nearby garages (real discovery flow) */}
        <View
          style={styles.gap12}
          onLayout={(e) => {
            garagesY.current = e.nativeEvent.layout.y;
          }}
        >
          <View style={styles.sectionHeader}>
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>Nearby Garages</Text>
              <Text style={styles.sectionCount}>
                {hasLocation ? `Within ${radiusLabel}` : 'Set location to find garages'}
              </Text>
            </View>
            <TouchableOpacity style={styles.retryBtn} onPress={() => void retry()} disabled={locationLoading} accessibilityLabel="Retry location">
              <Ionicons name="locate-outline" size={14} color={colors.brandOrangeDark} />
              <Text style={styles.retryBtnText}>{locationLoading ? 'Locating…' : 'Retry'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.mapBox}>
            <GarageMap
              ref={mapRef}
              userLocation={displayLocation}
              garages={filteredGarages}
              selectedGarageId={selectedGarageId ?? undefined}
              radiusMeters={map.radiusMeters}
              onPressGarage={onPressGarage}
              onRegionChangeComplete={handleRegionChangeComplete}
            />
            {showSearchThisArea ? (
              <TouchableOpacity style={styles.searchAreaPill} onPress={searchThisArea} activeOpacity={0.9} accessibilityRole="button">
                <Ionicons name="search" size={13} color={colors.navy} />
                <Text style={styles.searchAreaText}>Search this area</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.recenterFab} onPress={recenterOnUser} activeOpacity={0.9} accessibilityRole="button" accessibilityLabel="Recenter on my location">
              <Ionicons name="locate" size={18} color={colors.navy} />
            </TouchableOpacity>
          </View>

          {(locationDenied || locationUnavailable || !hasLocation) && !locationLoading ? (
            <ManualLocationFallback
              onResolved={(loc) => setLocation({ latitude: loc.latitude, longitude: loc.longitude, accuracy: 0 })}
            />
          ) : null}

          <View style={styles.filtersCard}>
            <Text style={styles.filtersTitle}>Filters</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {RADIUS_OPTIONS.map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.chip, map.radiusMeters === r && styles.chipActive]}
                  onPress={() => map.setRadius(r)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: map.radiusMeters === r }}
                >
                  <Text style={[styles.chipLabel, map.radiusMeters === r && styles.chipLabelActive]}>{RADIUS_LABELS[r]}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {HOME_SERVICES.filter((s) => s.categoryId).map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.chip, map.category === s.categoryId && styles.chipActive]}
                  onPress={() => map.setCategory(map.category === s.categoryId ? undefined : s.categoryId)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: map.category === s.categoryId }}
                >
                  <Text style={[styles.chipLabel, map.category === s.categoryId && styles.chipLabelActive]}>{s.title}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {[
                { label: 'Any rating', value: null as number | null },
                { label: '4.0+', value: 4 as number | null },
                { label: '4.5+', value: 4.5 as number | null },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.label}
                  style={[styles.chip, map.minRating === opt.value && styles.chipActive]}
                  onPress={() => map.setMinRating(opt.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: map.minRating === opt.value }}
                >
                  <Text style={[styles.chipLabel, map.minRating === opt.value && styles.chipLabelActive]}>★ {opt.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.availableRow} onPress={() => map.setAvailableOnly(!map.availableOnly)} accessibilityRole="checkbox" accessibilityState={{ checked: map.availableOnly }}>
              <Ionicons name={map.availableOnly ? 'checkbox' : 'checkbox-outline'} color={colors.brandOrange} size={20} />
              <Text style={styles.availableLabel}>Available now</Text>
            </TouchableOpacity>
          </View>

          {!hasLocation && !locationLoading ? (
            <View style={styles.centerState}>
              <Text style={styles.centerText}>Set your location to find nearby garages.</Text>
            </View>
          ) : isLoading ? (
            <View style={styles.skeletonWrap}>
              <View style={styles.skeletonCard} />
              <View style={styles.skeletonCard} />
              <Text style={styles.centerText}>Finding garages near you…</Text>
            </View>
          ) : queryError ? (
            <View style={styles.centerState}>
              <Text style={styles.centerText}>Couldn&apos;t load garages.</Text>
              <Button title="Retry" variant="outline" onPress={() => void refetch()} disabled={isFetching} />
            </View>
          ) : filteredGarages.length === 0 ? (
            <EmptyState
              icon="map-outline"
              title="No garages nearby"
              message={`No verified garages found within ${radiusLabel}. Try a wider search.`}
              actionLabel={
                RADIUS_OPTIONS.indexOf(map.radiusMeters as (typeof RADIUS_OPTIONS)[number]) < RADIUS_OPTIONS.length - 1
                  ? `Search within ${RADIUS_LABELS[RADIUS_OPTIONS[RADIUS_OPTIONS.indexOf(map.radiusMeters as (typeof RADIUS_OPTIONS)[number]) + 1]]}`
                  : undefined
              }
              onAction={() => {
                const idx = RADIUS_OPTIONS.indexOf(map.radiusMeters as (typeof RADIUS_OPTIONS)[number]);
                if (idx >= 0 && idx < RADIUS_OPTIONS.length - 1) map.setRadius(RADIUS_OPTIONS[idx + 1]);
              }}
            />
          ) : (
            <View style={styles.carouselBox}>
              <GarageCarousel
                ref={carouselRef}
                garages={filteredGarages}
                selectedGarageId={selectedGarageId ?? undefined}
                onSelectGarage={(g) => selectGarage(g, 'carousel')}
              />
            </View>
          )}
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* Floating cart bar (prototype) */}
      {cartItems.length > 0 ? (
        <TouchableOpacity style={styles.cartBar} onPress={() => setCartOpen(true)} activeOpacity={0.92} accessibilityRole="button">
          <View style={styles.cartBarLeft}>
            <Text style={styles.cartCount}>{cartItems.length}</Text>
            <View>
              <Text style={styles.cartBarLabel}>Estimated Total</Text>
              <Text style={styles.cartBarTotal}>{formatINR(cartTotal)}</Text>
            </View>
          </View>
          <View style={styles.cartBarRight}>
            <Text style={styles.cartBarCta}>View Cart</Text>
            <Ionicons name="chevron-forward" size={16} color="#FB923C" />
          </View>
        </TouchableOpacity>
      ) : null}

      <PackageSheet pkg={selectedPackage} onClose={() => setSelectedPackage(null)} />
      <CartSheet visible={cartOpen} onClose={() => setCartOpen(false)} onConfirm={onConfirmCart} confirming={confirmingCart} />
      <VehicleSwitcherSheet
        visible={vehicleSheetOpen}
        vehicles={vehicles ?? []}
        activeVehicleId={activeVehicle?.id ?? activeVehicleId}
        onClose={() => setVehicleSheetOpen(false)}
        onSelect={(id) => {
          setActiveVehicleId(id);
          useBookingStore.getState().setVehicleId(id);
        }}
        onAddNew={() => {
          setVehicleSheetOpen(false);
          router.push('/(tabs)/vehicles');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  gap12: { gap: 12 },
  headerSafe: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  addressBtn: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, minWidth: 0, flexShrink: 1 },
  addressIcon: { width: 32, height: 32, borderRadius: 12, backgroundColor: colors.brandOrangeSoft, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  addressTextBlock: { minWidth: 0 },
  addressLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addressLabel: { fontSize: 12, fontWeight: '800', color: colors.textPrimary },
  addressSub: { fontSize: 11, color: colors.textSecondary, maxWidth: 150 },
  vehiclePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.navy,
    borderRadius: 999,
    paddingLeft: 10,
    paddingRight: 8,
    paddingVertical: 7,
    maxWidth: 170,
  },
  vehiclePillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700', flexShrink: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.lg,
    marginTop: 12,
    paddingLeft: 14,
    paddingRight: 10,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, paddingVertical: 11, fontSize: 12, fontWeight: '500', color: colors.textPrimary },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, gap: 20, paddingBottom: 24 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.brandBlueSoft, borderRadius: radius.md, padding: 12 },
  bannerWarn: { backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: 12 },
  bannerText: { fontSize: 12, color: '#374151', flex: 1 },
  hero: {
    overflow: 'hidden',
    borderRadius: radius.xxl,
    backgroundColor: colors.navy,
    padding: 20,
  },
  heroGlow: { position: 'absolute', width: 128, height: 128, borderRadius: 64, backgroundColor: 'rgba(255,87,34,0.28)' },
  heroGlowTop: { right: -24, top: -24 },
  heroWatermark: { position: 'absolute', right: 12, bottom: 12 },
  heroContent: { maxWidth: '80%' },
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brandOrange,
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 8,
  },
  heroTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 11, color: '#CBD5E1', marginTop: 4, lineHeight: 16 },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 14,
  },
  heroCtaText: { fontSize: 12, fontWeight: '800', color: colors.textPrimary },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  sectionHint: { fontSize: 11, fontWeight: '600', color: colors.brandOrangeDark },
  sectionCount: { fontSize: 11, color: colors.textMuted },
  servicesGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  serviceItem: { width: '23%', alignItems: 'center', marginBottom: 12, position: 'relative' },
  serviceBadge: {
    position: 'absolute',
    top: -6,
    right: 0,
    zIndex: 2,
    backgroundColor: colors.brandOrange,
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  serviceTile: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    borderWidth: 1,
    borderColor: colors.surface,
  },
  serviceLabel: { fontSize: 10, fontWeight: '600', color: '#334155', textAlign: 'center', lineHeight: 13 },
  packageCard: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderLight, padding: 16, ...cardShadow },
  packageTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  packageTagRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  packageTag: {
    backgroundColor: colors.brandOrangeSoft,
    color: colors.brandOrangeDark,
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  ratingText: { fontSize: 10, fontWeight: '700', color: '#475569' },
  packageTitle: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  packageSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  detailsLink: { fontSize: 11, fontWeight: '700', color: colors.brandBlue, marginTop: 4 },
  packageFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderLight },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  packagePrice: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
  packageOriginal: { fontSize: 11, color: colors.textMuted, textDecorationLine: 'line-through' },
  partsIncl: { fontSize: 9, fontWeight: '700', color: colors.success, backgroundColor: colors.successSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  selectBtn: { backgroundColor: colors.brandOrange, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 8 },
  selectBtnAdded: { backgroundColor: colors.successSoft, borderWidth: 1, borderColor: '#A7F3D0' },
  selectBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  selectBtnTextAdded: { color: '#047857' },
  retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.brandOrangeSoft, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 6 },
  retryBtnText: { fontSize: 11, fontWeight: '700', color: colors.brandOrangeDark },
  mapBox: { height: 360, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderLight, backgroundColor: colors.surfaceMuted },
  searchAreaPill: {
    position: 'absolute', top: 12, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.surface, borderRadius: 999, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, paddingVertical: 8,
    shadowColor: '#0F172A', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4,
  },
  searchAreaText: { fontSize: 12, fontWeight: '700', color: colors.navy },
  recenterFab: {
    position: 'absolute', right: 12, bottom: 12,
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#0F172A', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5,
  },
  skeletonWrap: { gap: 10, paddingVertical: 8 },
  skeletonCard: { height: 110, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.borderLight },
  filtersCard: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderLight, padding: 14, gap: 8 },
  filtersTitle: { fontSize: 11, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.brandOrangeSoft, borderColor: colors.brandOrange },
  chipLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  chipLabelActive: { color: colors.brandOrangeDark, fontWeight: '700' },
  availableRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  availableLabel: { fontSize: 13, color: '#374151' },
  centerState: { alignItems: 'center', gap: 12, paddingVertical: 16 },
  centerText: { color: colors.textSecondary, fontSize: 13, textAlign: 'center' },
  carouselBox: { height: 168 },
  bottomSpacer: { height: 8 },
  cartBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 78,
    backgroundColor: colors.navy,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#0F172A',
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  cartBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cartCount: { width: 24, height: 24, borderRadius: 8, backgroundColor: colors.brandOrange, color: '#FFFFFF', fontSize: 11, fontWeight: '800', textAlign: 'center', lineHeight: 24, overflow: 'hidden' },
  cartBarLabel: { fontSize: 11, fontWeight: '600', color: '#CBD5E1', lineHeight: 13 },
  cartBarTotal: { fontSize: 14, fontWeight: '800', color: '#FFFFFF', lineHeight: 17 },
  cartBarRight: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  cartBarCta: { fontSize: 12, fontWeight: '700', color: '#FB923C' },
});
