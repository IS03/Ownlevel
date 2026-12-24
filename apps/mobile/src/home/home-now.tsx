import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import type { MobileHomeResponse, MobileHomeTodaySession } from '@/api/home';
import { AppIcon, AppText, brandTokens, spacing, useOwnlevelTheme, type AppIconName } from '@/design-system';
import { StartConfirm } from '@/training/start-confirm';

import { formatInteger, plural } from './format';
import { elapsedMinutes } from './home-day';
import { HomeButton, HomeLink, HomeRow } from './home-ui';

type ActiveSession = NonNullable<Extract<MobileHomeResponse['training']['activeSession'], { status: 'ok' }>['data']>;
/** What follows in the person's own rotation (nextInRotation): a suggestion, never a plan nor a rest. */
type NextRoutine = { id: string; name: string };
/** Only a confirmed plan: neither a missing session nor a reminder's time is one. */
export type HomeDayPlan = { kind: 'training'; routineName: string | null } | { kind: 'rest' };
export type HomeNow =
  | { kind: 'active'; session: ActiveSession }
  | { kind: 'done'; sessions: MobileHomeTodaySession[] }
  | { kind: 'planned'; routineName: string | null }
  | { kind: 'rest' }
  | { kind: 'rotation'; routine: NextRoutine }
  | { kind: 'start' };

/**
 * The plan of today, only from what /home declares (D2). The server has no source for `planned` nor `rest` yet and never sends them,
 * so both levels stay dark until it does. With the day's sessions unread there is no plan either: it could already be done.
 */
export function homeDayPlan(home: MobileHomeResponse, today: string): HomeDayPlan | null {
  if (home.date !== today || home.training.week.status !== 'ok') return null;
  const state = home.dayType?.training.state;
  return state === 'planned' ? { kind: 'training', routineName: null } : state === 'rest' ? { kind: 'rest' } : null;
}

/** One state, by priority: session in progress > trained today > confirmed plan > confirmed rest > what follows in the rotation > a generic start. */
export function homeNow({ active, next = null, plan, sessions }: { active: ActiveSession | null; next?: NextRoutine | null; plan: HomeDayPlan | null; sessions: MobileHomeTodaySession[] }): HomeNow {
  if (active) return { kind: 'active', session: active };
  if (sessions.length) return { kind: 'done', sessions };
  if (plan?.kind === 'training') return { kind: 'planned', routineName: plan.routineName };
  if (plan) return { kind: 'rest' };
  return next ? { kind: 'rotation', routine: next } : { kind: 'start' };
}

export function durationLabel(ms: number | null): string | null {
  return ms === null ? null : `${formatInteger(Math.max(1, Math.round(ms / 60_000)))} min`;
}

/** "Push · 55 min · 18 series", or the day's total. A total never adds up a session whose duration is unknown. */
export function doneDetail(sessions: MobileHomeTodaySession[]): string {
  const known = sessions.every(session => session.durationMilliseconds !== null);
  const time = known ? durationLabel(sessions.reduce((sum, session) => sum + session.durationMilliseconds!, 0)) : null;
  return [sessions.length === 1 ? sessions[0]!.name : plural(sessions.length, 'sesión', 'sesiones'), time,
    plural(sessions.reduce((sum, session) => sum + session.completedSets, 0), 'serie')].filter(Boolean).join(' · ');
}

type Row = { accent: boolean; detail: string; hint: string; icon: AppIconName; onPress: () => void; title: string };

/**
 * «Ahora»: one action. With nothing in progress, done or planned it is the «Arrancar rutina» button; otherwise, one row. The day stays open until midnight, so what is done reads «Hasta ahora» and never as a closed day;
 * another session is then a quiet link in the header, not something left to do. The rotation asks before starting (as ▶ in Entrenar)
 * and always leaves the chooser one tap away.
 */
