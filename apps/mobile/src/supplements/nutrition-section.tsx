import { useIntegrationRequest } from '@/integrations/use-integration-request';
import { useEffect, useId, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppIcon, AppText, Button, GlassPressTarget, GlassSurface, PressFeedback, Skeleton, SkeletonText, brandTokens, radius, spacing, useOwnlevelTheme, useTurnedOn } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import { cardStatus, cardTakes, hasLink, isRegistered, nutritionBlock, type DayRow } from './day-model';
import { DayRegisterSheet, PendingWrite } from './day-section';
import { doseText, supplementIcon } from './model';
import { TakeButton, TakeCheck } from './take-button';
import { takeKey, useTakeQueue, type TakeWrite } from './take-queue';
import type { SupplementSurface } from './use-day';

/** Takes that can be marked without opening the day's sheet; the rest are one tap away in it. */
const SHOWN = 4;
type Opened = { supplementId?: string; consume?: { supplementId: string; slotKey: string; quantity: number; revision: string } };

/** Compact access to the selected day's existing read and register sheet. Missing or stale is never shown as 0/0. */
export function NutritionSupplementsPill({ surface, onPress }: { surface: SupplementSurface; onPress: () => void }) {
  const { colors } = useOwnlevelTheme();
  const { entry, controller } = surface;
  const day = entry?.load === 'ready' && !entry.outdated ? entry.day : null;
  const active = day?.supplements.some(supplement => !supplement.archivedAt) ?? false;
  const { registered, scheduled } = day?.summary ?? {};
  const count = active && typeof registered === 'number' && typeof scheduled === 'number' && scheduled > 0 ? `${registered}/${scheduled}` : null;
  // While another day's reading arrives the capsule keeps its width: the last count stays as an invisible spacer, never as that day's.
  const [spacer, setSpacer] = useState<string | null>(null);
  if (count && count !== spacer) setSpacer(count);
  const waiting = !day && (!entry || entry.load === 'loading');
  return <GlassPressTarget height={brandTokens.layout.chipHeight} radius={radius.full} glassStyle={styles.pill} onPress={controller ? onPress : undefined}
    disabled={!controller} accessibilityRole="button" accessibilityLabel={count ? `Suplementos, ${registered} de ${scheduled} tomas registradas` : 'Suplementos, abrir registro del día'}
    testID="nutrition-supplements-pill">
    <AppIcon color={colors.textMuted} name="pill" size={17} />
    {count ? <AppText muted numeric variant="footnote">{count}</AppText>
      : waiting && spacer ? <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.spacer}><AppText numeric variant="footnote">{spacer}</AppText></View> : null}
  </GlassPressTarget>;
}

/**
 * Nutrición's Suplementos card for the selected day (#893), on the surface of «Tu día» and over the same shared reading as Inicio. Its
 * header opens the day's sheet, each open take is marked in place with the existing write (one queue, same idempotency; Deshacer lives
 * in the sheet), and the gear opens the administration. With no supplement the card is only the way in.
 */
