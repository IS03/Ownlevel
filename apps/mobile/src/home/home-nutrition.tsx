import { useEffect, useState, type ComponentProps } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import type { MobileHomeResponse } from '@/api/home';
import type { HistoryDay } from '@/api/history';
import { AnimatedNumber, AppIcon, AppText, BlockError, LoadedFade, PressFeedback, brandTokens, SkeletonBlock, spacing, useOwnlevelTheme, useReduceMotion, useTweenedNumber, type AppTextVariant, Skeleton } from '@/design-system';

import { HomeAddMenu } from './home-add-menu';
import { formatDecimal, formatInteger, formatLiters } from './format';
import type { HomeResource } from './home-resource';
import { HEADER_SLACK } from './home-layout';
import { HomeBar, HomeSectionTitle, StaleNote, useHomeGutter } from './home-ui';
import { HiddenValue, useHomeLayout, useHomePrivacy } from './home-view';
import { NutritionSwitchText } from './home-nutrition-switch';
import { nutritionIndicatorStops } from '@/nutrition/indicator-gradient';

/** Existing Nutrition flows reachable from the "+ Comida" menu. */
export type HomeMealEntry = 'manual' | 'food' | 'quick' | 'plate';

type DayNutrient = 'calories' | 'proteinG' | 'carbsG' | 'fatG';
type DaySummary = Extract<Extract<HistoryDay['nutrition'], { status: 'ok' }>['data'], { dayState: 'recorded' }>['summary'];

/** The recorded nutrition of exactly `date` in today's reading; null when it says nothing about that date. */
function daySummary(today: HomeResource<HistoryDay>, date: string): DaySummary | null {
  const nutrition = today.data?.date === date ? today.data.nutrition : undefined;
  return nutrition?.status === 'ok' && nutrition.data.dayState === 'recorded' ? nutrition.data.summary : null;
}

/** No meal of the day carries this nutrient: its total is a sum of nothing, not a real zero. */
const isUnknown = (summary: DaySummary | null, key: DayNutrient) => !!summary && summary.entryCount > 0 && summary[key].missingCount >= summary.entryCount;

