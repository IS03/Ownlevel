import { Link, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState, type ReactElement } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import type { MobileApiClient } from '@/api/client';
import { peekHistorySession, readHistorySession, type SessionPresentation } from '@/api/history-session';
import { AppText, SkeletonText, spacing, useOwnlevelTheme } from '@/design-system';
import { historyReturnParams } from '@/history/navigation';
import { completedSessionModel } from './completed-session-model';
import { dayHeading, plural } from './history-model';

/** Where a History row leads; the same value for the tap and for the preview. */
export function useHistorySessionHref(): (id: string) => Href {
  const origin = historyReturnParams(useLocalSearchParams());
  return id => (origin ? { pathname: '/(tabs)/train/history/[id]', params: { id, ...origin } } : `/(tabs)/train/history/${id}`) as Href;
}

const HEADER = 84, ROW = 48, FOOTER = 32;

/** Fewer exercises with large text: the preview is a fixed card and cannot be scrolled. */
const previewRows = (fontScale: number) => (fontScale > 1.3 ? 3 : 6);

/**
 * Diseño 2.0 · D9. Long press on a session row (iOS) shows what was done that day; touching the preview opens it. The row keeps
 * its own tap, which is also the accessible way in. Read only: it joins the same cached reading the screen uses, mounts nothing
 * that writes and offers no actions.
 */
export function SessionPreviewLink({ client, sessionId, href, exercises, children }: {
  client: MobileApiClient | null; sessionId: string; href: Href;
  /** How many exercises the row already knows about, so a short session does not get a tall empty card. */
  exercises?: number; children: ReactElement;
}) {
  const { width, height, fontScale } = useWindowDimensions();
  if (Platform.OS !== 'ios' || !client) return children;
  const rows = Math.max(1, Math.min(exercises ?? previewRows(fontScale), previewRows(fontScale)));
  const tall = Math.round((HEADER + rows * ROW + FOOTER) * Math.min(Math.max(fontScale, 1), 1.6));
  // The link only brings the preview: preventing its own press leaves the row's tap exactly as it was.
  return <Link href={href} asChild onPress={event => event.preventDefault()}>
    <Link.Trigger>{children}</Link.Trigger>
    <Link.Preview style={{ width: width - spacing.lg * 2, height: Math.min(tall, Math.round(height * 0.6)) }}>
      <SessionPreview client={client} sessionId={sessionId} />
    </Link.Preview>
  </Link>;
}

export function SessionPreview({ client, sessionId }: { client: MobileApiClient; sessionId: string }) {
  const { colors } = useOwnlevelTheme(), { fontScale } = useWindowDimensions();
  const [read, setRead] = useState<{ data?: SessionPresentation; failed?: boolean }>(() => ({ data: peekHistorySession(client, sessionId) }));
  useEffect(() => {
    let alive = true;
    void readHistorySession(client, sessionId).then(result => { if (alive) setRead(result.status === 'ok' ? { data: result.data } : { failed: true }); },
      () => { if (alive) setRead({ failed: true }); });
    return () => { alive = false; };
  }, [client, sessionId]);
  const card = [styles.card, { backgroundColor: colors.surface }];
  if (!read.data) return <View style={card} testID="session-preview">
    {read.failed ? <AppText muted variant="subheadline">No pudimos leer la sesión. Tocá para abrirla.</AppText>
      : <View accessibilityLabel="Cargando sesión" style={styles.rows}><SkeletonText variant="headline" width="52%" /><SkeletonText variant="footnote" width="36%" />
        <SkeletonText variant="subheadline" width="70%" /><SkeletonText variant="subheadline" width="62%" /></View>}
  </View>;
  const model = completedSessionModel(read.data.detail), limit = previewRows(fontScale);
  const done = model.exercises.filter(exercise => exercise.done);
  return <View style={card} testID="session-preview">
    <View>
      <AppText numberOfLines={2} variant="headline">{model.name}</AppText>
      <AppText muted numeric variant="footnote">{[dayHeading(model.logDate), model.duration].filter(Boolean).join(' · ')}</AppText>
    </View>
    <View style={styles.rows}>
      {done.length === 0 ? <AppText muted variant="subheadline">Sin series completadas.</AppText> : done.slice(0, limit).map(exercise => <View key={exercise.id}>
        <AppText numberOfLines={1} variant="subheadline">{exercise.name}</AppText>
        <AppText muted numeric numberOfLines={1} variant="footnote">{exercise.sets.filter(set => set.completed)
          .map(set => `${set.warmup ? 'C · ' : ''}${set.label}`).join('  |  ')}</AppText>
      </View>)}
      {done.length > limit ? <AppText muted variant="footnote">y {plural(done.length - limit, 'ejercicio')} más</AppText> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { flex: 1, overflow: 'hidden', padding: spacing.lg, gap: spacing.md },
  rows: { gap: spacing.sm },
});
