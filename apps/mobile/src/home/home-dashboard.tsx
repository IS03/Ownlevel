import { Fragment, useState, type ReactNode } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';

import type { MobileHomeResponse, MobileHomeTodaySession } from '@/api/home';
import type { HistoryDay } from '@/api/history';
import type { NutritionReport } from '@/api/nutrition-report';
import type { ProgressHabitWeek, ProgressBody, ProgressTrainingRecords } from '@/api/progress';
import {
  AppIcon,
  AppText,
  Button,
  LinkRow,
  PressFeedback,
  SkeletonBlock,
  brandTokens,
  radius,
  spacing,
  useOwnlevelTheme, Skeleton } from '@/design-system';

import { formatInteger, profileInitial } from './format';
import type { HomeTrainingWeek } from './home-data';
import { elapsedMinutes, headerDate, readAge } from './home-day';
import { homeDayPlan, HomeNowRow, durationLabel, homeNow } from './home-now';
import { HomeNutrition, type HomeMealEntry } from './home-nutrition';
import { HomeSupplements, drawsSupplements } from './home-supplements';
import type { SupplementSurface } from '@/supplements/use-day';
import { DEFAULT_ROTATION, nextInRotation, type Rotation } from '@/training/rotation';
import { HomeProgress, type HomeProgressTarget } from './home-progress';
import { HomeRegister, type HomeRegisterTarget, type MetricPresentationProps } from './home-register';
import type { HomeResource } from './home-resource';
import { HEADER_SLACK, homeLayouts } from './home-layout';
import { DEFAULT_HOME_PREFERENCES, type HomeModule, type HomePreferences } from './home-preferences';
import { COMPACT_MAX_FONT_SCALE, HomeViewProvider } from './home-view';
import { HomeButton, HomeGutter, HomeRow, HomeRowSeparator } from './home-ui';
import { HomeWeek } from './home-week';

export type HomeNavigationTarget = 'nutrition' | 'progress' | 'settings' | 'home-settings';

export type HomeDashboardProps = MetricPresentationProps & {
  avatarUrl: string | null;
  calories: HomeResource<NutritionReport>;
  habits: HomeResource<ProgressHabitWeek>;
  onOpenHabit: (metricId: string) => void;
  day: { today: string; weekStart: string };
  /** Today's supplements (F1.2b), from the shared controller; absent where there is none (tests, signed out). */
  supplements?: SupplementSurface;
  home: HomeResource<MobileHomeResponse>;
  now?: () => number;
  /** The account's own Inicio: modules, order, «Ahora», metrics and balance. */
  preferences?: HomePreferences;
  /** Private mode: whether what it covers is being shown now, and the control that turns it. */
  revealed?: boolean;
  onReveal?: () => void;
  onConfigureNutrition: () => void;
  /** Opens an existing Nutrition loading flow: manual meal, food search or the quick list. */
  onMealEntry: (entry: HomeMealEntry) => void;
  onNavigate: (target: HomeNavigationTarget) => void;
  /** Completed session detail (`/(tabs)/train/history/{id}`). */
  onOpenCompletedSession: (sessionId: string) => void;
  /** This week's Nutrition report (same range as "Calorías por día"). */
  onOpenCalories: () => void;
  onOpenDay: (date: string) => void;
  onOpenProgress: (target: HomeProgressTarget) => void;
  /** Active session (`/(tabs)/train/session/{id}`), never the Training hub first. */
  onOpenSession: (sessionId: string) => void;
  onRefresh: () => void;
  onRegister: (target: HomeRegisterTarget) => void;
  /** Opens the start sheet ("¿Qué entrenás hoy?"); the session starts through the shared start flow. */
  onStartWorkout: () => void;
  /** The optional look at «Te toca» before starting it. */
  onPrepareRoutine: (routine: { id: string; name: string }) => void;
  /** Starts this routine, already confirmed by the person. */
  onStartRoutine: (routineId: string) => void;
  /** The rotation of Entrenar on this device; without one, nothing is proposed. */
  rotation?: Rotation;
  progressBody: HomeResource<ProgressBody>;
  progressRecords: HomeResource<ProgressTrainingRecords>;
  today: HomeResource<HistoryDay>;
  training: HomeResource<HomeTrainingWeek>;
};

function heroGradient(scheme: { heroFrom: string; heroTo: string }) {
  return `linear-gradient(150deg, ${scheme.heroFrom} 0%, ${scheme.heroTo} 100%)`;
}

