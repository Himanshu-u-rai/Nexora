import React from 'react';
import { Image, StyleSheet, Text, View, ViewStyle } from 'react-native';

type BrandLogoProps = {
  size?: number;
  showName?: boolean;
  subtitle?: string;
  style?: ViewStyle;
};

const logoMark = require('../../assets/branding/logo-mark.png');

export default function BrandLogo({
  size = 56,
  showName = true,
  subtitle,
  style,
}: BrandLogoProps) {
  return (
    <View style={[styles.row, style]}>
      <Image
        source={logoMark}
        style={{ width: size, height: size, borderRadius: size * 0.24 }}
        resizeMode="cover"
      />
      {showName ? (
        <View style={styles.textWrap}>
          <Text style={styles.name}>Nexora</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  textWrap: {
    marginLeft: 10,
  },
  name: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 0.2,
  },
  subtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 1,
    fontWeight: '600',
  },
});
