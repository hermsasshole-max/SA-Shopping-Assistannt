import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Share } from '@capacitor/share';

export function isNativeCapacitor(): boolean {
  return Capacitor.isNativePlatform();
}

export async function capturePhotoWithCapacitor(): Promise<{
  base64: string;
  mimeType: string;
  previewUrl: string;
} | null> {
  if (!Capacitor.isNativePlatform()) {
    return null;
  }

  const photo = await Camera.getPhoto({
    quality: 85,
    allowEditing: false,
    resultType: CameraResultType.Base64,
    source: CameraSource.Prompt,
    promptLabelHeader: 'Scan Till Slip',
    promptLabelPhoto: 'Choose from Gallery',
    promptLabelPicture: 'Take Till-Slip Photo',
  });

  if (!photo.base64String) {
    return null;
  }

  const mimeType = `image/${photo.format || 'jpeg'}`;
  return {
    base64: photo.base64String,
    mimeType,
    previewUrl: `data:${mimeType};base64,${photo.base64String}`,
  };
}

export async function shareShoppingListText(
  title: string,
  text: string
): Promise<'native' | 'web-share' | 'whatsapp' | 'clipboard'> {
  if (Capacitor.isNativePlatform()) {
    await Share.share({
      title,
      text,
      dialogTitle: 'Share SA Grocery List',
    });
    return 'native';
  }

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'web-share';
    } catch {
      // User cancelled or unsupported; fallback below
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return 'clipboard';
  }

  return 'whatsapp';
}