export function NutritionSupplements({ surface, onManage, openFromPill = false, onClosePill }: { surface: SupplementSurface; onManage: () => void; openFromPill?: boolean; onClosePill?: () => void }) {
  const [open, setOpen] = useState<false | Opened>(false);
  const origin = useId();
  const { controller, state, entry, date } = surface;
  const opened = open || (openFromPill ? {} : false);
  const close = () => { setOpen(false); onClosePill?.(); };
  const sheet = opened ? <DayRegisterSheet consume={opened.consume} controller={controller} date={date} entry={entry} onClose={close} state={state} supplementId={opened.supplementId} /> : null;
  // `supplement.log` from outside (F2.1): this day's sheet, scoped to the supplement only if the day's own reading has it.
  useIntegrationRequest(['supplement.log'], request => {
    if (!controller || request.date !== date) return 'wait';
    if (state.write === 'pending' || state.write === 'uncertain' || state.intent || open) return 'done';
    if (entry?.load === 'denied' || entry?.load === 'error') return 'done';
    if (state.write !== 'idle' || entry?.load !== 'ready' || !entry.day) return 'wait';
    if (nutritionBlock(entry).kind !== 'summary') return 'done';
    const id = request.params.supplement;
    setOpen(id && entry.day.supplements.some(s => s.id === id) ? { supplementId: id } : {});
    return 'done';
  });
  const queue = useTakeQueue({ controller, state, date, origin });
  // A take marked from the card confirms like in the sheet: the haptic comes with the server's answer.
  const { completed } = state;
  const seen = useRef(completed?.seq ?? 0);
  useEffect(() => {
    if (!completed || completed.seq <= seen.current) return;
    seen.current = completed.seq;
    if (completed.origin === origin) triggerHaptic('setComplete');
  }, [completed, origin]);

  const block = nutritionBlock(entry);
  // A dated notice stays until «Entendido», even when the re-read left the day empty.
  const silent = block.kind === 'hidden' && state.write === 'idle' && !state.notice?.date;
  if (controller && silent && (!entry || entry.load === 'loading')) return <><Card><CardPlace /></Card>{sheet}</>;
  if (!controller || silent) return (
    <><Card testID="nutrition-supplements-link">
      <Header hint="Abre tus suplementos" onPress={onManage} status="Agregá los que tomás" />
    </Card>{sheet}</>
  );
  const summary = block.kind === 'summary' ? block : null;
  // The same gate as the sheet: only a fresh reading of a day that already arrived can be written.
  const usable = !!summary && !summary.stale && date <= summary.day.today;
  const takes = summary && date <= summary.day.today ? cardTakes(summary.day, queue.done) : [];
  const mark = (row: DayRow) => {
    const { supplement, occurrence } = row;
    const quantity = occurrence.state === 'partial' ? occurrence.remaining : occurrence.dose;
    if (hasLink(row)) setOpen({ consume: { supplementId: supplement.id, slotKey: occurrence.slotKey, quantity, revision: occurrence.revision } });
    else queue.take(row);
  };
  const status = summary ? `${cardStatus(summary.day)}${summary.stale ? ' · sin actualizar' : ''}` : null;
  return (
    <Card testID="nutrition-supplements-section">
      <Header hint="Abre el registro de tomas" onManage={onManage} onPress={summary ? () => setOpen({}) : undefined} status={status} />
      {queue.tells(takes.slice(0, SHOWN)) ? null : <PendingWrite controller={controller} state={state} />}
      {takes.length > 0 ? (
        <Takes>
          {takes.slice(0, SHOWN).map(row => <TakeRow disabled={!usable || (state.write !== 'idle' && !queue.running)} key={`${date}:${takeKey(row)}`} onMark={() => mark(row)} onRecover={queue.recover} row={row} write={queue.of(row)} />)}
          {takes.length > SHOWN ? <Button label={`Ver ${takes.length - SHOWN} más`} numeric onPress={() => setOpen({})} testID="nutrition-supplements-more" variant="quiet" /> : null}
        </Takes>
      ) : null}
      {block.kind === 'unavailable' ? (
        <>
          <AppText muted variant="subheadline">No pudimos cargar tus suplementos de este día. Lo que registraste sigue guardado.</AppText>
          <Button label="Reintentar" onPress={() => void controller.loadDay(date)} testID="nutrition-supplements-retry" variant="quiet" />
        </>
      ) : null}
      {sheet}
    </Card>
  );
}

function Card({ children, testID }: { children: React.ReactNode; testID?: string }) {
  return <GlassSurface style={styles.card} testID={testID}>{children}</GlassSurface>;
}
function CardPlace() {
  return <Skeleton label="Cargando tus suplementos" style={styles.head} testID="supplements-loading">
    <View style={styles.icon} />
    <View style={styles.text}><SkeletonText variant="headline" width="44%" /><SkeletonText variant="footnote" width="60%" /></View>
  </Skeleton>;
}
function Takes({ children }: { children: React.ReactNode }) {
  const { colors } = useOwnlevelTheme();
  return <View style={[styles.takes, { borderTopColor: colors.border }]}>{children}</View>;
}

/** Icon, «Suplementos» and where the day stands. The gear is only there when the rest opens the day's register. */
function Header({ status, hint, onPress, onManage }: { status: string | null; hint: string; onPress?: () => void; onManage?: () => void }) {
  const { colors } = useOwnlevelTheme();
  const content = <>
    <View style={styles.icon}><AppIcon color={colors.textMuted} name="pill" size={20} /></View>
    <View style={styles.text}>
      <AppText accessibilityRole={onPress ? undefined : 'header'} variant="headline">Suplementos</AppText>
      {status ? <AppText muted numeric variant="footnote">{status}</AppText> : null}
    </View>
    {onPress ? <AppIcon color={colors.textMuted} name="chevronRight" size={17} /> : null}
  </>;
  return (
    <View style={styles.head}>
      {onPress ? <PressFeedback accessibilityHint={hint} accessibilityLabel={`Suplementos. ${status}`} accessibilityRole="button" onPress={onPress} style={[styles.head, styles.text]}
        testID={onManage ? 'nutrition-supplements-register' : 'nutrition-supplements-manage'} variant="row">{content}</PressFeedback>
        : <View style={[styles.head, styles.text]}>{content}</View>}
      {onManage ? <PressFeedback accessibilityLabel="Administrar suplementos" accessibilityRole="button" onPress={onManage} radius={radius.full} style={styles.touch} testID="nutrition-supplements-manage" variant="control">
        <AppIcon color={colors.textMuted} name="settings" size={17} />
      </PressFeedback> : null}
    </View>
  );
}

