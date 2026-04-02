import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

type BadgeProps = {
  label: string;
  color?: 'green' | 'yellow' | 'red' | 'blue' | 'gray';
};

const colorMap = {
  green: { bg: '#e9f7ef', text: '#146c43' },
  yellow: { bg: '#fff4df', text: '#8a5b00' },
  red: { bg: '#fdecec', text: '#9f1c1c' },
  blue: { bg: '#e8f0f7', text: '#0f4c81' },
  gray: { bg: '#eef2f6', text: '#334155' },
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
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  text: { fontSize: 11, fontWeight: '700', letterSpacing: 0.2 },
});
