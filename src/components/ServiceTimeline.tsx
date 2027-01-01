import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SERVICE_STAGES, STATUS_LABELS, ServiceStage } from '@/constants/services';
import { formatDateTime } from '@/utils/formatters';
import type { ServiceRequest, TrackingLog } from '@/types';
import { colors } from '@/theme';

interface ServiceTimelineProps {
  status: ServiceRequest['status'];
  createdAt?: string;
  /** Real backend tracking logs; when provided they render below the stepper. */
  trackingLogs?: TrackingLog[];
}

/** Request status → SERVICE_STAGES index (PENDING→REQUESTED, ACCEPTED→CHECKED_IN, …). */
const STATUS_STAGE_INDEX: Record<string, number> = {
  PENDING: 0,
  QUOTED: 1,
  ACCEPTED: 2,
  IN_PROGRESS: 3,
  READY: 4,
  COMPLETED: 5,
  CANCELLED: 99,
};

export function ServiceTimeline({ status, createdAt, trackingLogs }: ServiceTimelineProps) {
  const current = STATUS_STAGE_INDEX[status] ?? 0;
  const cancelled = status === 'CANCELLED';

  return (
    <View style={styles.container}>
      {SERVICE_STAGES.map((stage: ServiceStage, index: number) => {
        const state = cancelled
          ? 'cancelled'
          : index === current
            ? 'active'
            : index < current
              ? 'completed'
              : 'pending';
        const done = state === 'completed' || (state === 'active' && index < current);
        return (
          <View key={stage.key} style={styles.stepRow}>
            <View style={styles.markerWrap}>
              <View style={[styles.marker, styles[`marker_${state}`]]}>
                {done ? <Ionicons name="checkmark" size={11} color="#FFFFFF" /> : null}
                {state === 'active' ? <View style={styles.markerDot} /> : null}
              </View>
              {index !== SERVICE_STAGES.length - 1 ? <View style={[styles.line, state === 'completed' || state === 'active' ? styles.lineDone : styles.linePending]} /> : null}
            </View>
            <View style={styles.textWrap}>
              <Text style={[styles.stageTitle, styles[`title_${state}`]]}>{stage.label}</Text>
              <Text style={styles.stageDesc}>{stage.description}</Text>
              {index === current && state === 'active'
                ? <Text style={styles.stageTime}>{formatDateTime(trackingLogs?.find((l) => l.stageName === stage.stageName)?.createdAt ?? createdAt)}</Text>
                : null}
            </View>
          </View>
        );
      })}
      {cancelled ? <Text style={styles.cancelled}>This request was cancelled.</Text> : null}
      <Text style={styles.statusBadge}>{STATUS_LABELS[status] ?? status}</Text>
      {trackingLogs?.length ? (
        <View style={styles.logsWrap}>
          <Text style={styles.logsTitle}>Activity</Text>
          {trackingLogs.map((log) => (
            <View key={log.id} style={styles.logRow}>
              <Text style={styles.logStage}>{log.stageName}</Text>
              <Text style={styles.logTime}>{formatDateTime(log.createdAt)}</Text>
              {log.remarks ? <Text style={styles.logRemarks}>{log.remarks}</Text> : null}
              {log.actorRole ? <Text style={styles.logActor}>by {log.actorRole.toLowerCase()}</Text> : null}
              {log.mediaUrls?.length ? (
                <View style={styles.logMedia}>
                  {log.mediaUrls.slice(0, 4).map((uri) => (
                    <Image key={uri} source={{ uri }} style={styles.logThumb} resizeMode="cover" />
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 4, paddingBottom: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  markerWrap: { alignItems: 'center', width: 28 },
  marker: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  line: { width: 2, height: 26, borderRadius: 1 },
  lineDone: { backgroundColor: colors.brandOrange },
  linePending: { backgroundColor: colors.border },
  textWrap: { flex: 1, gap: 2, paddingBottom: 10 },
  stageTitle: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  title_active: { color: colors.textPrimary, fontWeight: '800' },
  title_completed: { color: colors.textPrimary, fontWeight: '700' },
  stageDesc: { fontSize: 11, color: colors.textMuted, lineHeight: 15 },
  stageTime: { fontSize: 11, fontWeight: '600', color: colors.brandOrangeDark },
  cancelled: { fontSize: 12, color: colors.danger },
  statusBadge: { fontSize: 11, fontWeight: '800', color: colors.brandOrangeDark, textTransform: 'uppercase', letterSpacing: 0.4, alignSelf: 'flex-end' },
  marker_completed: { backgroundColor: colors.brandOrange },
  marker_active: { backgroundColor: colors.brandOrange },
  marker_cancelled: { backgroundColor: colors.danger },
  marker_pending: { backgroundColor: colors.surfaceMuted },
  title_pending: { color: colors.textMuted },
  title_cancelled: { color: colors.danger },
  logsWrap: { marginTop: 10, gap: 8, borderTopWidth: 1, borderTopColor: colors.borderLight, paddingTop: 10 },
  logsTitle: { fontSize: 13, fontWeight: '800', color: colors.textPrimary },
  logRow: { gap: 2, backgroundColor: colors.background, borderRadius: 10, padding: 10 },
  logStage: { fontSize: 12, fontWeight: '800', color: colors.textPrimary },
  logTime: { fontSize: 11, color: colors.textMuted },
  logRemarks: { fontSize: 12, color: colors.textSecondary },
  logActor: { fontSize: 11, color: colors.textMuted, fontStyle: 'italic' },
  logMedia: { flexDirection: 'row', gap: 6, marginTop: 4 },
  logThumb: { width: 56, height: 56, borderRadius: 8 },
});
