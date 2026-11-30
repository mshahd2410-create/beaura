import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid, DateTimePickerEvent } from '@react-native-community/datetimepicker';

type Props = {
  mode: 'date' | 'time';
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minimumDate?: Date;
};

function parseValue(value: string, mode: 'date' | 'time') {
  if (mode === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day, 12, 0, 0);
  }
  if (mode === 'time' && /^\d{2}:\d{2}$/.test(value)) {
    const [hours, minutes] = value.split(':').map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date;
  }
  return new Date();
}

function formatValue(date: Date, mode: 'date' | 'time') {
  const pad = (value: number) => String(value).padStart(2, '0');
  return mode === 'date'
    ? date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    : pad(date.getHours()) + ':' + pad(date.getMinutes());
}

export default function DateTimeField({ mode, value, onChange, placeholder, minimumDate }: Props) {
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState(() => parseValue(value, mode));
  const pickerValue = useMemo(() => parseValue(value, mode), [value, mode]);
  const label = mode === 'date' ? 'Choose date' : 'Choose time';

  function openPicker() {
    const initial = parseValue(value, mode);
    setDraft(initial);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initial,
        mode,
        display: mode === 'date' ? 'calendar' : 'clock',
        is24Hour: true,
        minimumDate: mode === 'date' ? minimumDate : undefined,
        onChange: (event: DateTimePickerEvent, selectedDate?: Date) => {
          if (event.type === 'set' && selectedDate) onChange(formatValue(selectedDate, mode));
        },
      });
      return;
    }
    setVisible(true);
  }

  return (
    <>
      <Pressable onPress={openPicker} style={styles.field} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={[styles.value, !value && styles.placeholder]}>
          {value || placeholder || (mode === 'date' ? 'Select a date' : 'Select a time')}
        </Text>
        <Text style={styles.icon}>{mode === 'date' ? '▦' : '◷'}</Text>
      </Pressable>
      {Platform.OS === 'ios' ? (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
          <View style={styles.backdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setVisible(false)} />
            <View style={styles.sheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>{label}</Text>
                <Pressable onPress={() => setVisible(false)}><Text style={styles.cancel}>Cancel</Text></Pressable>
              </View>
              <DateTimePicker
                value={draft}
                mode={mode}
                display="spinner"
                onChange={(_event, selectedDate) => { if (selectedDate) setDraft(selectedDate); }}
                minimumDate={mode === 'date' ? minimumDate : undefined}
                is24Hour
                themeVariant="light"
                textColor="#171018"
                style={styles.picker}
              />
              <Pressable style={styles.doneButton} onPress={() => { onChange(formatValue(draft, mode)); setVisible(false); }}>
                <Text style={styles.doneText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  field: { minHeight: 50, borderWidth: 1, borderColor: '#eadff5', borderRadius: 14, paddingHorizontal: 14, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { color: '#171018', fontSize: 13 },
  placeholder: { color: '#A99BAD' },
  icon: { color: '#8B50A9', fontSize: 20, marginLeft: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(23,16,24,0.28)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fffafc', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 30 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sheetTitle: { color: '#171018', fontSize: 16, fontWeight: '700' },
  cancel: { color: '#806f85', fontSize: 13 },
  picker: { height: 190, alignSelf: 'stretch' },
  doneButton: { height: 48, borderRadius: 14, backgroundColor: '#171018', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  doneText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