/** Google account photo from the session, with the name initial on a neutral circle as fallback. */
function Avatar({ initial, url }: { initial: string | null; url: string | null }) {
  const { colors } = useOwnlevelTheme();
  const [failed, setFailed] = useState(false);
  const photo = url && !failed;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.avatar, { backgroundColor: colors.brandSubtle }]} testID="home-avatar">
      {photo ? (
        <Image accessibilityIgnoresInvertColors onError={() => setFailed(true)} source={{ uri: url }} style={styles.avatarPhoto} testID="home-avatar-photo" />
      ) : initial ? (
        <AppText style={styles.avatarInitial}>{initial}</AppText>
      ) : (
        <AppIcon color={colors.textMuted} name="profile" size={17} />
      )}
    </View>
  );
}

/** Large-title header (iOS): the date, "Hoy", and the profile photo (Perfil y Ajustes). */
function HomeHeader({ avatarUrl, concealed, date, onReveal, onSettings, profile }: {
  avatarUrl: string | null; concealed: boolean; date: string; onReveal?: () => void; onSettings: () => void; profile: MobileHomeResponse['profile'] | undefined;
}) {
  const { colors } = useOwnlevelTheme();
  const displayName = profile?.status === 'ok' ? profile.data.displayName : null;
  return (
    <View style={styles.header}>
      <View style={styles.flex}>
        <AppText muted numberOfLines={1} variant="subheadline">{headerDate(date)}</AppText>
        <AppText accessibilityRole="header" style={styles.title}>Hoy</AppText>
      </View>
      {onReveal ? (
        <PressFeedback variant="control" radius={radius.full} accessibilityHint={concealed ? 'Se vuelven a ocultar al salir de Inicio' : undefined}
          accessibilityLabel={concealed ? 'Mostrar datos ocultos' : 'Ocultar datos'} accessibilityRole="button" onPress={onReveal} style={styles.reveal} testID="home-reveal">
          <AppIcon color={concealed ? colors.textMuted : colors.primary} name={concealed ? 'eyeOff' : 'eye'} size={20} />
        </PressFeedback>
      ) : null}
      <PressFeedback variant="control" radius={radius.full} accessibilityLabel="Abrir perfil y ajustes" accessibilityRole="button" hitSlop={8} onPress={onSettings}
        style={styles.avatarButton}>
        <Avatar initial={profileInitial(displayName)} url={avatarUrl} />
      </PressFeedback>
    </View>
  );
}

/** Small capsule action (Reintentar; the Training hub's Volver / Elegir rutina), never full width. */
export function Capsule({ accessibilityHint, accessibilityLabel, label, onPress, tone = 'hero' }: {
  accessibilityHint?: string; accessibilityLabel?: string; label: string; onPress: () => void; tone?: 'hero' | 'heroSoft' | 'neutral';
}) {
  const { colors } = useOwnlevelTheme();
  const palette = {
    hero: { background: colors.onBrand, text: colors.brandSurface },
    heroSoft: { background: 'rgba(18,18,20,0.12)', text: colors.onBrand },
    neutral: { background: colors.surfaceRaised, text: colors.text },
  }[tone];
  return (
    <PressFeedback variant="control" radius={radius.full} accessibilityHint={accessibilityHint} accessibilityLabel={accessibilityLabel ?? label} accessibilityRole="button" hitSlop={4} onPress={onPress}
      style={[styles.capsule, { backgroundColor: palette.background }]}>
      <AppText style={[styles.capsuleLabel, { color: palette.text }]}>{label}</AppText>
    </PressFeedback>
  );
}

/** Champagne hero (brand gradient, core RN style with a solid fallback). Used by the Training hub, not by Home V3. */
export function Hero({ actions, label, subtitle, testID, title }: {
  actions: React.ReactNode; label: string; subtitle: string; testID: string; title: string;
}) {
  const { colors, isDark } = useOwnlevelTheme();
  const scheme = brandTokens.palette[isDark ? 'dark' : 'light'];
  return (
    <View accessibilityLabel="Entrenamiento" style={[styles.hero,
      { backgroundColor: colors.brandSurface, experimental_backgroundImage: heroGradient(scheme) }]} testID={testID}>
      <View style={styles.flex}>
        <AppText style={[styles.heroLabel, { color: colors.onBrand }]}>{label}</AppText>
        <AppText accessibilityRole="header" numberOfLines={2} style={[styles.heroTitle, { color: colors.onBrand }]}>{title}</AppText>
        <AppText numeric style={[styles.heroSubtitle, { color: colors.onBrand }]}>{subtitle}</AppText>
      </View>
      <View style={styles.heroActions}>{actions}</View>
    </View>
  );
}

