import { Children, Fragment, isValidElement, type PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { brandTokens, radius, Separator, spacing, useFieldSurface, useOwnlevelTheme } from '@/design-system';

/**
 * A quiet group of rows in Suplementos (#1017): what belongs together shares one surface, with a hairline between its rows. The same
 * near-white (light) or raised (dark) surface as the tiles of Nutrición, so a group reads by depth and not by a heavy border.
 */
export function FormCard({ children, testID, plain = false }: PropsWithChildren<{ testID?: string; /** One block, without hairlines between its parts. */ plain?: boolean }>) {
  const surface = useFieldSurface('tile');
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[surface, styles.card, plain && styles.plain]} testID={testID}>
      {rows.map((row, index) => <Fragment key={row.key ?? index}>{index > 0 && !plain ? <Separator /> : null}{row}</Fragment>)}
    </View>
  );
}

/** The fill of a control inside a `FormCard`. In dark the card already is the raised tone, so the control lifts with the hairline's white wash. */
export function useControlFill(): string {
  const { colors, isDark } = useOwnlevelTheme();
  return isDark ? colors.border : colors.surfaceRaised;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, paddingHorizontal: brandTokens.layout.cardPadding, paddingVertical: spacing.xs },
  plain: { gap: spacing.md, paddingVertical: spacing.lg },
});
