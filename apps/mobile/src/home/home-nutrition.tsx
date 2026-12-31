import { useEffect, useState, type ComponentProps } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import type { MobileHomeResponse } from '@/api/home';
import type { HistoryDay } from '@/api/history';
import { AnimatedNumber, AppIcon, AppText, BlockError, LoadedFade, PressFeedback, brandTokens, SkeletonBlock, spacing, useOwnlevelTheme, useReduceMotion, useTweenedNumber, type AppTextVariant, Skeleton } from '@/design-system';

import { HomeAddMenu } from './home-add-menu';
import { formatDecimal, formatInteger } from './format';
import type { HomeResource } from './home-resource';
import { HEADER_SLACK } from './home-layout';
import { HomeBar, HomeSectionTitle, StaleNote, useHomeGutter } from './home-ui';
import { HiddenValue, useHomeLayout, useHomePrivacy } from './home-view';
import { NutritionSwitchText } from './home-nutrition-switch';
import { nutritionIndicatorStops } from '@/nutrition/indicator-gradient';

/** Existing Nutrition flows reachable from the "+ Comida" menu. */
export type HomeMealEntry = 'search' | 'manual' | 'food' | 'quick' | 'plate';

type DayNutrient = 'calories' | 'proteinG' | 'carbsG' | 'fatG';
type DaySummary = Extract<Extract<HistoryDay['nutrition'], { status: 'ok' }>['data'], { dayState: 'recorded' }>['summary'];

/** The recorded nutrition of exactly `date` in today's reading; null when it says nothing about that date. */
function daySummary(today: HomeResource<HistoryDay>, date: string): DaySummary | null {
  const nutrition = today.data?.date === date ? today.data.nutrition : undefined;
  return nutrition?.status === 'ok' && nutrition.data.dayState === 'recorded' ? nutrition.data.summary : null;
}

/** No meal of the day carries this nutrient: its total is a sum of nothing, not a real zero. */
const isUnknown = (summary: DaySummary | null, key: DayNutrient) => !!summary && summary.entryCount > 0 && summary[key].missingCount >= summary.entryCount;

/** Grams from today's exact-date read: null when unknown or not read ("—"); undefined while loading. */
function dayNutrient(today: HomeResource<HistoryDay>, date: string, key: DayNutrient): number | null | undefined {
  if (today.status === 'loading' && !today.data) return undefined;
  const summary = daySummary(today, date);
  return !summary || isUnknown(summary, key) ? null : summary[key].knownTotal;
}

const NUTRIENT_NAMES: [DayNutrient, string][] = [['calories', 'calorías'], ['proteinG', 'proteína'], ['carbsG', 'carbos'], ['fatG', 'grasas']];
/** "Parcial · Faltan datos: calorías (1 de 3 comidas), proteína (2 de 3)": totals of the day that leave meals out. */
export function partialNote(count: Partial<Record<DayNutrient, number>>, meals: number): string | null {
  const missing = NUTRIENT_NAMES.filter(([key]) => (count[key] ?? 0) > 0);
  return missing.length ? `Parcial · Faltan datos: ${missing.map(([key, name], index) =>
    `${name} (${count[key]} de ${meals}${index ? '' : meals === 1 ? ' comida' : ' comidas'})`).join(', ')}` : null;
}

/** Share of calories per macro (4/4/9 kcal per gram). null when a macro is unknown or nothing is logged. */
export function calorieSplit(proteinG: number, carbsG: number | null | undefined, fatG: number | null | undefined) {
  if (typeof carbsG !== 'number' || typeof fatG !== 'number') return null;
  const kcal = { protein: proteinG * 4, carbs: carbsG * 4, fat: fatG * 9 };
  const total = kcal.protein + kcal.carbs + kcal.fat;
  if (total <= 0) return null;
  return { carbs: kcal.carbs / total, fat: kcal.fat / total, protein: kcal.protein / total };
}

const percent = (share: number) => `${Math.round(share * 100)} %`;

