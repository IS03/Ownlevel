import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { FeelingOutcomeSummary } from '@/api/performance-insights';
import { AppText, SegmentedControl, Separator, brandTokens, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { ChartExplanation } from '@/progress/chart-reading';
import { FactRow } from './insights-screen';
import {
  asideRows, feelingResponseSpan, FEELING_DIRECTIONS, FEELING_NAMES, NOT_PUBLISHED, postsText, priorQualityRows,
  summarizeFeelingOutcome,
} from './feelings-model';

type Kind = FeelingOutcomeSummary['kind'];
type Outcome = ReturnType<typeof summarizeFeelingOutcome>;
type Segment = { key: string | number; count: number; color: string; opacity?: number };

const directionOpacity = { up: 0.8, same: 0.5, down: 0.28 };
const pairLabel = (count: number) => count === 1 ? '1 pareja válida' : `${count} parejas válidas`;

/** The printed labels carry the data. The decorative segments use the denominator of this row only. */
function ProportionalBar({ segments, total, testID }: { segments: readonly Segment[]; total: number; testID: string }) {
  const { colors } = useOwnlevelTheme();
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}
    style={[styles.bar, { backgroundColor: colors.surfaceRaised }]}>
    {total > 0 ? segments.filter(segment => segment.count > 0).map(segment => (
      <View key={segment.key} testID={`${testID}-${segment.key}`}
        style={{ width: `${segment.count / total * 100}%`, backgroundColor: segment.color, opacity: segment.opacity }} />
    )) : null}
  </View>;
}

function DirectionCounts({ changes }: Pick<Outcome, 'changes'>) {
  return <View style={styles.counts}>
    {FEELING_DIRECTIONS.map(({ key, label, mark }) => (
      <AppText key={key} numeric variant="footnote" accessibilityLabel={`${label}: ${changes[key]}`}>{mark} {label} {changes[key]}</AppText>
    ))}
  </View>;
}

function OutcomeOverview({ summary, outcome, sideBySide, testID }: {
  summary: FeelingOutcomeSummary; outcome: Outcome; sideBySide: boolean; testID: string;
}) {
  const { colors } = useOwnlevelTheme();
  return <View testID={testID} style={[styles.overview, sideBySide && styles.overviewColumn, { borderTopColor: colors.border }]}>
    <AppText accessibilityRole="header" variant="headline">{FEELING_NAMES[summary.kind]}</AppText>
    <AppText numeric muted variant="footnote">{outcome.finalCount} de {summary.sessions.completed} sesiones con respuesta al terminar</AppText>
    {summary.sessions.completed > 0 ? <ProportionalBar
      segments={[{ key: 'finished', count: outcome.finalCount, color: colors.textMuted }]}
      total={summary.sessions.completed} testID={`${testID}-coverage`} /> : null}
    {outcome.pairCount > 0 ? <>
      <AppText numeric variant="subheadline">{pairLabel(outcome.pairCount)}</AppText>
      <DirectionCounts changes={outcome.changes} />
    </> : <AppText muted variant="subheadline">Sin parejas válidas</AppText>}
  </View>;
}

function OutcomeDetails({ summary, outcome, prefix }: { summary: FeelingOutcomeSummary; outcome: Outcome; prefix: string }) {
  const { colors, isDark } = useOwnlevelTheme();
  const shades = brandTokens.intensity[isDark ? 'dark' : 'light'];
  // The first intensity token is the calendar's empty cell. An actual level-one answer needs visible ink.
  const levelColor = (level: number) => level === 1 ? colors.textMuted : shades[level - 1]!;
  const directionSegments = FEELING_DIRECTIONS.map(({ key }) => ({
    key, count: outcome.changes[key], color: colors.text, opacity: directionOpacity[key],
  }));
  return <>
    <View style={styles.block}>
      <AppText accessibilityRole="header" variant="headline">Antes y después</AppText>
      {outcome.pairCount > 0 ? <>
        <AppText muted numeric variant="subheadline">{pairLabel(outcome.pairCount)} de la misma escala</AppText>
        <ProportionalBar segments={directionSegments} total={outcome.pairCount} testID={`${prefix}-direction`} />
        <DirectionCounts changes={outcome.changes} />
      </> : <AppText muted variant="subheadline">Todavía no hay respuestas comparables antes y después.</AppText>}
    </View>

    {outcome.transitions.length > 0 ? <View style={styles.block}>
      <AppText accessibilityRole="header" variant="headline">Según cómo empezaste</AppText>
      {outcome.transitions.map(row => {
        const recorded = row.posts.filter(post => post.count > 0);
        return <View key={row.prior} accessible
          accessibilityLabel={`Antes: ${row.label}, ${pairLabel(row.count)}. Al terminar: ${recorded.map(post => `${post.label}, ${post.count}`).join('; ')}`}
          style={styles.transition}>
          <AppText variant="subheadline" numeric>Antes: {row.label} · {pairLabel(row.count)}</AppText>
          <ProportionalBar segments={recorded.map(post => ({ key: post.level, count: post.count, color: levelColor(post.level) }))}
            total={row.count} testID={`${prefix}-prior-${row.prior}`} />
          <View style={styles.counts}>
            {recorded.map(post => <View key={post.level} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: levelColor(post.level), borderColor: colors.border }]} />
              <AppText numeric muted variant="footnote" style={styles.legendText}>{post.label} {post.count}</AppText>
            </View>)}
          </View>
        </View>;
      })}
    </View> : null}

    <FeelingFinalDistribution summary={summary} outcome={outcome} prefix={prefix} />
  </>;
}

