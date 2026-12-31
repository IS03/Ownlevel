import { isValidElement, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, type StyleProp, type TextProps, type TextStyle } from 'react-native';

import { useOwnlevelTheme } from './theme';

/** How much smaller each try is, and how far a title may go. It stays on top of Dynamic Type, which is never turned off. */
const STEP = 0.9, FLOOR = 0.5;

/** True when a line ends in the middle of a word: neither side of the break is a space, and it is not a hyphen or a slash. */
export function breaksAWord(lines: readonly { text: string }[]): boolean {
  return lines.some((line, index) => {
    const next = lines[index + 1]?.text;
    return !!next && !!line.text && !/[\s\-‐–—/]$/.test(line.text) && !/^\s/.test(next);
  });
}

function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : '';
}

/**
 * Keeps a title's words whole. Text wraps between words as usual; only when a single word is wider than the line (large Dynamic
 * Type, a narrow column) does iOS split it, and then the title is drawn a step smaller and measured again. A new text, typeface,
 * text size or window width starts over from the full size.
 */
export function useWholeWords({ children, style, enabled, onTextLayout }: {
  children: ReactNode; style: StyleProp<TextStyle>; enabled: boolean; onTextLayout?: TextProps['onTextLayout'];
}): { style: StyleProp<TextStyle>; onTextLayout: TextProps['onTextLayout'] } {
  const { fontScale, width } = useWindowDimensions();
  const { font } = useOwnlevelTheme();
  const key = `${font.design}|${fontScale}|${width}|${textOf(children)}`;
  const [fit, setFit] = useState({ key, scale: 1 });
  const scale = fit.key === key ? fit.scale : 1;
  if (!enabled) return { style, onTextLayout };
  const { fontSize, lineHeight } = StyleSheet.flatten(style) ?? {};
  return {
    style: scale === 1 || !fontSize ? style : [style, { fontSize: fontSize * scale, ...(lineHeight ? { lineHeight: lineHeight * scale } : {}) }],
    onTextLayout: event => {
      onTextLayout?.(event);
      if (scale <= FLOOR || !breaksAWord(event.nativeEvent.lines)) return;
      // One step per measured size: a repeated event for the same size does not shrink twice.
      setFit(previous => (previous.key === key ? previous.scale : 1) === scale ? { key, scale: Math.max(FLOOR, scale * STEP) } : previous);
    },
  };
}
