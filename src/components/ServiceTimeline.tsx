import { StyleSheet, Text, View } from 'react-native';
import { SERVICE_STAGES, STATUS_LABELS, ServiceStage } from '@/constants/services';
import { formatDateTime } from '@/utils/formatters';
import type { ServiceRequest } from '@/types';

interface ServiceTimelineProps {
  status: ServiceRequest['status'];
  createdAt?: string;
}

const stageOrder: Record<string, number> = {
  PENDING: 0,
  QUOTED: 1,
  ACCEPTED: 2,
  IN_PROGRESS: 3,
  READY: 4,
  COMPLETED: 5,
  CANCELLED: 99,
};

export function ServiceTimeline({ status, createdAt }: ServiceTimelineProps) {
  const current = stageOrder[status] ?? 0;
  const cancelled = status === 'CANCELLED';

  return (
    <View style={styles.container}>
      {SERVICE_STAGES.map((stage: ServiceStage, index: number) => {
        const state = cancelled
          ? 'cancelled'
          : status === stage.stageName
            ? 'active'
            : index < current
              ? 'completed'
              : 'pending';
        return (
          <View key={stage.key} style={styles.stepRow}>
            <View style={styles.markerWrap}>
              <View style={[styles.marker, styles[`marker_${state}`]]} />
              {index !== SERVICE_STAGES.length - 1 ? <View style={[styles.line, styles[`line_${state}`]]} /> : null}
            </View>
            <View style={styles.textWrap}>
              <Text style={[styles.stageTitle, styles[`title_${state}`]]}>{stage.label}</Text>
              <Text style={styles.stageDesc}>{stage.description}</Text>
              {index === current && state === 'active' ? <Text style={styles.stageTime}>{formatDateTime(createdAt)}</Text> : null}
            </View>
          </View>
        );
      })}
      {cancelled ? <Text style={styles.cancelled}>This request was cancelled.</Text> : null}
      <Text style={styles.statusBadge}>{STATUS_LABELS[status] ?? status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12, paddingBottom: 8 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  markerWrap: { alignItems: 'center', width: 24 },
  marker: {
    width: 10,
    height: 10,
    borderRadius: 999,
    marginTop: 6,
    backgroundColor: '#D1D5DB',
  },
  line: {
    width: 2,
    height: 26,
    marginTop: 6,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
  },
  textWrap: { flex: 1, gap: 2 },
  stageTitle: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  title_active: { color: '#111827' },
  title_completed: { color: '#111827', fontWeight: '700' },
  stageDesc: { fontSize: 12, color: '#9CA3AF', lineHeight: 16 },
  stageTime: { fontSize: 11, color: '#047857' },
  cancelled: { fontSize: 12, color: '#DC2626' },
  statusBadge: { fontSize: 12, fontWeight: '700', color: '#2563EB', textAlign: 'right', alignSelf: 'flex-end' },
  marker_completed: { backgroundColor: '#047857' },
  marker_active: { backgroundColor: '#2563EB' },
  marker_cancelled: { backgroundColor: '#DC2626' },
  marker_pending: { backgroundColor: '#D1D5DB' },
  line_completed: { backgroundColor: '#047857' },
  line_active: { backgroundColor: '#2563EB' },
  line_cancelled: { backgroundColor: '#DC2626' },
  line_pending: { backgroundColor: '#D1D5DB' },
  title_pending: { color: '#9CA3AF' },
  title_cancelled: { color: '#DC2626' },
});