/** The one row of macros: grams of each macro and its share of the calories, only when no meal is left out of them. */
function Legend({ band, carbsG, complete, fatG, proteinG }: { band: BandColors; carbsG: number | null | undefined; complete: boolean; fatG: number | null | undefined; proteinG: number | null }) {
  const { band: rhythm } = useHomeLayout();
  const split = complete && proteinG !== null ? calorieSplit(proteinG, carbsG, fatG) : null;
  const grams = (value: number | null | undefined) => (value === undefined ? null : value === null ? '—' : `${formatDecimal(Math.round(value))} g`);
  // The grams count to a confirmed total; a missing one is «—» at once.
  const whole = (value: number | null | undefined) => typeof value === 'number' ? Math.round(value) : null;
  const items = [
    { key: 'protein', label: 'Proteína', share: split?.protein, value: grams(proteinG), amount: whole(proteinG) },
    { key: 'carbs', label: 'Carbos', share: split?.carbs, value: grams(carbsG), amount: whole(carbsG) },
    { key: 'fat', label: 'Grasas', share: split?.fat, value: grams(fatG), amount: whole(fatG) },
  ];
  return (
    <View style={[styles.legend, { borderTopColor: band.hairline, marginTop: rhythm.barToLegend, paddingTop: rhythm.legendPaddingTop }]} testID="home-calorie-split">
      {items.map(item => (
        <View accessibilityLabel={item.value === null ? undefined : `${item.label}: ${item.value === '—' ? 'sin dato' : item.value}${item.share !== undefined ? `, ${percent(item.share)} de las calorías` : ''}`}
          accessible={item.value !== null} key={item.key} style={styles.legendItem} testID={`home-split-${item.key}`}>
          <AppText style={{ color: band.textMuted }} variant="footnote">{item.label}</AppText>
          {item.value === null ? <Skeleton><SkeletonBlock height={18} style={{ backgroundColor: band.track }} width={64} /></Skeleton> : (
            <AnimatedNumber value={item.amount} variant="headline"
              format={amount => `${grams(amount)}${item.share !== undefined ? ` · ${percent(item.share)}` : ''}`} />
          )}
        </View>
      ))}
    </View>
  );
}

type BandColors = { hairline: string; textMuted: string; track: string };

/** Nutrition now shares the screen background; all colors come from the theme. */
function useBandColors(): BandColors {
  const { colors } = useOwnlevelTheme();
  return { hairline: colors.border, textMuted: colors.textMuted, track: colors.surfaceRaised };
}

export function HomeNutrition({
  balance = false, home, now, onConfigure, onMealEntry, onRetry, today,
}: {
  /** The optional estimated balance (D7). */
  balance?: boolean;
  home: HomeResource<MobileHomeResponse>;
  now?: number;
  onConfigure: () => void;
  onMealEntry: (entry: HomeMealEntry) => void;
  onRetry: () => void;
  today: HomeResource<HistoryDay>;
}) {
  const { colors } = useOwnlevelTheme();
  const band = useBandColors();
  const gutter = useHomeGutter();
  const { band: rhythm, titleToContent } = useHomeLayout();
  const privacy = useHomePrivacy();
  const nutrition = home.data?.nutrition;
  const failed = !nutrition ? home.status === 'unavailable' : nutrition.status === 'unavailable';
  // Transparent section: keep the screen's upper-right glow, without a second backdrop.
  return (
    <View style={gutter} testID={!nutrition && !failed ? 'home-nutrition-loading' : 'home-nutrition'}>
      <HomeSectionTitle title="Nutrición">
        <HomeAddMenu onSearch={() => onMealEntry('search')} onFood={() => onMealEntry('food')} onManual={() => onMealEntry('manual')} onPlate={() => onMealEntry('plate')} onQuick={() => onMealEntry('quick')} />
      </HomeSectionTitle>
      <View style={{ marginTop: titleToContent - HEADER_SLACK }}>
        <LoadedFade loading={!nutrition && !failed} placeholder={(
          // The same places as the reading below, so nothing under it moves when it lands.
          <Skeleton label="Cargando Nutrición">
            <SkeletonBlock height={privacy.calories ? 46 : 65} style={{ backgroundColor: band.track }} width={180} />
            {privacy.calories ? null : <>
              <SkeletonBlock height={8} style={{ backgroundColor: band.track, marginTop: rhythm.caloriesToBar }} />
              <SkeletonBlock height={42} style={{ backgroundColor: band.track, marginTop: rhythm.barToLegend + rhythm.legendPaddingTop }} />
            </>}
          </Skeleton>
        )}>
          {nutrition?.status !== 'ok' ? (
            <BlockError message="No pudimos cargar Nutrición." onRetry={onRetry} testID="home-nutrition-error" />
          ) : privacy.calories ? (
            // Protein, carbs and fat together give the calories away: private mode covers them all, targets and bars included.
            <View testID="home-nutrition-hidden">
              <View accessible accessibilityLabel="Calorías y macros, ocultas" style={styles.calories}>
                <HiddenValue unit="kcal" variant="title2" />
                <AppText muted variant="footnote">Calorías y macros ocultas por el modo privado.</AppText>
              </View>
            </View>
          ) : (
            <NutritionBody key={home.data!.date} balance={balance} band={band} colors={{ primary: colors.primary }} date={home.data!.date} fresh={home.status === 'ready'} n={nutrition.data} now={now}
              onConfigure={onConfigure} onRetry={onRetry} today={today} />
          )}
        </LoadedFade>
      </View>
    </View>
  );
}

