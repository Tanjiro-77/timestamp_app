import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { showAlert } from '../components/AppAlert';
import { openLogoCropper } from '../components/LogoCropModal';

/**
 * Picks a PNG/JPG logo from the device gallery with permission handling,
 * copies it into permanent app storage (Paths.document) with a fresh filename
 * so Android cache clears and Image URI caching never break or show a stale logo.
 */
export async function pickCustomLogo(previousUri?: string | null): Promise<string | null> {
  try {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert(
        'Photos Permission Required',
        'Please allow Photos access so you can select a custom logo.'
      );
      return null;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      // Use GridProof's built-in high-contrast cropper so crop handles stay visible on white images
      allowsEditing: false,
      quality: 1,
    });

    if (result.canceled || result.assets.length === 0) {
      return null;
    }

    const asset = result.assets[0];
    const croppedUri =
      Platform.OS === 'web'
        ? asset.uri
        : await openLogoCropper(asset.uri, asset.width || 1000, asset.height || 1000);
    if (!croppedUri) {
      return null;
    }

    const pickedUri = croppedUri;
    if (Platform.OS === 'web') {
      return pickedUri;
    }

    try {
      const rawExt = pickedUri.split('?')[0].split('.').pop()?.toLowerCase() ?? 'png';
      const ext = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : 'png';
      const src = new File(pickedUri);
      const dest = new File(Paths.document, `custom-logo-${Date.now()}.${ext}`);
      await src.copy(dest, { overwrite: true });

      // Clean up the previous logo copy in app documents to avoid storage buildup
      if (previousUri && previousUri.includes('custom-logo-')) {
        try {
          const oldFile = new File(previousUri);
          if (oldFile.exists) oldFile.delete();
        } catch {
          // Ignore cleanup errors
        }
      }
      return dest.uri;
    } catch {
      return pickedUri;
    }
  } catch (err) {
    const msg =
      err instanceof Error && err.message ? err.message : 'Unable to pick logo image.';
    showAlert('Logo Upload Failed', msg);
    return null;
  }
}
