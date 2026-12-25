import { useCallback, useState } from 'react';
import { RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useMobileApi } from '@/api';
import { fetchProgressNutritionTiming, progressRequestKey, type ProgressNutritionTiming } from '@/api/progress';
import { LinkRow, AppIcon, AppText, Button, ChipGroup, Heading, UnavailableState, spacing, useOwnlevelTheme, BlockError, Skeleton, SkeletonBlock, SkeletonRows, SkeletonSection } from '@/design-system';
import { useRouter } from 'expo-router';
import { ExerciseSegmented } from '@/training/exercise-segmented';
import { haptics } from '@/platform/haptics';
import { PeriodReading } from './period-reading';
import { ProgressScroll } from './progress-scroll';
import { useProgressRange } from './progress-range-context';
import { ProgressRow } from './progress-row';
import { useProgressResource } from './use-progress-resource';
import { TIMING_META, bandShare, missingValueLine, shareText, timingHeadline } from './meal-times-model';

const spokenShare = (share: number | null) => share === null ? 'sin dato' : shareText(share);
function TimingContent({ data }: { data: ProgressNutritionTiming }) {
  const { colors } = useOwnlevelTheme(),
    { compareOn, compareText } = useProgressRange();
  const [nutrient, setNutrient] = useState<'calories' | 'protein'>('calories');
  const { fontScale } = useWindowDimensions();
  const Selector = fontScale > 1.3 ? ChipGroup : ExerciseSegmented;
  const router = useRouter();
  const t = data.current,
    headline = timingHeadline(t),
    missing = missingValueLine(t);
  return (
    <>
      <View style={styles.headline} testID="timing-headline">
        {headline.icon ? <AppIcon name={headline.icon} color={colors.primary} size={24} /> : null}
        <View style={styles.grow}>
          <AppText numeric variant="title2">
            {headline.text}
          </AppText>
          {headline.least ? (
            <AppText numeric muted>
              {headline.least}
            </AppText>
          ) : null}
        </View>
      </View>
      {t.mealsWithTime >= 10 ? (
        <View testID="timing-bands" style={styles.bands}>
          <Heading level={2}>Franjas del día</Heading>
          <Selector accessibilityLabel="Nutriente por horario" value={nutrient} options={[{ value: 'calories', label: 'Calorías' }, { value: 'protein', label: 'Proteína' }]}
            onChange={next => { haptics.selection(); setNutrient(next); }} />
          {t.bands.map((band, index) => {
            const meta = TIMING_META[band.key],
              ref = compareOn ? data.reference?.bands[index] : null;
            const referenceText = ref
              ? `${compareText}: ${data.reference!.mealsWithTime < 10 ? `pocas comidas con hora (${data.reference!.mealsWithTime})` : `${shareText(bandShare(ref, 'calories'))} · ${shareText(bandShare(ref, 'protein'))}`}`
              : null;
            const label = `${meta.name}, ${meta.hours} h, calorías ${spokenShare(bandShare(band, 'calories'))}, proteína ${spokenShare(bandShare(band, 'protein'))}${referenceText ? `, ${referenceText}` : ''}`;
            return (
              <ProgressRow key={band.key} label={label} testID={`timing-${band.key}`}>
                <AppIcon name={meta.icon} color={colors.textMuted} />
                <View style={styles.grow}>
                  <AppText variant="label">
                    {meta.name} · {meta.hours} h
                  </AppText>
                  {/* Each share sits next to its own bar, so the pair never needs decoding. */}
                  {[{ value: bandShare(band, nutrient), color: colors.primary, opacity: 1 }].map((bar, i) => (
                    <View key={i} style={[styles.barRow, fontScale > 1.3 && { flexDirection: 'column', alignItems: 'stretch' }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      <View style={[styles.track, { backgroundColor: colors.border }]}>
                        {bar.value !== null ? (
                          <View
                            style={{
                              height: 5,
                              width: `${bar.value * 100}%`,
                              backgroundColor: bar.color,
                              opacity: bar.opacity,
                            }}
                          />
                        ) : null}
                      </View>
                      <AppText numeric muted variant="caption" style={[styles.share, fontScale > 1.3 && { width: undefined, textAlign: 'left' }]}>
                        {shareText(bar.value)}
                      </AppText>
                    </View>
                  ))}
                  {referenceText ? (
                    <AppText numeric muted variant="caption">
                      {referenceText}
                    </AppText>
                  ) : null}
                </View>
              </ProgressRow>
            );
          })}
          {t.proteinG === 0 && !missing ? (
            <AppText muted variant="caption">
              Sin proteína conocida en las comidas con hora de este período.
            </AppText>
          ) : null}
          {missing ? <AppText numeric muted variant="caption" testID="timing-missing">{missing}</AppText> : null}
        </View>
      ) : null}
      <LinkRow label="Ver días del período" onPress={() => router.push({ pathname: '/(tabs)/progress/trends/nutrition', params: { section: 'days' } })} />
      <AppText numeric muted variant="caption">
        {t.mealsWithTime} de {t.meals} comidas con hora · hora de Córdoba
      </AppText>
    </>
  );
}
export function MealTimesScreen() {
  const { client } = useMobileApi(),
    { colors } = useOwnlevelTheme();
  const { query, compare } = useProgressRange();
  const load = useCallback(
    (c: NonNullable<typeof client>, signal: AbortSignal) => fetchProgressNutritionTiming(c, query, signal, compare),
    [query, compare],
  );
  const { state, data, isPrevious, refresh } = useProgressResource(client, `timing|${progressRequestKey(query, compare)}`, load, { keepPrevious: true, previousScope: 'timing' });
  return (
    <ProgressScroll
      title="Cuándo comés" compactPeriod periodPickerTestID="meal-times-period-picker"
      testID="meal-times-screen"
      refreshControl={
        <RefreshControl
          refreshing={state.status === 'ready' && state.refreshing}
          onRefresh={() => void refresh()}
          tintColor={colors.primary}
        />
      }
    >
      {state.status === 'loading' && !data ? (
        <Skeleton label="Cargando cuándo comés"><SkeletonBlock height={200} /><SkeletonSection titleWidth="38%"><SkeletonRows count={3} /></SkeletonSection></Skeleton>
      ) : data ? (
        <PeriodReading active={isPrevious} veil testID="progress-reading">
          {state.status !== 'ready' && !isPrevious ? (
            <BlockError message="No se pudo actualizar. Mostramos la última lectura confirmada." onRetry={() => void refresh()} />
          ) : null}
          <TimingContent data={data} />
        </PeriodReading>
      ) : (
        <UnavailableState
          title="No pudimos cargar cuándo comés"
          description="Revisá la conexión e intentá nuevamente."
          action={<Button label="Reintentar" onPress={() => void refresh()} />}
        />
      )}
    </ProgressScroll>
  );
}
const styles = StyleSheet.create({
  bands: { gap: spacing.md },
  flex: { flex: 1 },
  grow: { flex: 1, gap: spacing.sm },
  headline: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingBottom: spacing.xs },
  swatch: { width: 10, height: 5, marginLeft: spacing.xs },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { flex: 1, height: 5, overflow: 'hidden' },
  share: { minWidth: 40, textAlign: 'right' },
});
