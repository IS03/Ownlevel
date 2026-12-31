import { forwardRef } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

import { useOwnlevelTheme } from './theme';

/** The app's `TextInput`: what is typed is in the chosen typeface, like the text around it, and the cursor wears the accent. Every input goes through it. */
export const AppTextInput = forwardRef<TextInput, TextInputProps>(function AppTextInput({ style, ...props }, ref) {
  const { colors, font } = useOwnlevelTheme();
  return <TextInput ref={ref} selectionColor={colors.primary} {...props} style={font.family ? [{ fontFamily: font.family }, style] : style} />;
});
