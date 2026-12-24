import { Clipboard } from 'react-native';

/** The system clipboard, through the module React Native still ships: no native dependency of its own. Replace it here if a React Native upgrade drops it. */
export function copyText(text: string) {
  Clipboard.setString(text);
}
