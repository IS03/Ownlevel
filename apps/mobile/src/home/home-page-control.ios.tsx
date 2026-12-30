import { useState, type ComponentType } from 'react';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { StyleSheet, View, type NativeSyntheticEvent, type ViewProps } from 'react-native';

import { AppText, useOwnlevelTheme } from '@/design-system';
import { traceStartupNative } from '@/entry/first-data';
import type { HomePageControlProps } from './home-page-control.types';

type NativePageControlProps = ViewProps & {
  activeColor: string;
  inactiveColor: string;
  isDark: boolean;
  labels: string[];
  onPageChange: (event: NativeSyntheticEvent<{ page: number }>) => void;
  page: number;
};

/** The native binary must include the local Expo module; never silently imitate UIKit on iOS. */
export function HomePageControl({ labels, onSelect, page, summary = 'Resumen de esta semana' }: HomePageControlProps) {
  const { colors, isDark } = useOwnlevelTheme();
  const [NativeControl] = useState<ComponentType<NativePageControlProps> | null>(() => {
    if (!requireOptionalNativeModule('OwnlevelPageControl')) return null;
    return requireNativeView<NativePageControlProps>('OwnlevelPageControl', 'OwnlevelPageControlView');
  });
  if (!NativeControl) return <AppText muted style={styles.notice} testID="home-week-native-rebuild" variant="footnote">
    Recompilá la app para activar el control de páginas nativo.
  </AppText>;
  const go = (next: number) => { if (Number.isInteger(next) && next >= 0 && next < labels.length) onSelect(next); };
  // The UIKit control names itself «Resumen de esta semana» for good. This wrapper speaks for it with the week on screen and stays
  // adjustable; touches still go to UIKit (#1010).
  return <View accessible accessibilityRole="adjustable" accessibilityLabel={summary}
    accessibilityValue={{ text: `Página ${page + 1} de ${labels.length}: ${labels[page]}` }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={event => go(page + (event.nativeEvent.actionName === 'increment' ? 1 : -1))} testID="home-week-page-control">
    <NativeControl activeColor={colors.primary} inactiveColor={colors.textMuted} isDark={isDark} labels={labels}
    onLayout={() => traceStartupNative('page-control-layout')}
    onPageChange={event => {
      traceStartupNative('page-control-change');
      go(event.nativeEvent.page);
    }} page={page} style={[styles.control, { width: Math.max(132, labels.length * 44) }]} testID="home-week-native-page-control" />
  </View>;
}

const styles = StyleSheet.create({
  control: { height: 44 },
  notice: { textAlign: 'center' },
});
