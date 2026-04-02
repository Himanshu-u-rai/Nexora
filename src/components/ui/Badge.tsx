import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

type BadgeProps = {
  label: string;
  color?: 'green' | 'yellow' | 'red' | 'blue' | 'gray';
};

const colorMap = {
  green: { bg: '#dcfce7', text: '#166534' },
  yellow: { bg: '#fef9c3', text: '#854d0e' },
  red: { bg: '#fee2e2', text: '#991b1b' },
  blue: { bg: '#dbeafe', text: '#1e40af' },
  gray: { bg: '#f3f4f6', text: '#374151' },
};

export default function Badge({ label, color = 'gray' }: BadgeProps) {
  const { bg, text } = colorMap[color];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  text: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
});
