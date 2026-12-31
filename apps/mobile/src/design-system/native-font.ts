import { font } from '@expo/ui/swift-ui/modifiers';
import { useCallback } from 'react';

import { useOwnlevelTheme } from './theme';

/** SwiftUI's `font` in the chosen typeface. Named `font` where it is used, so a native control reads as before. */
export function useNativeFont(): typeof font {
  const { design } = useOwnlevelTheme().font;
  return useCallback((params: Parameters<typeof font>[0]) => font({ design, ...params }), [design]) as typeof font;
}
