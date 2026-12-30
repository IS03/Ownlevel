import { cloneElement, useContext, useState, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions, type RefreshControlProps, type ScrollViewProps } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { layout, typeScale } from './brand';
import { GlassSurface, useReduceTransparency } from './glass';
import { AppIcon, appIconSize, type AppIconName } from './icons';
import { PressFeedback } from './press-feedback';
import { Heading, ScrollScreen } from './primitives';
import { ScrollBottomBackdrop } from './scroll-bottom-backdrop';
import { ScrollEdgeBlur } from './scroll-edge';
import { radius, spacing } from './tokens';
import { useOwnlevelTheme } from './theme';

/** One round control at the right of the title (the gear of a record). */
export type ScrollHeaderAction = { icon: AppIconName; label: string; onPress: () => void; testID?: string };

/**
 * The app's own header for a pushed screen (Diseño 2.0, D2): a glass back button and the title floating over the scroller, with the
 * soft scroll edge once content passes under it. The only child is the scroller itself (ScrollScreen, ScrollView, a list, or a
 * component that forwards scroll props); it receives the insets, so lists stay virtualized. Presentation only: the caller decides
 * what «volver» does, and the route layout hides the native bar. Routes with a native search bar or native menus stay native.
 */
export function ScrollHeader({ title, icon, action, onBack, children, compact = false, footer }: {
  /** `icon`: what identifies the subject of the title; decorative, so it gives its place to the title at large text. */
  title: string; icon?: AppIconName; action?: ScrollHeaderAction; onBack: () => void; children: ReactElement<ScrollViewProps>; compact?: boolean; footer?: ReactNode;
}) {
  const { colors } = useOwnlevelTheme(), insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0, left: 0, right: 0 };
  const { fontScale } = useWindowDimensions();
  const reduceTransparency = useReduceTransparency();
  const scale = Math.max(1, fontScale);
  // The compact readers reserve space for the title or the fixed touch target. Wrapped titles use the measured height.
  const minimum = compact
    ? Math.max(layout.minTouch, typeScale.title2.lineHeight * scale) + 2 * spacing.xs
    : (layout.minTouch + 2 * spacing.xs) * scale;
  const [measured, setMeasured] = useState(0), [footerHeight, setFooterHeight] = useState<number>(layout.buttonHeight), [scrolled, setScrolled] = useState(false);
  const barHeight = Math.max(minimum, measured), headerHeight = insets.top + barHeight;
  const content = StyleSheet.flatten(children.props.contentContainerStyle) ?? {};
  const paddingTop = content.paddingTop ?? content.paddingVertical ?? content.padding ?? layout.screenPadding;
  const managed = children.type === ScrollScreen;
  const refresh = children.props.refreshControl as ReactElement<RefreshControlProps> | undefined;
  return <View style={styles.screen}>
    {cloneElement(children, {
      ...(managed ? { topInset: 'manual' } : {}),
      contentInsetAdjustmentBehavior: 'never',
      automaticallyAdjustContentInsets: false,
      contentInset: managed ? children.props.contentInset : { ...children.props.contentInset, bottom: (children.props.contentInset?.bottom ?? 0) + insets.bottom },
      contentContainerStyle: [children.props.contentContainerStyle, { paddingTop: headerHeight + (typeof paddingTop === 'number' ? paddingTop : layout.screenPadding), ...(footer ? { paddingBottom: footerHeight + spacing.sm + spacing.xl } : {}) }],
      scrollEventThrottle: 16,
      onScroll: event => {
        const next = event.nativeEvent.contentOffset.y > spacing.xs;
        if (next !== scrolled) setScrolled(next);
        children.props.onScroll?.(event);
      },
      ...(refresh ? { refreshControl: cloneElement(refresh, { progressViewOffset: headerHeight }) } : {}),
    })}
    {/* The control floats over the last rows, clear of the tab bar by the measured safe area (which already includes the bar): the content
        dissolves beneath both instead of being cut by a solid block. */}
    {footer ? <ScrollBottomBackdrop inset={insets.bottom + spacing.sm + footerHeight} /> : null}
    {footer ? <View pointerEvents="box-none" testID="fixed-form-footer" onLayout={event => setFooterHeight(event.nativeEvent.layout.height)} style={[styles.footer, { bottom: insets.bottom + spacing.sm }]}>{footer}</View> : null}
    {/* With Reduce Transparency the whole header is solid, and the soft edge starts below it. */}
    <ScrollEdgeBlur visible={scrolled} opaque height={headerHeight + (reduceTransparency ? spacing.md : spacing.sm)} fade={spacing.md} testID="detail-scroll-edge" />
    <View testID="detail-header" pointerEvents="box-none" style={[styles.header, { paddingTop: insets.top }]}>
      <View testID="detail-header-bar" pointerEvents="box-none" style={[styles.bar, { minHeight: minimum }]} onLayout={event => setMeasured(event.nativeEvent.layout.height)}>
        <HeaderButton icon="chevronLeft" label="Volver" onPress={onBack} testID="detail-header-back" />
        {icon && fontScale <= 1.3 ? <AppIcon name={icon} color={colors.textMuted} size={appIconSize.row} /> : null}
        <Heading level={2} style={styles.title}>{title}</Heading>
        {action ? <HeaderButton {...action} /> : null}
      </View>
    </View>
  </View>;
}

/** The press response lives inside the glass: the glass itself is never scaled or faded (Diseño 2.0). */
function HeaderButton({ icon, label, onPress, testID }: ScrollHeaderAction) {
  const { colors } = useOwnlevelTheme();
  return <GlassSurface interactive style={styles.back}>
    <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel={label} testID={testID} onPress={onPress} style={styles.backHit}>
      <AppIcon name={icon} color={colors.text} size={appIconSize.row} />
    </PressFeedback>
  </GlassSurface>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, header: { position: 'absolute', top: 0, left: 0, right: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: layout.screenPadding, paddingVertical: spacing.xs },
  title: { flex: 1 },
  footer: { position: 'absolute', left: 0, right: 0, paddingHorizontal: layout.screenPadding },
  back: { width: layout.minTouch, height: layout.minTouch, borderRadius: radius.full, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  backHit: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
