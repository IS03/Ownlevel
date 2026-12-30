import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon, AppText, GlassSurface, LinkRow, PressFeedback, brandTokens, radius, useOwnlevelTheme } from '@/design-system';
import { mealShown as shown, mealSheetStyles as shared } from './meal-sheet';

type Nutrients = { calories: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null };
/** «100 g», «1,5 unidad»: how much the values are for. */
export const portion = (quantity: number | null | undefined, unit: string | null | undefined) => quantity == null ? null : `${shown(quantity, 3)} ${unit ?? ''}`.trim();
export const ingredients = (count: number) => count ? ` · ${count} ${count === 1 ? 'ingrediente' : 'ingredientes'}` : '';
export const macros = (n: Nutrients) => `P ${shown(n.proteinG)} · C ${shown(n.carbsG)} · G ${shown(n.fatG)}`;

/**
 * #1016 · What a meal or a food says in a list, the same everywhere it can be added: the name first, then how much it is
 * (when that is known) next to its macros in grey, and the calories as the one number that stands out. Large text stacks it.
 */
export function FoodRowContent({ name, quantity, detail, calories, caption }: {
  name: string; quantity?: string | null; detail: string;
  /** Absent: the row has no room for them on the right, and says them in `detail`. */
  calories?: number | null;
  /** One quiet word under the calories: what kind of thing it is, or when it was last eaten. */
  caption?: string | null;
}) {
  const stacked = useWindowDimensions().fontScale > 1.3;
  return <View style={[styles.content, stacked && styles.stacked]}>
    <View style={stacked ? styles.wide : shared.text}>
      <AppText variant="body">{name}</AppText>
      <AppText muted numeric variant="footnote">{quantity ? <><AppText numeric variant="footnote" style={styles.quantity}>{quantity}</AppText>{` · ${detail}`}</> : detail}</AppText>
    </View>
    {calories === undefined ? null : <View style={stacked ? styles.inline : styles.value}>
      <AppText numeric variant="subheadline" style={styles.calories}>{shown(calories)}<AppText muted variant="footnote"> kcal</AppText></AppText>
      {caption ? <AppText muted variant="caption">{caption}</AppText> : null}
    </View>}
  </View>;
}

/** Title of a list of foods or meals: how many there are and, where one can be created, a compact «Nuevo alimento». */
export function FoodListTitle({ title, count, onNew }: { title: string; count: number | undefined; /** Null: nothing to create here. Undefined: not now. */ onNew: (() => void) | null | undefined }) {
  const { colors } = useOwnlevelTheme();
  return <View style={styles.titleRow}>
    <AppText accessibilityRole="header" variant="headline">{title}</AppText>
    {count === undefined ? null : <AppText muted numeric variant="subheadline" style={styles.count}>{count}</AppText>}
    {onNew === null ? null : <GlassSurface interactive style={styles.newGlass}>
      <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel="Nuevo alimento" accessibilityState={{ disabled: !onNew }} disabled={!onNew} onPress={onNew} style={[styles.newButton, !onNew && styles.off]}>
        <AppIcon name="plus" size={17} color={colors.primary} />
        <AppText variant="subheadline" style={[styles.calories, { color: colors.primary }]}>Nuevo alimento</AppText>
      </PressFeedback>
    </GlassSurface>}
  </View>;
}

/** Nothing to show, read for sure: says why and, where a food can be created, offers it with the name already searched. */
export function FoodListEmpty({ text, none, onCreate }: { text: string; none: string; onCreate?: ((name: string) => void) | undefined }) {
  return <View style={styles.empty}>
    <AppText muted accessibilityLiveRegion="polite">{text ? `No encontramos «${text}».` : none}</AppText>
    {onCreate ? <LinkRow label={text ? 'Crear alimento' : 'Crear el primero'} value={text || undefined} accessibilityLabel={text ? `Crear alimento ${text}` : undefined} onPress={() => onCreate(text)} testID="food-list-create" /> : null}
  </View>;
}
const styles = StyleSheet.create({
  content: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.sm }, stacked: { flexBasis: 'auto', flexDirection: 'column', alignItems: 'flex-start', gap: brandTokens.space.xxs },
  wide: { alignSelf: 'stretch', gap: 2 }, value: { alignItems: 'flex-end', gap: 2 }, inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: brandTokens.space.xs },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: brandTokens.space.xs, rowGap: brandTokens.space.xxs, minHeight: brandTokens.layout.minTouch }, count: { flexGrow: 1 },
  newGlass: { borderRadius: radius.full, overflow: 'hidden', marginLeft: 'auto' }, newButton: { flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.xxs, minHeight: brandTokens.layout.minTouch, paddingHorizontal: brandTokens.space.sm }, off: { opacity: 0.45 },
  empty: { paddingVertical: brandTokens.space.sm, gap: brandTokens.space.xxs },
  quantity: { fontWeight: '500' }, calories: { fontWeight: '600' },
});
