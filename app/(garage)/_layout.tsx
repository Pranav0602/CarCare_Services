import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

function TabIcon({ icon, color, size, focused }: { icon: keyof typeof Ionicons.glyphMap; color: any; size: number; focused?: boolean }) {
  return <Ionicons name={icon} color={color} size={focused ? size : size - 2} />;
}

export default function GarageTabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brandBlue,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarShowLabel: true,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 2 },
        tabBarStyle: { height: 68, paddingBottom: 10, paddingTop: 6, backgroundColor: 'rgba(255,255,255,0.97)', borderTopColor: colors.borderLight, borderTopWidth: 1 },
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'speedometer' : 'speedometer-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="jobs" options={{ title: 'Jobs', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'construct' : 'construct-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="services" options={{ title: 'Services', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'pricetag' : 'pricetag-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="earnings" options={{ title: 'Earnings', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'cash' : 'cash-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'business' : 'business-outline'} color={color} size={24} focused={focused} /> }} />
    </Tabs>
  );
}
