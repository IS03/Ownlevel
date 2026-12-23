import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { NutritionReport } from '@/api/nutrition-report';
import { AnimatedNumber, AppIcon, AppText, ChipGroup, Heading, PressFeedback, spacing, useOwnlevelTheme } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { ExerciseSegmented } from '@/training/exercise-segmented';
import { nutritionDifference as signed, nutritionValue } from './nutrition-values';
import { tallyNutritionDays } from './nutrition-history-model';
import { NUTRITION_SECTIONS, type NutritionSection } from './nutrition-sections';
import { NutritionTopicHistory, type NutritionMacro } from './nutrition-topic-history';
import { NutritionCoverageComparison } from './nutrition-topic-comparison';
import { NutritionTopicOverview } from './nutrition-topic-overview';
import { ProgressRow } from './progress-row';

const count = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
/** The tile names the unit once, under the three values. */
const grams = (n: number) => nutritionValue(n, 'g').replace(/ g$/, '');
export function NutritionTopics({ report, timing, onCompare }: { report: NutritionReport; timing: ReactNode; onCompare: () => void }) {
  const router = useRouter(), { colors } = useOwnlevelTheme();
  const { fontScale, width } = useWindowDimensions();
  const s = report.summary;
  const macros = ([['protein', 'P', 'Proteína'], ['carbs', 'C', 'Carbohidratos'], ['fat', 'G', 'Grasas']] as const)
    .map(([key, letter, name]) => ({ key, letter, name, stat: s.metrics[key] }));
  const { target: days } = tallyNutritionDays(report.days);
  const [p, c, g] = macros.map(({ stat }) => stat.denominator);
  const macroDays = p === c && c === g ? p ? `${count(p)} con dato` : null : `${p}, ${c} y ${g} días con dato`;
  const partialMacros = macros.some(({ stat }) => stat.partialDays > 0);
  const topics = [
    { key: 'protein', detail: s.proteinComparableDays ? `${s.proteinHitDays} de ${s.proteinComparableDays} días` : 'Sin días comparables', caption: 'Con el objetivo de esa fecha alcanzado' },
    { key: 'targets', detail: `${days.below} ↓ · ${days.above} ↑`, caption: `${days.near} ${days.near === 1 ? 'igual' : 'iguales'} al objetivo (±5 %)` },
    { key: 'macros', detail: macros.map(({ name, stat }) => `${name}: ${stat.value === null ? 'sin dato' : `${nutritionValue(stat.value, 'g', true)} por día, ${count(stat.denominator)}`}`).join('. '),
      caption: macroDays ? `Gramos por día · ${macroDays}${partialMacros ? ' · con sumas parciales' : ''}` : 'Sin días con dato' },
    { key: 'balance', detail: signed(s.accumulatedBalance.value), caption: `${count(s.accumulatedBalance.denominator)} comparables · estimado` },
  ] as const;
  const stacked = fontScale > 1.3 || width < 375;
  const open = (section: NutritionSection) => { haptics.selection(); router.push({ pathname: '/(tabs)/progress/trends/nutrition', params: { section } }); };
  return <>
    <View style={styles.section} testID="nutrition-topics">
      <Heading level={2}>Miralo por partes</Heading>
      <View testID="nutrition-topics-grid">
        {[topics.slice(0, 2), topics.slice(2)].map((pair, row) => <View key={pair[0]!.key} style={stacked ? undefined : styles.gridRow}>
          {pair.map((topic, column) => <PressFeedback variant="card" radius={0} key={topic.key} testID={`nutrition-topic-${topic.key}`} accessibilityRole="button"
            accessibilityLabel={topic.key === 'targets' ? `Tus objetivos. ${days.below} días por debajo, ${days.near} iguales con un margen de 5 % y ${days.above} por encima.` : `${NUTRITION_SECTIONS[topic.key]}. ${topic.detail}. ${topic.caption}`} onPress={() => open(topic.key)}
            style={[styles.topic, stacked ? styles.full : styles.half, { borderColor: colors.border },
              stacked || row > 0 ? styles.rule : null, !stacked && column > 0 ? styles.columnRule : null]}>
            <View style={styles.topicHead}><AppText variant="subheadline" style={styles.grow}>{NUTRITION_SECTIONS[topic.key]}</AppText><AppIcon name="chevronRight" color={colors.textMuted} size={17} /></View>
            {topic.key === 'macros' ? <View style={styles.macros}>
              {macros.map(({ key, letter, stat }) => <View key={key}>
                <AnimatedNumber value={stat.value} format={grams} variant="headline" />
                <AppText muted variant="caption">{letter}</AppText>
              </View>)}
            </View> : <AppText numeric variant="title2">{topic.detail}</AppText>}
            <AppText muted variant="footnote">{topic.caption}</AppText>
          </PressFeedback>)}
        </View>)}
      </View>
    </View>
    <View style={styles.section} testID="nutrition-explore">
      <Heading level={2}>Explorar</Heading>
      <ProgressRow label="Día por día" onPress={() => open('days')}><AppText variant="headline" style={styles.grow}>Día por día</AppText></ProgressRow>
      {timing}
      <ProgressRow label="Comparar períodos" onPress={() => { haptics.selection(); onCompare(); }}><AppText variant="headline" style={styles.grow}>Comparar períodos</AppText></ProgressRow>
      <ProgressRow label="Etapas y objetivos históricos" onPress={() => router.push('/(tabs)/progress/stages')}><AppText variant="headline" style={styles.grow}>Etapas y objetivos históricos</AppText></ProgressRow>
      <ProgressRow label="Qué datos hay" onPress={() => open('coverage')}><AppText style={styles.grow}>Qué datos hay</AppText><AppText numeric muted variant="footnote">{report.coverage.registeredDays}/{report.range.days} días</AppText></ProgressRow>
    </View>
  </>;
}