/**
 * `alternate` is what is left, negative past the goal: it counts through 0 and is written without its sign, as the label says which it is.
 * Both readings of a total (consumed and left) count to their new value after a meal, inside the switch that turns one into the other.
 * Only this leaf renders per frame. The digits' roll stays for the switch, a change of question and not of value; the card says the final values.
 */
function CountingSwitch({ alternate, format, value, ...text }: Omit<ComponentProps<typeof NutritionSwitchText>, 'alternate' | 'value' | 'numeric'> & {
  alternate: number | null; format: (value: number) => string; value: number; variant: AppTextVariant;
}) {
  const shown = useTweenedNumber(value, brandTokens.motion.duration.base) ?? value;
  const other = useTweenedNumber(alternate, brandTokens.motion.duration.base);
  return <NutritionSwitchText {...text} numeric value={format(shown)} alternate={format(other === null ? shown : Math.abs(other))} />;
}

/**
 * Estimated balance (D7), only when the user turned it on: what was eaten minus the day's estimated expenditure, as the server
 * computed it. An arrow and a magnitude, no color and no opinion; without calories or without an estimate there is no number.
 */
function Balance({ partial, value }: { partial: boolean; value: number | null }) {
  const { band: rhythm } = useHomeLayout();
  const magnitude = (value: number) => `${formatInteger(Math.abs(value))} kcal`, size = value === null ? null : magnitude(value);
  const note = partial ? ' · parcial' : '';
  return (
    <View accessible accessibilityLabel={size === null ? 'Balance estimado: sin datos suficientes'
      : `Balance estimado: ${size}${value! < 0 ? ' menos que' : value! > 0 ? ' más que' : ', igual a'} tu gasto estimado del día${partial ? ', parcial' : ''}`} style={{ marginTop: rhythm.barToBalance }} testID="home-balance">
      <View style={styles.balanceRow}>
        <AppText variant="subheadline">Balance estimado</AppText>
        <AnimatedNumber places={0} testID="home-balance-value" value={value} format={value => `${value < 0 ? '↘ ' : value > 0 ? '↗ ' : ''}${magnitude(value)}${note}`} variant="headline" />
      </View>
      {size === null ? <AppText muted variant="footnote">Faltan datos para estimarlo.</AppText> : null}
    </View>
  );
}

type NutritionData = Extract<MobileHomeResponse['nutrition'], { status: 'ok' }>['data'];

