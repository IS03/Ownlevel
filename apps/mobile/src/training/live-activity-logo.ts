import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { widgetsDirectory } from 'expo-widgets';

let preparing: Promise<string | null> | null = null;

/** The widget extension cannot read the app sandbox. Copy a small bundled official isotipo once into the App Group. */
export function prepareLiveActivityLogo(): Promise<string | null> {
  if (!widgetsDirectory) return Promise.resolve(null);
  if (!preparing) {
    preparing = (async () => {
      const asset = Asset.fromModule(require('../../assets/brand/logo/isotipo-live-activity.png'));
      await asset.downloadAsync();
      if (!asset.localUri) return null;
      const destination = new File(widgetsDirectory, `ownlevel-workout-${asset.hash ?? 'bundled'}.png`);
      if (!destination.exists) await new File(asset.localUri).copy(destination);
      return destination.uri;
    })().catch(() => {
      preparing = null; // A temporary file or App Group failure may clear on a later foreground sync.
      return null;
    });
  }
  return preparing;
}
