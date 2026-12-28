import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AlertHost } from './src/components/AppAlert';
import { CameraScreen } from './src/components/CameraScreen';
import { LogoCropHost } from './src/components/LogoCropModal';
import { COLORS } from './src/theme/tokens';

export default function App() {
  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <StatusBar style="light" />
        <CameraScreen />
        <LogoCropHost />
        <AlertHost />
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
});