/** Grams from today's exact-date read: null when nothing is logged, unknown or not read ("—"); undefined while loading. */
function dayNutrient(today: HomeResource<HistoryDay>, date: string, key: DayNutrient): number | null | undefined {
  if (today.status === 'loading' && !today.data) return undefined;
  const summary = daySummary(today, date);
  return !summary || summary.entryCount === 0 || isUnknown(summary, key) ? null : summary[key].knownTotal;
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

/** Three columns: grams of each macro and its share of the calories, only when no meal is left out of them. */
function Legend({ band, carbsG, complete, fatG, proteinG }: { band: BandColors; carbsG: number | null | undefined; complete: boolean; fatG: number | null | undefined; proteinG: number | null }) {
  const { band: rhythm } = useHomeLayout();
  const split = complete && proteinG !== null ? calorieSplit(proteinG, carbsG, fatG) : null;
  const grams = (value: number | null | undefined) => (value === undefined ? null : value === null ? '—' : `${formatDecimal(Math.round(value))} g`);
  const items = [
    { key: 'protein', label: 'Proteína', share: split?.protein, value: grams(proteinG) },
    { key: 'carbs', label: 'Carbos', share: split?.carbs, value: grams(carbsG) },
    { key: 'fat', label: 'Grasas', share: split?.fat, value: grams(fatG) },
  ];
  return (
    <View style={[styles.legend, { borderTopColor: band.hairline, marginTop: rhythm.proteinBarToLegend, paddingTop: rhythm.legendPaddingTop }]} testID="home-calorie-split">
      {items.map(item => (
        <View accessibilityLabel={item.value === null ? undefined : `${item.label}: ${item.value === '—' ? 'sin dato' : item.value}${item.share !== undefined ? `, ${percent(item.share)} de las calorías` : ''}`}
          accessible={item.value !== null} key={item.key} style={styles.legendItem} testID={`home-split-${item.key}`}>
          <AppText style={{ color: band.textMuted }} variant="footnote">{item.label}</AppText>
          {item.value === null ? <Skeleton><SkeletonBlock height={18} style={{ backgroundColor: band.track }} width={64} /></Skeleton> : (
            <AppText numeric variant="headline">{item.share !== undefined ? `${item.value} · ${percent(item.share)}` : item.value}</AppText>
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
  const { colors, isDark } = useOwnlevelTheme();
  const band = useBandColors();
  const gutter = useHomeGutter();
  const { band: rhythm, titleToContent } = useHomeLayout();
  const privacy = useHomePrivacy();
  const tones = nutritionIndicatorStops(isDark), waterGradient = `linear-gradient(to right, ${tones.protein.join(', ')})`;
  const nutrition = home.data?.nutrition;
  const failed = !nutrition ? home.status === 'unavailable' : nutrition.status === 'unavailable';
  // Transparent section: keep the screen's upper-right glow, without a second backdrop.
  return (
    <View style={gutter} testID={!nutrition && !failed ? 'home-nutrition-loading' : 'home-nutrition'}>
      <HomeSectionTitle title="Nutrición">
        <HomeAddMenu onFood={() => onMealEntry('food')} onManual={() => onMealEntry('manual')} onPlate={() => onMealEntry('plate')} onQuick={() => onMealEntry('quick')} />
      </HomeSectionTitle>
      <View style={{ marginTop: titleToContent - HEADER_SLACK }}>
        <LoadedFade loading={!nutrition && !failed} placeholder={(
          // The same places as the reading below, so nothing under it moves when it lands.
          <Skeleton label="Cargando Nutrición">
            <SkeletonBlock height={privacy.calories ? 46 : 65} style={{ backgroundColor: band.track }} width={180} />
            {privacy.calories ? null : <>
              <SkeletonBlock height={8} style={{ backgroundColor: band.track, marginTop: rhythm.caloriesToBar }} />
              <SkeletonBlock height={57} style={{ backgroundColor: band.track, marginTop: rhythm.barToProtein }} />
            </>}
            <SkeletonBlock height={57} style={{ backgroundColor: band.track, marginTop: rhythm.barToProtein }} />
            {privacy.calories ? null
              : <SkeletonBlock height={42} style={{ backgroundColor: band.track, marginTop: rhythm.proteinBarToLegend + rhythm.legendPaddingTop }} />}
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
              <Water band={band} gradient={waterGradient} target={nutrition.data.waterTargetL} tone={tones.protein[1]} value={nutrition.data.waterL} />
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
  const size = value === null ? null : `${formatInteger(Math.abs(value))} kcal`;
  const note = partial ? ' · parcial' : '';
  return (
    <View accessible accessibilityLabel={size === null ? 'Balance estimado: sin datos suficientes'
      : `Balance estimado: ${size}${value! < 0 ? ' menos que' : value! > 0 ? ' más que' : ', igual a'} tu gasto estimado del día${partial ? ', parcial' : ''}`} style={{ marginTop: rhythm.barToProtein }} testID="home-balance">
      <View style={styles.proteinRow}>
        <AppText variant="subheadline">Balance estimado</AppText>
        <AppText numeric testID="home-balance-value" variant="headline">{size === null ? '—' : `${value! < 0 ? '↘ ' : value! > 0 ? '↗ ' : ''}${size}${note}`}</AppText>
      </View>
      <AppText muted variant="footnote">{size === null ? 'Faltan datos para estimarlo.' : 'Lo que comiste hasta ahora menos tu gasto estimado del día.'}</AppText>
    </View>
  );
}

type NutritionData = Extract<MobileHomeResponse['nutrition'], { status: 'ok' }>['data'];

/**
 * Water under protein, from /home. It only reads: loading a glass stays in Métricas. No record, a recorded zero, no goal and past the
 * goal are four different readings; with neither a record nor a goal there is nothing to say.
 */
function Water({ band, gradient, target, tone, value }: { band: BandColors; gradient: string; target: number | null; tone: string; value: number | null }) {
  const { band: rhythm } = useHomeLayout();
  if (value === null && target === null) return null;
  const goal = target === null ? ' L' : ` / ${formatLiters(target)} L`;
  const over = value !== null && target !== null && value > target ? `, ${formatLiters(value - target)} L por encima del objetivo` : '';
  return (
    <View accessible accessibilityLabel={`Agua: ${value === null ? 'sin registro' : `${formatLiters(value)} L`}${target === null ? '' : `, objetivo ${formatLiters(target)} L`}${over}`}
      style={{ marginTop: rhythm.barToProtein }} testID="home-water">
      <View style={styles.proteinRow}>
        <AppText variant="subheadline">{value === null ? 'Agua · Sin registro' : 'Agua'}</AppText>
        <AnimatedNumber empty={`—${goal}`} format={liters => `${formatLiters(liters)}${goal}`} testID="home-water-value" value={value} variant="headline" />
      </View>
      {target !== null ? (
        <View style={{ marginTop: rhythm.proteinToBar }}>
          <HomeBar gradient={gradient} color={tone} fraction={value === null ? 0 : target > 0 ? value / target : 1} height={5} testID="home-water-bar" track={band.track} />
        </View>
      ) : null}
    </View>
  );
}

function NutritionBody({ balance, band, colors, date, fresh, n, now, onConfigure, onRetry, today }: {
  balance: boolean; band: BandColors; colors: { primary: string }; date: string; fresh: boolean; n: NutritionData; now?: number; onConfigure: () => void; onRetry: () => void; today: HomeResource<HistoryDay>;
}) {
  const { isDark } = useOwnlevelTheme();
  const tones = nutritionIndicatorStops(isDark);
  const gradient = (key: keyof typeof tones) => `linear-gradient(to right, ${tones[key].join(', ')})`;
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
  const noCalories = empty || (n.calories === 0 && n.mealCount > 0 && missing.calories === n.mealCount);
  const noProtein = empty || (n.proteinG === 0 && n.mealCount > 0 && missing.proteinG === n.mealCount);
  const partial = partialNote(missing, n.mealCount);
  const emptyLabel = empty ? 'Todavía no registraste comidas' : 'Comidas sin calorías cargadas';
  // A total kept from another day has no macros in today's reading: said, not left as an unexplained "—".
  const macrosFailed = today.data?.date === date ? today.data.nutrition.status !== 'ok' : today.status === 'unavailable' || (!fresh && today.status !== 'loading');
  const target = n.calorieTarget;
  const over = target !== null && n.calories > target;
  const consumed = formatInteger(n.calories);
  const proteinTarget = n.proteinTargetG;
  const protein = formatDecimal(Math.round(n.proteinG));
  const left = target === null || noCalories ? null : { label: over ? 'de más' : 'restantes', value: formatInteger(Math.abs(target - n.calories)) };
  const calorieLabel = remaining && left ? over ? 'Calorías por encima del objetivo' : 'Calorías restantes' : 'Calorías consumidas';
  const proteinOver = proteinTarget !== null && n.proteinG > proteinTarget;
  const proteinLeft = proteinTarget === null ? null : formatDecimal(Math.round(Math.abs(proteinTarget - n.proteinG)));
  const proteinLabel = remaining && proteinTarget !== null ? proteinOver ? 'Proteína por encima' : 'Proteína restante' : 'Proteína';
  const canToggle = left !== null || (proteinTarget !== null && !noProtein);
  const toggle = () => setRemaining(value => !value);
  const hint = remaining ? 'Tocá para ver calorías y proteína consumidas' : 'Tocá para ver calorías y proteína restantes';
  return (
    <View>
      <PressFeedback variant="card" radius={brandTokens.radius.inner} accessibilityRole={canToggle ? 'button' : undefined} accessibilityHint={canToggle ? hint : undefined} disabled={!canToggle} onPress={toggle}
        accessibilityLabel={noCalories ? `Calorías: ${emptyLabel.toLocaleLowerCase('es-AR')}${target !== null ? `, objetivo ${formatInteger(target)} kcal` : ''}` : remaining && left ? `${calorieLabel}: ${left.value} kcal, objetivo ${formatInteger(target!)}` : `Calorías consumidas: ${consumed}${target !== null && left ? ` de ${formatInteger(target)} kcal, ${left.value} ${left.label}` : ' kcal'}`}
        style={styles.calories} testID="home-calories">
        <View style={styles.numberRow}>
          {noCalories ? <AppText testID="home-calorie-value" variant="largeTitle">—</AppText> : (
            <CountingSwitch alternate={target === null ? null : target - n.calories} format={formatInteger} direction={target !== null && Math.abs(target - n.calories) < n.calories ? -1 : 1}
              progress={progress} reduced={reduceMotion} remaining={remaining} testID="home-calorie-value" value={n.calories} variant="largeTitle" />
          )}
          <AppText numeric style={{ color: band.textMuted, paddingBottom: 4 }}>{target !== null ? `/ ${formatInteger(target)} kcal` : 'kcal'}</AppText>
        </View>
        {noCalories ? <AppText style={{ color: band.textMuted }} testID="home-calorie-label" variant="subheadline">{emptyLabel}</AppText> : (
          <NutritionSwitchText alternate={left ? over ? 'Calorías por encima del objetivo' : 'Calorías restantes' : 'Calorías consumidas'} color={band.textMuted}
            progress={progress} reduced={reduceMotion} remaining={remaining} testID="home-calorie-label" value="Calorías consumidas" variant="subheadline" />
        )}
      </PressFeedback>
      <View style={{ marginTop: rhythm.caloriesToBar }}>
        {target !== null ? (
          <HomeBar gradient={gradient('calories')} color={tones.calories[1]} fraction={noCalories ? 0 : target > 0 ? n.calories / target : 1} height={8} testID="home-calorie-bar" track={band.track} />
        ) : (
          <PressFeedback variant="text" accessibilityRole="button" hitSlop={8} onPress={onConfigure} style={styles.link}>
            <AppText style={{ color: colors.primary }} variant="subheadline">Configurá tu objetivo de calorías</AppText>
            <AppIcon color={colors.primary} name="chevronRight" size={15} />
          </PressFeedback>
        )}
      </View>
      <View style={{ marginTop: rhythm.barToProtein }}>
        <PressFeedback variant="card" radius={brandTokens.radius.inner} accessibilityRole={canToggle ? 'button' : undefined} accessibilityHint={canToggle ? hint : undefined} disabled={!canToggle} onPress={toggle}
          accessibilityLabel={noProtein ? `Proteína: sin registro${proteinTarget !== null ? `, objetivo ${formatDecimal(proteinTarget)} g` : ''}` : `${proteinLabel}: ${remaining && proteinLeft !== null ? proteinLeft : protein}${proteinTarget !== null ? ` de ${formatDecimal(proteinTarget)} g` : ' g'}`} testID="home-protein">
          <View style={styles.proteinRow}>
            {noProtein ? <>
              <AppText variant="subheadline">Proteína</AppText>
              <AppText numeric testID="home-protein-value" variant="headline">{proteinTarget !== null ? `— / ${formatDecimal(proteinTarget)} g` : '—'}</AppText>
            </> : <>
              <NutritionSwitchText alternate={proteinTarget !== null ? proteinOver ? 'Proteína por encima' : 'Proteína restante' : 'Proteína'}
                progress={progress} reduced={reduceMotion} remaining={remaining} testID="home-protein-label" value="Proteína" variant="subheadline" />
              <CountingSwitch alternate={proteinTarget === null ? null : Math.sign(proteinTarget - n.proteinG) * Math.round(Math.abs(proteinTarget - n.proteinG))}
                format={grams => proteinTarget !== null ? `${formatDecimal(grams)} / ${formatDecimal(proteinTarget)} g` : `${formatDecimal(grams)} g`}
                direction={proteinTarget !== null && Math.abs(proteinTarget - n.proteinG) < n.proteinG ? -1 : 1}
                progress={progress} reduced={reduceMotion} remaining={remaining} testID="home-protein-value"
                value={Math.round(n.proteinG)} variant="headline" />
            </>}
          </View>
        </PressFeedback>
        {proteinTarget !== null ? (
          <View style={{ marginTop: rhythm.proteinToBar }}>
            <HomeBar gradient={gradient('protein')} color={tones.protein[1]} fraction={noProtein ? 0 : proteinTarget > 0 ? n.proteinG / proteinTarget : 1} height={5} testID="home-protein-bar" track={band.track} />
          </View>
        ) : null}
      </View>
      <Water band={band} gradient={gradient('protein')} target={n.waterTargetL} tone={tones.protein[1]} value={n.waterL} />
      {balance ? <Balance partial={(missing.calories ?? 0) > 0} value={noCalories ? null : n.energyBalanceKcal} /> : null}
      <Legend band={band} carbsG={empty ? null : dayNutrient(today, date, 'carbsG')} complete={summary !== null && partial === null} fatG={empty ? null : dayNutrient(today, date, 'fatG')} proteinG={noProtein ? null : n.proteinG} />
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
  proteinRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between', minHeight: 44 },
});