function NutritionBody({ balance, band, colors, date, fresh, n, now, onConfigure, onRetry, today }: {
  balance: boolean; band: BandColors; colors: { primary: string }; date: string; fresh: boolean; n: NutritionData; now?: number; onConfigure: () => void; onRetry: () => void; today: HomeResource<HistoryDay>;
}) {
  const { isDark, scheme } = useOwnlevelTheme();
  const tones = nutritionIndicatorStops(scheme.colors, isDark);
  const { band: rhythm } = useHomeLayout();
  const [remaining, setRemaining] = useState(false);
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const [x1, y1, x2, y2] = brandTokens.motion.easing;
    const animation = Animated.timing(progress, {
      toValue: remaining ? 1 : 0,
      duration: reduceMotion ? brandTokens.motion.duration.fast : brandTokens.motion.duration.base,
      easing: Easing.bezier(x1, y1, x2, y2),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduceMotion, remaining]);
  // /home sends 0 both for a real zero and for an unknown total, and says how many meals miss each value. An older server does not:
  // then today's reading (already on screen) tells them apart, as it always does for carbs and fat.
  const empty = n.mealCount === 0 && n.calories === 0 && n.proteinG === 0;
  const read = daySummary(today, date);
  const summary = !empty && read?.entryCount === n.mealCount ? read : null;
  const missing = empty ? {} : { calories: n.missingMeals?.calories ?? summary?.calories.missingCount, proteinG: n.missingMeals?.proteinG ?? summary?.proteinG.missingCount,
    carbsG: summary?.carbsG.missingCount, fatG: summary?.fatG.missingCount };
  const noCalories = n.calories === 0 && n.mealCount > 0 && missing.calories === n.mealCount;
  const noProtein = n.proteinG === 0 && n.mealCount > 0 && missing.proteinG === n.mealCount;
  const partial = partialNote(missing, n.mealCount);
  const emptyLabel = empty ? 'Todavía no registraste comidas' : 'Comidas sin calorías cargadas';
  // A total kept from another day has no macros in today's reading: said, not left as an unexplained "—".
  const macrosFailed = today.data?.date === date ? today.data.nutrition.status !== 'ok' : today.status === 'unavailable' || (!fresh && today.status !== 'loading');
  const target = n.calorieTarget;
  const over = target !== null && n.calories > target;
  const consumed = formatInteger(n.calories);
  const left = target === null || noCalories || empty ? null : { label: over ? 'de más' : 'restantes', value: formatInteger(Math.abs(target - n.calories)) };
  const calorieLabel = remaining && left ? over ? 'Calorías por encima del objetivo' : 'Calorías restantes' : 'Calorías consumidas';
  const canToggle = left !== null;
  const toggle = () => setRemaining(value => !value);
  const hint = remaining ? 'Tocá para ver las calorías consumidas' : 'Tocá para ver las calorías restantes';
  return (
    <View>
      <PressFeedback variant="card" radius={brandTokens.radius.inner} accessibilityRole={canToggle ? 'button' : undefined} accessibilityHint={canToggle ? hint : undefined} disabled={!canToggle} onPress={toggle}
        accessibilityLabel={noCalories ? `Calorías: ${emptyLabel.toLocaleLowerCase('es-AR')}${target !== null ? `, objetivo ${formatInteger(target)} kcal` : ''}` : remaining && left ? `${calorieLabel}: ${left.value} kcal, objetivo ${formatInteger(target!)}` : `Calorías consumidas: ${consumed}${target !== null ? ` de ${formatInteger(target)} kcal${left ? `, ${left.value} ${left.label}` : ''}` : ' kcal'}`}
        style={styles.calories} testID="home-calories">
        <View style={styles.numberRow}>
          {noCalories ? <AppText testID="home-calorie-value" variant="largeTitle">—</AppText> : (
            <CountingSwitch alternate={left ? target! - n.calories : null} format={formatInteger} direction={target !== null && Math.abs(target - n.calories) < n.calories ? -1 : 1}
              progress={progress} reduced={reduceMotion} remaining={remaining} testID="home-calorie-value" value={n.calories} variant="largeTitle" />
          )}
          <AppText numeric style={{ color: band.textMuted, paddingBottom: 4 }}>{target !== null ? `/ ${formatInteger(target)} kcal` : 'kcal'}</AppText>
        </View>
        {noCalories || empty ? <AppText style={{ color: band.textMuted }} testID="home-calorie-label" variant="subheadline">{emptyLabel}</AppText> : (
          <NutritionSwitchText alternate={left ? over ? 'Calorías por encima del objetivo' : 'Calorías restantes' : 'Calorías consumidas'} color={band.textMuted}
            progress={progress} reduced={reduceMotion} remaining={remaining} testID="home-calorie-label" value="Calorías consumidas" variant="subheadline" />
        )}
      </PressFeedback>
      <View style={{ marginTop: rhythm.caloriesToBar }}>
        {target !== null ? (
          <HomeBar gradient={`linear-gradient(to right, ${tones.calories.join(', ')})`} color={tones.calories[1]} fraction={noCalories ? 0 : target > 0 ? n.calories / target : 1} height={8} testID="home-calorie-bar" track={band.track} />
        ) : (
          <PressFeedback variant="text" accessibilityRole="button" hitSlop={8} onPress={onConfigure} style={styles.link}>
            <AppText style={{ color: colors.primary }} variant="subheadline">Configurá tu objetivo de calorías</AppText>
            <AppIcon color={colors.primary} name="chevronRight" size={15} />
          </PressFeedback>
        )}
      </View>
      {/* A day without meals reads 0 kcal, but it is not a confirmed intake: no balance from it. A meal of 0 kcal is a real zero. */}
      {balance ? <Balance partial={(missing.calories ?? 0) > 0} value={noCalories || empty ? null : n.energyBalanceKcal} /> : null}
      <Legend band={band} carbsG={empty ? 0 : dayNutrient(today, date, 'carbsG')} complete={summary !== null && partial === null} fatG={empty ? 0 : dayNutrient(today, date, 'fatG')} proteinG={noProtein ? null : n.proteinG} />
      {partial ? <AppText muted numeric style={styles.note} testID="home-nutrition-partial" variant="footnote">{partial}</AppText> : null}
      {empty ? null : macrosFailed ? <BlockError message="No pudimos cargar carbos y grasas." onRetry={onRetry} style={styles.note} testID="home-macros-error" />
        : fresh && today.status === 'unavailable' ? <View style={styles.note}><StaleNote confirmedAt={today.confirmedAt} now={now} subject="Carbos y grasas" /></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  calories: { minHeight: 44 },
  numberRow: { alignItems: 'flex-end', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  legend: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: spacing.sm },
  legendItem: { flex: 1, gap: 2, minWidth: 0 },
  link: { alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 2, minHeight: 44 },
  note: { marginTop: spacing.sm },
  balanceRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between' },
});
