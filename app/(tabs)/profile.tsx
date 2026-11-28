import { StyleSheet, Text, TouchableOpacity, View, Alert } from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '@/store/auth.store';
import { formatPhone } from '@/utils/formatters';

export default function Profile() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Profile</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.name}>{user?.fullName || 'You'}</Text>
        <Text style={styles.phone}>{user?.phone ? formatPhone(user.phone) : 'Not set'}</Text>
        <Text style={styles.role}>Role: {user?.role ?? 'CUSTOMER'}</Text>
      </View>

      <TouchableOpacity style={styles.row} onPress={() => router.push('/(tabs)/bookings')}>
        <Text style={styles.rowLabel}>Bookings</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.row} onPress={() => router.push('/(tabs)/vehicles')}>
        <Text style={styles.rowLabel}>My Vehicles</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.logout} onPress={() => Alert.alert('Sign out', 'Are you sure?', [{ text: 'Cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => void logout() }])}>
        <Text style={styles.logoutLabel}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 8 },
  header: { marginBottom: 8 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, padding: 16, gap: 2, marginBottom: 10 },
  name: { fontSize: 18, fontWeight: '700', color: '#111827' },
  phone: { fontSize: 13, color: '#6B7280' },
  role: { fontSize: 12, color: '#9CA3AF' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  rowLabel: { color: '#374151', fontSize: 15 },
  logout: { marginTop: 20, backgroundColor: '#DC2626', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  logoutLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
