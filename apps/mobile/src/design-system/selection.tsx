import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type NativeSyntheticEvent, type TextLayoutEventData, type ViewStyle } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { layout, motion, palette } from './brand';
import { GlassSurface } from './glass';
import { AppIcon, appIconSize } from './icons';
import { triggerMetricHaptic } from '@/platform/haptics';
import { useReduceMotion } from './motion';
import { PressFeedback } from './press-feedback';
import { AppText } from './primitives';
import { radius, spacing } from './tokens';
import { useOwnlevelTheme } from './theme';

// Selection controls: neutral at rest, accentSoft + accent outline when selected.
// No green/red meaning; selection never encodes good/bad.

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** radio = one of a group (default); toggle = independent on/off. */
  kind?: 'radio' | 'toggle';
  /** Placement inside the caller's layout (a grid cell). */
  style?: ViewStyle;
  /**
   * A check next to the label while selected, so the choice does not rest on the outline alone (#785). For lists where several
   * can be on at once and it matters which ones are (what a reminder watches).
   */
  checkmark?: boolean;
};

/** Chip: height 34, radius 10 (IDENTIDAD.md § Sistema). */
export function Chip({ accessibilityLabel, checkmark = false, disabled = false, kind = 'radio', label, onPress, selected, style }: ChipProps) {
  const { colors } = useOwnlevelTheme();
  return (
    <PressFeedback
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole={kind === 'radio' ? 'radio' : 'checkbox'}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      hitSlop={(layout.minTouch - layout.chipHeight) / 2}
      onPress={onPress}
      radius={radius.chip}
      variant="control"
      style={[
        styles.chip,
        style,
        {
          backgroundColor: selected ? colors.brandSubtle : colors.surfaceRaised,
          borderColor: selected ? colors.primary : 'transparent',
        },
        disabled && styles.disabled,
      ]}
    >
      {checkmark && selected ? <View style={styles.checked}>
        <AppIcon name="checkmark" color={colors.text} size={appIconSize.inline} />
        <AppText style={[style ? styles.cellText : null, styles.selectedText]} variant="subheadline">{label}</AppText>
      </View> : <AppText style={[style ? styles.cellText : null, selected ? styles.selectedText : null]} variant="subheadline">{label}</AppText>}
    </PressFeedback>
  );
}

/**
 * Style of a chip that takes part in complete rows: `columns` equal cells per row, and the cells of an incomplete last
 * row grow to fill it, so a group never ends with a hole.
 */
export function chipCell(columns: number): ViewStyle {
  return { flexBasis: `${Math.floor(100 / columns) - (columns > 3 ? 4 : 3)}%`, flexGrow: 1, paddingHorizontal: columns > 3 ? spacing.xs : spacing.sm };
}

export type SelectionOption<T extends string> = { value: T; label: string };

type GroupProps<T extends string> = {
  accessibilityLabel: string;
  disabled?: boolean;
  onChange: (value: T) => void;
  options: readonly SelectionOption<T>[];
  value: T | null;
};

/**
 * Single choice as chips (wraps on small screens). With `columns` they fill complete rows; large text takes one column
 * less and accessibility sizes a single one, so long words don't break in the middle.
 */
export function ChipGroup<T extends string>({ accessibilityLabel, columns, disabled, onChange, options, value }: GroupProps<T> & { columns?: number }) {
  const { fontScale } = useWindowDimensions();
  const cell = columns ? chipCell(fontScale > 1.6 ? 1 : Math.max(1, columns - (fontScale > 1.3 ? 1 : 0))) : undefined;
  return (
    <View accessibilityLabel={accessibilityLabel} accessibilityRole="radiogroup" style={styles.group}>
      {options.map(option => (
        <Chip key={option.value} disabled={disabled} label={option.label} onPress={() => { if (option.value !== value) triggerMetricHaptic(); onChange(option.value); }} selected={option.value === value} style={cell} />
      ))}
    </View>
  );
}

/** True when a laid out label was cut inside a word: a line that is not the last one and doesn't end at a space. */
const breaksAWord = (event: NativeSyntheticEvent<TextLayoutEventData>) =>
  event.nativeEvent.lines.slice(0, -1).some(line => !/[\s-]$/.test(line.text));
