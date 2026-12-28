import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { AlertHost } from './src/components/AppAlert';
import { CameraScreen } from './src/components/CameraScreen';
import { COLORS } from './src/theme/tokens';

export default function App() {
  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <CameraScreen />
      <AlertHost />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
});