function TodayHeading({ children }: { children: string }) {
  return <AppText accessibilityRole="header" variant="headline">{children}</AppText>;
}

/** Every finished routine of the day (oldest first), each row opening its real detail. */
function TrainedToday({ onOpenCompletedSession, onStartWorkout, sessions }: {
  onOpenCompletedSession: (id: string) => void; onStartWorkout: () => void; sessions: MobileHomeTodaySession[];
}) {
  return (
    <View style={styles.today} testID="home-trained-today">
      <TodayHeading>Entrenaste hoy</TodayHeading>
      <View>
        {sessions.map((session, index) => {
          const duration = durationLabel(session.durationMilliseconds);
          const detail = [duration, `${formatInteger(session.completedSets)} ${session.completedSets === 1 ? 'serie' : 'series'}`].filter(Boolean).join(' · ');
          return (
            <View key={session.id}>
              {index > 0 ? <HomeRowSeparator /> : null}
              <HomeRow accessibilityHint="Abre el detalle de la sesión" accessibilityLabel={`${session.name}. ${detail}`} chevron
                onPress={() => onOpenCompletedSession(session.id)} subtitle={detail} testID={`home-trained-${session.id}`} title={session.name} />
            </View>
          );
        })}
      </View>
      <HomeButton accessibilityHint="Elegí qué entrenar" label="+ Nueva sesión" onPress={onStartWorkout} testID="home-new-session" tone="soft" />
    </View>
  );
}

/**
 * Today's training, by priority: active session → trained today → "Arrancar rutina"
 * (opens the start sheet; with no routines the sheet offers creating one or training free).
 */
function TodayTraining({ failed, home, now, nowRow, onOpenCompletedSession, onOpenDay, onOpenSession, onPrepareRoutine, onRefresh, onStartRoutine, onStartWorkout, rotation, today, training }: {
  /** The summary could not be read and there is no earlier reading of it. */
  failed: boolean; home: MobileHomeResponse | undefined; now: () => number; nowRow: boolean; today: string;
  onOpenCompletedSession: (id: string) => void; onOpenDay: (date: string) => void;
  onOpenSession: (id: string) => void; onPrepareRoutine: HomeDashboardProps['onPrepareRoutine']; onRefresh: () => void; onStartRoutine: (id: string) => void; onStartWorkout: () => void;
  rotation: Rotation; training: HomeResource<HomeTrainingWeek>;
}) {
  if (!home && !failed) return <Skeleton label="Cargando tu entrenamiento de hoy" style={styles.today}>
    {nowRow ? <SkeletonBlock height={22} width={72} /> : null}<SkeletonBlock height={nowRow ? 52 : 50} style={styles.skeleton} />
  </Skeleton>;

  // Without a reading of the active session there is no «Arrancar rutina»: it could start a second one.
  if (!home || home.training.activeSession.status === 'unavailable') {
    return (
      <View accessibilityLabel="Entrenamiento" style={styles.today} testID="home-training-unavailable">
        <View>
          <TodayHeading>Estado no disponible</TodayHeading>
          <AppText muted variant="subheadline">No pudimos verificar si tenés una sesión en curso.</AppText>
        </View>
        <Button label="Reintentar" onPress={onRefresh} variant="secondary" />
      </View>
    );
  }

  const { activeSession, week } = home.training;
  if (activeSession.status !== 'ok') return null;
  const active = activeSession.data;
  // A reading kept from yesterday says nothing about today: its sessions are not «Entrenaste hoy».
  const doneToday = home.date === today && week.status === 'ok' ? [...week.data.todaySessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt)) : [];
  if (nowRow) {
    // Only from the history «Esta semana» already reads, confirmed, with today's sessions known: hidden or failed, nothing is proposed.
    const routines = home.training.workoutStartRoutines;
    const next = home.date === today && week.status === 'ok' && routines.status === 'ok' && training.status === 'ready' && training.data
      ? nextInRotation(rotation, routines.data, training.data.recent) : null;
    return <HomeNowRow now={now()} onOpenCompletedSession={onOpenCompletedSession} onOpenDay={() => onOpenDay(today)} onOpenSession={onOpenSession}
      onPrepareRoutine={onPrepareRoutine} onStartRoutine={onStartRoutine} onStartWorkout={onStartWorkout} state={homeNow({ active, next, plan: homeDayPlan(home, today), sessions: doneToday })} />;
  }
  if (active) {
    const detail = `${elapsedMinutes(active.startedAt, now())} min · ${active.exercisesCompleted} de ${active.totalExercises} ejercicios`;
    return (
      <View style={styles.today} testID="home-active-session">
        <TodayHeading>Sesión en curso</TodayHeading>
        <HomeRow accessibilityHint="Vuelve a la sesión" accessibilityLabel={`${active.name}. ${detail}`} chevron onPress={() => onOpenSession(active.id)}
          subtitle={detail} testID="home-active-row" title={active.name} />
        <HomeButton label="Volver a la sesión" onPress={() => onOpenSession(active.id)} testID="home-active-resume" tone="solid" />
      </View>
    );
  }

  if (doneToday.length) {
    return <TrainedToday onOpenCompletedSession={onOpenCompletedSession} onStartWorkout={onStartWorkout} sessions={doneToday} />;
  }
  return <HomeButton accessibilityHint="Elegí qué entrenar hoy" label="Arrancar rutina" onPress={onStartWorkout} testID="home-start-routine" tone="solid" />;
}