/** All details are fed by the already confirmed report and keep access to the original day. */
export function NutritionTopicContent({ section, report, reference, onDate }: {
  section: NutritionSection; report: NutritionReport; reference?: NutritionReport; onDate: (date: string) => void;
}) {
  const [macro, setMacro] = useState<NutritionMacro>('protein');
  const { fontScale, width } = useWindowDimensions();
  const Selector = fontScale > 1.3 || width < 375 ? ChipGroup : ExerciseSegmented;
  const c = report.coverage;
  if (section === 'coverage') return <View style={styles.section} testID="nutrition-topic-content">
    {reference ? <NutritionCoverageComparison report={report} reference={reference} /> : null}
    <Heading level={2}>{reference ? 'Cobertura de A' : 'Cobertura del período'}</Heading>
    <AppText numeric>{c.completedRegisteredDays} de {c.finalizedDays} días finalizados con registro.</AppText>
    <AppText muted>{c.missingDays} días sin registro{c.todayRegistered ? ' · hoy tiene datos en curso' : ''}.</AppText>
    {(['calories', 'protein', 'carbs', 'fat'] as const).map((k, i) => <View key={k} style={styles.fact}>
      <AppText variant="headline">{['Calorías', 'Proteína', 'Carbohidratos', 'Grasas'][i]}</AppText>
      <AppText muted numeric variant="footnote">{c.nutrients[k].knownDays} días con dato · {c.nutrients[k].partialDays} parciales · {c.nutrients[k].unknownDays} desconocidos</AppText>
    </View>)}
    <AppText muted variant="footnote">Completo entre las comidas registradas no confirma toda la ingesta. Una suma parcial incluye solo lo conocido.</AppText>
    {report.highlights.length ? <Heading level={2}>Días destacados</Heading> : null}
    {report.highlights.map(h => <ProgressRow key={h.kind} label={`${h.title}, ${h.date}`} onPress={() => onDate(h.date)}><AppText style={styles.grow}>{h.title}</AppText><AppText muted numeric variant="footnote">{h.date.split('-').reverse().join('/')}</AppText></ProgressRow>)}
  </View>;
  const macroControl = section === 'macros' ? <Selector accessibilityLabel="Macronutriente del gráfico y los registros" value={macro}
      options={[{ value: 'protein', label: 'Proteína' }, { value: 'carbs', label: 'Carbos' }, { value: 'fat', label: 'Grasas' }]}
      onChange={next => { haptics.selection(); setMacro(next); }} /> : null;
  return <View style={styles.section} testID="nutrition-topic-content">
    {section === 'days' ? null : <NutritionTopicOverview section={section} report={report} reference={reference} macro={macro} macroControl={macroControl} />}
    <NutritionTopicHistory section={section} report={report} reference={reference} macro={macro} onDate={onDate} />
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: spacing.md },
  gridRow: { flexDirection: 'row' },
  topic: { padding: spacing.md, gap: spacing.sm },
  topicHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  macros: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
  half: { flex: 1 },
  full: { width: '100%' },
  rule: { borderTopWidth: StyleSheet.hairlineWidth },
  columnRule: { borderLeftWidth: StyleSheet.hairlineWidth },
  grow: { flex: 1 },
  fact: { gap: spacing.xs, paddingVertical: spacing.sm },
});
