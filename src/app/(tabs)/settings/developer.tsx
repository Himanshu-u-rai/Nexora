import React from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';

const DEVELOPER_NAME = 'Himanshu Rai';
const DEVELOPER_EMAIL = 'Hiamanshurai114@gmail.com';

const SERVICE_AREAS = [
  'Mobile app development (Android/iOS cross-platform)',
  'Business website and admin dashboard development',
  'Custom SaaS product architecture and development',
  'ERP and CRM module design and implementation',
  'Legacy app modernization and feature expansion',
];

const DELIVERY_MODELS = [
  'New product build from idea to deployment',
  'Existing product maintenance and upgrades',
  'Feature sprint execution for business teams',
  'Long-term technical partnership for scaling',
];

const TECH_FOCUS = [
  'React Native',
  'Web Apps',
  'SaaS Platforms',
  'ERP',
  'CRM',
  'API Integrations',
  'Offline-first Apps',
  'Database Design',
];

export default function DeveloperDetailsScreen() {
  const handleContact = async () => {
    const mailtoUrl = `mailto:${DEVELOPER_EMAIL}?subject=Tech%20Services%20Inquiry`;
    const canOpen = await Linking.canOpenURL(mailtoUrl);

    if (!canOpen) {
      Alert.alert(
        'Email App Not Available',
        `Please contact directly at ${DEVELOPER_EMAIL}`
      );
      return;
    }

    await Linking.openURL(mailtoUrl);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Card>
        <Text style={styles.title}>Developer Details</Text>
        <Text style={styles.subtitle}>Developed by {DEVELOPER_NAME}</Text>
        <Text style={styles.paragraph}>
          For any kind of tech services, including app development, website
          development, SaaS products, ERP systems, and CRM solutions, you can
          directly contact the developer using the details below.
        </Text>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Contact</Text>
        <Text style={styles.value}>{DEVELOPER_EMAIL}</Text>
        <Text style={styles.helperText}>Typical response time: within 24 hours</Text>
        <Button
          label="Contact Developer"
          variant="outline"
          onPress={handleContact}
          fullWidth
          style={{ marginTop: 10 }}
        />
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Services You Can Hire For</Text>
        <View style={styles.list}>
          {SERVICE_AREAS.map((service) => (
            <Text key={service} style={styles.listItem}>• {service}</Text>
          ))}
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Project Engagement</Text>
        <View style={styles.list}>
          {DELIVERY_MODELS.map((model) => (
            <Text key={model} style={styles.listItem}>• {model}</Text>
          ))}
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Technology Focus</Text>
        <View style={styles.tagWrap}>
          {TECH_FOCUS.map((item) => (
            <View key={item} style={styles.tag}>
              <Text style={styles.tagText}>{item}</Text>
            </View>
          ))}
        </View>
      </Card>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, paddingBottom: 28 },
  title: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  subtitle: { fontSize: 14, color: '#334155', fontWeight: '600', marginTop: 6 },
  paragraph: { fontSize: 13, color: '#475569', lineHeight: 20, marginTop: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#334155', marginBottom: 8 },
  value: { fontSize: 14, color: '#0f172a', fontWeight: '600' },
  helperText: { fontSize: 12, color: '#64748b', marginTop: 5 },
  list: { gap: 8 },
  listItem: { fontSize: 14, color: '#334155', lineHeight: 20 },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tag: {
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tagText: {
    fontSize: 12,
    color: '#1e3a8a',
    fontWeight: '600',
  },
});