export function HomeNowRow({ now, onOpenCompletedSession, onOpenDay, onOpenSession, onPrepareRoutine, onStartRoutine, onStartWorkout, state }: {
  now: number; onOpenCompletedSession: (id: string) => void; onOpenDay: () => void; onOpenSession: (id: string) => void; onPrepareRoutine: (routine: NextRoutine) => void; onStartRoutine: (id: string) => void;
  onStartWorkout: () => void; state: HomeNow;
}) {
  const { colors } = useOwnlevelTheme();
  // The routine asked about, not a flag: if another one takes its place meanwhile, the question closes.
  const [asking, setAsking] = useState<string | null>(null);
  // Large text wraps the links under the title, where the minimum height no longer keeps them off the row.
  const wrapped = useWindowDimensions().fontScale > 1.3;
  // Nothing to say but the action itself: the champagne button, without a heading over it (#886).
  if (state.kind === 'start') return <HomeButton accessibilityHint="Elegí qué entrenar hoy" label="Arrancar rutina" onPress={onStartWorkout} testID="home-start-routine" tone="solid" />;
  const row = ((): Row => {
    switch (state.kind) {
      case 'active': {
        const { exercisesCompleted, id, name, startedAt, totalExercises } = state.session;
        return { accent: true, detail: `${name} · ${elapsedMinutes(startedAt, now)} min · ${exercisesCompleted} de ${totalExercises} ejercicios`, hint: 'Vuelve a la sesión en curso',
          icon: 'playFilled', onPress: () => onOpenSession(id), title: 'Volver a la sesión' };
      }
      case 'done': {
        const only = state.sessions.length === 1 ? state.sessions[0] : undefined;
        return { accent: false, detail: doneDetail(state.sessions), hint: only ? 'Abre el detalle de la sesión' : 'Abre el día en el historial',
          icon: 'check', onPress: only ? () => onOpenCompletedSession(only.id) : onOpenDay, title: 'Entrenaste hoy' };
      }
      case 'planned':
        return { accent: true, detail: 'Elegí la rutina y arrancá', hint: 'Abre el selector de rutinas', icon: 'dumbbell', onPress: onStartWorkout,
          title: state.routineName ? `Hoy entrenás ${state.routineName}` : 'Hoy entrenás' };
      case 'rest':
        return { accent: false, detail: 'Si igual querés entrenar, elegí una rutina', hint: 'Abre el selector de rutinas', icon: 'moon', onPress: onStartWorkout, title: 'Hoy descansás' };
      case 'rotation':
        return { accent: true, detail: 'Sigue en tu rotación', hint: 'Pide confirmación antes de empezar', icon: 'dumbbell', onPress: () => setAsking(state.routine.id),
          title: `Te toca: ${state.routine.name}` };
    }
  })();
  return (
    <View testID="home-now">
      <View style={[styles.header, (state.kind === 'done' || state.kind === 'rotation') && styles.withLink, state.kind === 'rotation' && wrapped && { paddingBottom: spacing.md }]}>
        <AppText accessibilityRole="header" variant="headline">{state.kind === 'done' ? 'Hasta ahora' : 'Ahora'}</AppText>
        {state.kind === 'done' ? <HomeLink label="+ Nueva sesión" onPress={onStartWorkout} testID="home-new-session" /> : null}
        {state.kind === 'rotation' ? <View style={styles.links}>
          <HomeLink accessibilityLabel={`Preparar ${state.routine.name}`} label="Preparar" onPress={() => onPrepareRoutine(state.routine)} testID="home-prepare-routine" />
          <HomeLink label="Elegir otra" onPress={onStartWorkout} testID="home-choose-routine" />
        </View> : null}
      </View>
      <View>
        {state.kind === 'rotation' ? <StartConfirm onCancel={() => setAsking(null)} onConfirm={() => { setAsking(null); onStartRoutine(state.routine.id); }}
          open={asking === state.routine.id} routineName={state.routine.name} /> : null}
        <HomeRow accessibilityHint={row.hint} accessibilityLabel={`${row.title}. ${row.detail}`} chevron
          leading={<AppIcon color={row.accent ? colors.primary : colors.textMuted} name={row.icon} size={20} />}
          onPress={row.onPress} subtitle={row.detail} testID={`home-now-${state.kind}`} title={row.title} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', columnGap: spacing.md, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  // The links' touch areas reach 12 pt around them: the gap keeps them apart.
  links: { columnGap: spacing.xxl, flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.xxl },
  // The row below would take the lower part of the link's touch area: the header itself is as tall as a touch.
  withLink: { minHeight: brandTokens.layout.minTouch },
});
