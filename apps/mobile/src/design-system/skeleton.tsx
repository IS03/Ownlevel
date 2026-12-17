import { Children, type PropsWithChildren } from 'react';
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { layout, typeScale } from './brand';
import { SkeletonBlock } from './primitives';
import { radius, sizes, spacing } from './tokens';
import { useOwnlevelTheme } from './theme';

/**
 * Loading placeholders with the shape of what is coming (Diseño 2.0, #9): text bars as tall as their type style (so they follow
 * Dynamic Type), rows as tall as the rows they stand for. Static: no shimmer, so there is nothing to turn off with Reduce Motion.
 * One `Skeleton` per loading region says what is loading, once; everything inside it is hidden from VoiceOver.
 */
export function Skeleton({ children, label = 'Cargando', style, testID }: PropsWithChildren<{ label?: string; style?: StyleProp<ViewStyle>; testID?: string }>) {
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }} style={[styles.region, style]} testID={testID}>
    {children}
  </View>;
}

type TextVariant = keyof typeof typeScale;

/** One line of text in the given type style. The bar is the cap height, centred in the line box. */
export function SkeletonText({ variant = 'body', width = '100%' }: { variant?: TextVariant; width?: ViewStyle['width'] }) {
  const { fontScale } = useWindowDimensions();
  const scale = Math.max(1, fontScale), { fontSize, lineHeight } = typeScale[variant];
  return <View style={[styles.line, { height: lineHeight * scale }]}>
    <SkeletonBlock height={Math.round(fontSize * 0.75 * scale)} width={width} style={styles.bar} />
  </View>;
}

const TITLE_WIDTHS = ['58%', '72%', '46%', '64%'] as const;
const DETAIL_WIDTHS = ['38%', '30%', '44%', '34%'] as const;

/** A list that is on its way: `count` rows with a title, an optional detail line and hairlines between them. `card` for lists that sit on a surface. */
export function SkeletonRows({ count = 3, detail = true, card = false, testID }: { count?: number; detail?: boolean; card?: boolean; testID?: string }) {
  const { colors } = useOwnlevelTheme();
  return <View style={card ? [styles.card, { backgroundColor: colors.surface }] : undefined} testID={testID}>
    {Array.from({ length: count }, (_, index) => <View key={index}>
      {index > 0 ? <View style={[styles.hairline, { backgroundColor: colors.border }]} /> : null}
      <View style={styles.row}>
        <SkeletonText variant="body" width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]} />
        {detail ? <SkeletonText variant="footnote" width={DETAIL_WIDTHS[index % DETAIL_WIDTHS.length]} /> : null}
      </View>
    </View>)}
  </View>;
}

/** A section on its way: its heading and whatever stands for its content. */
export function SkeletonSection({ children, titleWidth = '40%' }: PropsWithChildren<{ titleWidth?: ViewStyle['width'] }>) {
  return <View style={styles.section}>
    <SkeletonText variant="title2" width={titleWidth} />
    {Children.count(children) ? children : <SkeletonRows />}
  </View>;
}

/** The place of a full-width primary button. */
export function SkeletonButton() {
  return <SkeletonBlock height={layout.buttonHeight} style={styles.button} />;
}

const styles = StyleSheet.create({
  region: { gap: layout.blockGap },
  line: { justifyContent: 'center' },
  bar: { borderRadius: radius.full },
  row: { minHeight: layout.rowHeight, justifyContent: 'center', gap: spacing.xs, paddingVertical: spacing.sm },
  card: { borderRadius: radius.card, paddingHorizontal: spacing.lg },
  hairline: { height: sizes.separator },
  section: { gap: spacing.sm },
  button: { borderRadius: radius.button },
});