function OfflineNotice({ confirmedAt, now, onRetry }: { confirmedAt: number; now: () => number; onRetry: () => void }) {
  const { colors } = useOwnlevelTheme();
  return (
    <View accessibilityRole="alert" style={styles.notice} testID="home-offline">
      <AppIcon color={colors.textMuted} name="warning" size={20} />
      <View style={styles.flex}>
        <AppText variant="headline">Uy, no pudimos actualizar</AppText>
        <AppText muted variant="footnote">
          Te mostramos lo último que cargó, de {readAge(confirmedAt, now())}. Tus datos están guardados.
        </AppText>
      </View>
      <Capsule label="Reintentar" onPress={onRetry} tone="neutral" />
    </View>
  );
}

export function HomeDashboard(props: HomeDashboardProps) {
  const { avatarUrl, calories, day, home, onNavigate, onRefresh, preferences = DEFAULT_HOME_PREFERENCES, today, training } = props;
  const now = props.now ?? Date.now;
  const { fontScale } = useWindowDimensions();
  // The system's text size rules: with large text Compacta gives way to Cómoda.
  const layout = homeLayouts[preferences.density === 'compact' && fontScale <= COMPACT_MAX_FONT_SCALE ? 'compact' : 'comfortable'];
  const concealed = preferences.privateMode && !props.revealed;
  const data = home.data;
  const stale = home.status === 'unavailable' && !!data;
  const failed = home.status === 'unavailable' && !data;
  const date = data?.date ?? day.today;
  const weekStart = data?.training.week.status === 'ok' ? data.training.week.data.summary.weekStart : day.weekStart;
  const visible = (module: HomeModule) => !preferences.hidden.includes(module);
  const shown = preferences.order.filter(module => visible(module) && (module !== 'supplements' || drawsSupplements(props.supplements)));
  // Hiding Entrenamiento never hides a session in progress, nor that it could not be checked: it takes the top of Inicio.
  const activeSession = data?.training.activeSession;
  const resume = !visible('training') && (failed || activeSession?.status === 'unavailable' || (activeSession?.status === 'ok' && activeSession.data !== null));
  const trainingBlock = (
    <TodayTraining failed={failed} home={data} now={now} nowRow={preferences.nowRow} onOpenCompletedSession={props.onOpenCompletedSession} onOpenDay={props.onOpenDay} today={day.today}
      onOpenSession={props.onOpenSession} onPrepareRoutine={props.onPrepareRoutine} onRefresh={onRefresh} onStartRoutine={props.onStartRoutine} onStartWorkout={props.onStartWorkout}
      rotation={props.rotation ?? DEFAULT_ROTATION} training={props.training} />
  );
  const blocks: Record<HomeModule, (first: boolean) => ReactNode> = {
    training: first => <HomeGutter style={first ? undefined : styles.plainBlock}>{trainingBlock}</HomeGutter>,
    nutrition: first => (
      <View style={first ? undefined : styles.plainBlock}>
        <HomeNutrition balance={preferences.balance} home={home} now={now()} onConfigure={props.onConfigureNutrition} onMealEntry={props.onMealEntry} onRetry={onRefresh} today={today} />
      </View>
    ),
    supplements: () => <HomeSupplements surface={props.supplements} />,
    week: () => (
      <HomeWeek calories={calories} now={now()} habits={props.habits} onOpenHabit={props.onOpenHabit} onMetrics={() => props.onRegister({ kind: 'more' })} onOpenCalories={props.onOpenCalories} onOpenDay={props.onOpenDay} onProgress={() => onNavigate('progress')} onRetry={onRefresh} today={date}
        training={training} week={failed ? { status: 'unavailable' } : data?.training.week} weekStart={weekStart} />
    ),
    metrics: () => <HomeRegister choice={preferences.metrics} date={day.today} now={now()} onRetry={onRefresh} onRegister={props.onRegister} today={today} metricDefinitions={props.metricDefinitions} metricBusyId={props.metricBusyId} metricsLocked={props.metricsLocked} />,
    progress: () => (
      <HomeProgress body={props.progressBody} now={now()} date={day.today} onAll={() => onNavigate('progress')}
        onOpen={props.onOpenProgress} onRetry={onRefresh} records={props.progressRecords} />
    ),
  };
  const view = { layout, privacy: { body: concealed, calories: concealed && preferences.privateCalories } };
  return (
    <HomeViewProvider value={view}><View style={{ gap: layout.headerToToday }} testID="real-home-dashboard">
      <HomeGutter style={styles.top}>
        <HomeHeader avatarUrl={avatarUrl} concealed={concealed} date={date} onReveal={preferences.privateMode ? props.onReveal : undefined} onSettings={() => onNavigate('settings')} profile={data?.profile} />
        {stale && home.confirmedAt !== null ? <OfflineNotice confirmedAt={home.confirmedAt} now={now} onRetry={onRefresh} /> : null}
      </HomeGutter>
      {/* Kept readings stay at full contrast: the notice and each block's age say they are not current. */}
      {/* sectionGap is the visible gap: blocks that open with a 44 pt section header take its slack off; a block that draws nothing adds none. */}
      <View style={{ gap: layout.sectionGap - HEADER_SLACK }} testID="home-modules">
        {resume ? <HomeGutter testID="home-resume">{trainingBlock}</HomeGutter> : null}
        {shown.map((module, index) => <Fragment key={module}>{blocks[module](index === 0 && !resume)}</Fragment>)}
        {shown.length || resume ? null : (
          <HomeGutter style={styles.today} testID="home-empty">
            <AppText variant="headline">Tu Inicio está vacío</AppText>
            <AppText muted variant="subheadline">No hay módulos para mostrar. Podés elegir cuáles querés ver.</AppText>
            <LinkRow label="Elegir módulos" onPress={() => onNavigate('home-settings')} />
          </HomeGutter>
        )}
      </View>
    </View></HomeViewProvider>
  );
}