/** The track is glass too, tinted with the raised sand (light) or raised grey (dark) at 55 %, so it still reads as a track. */
const trackTint = (hex: string) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},0.55)`;
/**
 * The selection is a Liquid Glass thumb (glass is for controls only) that slides to the chosen option with the brand
 * spring; with Reduce Motion it moves at once. Without Liquid Glass (older iOS, Reduce Transparency, Android) the thumb is
 * the brand surface, as before. The thumb sits by percentage, so the first frame already shows the selection (no measuring).
 *
 * Single choice among 2–4 short options in one line (e.g. Sistema / Claro / Oscuro). Labels may wrap between words; as soon
 * as one would be cut inside a word (large text), the options stack, one per line, and the selected one carries the thumb.
 */
export function SegmentedControl<T extends string>({ accessibilityLabel, disabled = false, onChange, options, value }: GroupProps<T>) {
  const { colors, isDark } = useOwnlevelTheme();
  const reduced = useReduceMotion();
  const index = options.findIndex(option => option.value === value);
  const share = 100 / Math.max(1, options.length);
  // What the labels were measured against: another text size, width or set of options tries the single line again.
  const { fontScale, width } = useWindowDimensions();
  const fit = [fontScale, width, ...options.map(option => option.label)].join('|');
  const [brokenFor, setBrokenFor] = useState<string | null>(null);
  const stacked = brokenFor === fit;
  const thumb = <GlassSurface style={[styles.thumbGlass, stacked && styles.thumbStacked, { borderColor: colors.fieldBorder }]} />;
  return (
    <View accessibilityLabel={accessibilityLabel} accessibilityRole="radiogroup" style={disabled && styles.disabled}>
    <GlassSurface style={[styles.segmented, stacked && styles.segmentedStacked]} tint={trackTint(palette[isDark ? 'dark' : 'light'].elevated)}>
      <View style={stacked ? null : styles.segmentRow} testID="segmented-options">
        {index >= 0 && !stacked ? (
          <Animated.View layout={reduced ? undefined : LinearTransition.springify().damping(motion.spring.damping).stiffness(motion.spring.stiffness).mass(motion.spring.mass)}
            pointerEvents="none" style={[styles.thumb, { left: `${index * share}%`, width: `${share}%` }]} testID="segmented-thumb">
            {thumb}
          </Animated.View>
        ) : null}
        {options.map(option => {
          const selected = option.value === value;
          return (
            <PressFeedback
              key={option.value}
              accessibilityLabel={option.label}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => { if (!selected) { triggerMetricHaptic(); onChange(option.value); } }}
              feedback={!selected}
              outset={0}
              radius={radius.pill}
              style={stacked ? styles.segmentStacked : styles.segment}
              variant="row"
            >
              {stacked && selected ? <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="segmented-thumb">{thumb}</View> : null}
              <AppText muted={!selected} onTextLayout={event => { if (!stacked && breaksAWord(event)) setBrokenFor(fit); }}
                style={[styles.segmentText, selected ? styles.selectedText : null]} variant="subheadline">{option.label}</AppText>
            </PressFeedback>
          );
        })}
      </View>
    </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignItems: 'center',
    borderRadius: radius.chip,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: layout.chipHeight,
    paddingHorizontal: spacing.md,
  },
  checked: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  segmented: { borderRadius: radius.pill, padding: spacing.xs },
  segmentRow: { flexDirection: 'row' },
  thumb: { position: 'absolute', top: 0, bottom: 0 },
  thumbGlass: { flex: 1, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  segment: {
    alignItems: 'center',
    borderRadius: radius.pill,
    flex: 1,
    justifyContent: 'center',
    minHeight: layout.minTouch - spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  segmentedStacked: { borderRadius: radius.card },
  thumbStacked: { borderRadius: radius.card - spacing.xs },
  segmentStacked: {
    alignItems: 'center',
    borderRadius: radius.card - spacing.xs,
    justifyContent: 'center',
    minHeight: layout.minTouch,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  segmentText: { textAlign: 'center' },
  selectedText: { fontWeight: '600' },
  cellText: { textAlign: 'center' },
  disabled: { opacity: 0.45 },
});
