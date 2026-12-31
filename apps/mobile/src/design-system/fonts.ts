import { Platform } from 'react-native';

/**
 * The typefaces a person can choose (#1046, C3): the three designs iOS ships for its own system font. No font files, no licence to
 * carry and nothing to load; all three have every weight of the brand scale, tabular figures and Dynamic Type.
 * `family` is React Native's name for the design, `design` is SwiftUI's. Android has no rounded one and keeps Roboto.
 */
export type FontId = 'sistema' | 'redondeada' | 'serif';
export type FontDesign = 'default' | 'rounded' | 'serif';
export const fonts: Record<FontId, {
  name: string; family: string | undefined; design: FontDesign;
  /** Has no arrows or check: iOS would take them from another font, and `↗` or `↘` from the emoji one. `AppText` draws them in SF. */
  lacksSymbols?: boolean;
}> = {
  sistema: { name: 'Sistema', family: undefined, design: 'default' },
  redondeada: { name: 'Redondeada', family: Platform.OS === 'ios' ? 'ui-rounded' : undefined, design: 'rounded' },
  serif: { name: 'Serif', family: Platform.OS === 'ios' ? 'ui-serif' : 'serif', design: 'serif', lacksSymbols: Platform.OS === 'ios' },
};
/** The arrows, checks and marks the app writes as text. */
export const SYMBOLS = /([\u2190-\u2199\u25A0-\u25FF\u2605\u2606\u2713]+)/;
export const defaultFont: FontId = 'sistema';