const AVATAR = 44;

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', borderRadius: radius.full, height: AVATAR, justifyContent: 'center', overflow: 'hidden', width: AVATAR },
  avatarButton: { marginBottom: 2 },
  avatarInitial: { ...brandTokens.typeScale.headline },
  avatarPhoto: { height: AVATAR, width: AVATAR },
  capsule: { alignItems: 'center', borderRadius: radius.full, justifyContent: 'center', minHeight: 34, paddingHorizontal: 14 },
  capsuleLabel: { ...brandTokens.typeScale.subheadline, fontWeight: '600' },
  flex: { flex: 1, minWidth: 0 },
  header: { alignItems: 'flex-end', flexDirection: 'row', gap: spacing.md, justifyContent: 'space-between' },
  hero: { alignItems: 'center', borderRadius: radius.card, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, overflow: 'hidden', paddingHorizontal: spacing.lg, paddingVertical: 14 },
  heroActions: { flexDirection: 'row', gap: spacing.sm },
  heroLabel: { ...brandTokens.typeScale.footnote, fontWeight: '600', opacity: 0.7 },
  heroSubtitle: { ...brandTokens.typeScale.footnote, opacity: 0.75 },
  heroTitle: { ...brandTokens.typeScale.title2, marginTop: 1 },
  notice: { alignItems: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  /** Entrenamiento and Nutrición keep the whole gap above them. */
  plainBlock: { marginTop: HEADER_SLACK },
  reveal: { alignItems: 'center', height: brandTokens.layout.minTouch, justifyContent: 'center', marginBottom: 2, width: brandTokens.layout.minTouch },
  skeleton: { borderRadius: radius.button },
  top: { gap: spacing.md },
  title: { ...brandTokens.typeScale.largeTitle },
  today: { gap: spacing.sm },
});
