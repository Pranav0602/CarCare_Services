import { Tabs } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '@/theme';

const TAB_META: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap; iconOutline: keyof typeof Ionicons.glyphMap }> = {
  index: { label: 'Overview', icon: 'grid', iconOutline: 'grid-outline' },
  garages: { label: 'Garages', icon: 'business', iconOutline: 'business-outline' },
  bookings: { label: 'Bookings', icon: 'calendar', iconOutline: 'calendar-outline' },
  users: { label: 'Users', icon: 'people', iconOutline: 'people-outline' },
  more: { label: 'More', icon: 'ellipsis-horizontal-circle', iconOutline: 'ellipsis-horizontal-circle-outline' },
};

/** Wide-viewport sidebar rail (tablet/web ≥900dp). */
function WideRail({ state, navigation }: any) {
  const insets = useSafeAreaInsets();
  const currentRoute = state.routes[state.index]?.name;
  return (
    <View style={[styles.rail, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.railHeader}>
        <View style={styles.railLogo}>
          <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
        </View>
        <View>
          <Text style={styles.railTitle}>AutoCare</Text>
          <Text style={styles.railSub}>Admin console</Text>
        </View>
      </View>
      {state.routes.map((route: any) => {
        const meta = TAB_META[route.name];
        if (!meta) return null;
        const focused = currentRoute === route.name;
        return (
          <Pressable
            key={route.key}
            onPress={() => navigation.navigate(route.name)}
            style={[styles.railItem, focused && styles.railItemActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
          >
            <Ionicons name={focused ? meta.icon : meta.iconOutline} size={20} color={focused ? '#FFFFFF' : '#CBD5E1'} />
            <Text style={[styles.railItemText, focused && styles.railItemTextActive]}>{meta.label}</Text>
          </Pressable>
        );
      })}
      <Text style={styles.railFoot}>Restricted · audit-logged</Text>
    </View>
  );
}

function TabIcon({ icon, color, size, focused }: { icon: keyof typeof Ionicons.glyphMap; color: any; size: number; focused?: boolean }) {
  return <Ionicons name={icon} color={color} size={focused ? size : size - 2} />;
}

export default function AdminTabLayout() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 900;

  return (
    <Tabs
      {...(wide ? { tabBar: (props: any) => <WideRail {...props} /> } : {})}
      screenOptions={{
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarShowLabel: true,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 2 },
        tabBarStyle: {
          height: 58 + insets.bottom,
          paddingBottom: insets.bottom + 6,
          paddingTop: 6,
          backgroundColor: 'rgba(255,255,255,0.97)',
          borderTopColor: colors.borderLight,
          borderTopWidth: 1,
        },
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Overview', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'grid' : 'grid-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="garages" options={{ title: 'Garages', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'business' : 'business-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="bookings" options={{ title: 'Bookings', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'calendar' : 'calendar-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="users" options={{ title: 'Users', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'people' : 'people-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'ellipsis-horizontal-circle' : 'ellipsis-horizontal-circle-outline'} color={color} size={24} focused={focused} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  rail: { width: 224, backgroundColor: colors.navy, paddingHorizontal: 14, gap: 6 },
  railHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, paddingBottom: 18 },
  railLogo: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.brandOrange, alignItems: 'center', justifyContent: 'center' },
  railTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  railSub: { fontSize: 11, color: '#94A3B8', fontWeight: '600' },
  railItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11,
  },
  railItemActive: { backgroundColor: colors.brandOrange },
  railItemText: { fontSize: 13, fontWeight: '700', color: '#CBD5E1' },
  railItemTextActive: { color: '#FFFFFF' },
  railFoot: { marginTop: 'auto', fontSize: 10, color: '#64748B', paddingHorizontal: 6 },
});
