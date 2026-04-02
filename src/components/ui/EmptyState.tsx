import React, { ComponentProps } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

type MaterialIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

type EmptyStateProps = {
  icon?: string;
  title: string;
  subtitle?: string;
};

export default function EmptyState({ icon = 'inbox-outline', title, subtitle }: EmptyStateProps) {
  const isIconName = /^[a-z0-9-]+$/i.test(icon);

  return (
    <View style={styles.container}>
      {isIconName ? (
        <MaterialCommunityIcons
          name={icon as MaterialIconName}
          size={46}
          color="#0f4c81"
          style={styles.icon}
        />
      ) : (
        <Text style={styles.icon}>{icon}</Text>
      )}
      <Text style={styles.title}>{title}</Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  icon: { marginBottom: 16 },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#374151',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
  },
});
