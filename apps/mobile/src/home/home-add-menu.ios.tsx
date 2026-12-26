import { View, StyleSheet } from 'react-native';
import { AppText, brandTokens, useOwnlevelTheme } from '@/design-system';
import { MealAddMenu } from '@/nutrition/meal-add-menu';
import { HomeActionSurface } from './home-ui';
import { traceStartupNative } from '@/entry/first-data';
import type { HomeAddMenuProps } from './home-add-menu.types';

export function HomeAddMenu(props: HomeAddMenuProps) {
  const { colors } = useOwnlevelTheme();
  return <MealAddMenu {...props} onLayoutContent={() => traceStartupNative('add-menu-layout')} testID="home-add-menu" face={<HomeActionSurface testID="home-add-menu-glass">
    <View style={styles.label}><AppText style={[styles.text, { color: colors.primary }]}>+ Comida</AppText></View>
  </HomeActionSurface>} />;
}
const styles = StyleSheet.create({ label: { minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  text: { ...brandTokens.typeScale.subheadline, fontWeight: '500' } });
