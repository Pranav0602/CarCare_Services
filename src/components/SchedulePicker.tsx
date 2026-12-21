import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useState } from 'react';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';

import { validateSchedule } from '@/utils/schedule';
import { formatDateTime } from '@/utils/formatters';

interface SchedulePickerProps {
  /** Currently selected ISO timestamp, if any. */
  value?: string;
  onChange: (iso: string | undefined) => void;
  /** Schedule optional? If false, require a valid future time. */
  required?: boolean;
  minMinutesAhead?: number;
}

/**
 * Date/time selection control. Replaces free-text schedule entry.
 * On Android shows date then time; on iOS shows a datetime spinner.
 * Validates and emits a canonical ISO 8601 UTC timestamp.
 */
export function SchedulePicker({ value, onChange, required, minMinutesAhead = 5 }: SchedulePickerProps) {
  const initial = value ? new Date(value) : undefined;
  const [date, setDate] = useState<Date>(initial && !Number.isNaN(initial.getTime()) ? initial : nextHour());
  const [showDate, setShowDate] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const commit = (d: Date) => {
    const v = validateSchedule(d, { minMinutesAhead });
    if (!v.valid) {
      setError(v.error ?? 'Invalid time');
      // still surface selection but flag invalid
      onChange(undefined);
    } else {
      setError(null);
      onChange(v.iso);
    }
  };

  const onPickDate = (_e: DateTimePickerEvent, selected?: Date) => {
    setShowDate(false);
    if (!selected) return;
    const merged = new Date(date);
    merged.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
    setDate(merged);
    if (Platform.OS === 'android') {
      setShowTime(true); // chain: pick time next on Android
    } else {
      commit(merged);
    }
  };

  const onPickTime = (_e: DateTimePickerEvent, selected?: Date) => {
    setShowTime(false);
    if (!selected) return;
    const merged = new Date(date);
    merged.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    setDate(merged);
    commit(merged);
  };

  const clear = () => {
    setError(null);
    onChange(undefined);
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.pickerButton} onPress={() => setShowDate(true)} accessibilityLabel="Choose date and time">
        <Text style={styles.pickerText}>{value ? formatDateTime(value) : 'Choose date & time'}</Text>
      </TouchableOpacity>

      {showDate ? (
        <DateTimePicker
          value={date}
          mode={Platform.OS === 'ios' ? 'datetime' : 'date'}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          minimumDate={new Date()}
          onChange={Platform.OS === 'ios' ? (e, d) => { setShowDate(false); if (d) { setDate(d); commit(d); } } : onPickDate}
        />
      ) : null}

      {showTime ? <DateTimePicker value={date} mode="time" display="default" onChange={onPickTime} /> : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {value ? <TouchableOpacity onPress={clear} accessibilityLabel="Clear schedule"><Text style={styles.clear}>Clear</Text></TouchableOpacity> : null}
      {!required ? <Text style={styles.hint}>Optional. Leave blank to let the garage suggest a time.</Text> : null}
    </View>
  );
}

function nextHour(): Date {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return d;
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  pickerButton: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#F8FAFC' },
  pickerText: { fontSize: 13, fontWeight: '500', color: '#0F172A' },
  error: { color: '#DC2626', fontSize: 12 },
  clear: { color: '#E64A19', fontSize: 12, fontWeight: '700' },
  hint: { color: '#94A3B8', fontSize: 11 },
});