/**
 * One take: its name and dose, and the circle that marks it. Only the circle writes, so reading or scrolling never does. The circle
 * becomes the spinner and then the check; the take stays in its place, and what was not confirmed is said under it.
 */
function TakeRow({ row, disabled, write, onMark, onRecover }: { row: DayRow; disabled: boolean; write: TakeWrite | null; onMark: () => void; onRecover: () => void }) {
  const { colors } = useOwnlevelTheme();
  const { occurrence: o, supplement } = row;
  const done = isRegistered(row), turned = useTurnedOn(done);
  const partial = o.state === 'partial';
  const dose = partial ? `Faltan ${doseText(o.remaining, o.unit, o.customUnitLabel)}` : doseText(done ? o.consumed : o.dose, o.unit, o.customUnitLabel);
  const working = write?.status === 'sending' || write?.status === 'queued', uncertain = write?.status === 'uncertain';
  const off = disabled || working;
  const message = uncertain ? 'No sabemos si se guardó. Comprobar no lo duplica.' : write?.status === 'failed' ? write.message : null;
  return (
    <View>
      <View style={styles.head}>
        <View style={styles.icon}><AppIcon color={colors.textMuted} name={supplementIcon(supplement.iconKey)} size={17} /></View>
        <View accessible={done} accessibilityLabel={done ? `${supplement.name}, ${dose}, registrada` : undefined} style={styles.text}>
          <AppText variant="body">{supplement.name}</AppText>
          <AppText muted numeric variant="footnote">{dose}</AppText>
        </View>
        {done ? <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.touch}><TakeCheck turned={turned} /></View>
          : uncertain ? <TakeButton accessibilityLabel={`Comprobar ${supplement.name}`} label="Comprobar" onPress={onRecover} testID="supplement-recover" /> : (
            <PressFeedback accessibilityHint={hasLink(row) ? 'Elegís qué pasa con Nutrición' : undefined} accessibilityLabel={working ? `Registrando ${supplement.name}` : `${partial ? 'Completar' : 'Marcar'} ${supplement.name}, ${dose}`} accessibilityRole="button"
              accessibilityState={{ disabled: off, busy: working }} disabled={off} onPress={onMark} radius={radius.full} style={[styles.touch, disabled && !working && styles.off]} testID={`nutrition-supplement-mark-${supplement.id}-${o.slotKey}`} variant="control">
              {working ? <ActivityIndicator color={colors.primary} size="small" /> : <View style={[styles.circle, { borderColor: colors.primary }]} />}
            </PressFeedback>
          )}
      </View>
      {message ? <AppText accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.message} variant="footnote">{message}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  spacer: { opacity: 0 },
  pill: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs, justifyContent: 'center', minWidth: brandTokens.layout.chipHeight, paddingHorizontal: spacing.md },
  // The surface, padding and radius of «Tu día» (`day-panel.tsx`).
  card: { borderRadius: brandTokens.radius.card, gap: spacing.md, padding: brandTokens.layout.cardPadding },
  head: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, minHeight: brandTokens.layout.minTouch },
  text: { flex: 1, minWidth: 0 },
  icon: { alignItems: 'center', height: 36, justifyContent: 'center', width: 36 },
  takes: { borderTopWidth: StyleSheet.hairlineWidth, gap: spacing.xs, paddingTop: spacing.md },
  touch: { alignItems: 'center', height: brandTokens.layout.minTouch, justifyContent: 'center', width: brandTokens.layout.minTouch },
  off: { opacity: 0.4 },
  message: { paddingBottom: spacing.sm, paddingLeft: 36 + spacing.sm },
  circle: { borderRadius: radius.full, borderWidth: 1.5, height: 24, width: 24 },
});
