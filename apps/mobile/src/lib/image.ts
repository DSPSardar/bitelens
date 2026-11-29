import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const MAX_LONG_SIDE = 1280;

/** Shrinks a photo to at most 1,280 px on the long side and re-encodes it as JPEG. */
export async function compressPhoto(photo: {
  uri: string;
  width: number;
  height: number;
}): Promise<string> {
  const context = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > MAX_LONG_SIDE) {
    context.resize(
      photo.width >= photo.height ? { width: MAX_LONG_SIDE } : { height: MAX_LONG_SIDE },
    );
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return saved.uri;
}