/** The final distribution uses the same contract in the historical and pinned views. */
export function FeelingFinalDistribution({ summary, outcome, prefix, coverage = false }: {
  summary: FeelingOutcomeSummary; outcome: Outcome; prefix: string; coverage?: boolean;
}) {
  const { colors, isDark } = useOwnlevelTheme();
  const shades = brandTokens.intensity[isDark ? 'dark' : 'light'];
  const levelColor = (level: number) => level === 1 ? colors.textMuted : shades[level - 1]!;
  const finalLabel = FEELING_NAMES[summary.kind];
  const finalResponses = outcome.finalCount === 1 ? 'respuesta válida' : 'respuestas válidas';
  return (
    <View style={styles.block}>
      <AppText accessibilityRole="header" variant="headline">{finalLabel} al terminar</AppText>
      {coverage ? <AppText numeric muted variant="footnote">{outcome.finalCount} de {summary.sessions.completed} sesiones con respuesta válida</AppText> : null}
      {outcome.finalCount > 0 ? <>
        {coverage ? null : <AppText numeric muted variant="subheadline">
          {outcome.finalCount} {finalResponses}
          {outcome.withoutPrior ? ` · ${outcome.withoutPrior} sin inicio comparable` : ''}
        </AppText>}
        {outcome.final.map(level => <View key={level.level} style={styles.finalRow} accessible
          accessibilityLabel={`${level.label}: ${level.count} de ${outcome.finalCount} ${finalResponses} al terminar`}>
          <AppText variant="subheadline" numeric>{level.label} · {level.count}</AppText>
          <ProportionalBar segments={[{ key: level.level, count: level.count, color: levelColor(level.level) }]}
            total={outcome.finalCount} testID={`${prefix}-final-${level.level}`} />
        </View>)}
      </> : <AppText muted variant="subheadline">Todavía no hay respuestas al terminar para mostrar.</AppText>}
    </View>
  );
}

function OutcomeQuality({ summary, outcome }: { summary: FeelingOutcomeSummary; outcome: Outcome }) {
  const span = feelingResponseSpan(summary);
  const excluded = asideRows(summary);
  const priorQuality = priorQualityRows(summary);
  return <View>
    <Separator />
    <ChartExplanation label="Cobertura y calidad de datos">
      {span ? <FactRow label="Fechas con respuestas válidas al terminar" value={span} /> : null}
      <FactRow label="Sesiones terminadas" value={summary.sessions.completed} />
      <FactRow label="Con respuesta válida al terminar" value={outcome.finalCount} />
      <FactRow label="Con respuestas comparables antes y después" value={outcome.pairCount} />
      {outcome.withoutPrior > 0 ? <>
        <FactRow label="Sin inicio comparable" value={outcome.withoutPrior}
          detail={`Al terminar: ${postsText(summary.kind, summary.priorNotComparable.posts)}`} />
        {priorQuality.map(row => <FactRow key={row.key} label={row.label} value={row.value} />)}
      </> : null}
      {excluded.length > 0 ? <>
        <AppText accessibilityRole="header" variant="headline">Fuera de la distribución final</AppText>
        {excluded.map(row => <FactRow key={row.key} label={row.label} value={row.value} detail={row.detail} />)}
      </> : null}
    </ChartExplanation>
  </View>;
}

/** Shared by any scope with validated feeling outcomes. No fetching or period assumptions. */
export function FeelingOutcomeSections({ outcomes, prefix = 'feelings' }: { outcomes: readonly FeelingOutcomeSummary[]; prefix?: string }) {
  const [selectedKind, setSelectedKind] = useState<Kind>('energy');
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.3;
  const summaries = outcomes.map(summary => ({ summary, outcome: summarizeFeelingOutcome(summary) }));
  const selected = summaries.find(({ summary }) => summary.kind === selectedKind) ?? summaries[0];
  if (!selected) return null;
  const detailPrefix = `${prefix}-${selected.summary.kind}`;
  return <View style={styles.sections}>
    <View style={[styles.overviews, stacked && styles.stacked]} testID={`${prefix}-overview`}>
      {summaries.map(({ summary, outcome }) => <OutcomeOverview key={summary.kind} summary={summary} outcome={outcome}
        sideBySide={!stacked} testID={`${prefix}-${summary.kind}-overview`} />)}
    </View>
    {summaries.length > 1 ? <SegmentedControl accessibilityLabel="Escala de sensaciones" value={selected.summary.kind} onChange={setSelectedKind}
      options={summaries.map(({ summary: { kind } }) => ({ value: kind, label: FEELING_NAMES[kind] }))} /> : null}
    <View style={styles.sections} testID={detailPrefix}>
      <OutcomeDetails summary={selected.summary} outcome={selected.outcome} prefix={detailPrefix} />
      <OutcomeQuality summary={selected.summary} outcome={selected.outcome} />
    </View>
    <AppText muted variant="footnote" testID={`${prefix}-not-published`}>{NOT_PUBLISHED}</AppText>
  </View>;
}

const styles = StyleSheet.create({
  sections: { gap: spacing.xl },
  overviews: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  overview: { gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  overviewColumn: { flex: 1 },
  block: { gap: spacing.sm },
  counts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.xs },
  bar: { height: spacing.sm, flexDirection: 'row', borderRadius: radius.full, overflow: 'hidden' },
  transition: { gap: spacing.xs, marginBottom: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, maxWidth: '100%' },
  legendText: { flexShrink: 1 },
  swatch: { width: spacing.sm, height: spacing.sm, borderRadius: radius.full, borderWidth: StyleSheet.hairlineWidth },
  finalRow: { gap: spacing.xs },
});
