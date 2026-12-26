import { useState, type ReactNode } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { AppText, brandTokens, Chip, spacing, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { useMobileAuth } from '@/auth';
import { remindersPaused, useNoticePreferences, type NoticePreferences, type ReminderSetting } from '@/notices/notice-preferences';
import { defaultMealReminder, MEAL_MOMENTS, mealMomentNames, mealReminderId } from '@/notices/meal-reminders';
import { useMealMomentBands } from '@/nutrition/moment-bands-provider';
import { defaultTrainingDays, defaultTrainingReturn, TRAINING_DAYS, TRAINING_RETURN } from '@/notices/training-reminders';
import { BODY_MEASURES, BODY_WEIGHT, defaultBodyMeasures, defaultBodyWeight } from '@/notices/body-reminders';
import { defaultWeekly, WEEKLY } from '@/notices/weekly-reminder';
import { defaultMuscles, MUSCLES } from '@/notices/muscle-reminders';
import { MUSCLE_GROUP_OPTIONS } from '@/training/exercise-library-model';
import { DEFAULT_MEAL_MOMENT_BANDS } from '@/api/nutrition-moment-bands';
import { reminderCategories, type ReminderCategory } from '@/notices/reminder-engine';
import { RestAlertOption, useRestAlertPermission } from '@/training/session-rest-alert-option';
import { CLOSE_DAY, defaultCloseDay } from '@/notices/close-day';
import { Stepper } from './meal-moments-screen';
import { SettingsSegmented } from './native-segmented';
import { EditorialExpansion, EditorialMove, EditorialRow, EditorialScreen, ScreenTitle, useEditorialLayout } from './editorial';
import { chosenMuscleGroupsText, enabledReminderLabel, enabledReminders, noticeGroups } from './notices-model';

type Group = 'live' | keyof typeof noticeGroups;
const permissionLabel = {
  enabled: 'Notificaciones permitidas',
  available: 'Notificaciones sin permiso',
  settings: 'Notificaciones sin permiso',
  unavailable: 'Notificaciones no disponibles en este dispositivo',
};

type Pause = 'day' | 'week' | 'manual';
const pauses: { value: Pause; label: string }[] = [{ value: 'day', label: '1 día' }, { value: 'week', label: '1 semana' }, { value: 'manual', label: 'Sin fecha' }];
const pauseOf = (preferences: NoticePreferences, now: number): Pause => preferences.pausedUntil === 'manual' ? 'manual'
  : typeof preferences.pausedUntil === 'number' && preferences.pausedUntil - now > 2 * 86_400_000 ? 'week' : 'day';
const until = (value: number) => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Cordoba', weekday: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  .format(new Date(value));

function Toggle({ title, detail, value, onChange, disabled = false }: { title: string; detail: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  const { colors } = useOwnlevelTheme();
  const { largeText } = useEditorialLayout();
  return <View style={[styles.toggle, largeText && styles.stackedToggle]}>
    <View style={largeText ? undefined : styles.toggleCopy}>
      <AppText variant="headline">{title}</AppText>
      <AppText muted numeric variant="footnote">{detail}</AppText>
    </View>
    <Switch accessibilityLabel={title} value={value} disabled={disabled} onValueChange={onChange} trackColor={{ true: colors.primary }} />
  </View>;
}

/**
 * One reminder: its switch and, when on, its time in half hours. Turning it on asks iOS for notifications once (the same
 * permission as the workout alerts); denied, it says where to allow them.
 */
function ReminderRow({ id, title, detail, setting, onChange, writable, testID, requestPermission, schedule, missingSelection, children }: {
  id: string; title: string; detail: string; setting: ReminderSetting; onChange: (setting: ReminderSetting) => void; writable: boolean; testID: string;
  requestPermission: () => void; schedule?: string; missingSelection?: string;
  /** What else it needs once on (the weekdays, the days without training). */ children?: ReactNode;
}) {
  const reduceMotion = useReduceMotion();
  const minutes = setting.hour * 60 + setting.minute;
  const at = (value: number) => value >= 0 && value <= 23 * 60 + 30 ? value : null;
  const { colors } = useOwnlevelTheme();
  return <View style={[styles.reminder, { borderBottomColor: colors.border }]} testID={testID}>
    <Toggle title={title} detail={detail} value={setting.enabled} disabled={!writable} onChange={enabled => {
      onChange({ ...setting, enabled });
      if (enabled) requestPermission();
    }} />
    {setting.enabled && (missingSelection || schedule)
      ? <AppText muted numeric variant="footnote">{missingSelection ?? schedule}</AppText> : null}
    {setting.enabled ? <Stepper label={`Hora de ${title}`} value={minutes} valueTestID={`${id}-time`} earlier={at(minutes - 30)} later={at(minutes + 30)}
      writable={writable} onChange={(next: number) => onChange({ ...setting, hour: Math.floor(next / 60), minute: next % 60 })} reduceMotion={reduceMotion} /> : null}
    {setting.enabled ? children : null}
  </View>;
}

type Gap = '7' | '10' | '14';
const GAPS: { value: Gap; label: string }[] = [{ value: '7', label: '7 días' }, { value: '10', label: '10 días' }, { value: '14', label: '14 días' }];
type Every = '14' | '28';
const EVERY: { value: Every; label: string }[] = [{ value: '14', label: 'Cada 2 semanas' }, { value: '28', label: 'Cada 4 semanas' }];
type ReturnDays = '3' | '4' | '5' | '7';
const RETURN_DAYS: { value: ReturnDays; label: string }[] = [{ value: '3', label: '3 días' }, { value: '4', label: '4 días' }, { value: '5', label: '5 días' }, { value: '7', label: '7 días' }];
const WEEKDAYS: { day: number; short: string; name: string }[] = [{ day: 1, short: 'L', name: 'lunes' }, { day: 2, short: 'M', name: 'martes' },
  { day: 3, short: 'X', name: 'miércoles' }, { day: 4, short: 'J', name: 'jueves' }, { day: 5, short: 'V', name: 'viernes' }, { day: 6, short: 'S', name: 'sábado' }, { day: 0, short: 'D', name: 'domingo' }];

const daysSchedule = (days: readonly number[]) => WEEKDAYS.filter(day => days.includes(day.day)).map(day => day.name).join(', ');
const missingDay = 'Elegí al menos un día.';

/** Weekday chips: several (`multiple`) or one. */
function Weekdays({ label, chosen, multiple, onChange }: { label: string; chosen: number[]; multiple: boolean; onChange: (days: number[]) => void }) {
  return <View accessibilityLabel={label} style={styles.chips}>
    {WEEKDAYS.map(({ day, short, name }) => <Chip key={day} kind={multiple ? 'toggle' : 'radio'} label={short} accessibilityLabel={name} selected={chosen.includes(day)}
      onPress={() => onChange(!multiple ? [day] : chosen.includes(day) ? chosen.filter(item => item !== day) : [...chosen, day].sort())} />)}
  </View>;
}

/**
 * #639 · Ajustes → Avisos y actividades en vivo. What this iPhone shows for this account: the Live Activities, the names on
 * the Lock Screen, the workout alerts and (as they are added) the reminders, with a pause.
 */
export function NoticesSettingsScreen({ categories = reminderCategories, now = Date.now }: { categories?: readonly ReminderCategory[]; now?: () => number }) {
  const { session } = useMobileAuth();
  const { preferences, store, ready, persistenceFailed } = useNoticePreferences(session?.user.id);
  const permission = useRestAlertPermission();
  const [expanded, setExpanded] = useState<Group | null>(null);
  const showReminders = categories.length > 0;
  const writable = !!store && ready;
  const paused = remindersPaused(preferences, now());
  const liveCount = Number(preferences.workoutActivity) + Number(preferences.mealActivity);
  const update = (patch: Partial<NoticePreferences>) => { void store?.update(patch); };
  // Each meal reminder starts half an hour before its moment ends, by the person's own bands (Horarios de comidas).
  const bands = useMealMomentBands()?.bands ?? DEFAULT_MEAL_MOMENT_BANDS;
  const set = (id: string) => (setting: ReminderSetting) => { void store?.setReminder(id, setting); };
  const pause = (value: Pause) => update({ pausedUntil: value === 'manual' ? 'manual' : now() + (value === 'week' ? 7 : 1) * 86_400_000 });
  const unavailable = session ? 'Cargando preferencias' : 'Preferencias no disponibles';
  const group = (id: Group, title: string, summary: string, content: ReactNode) => (
    <EditorialMove>
      <EditorialRow title={title} expanded={expanded === id} onPress={() => setExpanded(current => current === id ? null : id)}>
        {summary}
      </EditorialRow>
      {expanded === id ? <EditorialExpansion><View style={styles.group}>{content}</View></EditorialExpansion> : null}
    </EditorialMove>
  );
  const summary = (id: keyof typeof noticeGroups) => writable ? enabledReminderLabel(enabledReminders(preferences, noticeGroups[id])) : unavailable;
  const reminderProps = { requestPermission: permission.request, writable };
  const trainingDays = preferences.reminders[TRAINING_DAYS] ?? defaultTrainingDays;
  const trainingWeekdays = trainingDays.days ?? [];
  const trainingReturn = preferences.reminders[TRAINING_RETURN] ?? defaultTrainingReturn;
  const returnDays = trainingReturn.afterDays ?? 4;
  const weight = preferences.reminders[BODY_WEIGHT] ?? defaultBodyWeight;
  const weightDays = weight.days ?? [];
  const measures = preferences.reminders[BODY_MEASURES] ?? defaultBodyMeasures;
  const measureDays = measures.days ?? [];
  const measureFrequency = String(measures.afterDays ?? 28) as Every;
  const weekly = preferences.reminders[WEEKLY] ?? defaultWeekly;
  const weeklyDays = weekly.days ?? [];
  const muscles = preferences.reminders[MUSCLES] ?? defaultMuscles;
  const chosenGroups = muscles.groups ?? [];
  const muscleGap = String(muscles.afterDays ?? 7) as Gap;
  return (
    <EditorialScreen>
      <ScreenTitle>Avisos</ScreenTitle>
      <View style={styles.summary}>
        <AppText variant="headline" accessibilityLiveRegion="polite">{permission.status ? permissionLabel[permission.status] : 'Permiso de notificaciones desconocido'}</AppText>
        {showReminders ? <>
          <AppText numeric>{writable ? enabledReminderLabel(enabledReminders(preferences)) : unavailable}</AppText>
          <AppText muted variant="footnote">{permission.status === 'settings' || permission.status === 'available'
            ? 'Para recibir avisos, permití las notificaciones de OWNLEVEL.'
            : 'Cada aviso depende de tus registros y de la configuración del teléfono.'}</AppText>
        </> : null}
      </View>
      {showReminders && writable ? <View style={styles.summary}>
        <Toggle title="Pausar recordatorios" detail={paused ? preferences.pausedUntil === 'manual' ? 'Pausados hasta que los reactives.' : `Pausados hasta el ${until(preferences.pausedUntil as number)}.` : 'La pausa afecta solo a los recordatorios.'}
          value={paused} onChange={on => on ? pause('day') : update({ pausedUntil: null })} />
        {paused ? <SettingsSegmented accessibilityLabel="Duración de la pausa" options={pauses} value={pauseOf(preferences, now())} onChange={pause} /> : null}
      </View> : null}
      {persistenceFailed ? <AppText accessibilityLiveRegion="polite" muted>El cambio se aplicó, pero no pudimos recordarlo para la próxima vez.</AppText> : null}
      <View testID={showReminders ? 'notices-reminders' : undefined}>
        {group('live', 'En vivo y privacidad', writable
          ? `${liveCount} de 2 actividades habilitadas · Nombres ${preferences.lockDetail ? 'visibles' : 'ocultos'}`
          : unavailable, writable ? <>
          <Toggle title="Entrenamiento en curso" detail="La rutina, el descanso y la próxima serie en la Isla y el bloqueo."
            value={preferences.workoutActivity} onChange={workoutActivity => update({ workoutActivity })} />
          <Toggle title="Comida sin terminar" detail="Un plato o una comida que dejaste para después."
            value={preferences.mealActivity} onChange={mealActivity => update({ mealActivity })} />
          <Toggle title="Nombres en el bloqueo" detail="Rutina, ejercicios y comidas. Apagado, se ven como «Entrenamiento» y «Comida»."
            value={preferences.lockDetail} onChange={lockDetail => update({ lockDetail })} />
        </> : <AppText muted>{unavailable}</AppText>)}
        {showReminders ? group('meals', 'Comidas y día', summary('meals'), writable ? <>
          <ReminderRow id={CLOSE_DAY} title="Cerrar el día" detail="Un aviso a la hora que elijas, solo si falta registrar una comida o una métrica de hoy."
            setting={preferences.reminders[CLOSE_DAY] ?? defaultCloseDay} onChange={set(CLOSE_DAY)} {...reminderProps}
            testID="reminder-close-day" schedule="Todos los días" />
          {MEAL_MOMENTS.map(moment => <ReminderRow key={moment} id={mealReminderId(moment)} title={mealMomentNames[moment]}
            detail={`Si a esa hora no registraste ${moment === 'breakfast' ? 'el desayuno' : moment === 'lunch' ? 'el almuerzo' : moment === 'snack' ? 'la merienda' : 'la cena'}.`}
            setting={preferences.reminders[mealReminderId(moment)] ?? defaultMealReminder(moment, bands)} onChange={set(mealReminderId(moment))}
            {...reminderProps} testID={`reminder-${mealReminderId(moment)}`} schedule="Todos los días" />)}
        </> : <AppText muted>{unavailable}</AppText>) : null}
        {showReminders ? group('supplements', 'Suplementos', summary('supplements'), writable ?
          <Toggle title="Suplementos" detail="Avisos de las tomas con hora que activaste en cada suplemento."
            value={preferences.supplementRemindersEnabled} onChange={supplementRemindersEnabled => update({ supplementRemindersEnabled })} />
          : <AppText muted>{unavailable}</AppText>) : null}
        {group('training', 'Entrenamiento', showReminders ? summary('training') : 'Avisos de descanso', <>
          <View style={styles.summary}>
            <AppText variant="headline" accessibilityRole="header">Durante el entreno</AppText>
            <AppText muted variant="footnote">«Descanso terminado» y «Llegaste a 1:00», también con el teléfono bloqueado.</AppText>
            <RestAlertOption permission={permission} />
          </View>
          {showReminders && writable ? <>
            <ReminderRow id={TRAINING_DAYS} title="Días de entreno" detail="Los días que elijas, si todavía no entrenaste ese día."
              setting={trainingDays} onChange={set(TRAINING_DAYS)} {...reminderProps} testID="reminder-training-days"
              schedule={daysSchedule(trainingWeekdays)} missingSelection={trainingWeekdays.length ? undefined : missingDay}>
              <Weekdays label="Días de la semana" chosen={trainingWeekdays} multiple onChange={days => set(TRAINING_DAYS)({ ...trainingDays, days })} />
            </ReminderRow>
            <ReminderRow id={TRAINING_RETURN} title="Retomar el entreno" detail={`Si pasan ${returnDays} días sin entrenar.`}
              setting={trainingReturn} onChange={set(TRAINING_RETURN)} {...reminderProps} testID="reminder-training-return">
              <SettingsSegmented accessibilityLabel="Días sin entrenar" options={RETURN_DAYS} value={String(returnDays) as ReturnDays}
                onChange={value => set(TRAINING_RETURN)({ ...trainingReturn, afterDays: Number(value) })} />
              <AppText muted variant="footnote">Necesita una lectura actualizada de Entrenar.</AppText>
            </ReminderRow>
          </> : null}
        </>)}
        {showReminders ? group('body', 'Peso y medidas', summary('body'), writable ? <>
          <ReminderRow id={BODY_WEIGHT} title="Pesaje" detail="Los días que elijas, si ese día todavía no registraste tu peso."
            setting={weight} onChange={set(BODY_WEIGHT)} {...reminderProps} testID="reminder-body-weight"
            schedule={daysSchedule(weightDays)} missingSelection={weightDays.length ? undefined : missingDay}>
            <Weekdays label="Días de pesaje" chosen={weightDays} multiple onChange={days => set(BODY_WEIGHT)({ ...weight, days })} />
          </ReminderRow>
          <ReminderRow id={BODY_MEASURES} title="Medidas" detail={`${measureFrequency === '14' ? 'Cada 2 semanas' : 'Cada 4 semanas'} desde tus últimas medidas, el día que elijas.`}
            setting={measures} onChange={set(BODY_MEASURES)} {...reminderProps} testID="reminder-body-measures"
            schedule={daysSchedule(measureDays)} missingSelection={measureDays.length ? undefined : missingDay}>
            <Weekdays label="Día de medidas" chosen={measureDays} multiple={false} onChange={days => set(BODY_MEASURES)({ ...measures, days })} />
            <SettingsSegmented accessibilityLabel="Frecuencia de medidas" options={EVERY} value={measureFrequency}
              onChange={value => set(BODY_MEASURES)({ ...measures, afterDays: Number(value) })} />
            {measureDays.length > 0 && preferences.facts?.lastMeasurementOn === undefined
              ? <AppText muted variant="footnote">Empieza cuando abras Cuerpo en Progreso y la app vea tus últimas medidas.</AppText> : null}
          </ReminderRow>
        </> : <AppText muted>{unavailable}</AppText>) : null}
        {showReminders ? group('progress', 'Progreso y músculos', summary('progress'), writable ? <>
          <ReminderRow id={WEEKLY} title="Resumen semanal" detail="Un aviso para mirar tu semana en Progreso, el día que elijas."
            setting={weekly} onChange={set(WEEKLY)} {...reminderProps} testID="reminder-weekly"
            schedule={daysSchedule(weeklyDays)} missingSelection={weeklyDays.length ? undefined : missingDay}>
            <Weekdays label="Día del resumen" chosen={weeklyDays} multiple={false} onChange={days => set(WEEKLY)({ ...weekly, days })} />
          </ReminderRow>
          <ReminderRow id={MUSCLES} title="Grupos musculares" detail={`El día que alguno de los que elijas llega a ${muscleGap} días sin series.`}
            setting={muscles} onChange={set(MUSCLES)} {...reminderProps} testID="reminder-muscles"
            schedule={`${chosenGroups.length} ${chosenGroups.length === 1 ? 'grupo elegido' : 'grupos elegidos'}`}
            missingSelection={chosenGroups.length ? undefined : 'Elegí al menos un grupo.'}>
            <View accessibilityLabel="Grupos musculares elegidos" style={styles.chips}>
              {MUSCLE_GROUP_OPTIONS.map(option => <Chip key={option.value} kind="toggle" checkmark label={option.label} selected={chosenGroups.includes(option.value)}
                onPress={() => set(MUSCLES)({ ...muscles, groups: chosenGroups.includes(option.value)
                  ? chosenGroups.filter(group => group !== option.value) : [...chosenGroups, option.value] })} />)}
            </View>
            <AppText muted variant="footnote" testID="reminder-muscles-chosen">{chosenMuscleGroupsText(chosenGroups, MUSCLE_GROUP_OPTIONS)}</AppText>
            <SettingsSegmented accessibilityLabel="Días sin series" options={GAPS} value={muscleGap}
              onChange={value => set(MUSCLES)({ ...muscles, afterDays: Number(value) })} />
            {chosenGroups.length > 0 && !chosenGroups.some(name => preferences.facts?.muscles?.[name] !== undefined)
              ? <AppText muted variant="footnote">Empieza cuando abras Músculos en Progreso y la app vea tus ejercicios.</AppText> : null}
          </ReminderRow>
        </> : <AppText muted>{unavailable}</AppText>) : null}
      </View>
      {showReminders ? <AppText muted variant="footnote">Si registrás desde la Web o ChatGPT, abrí la app para que el teléfono pueda cancelar los avisos que ya no hacen falta.</AppText> : null}
    </EditorialScreen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.lg, minHeight: brandTokens.layout.minTouch },
  stackedToggle: { flexDirection: 'column', alignItems: 'flex-start', gap: spacing.sm },
  toggleCopy: { flex: 1 },
  summary: { gap: spacing.sm },
  group: { gap: spacing.lg },
  reminder: { gap: spacing.md, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
