import { APP_NAME, TAGLINE } from '@bitelens/core';
import { StyleSheet, Text, View } from 'react-native';

// Phase 0 placeholder. The real Welcome screen is built in Phase 2.
export default function Index() {
  return (
    <View style={styles.container}>
      <Text style={styles.name}>{APP_NAME}</Text>
      <Text style={styles.tagline}>{TAGLINE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#FFFFFF',
  },
  name: { fontSize: 40, fontWeight: '700', color: '#111111' },
  tagline: { marginTop: 8, fontSize: 17, color: '#444444', textAlign: 'center' },
});
