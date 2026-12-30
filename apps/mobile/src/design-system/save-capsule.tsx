import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native';

import { triggerHaptic, triggerSavedHaptic } from '@/platform/haptics';

import { layout } from './brand';
import { AppIcon } from './icons';
import { PressFeedback } from './press-feedback';
import { AppText } from './primitives';
import { useOwnlevelTheme } from './theme';
import { spacing } from './tokens';
import { TransientNotice, type NoticeAction, type NoticePlacement } from './transient-notice';

/**
 * One record being saved, or just saved (#1038). Presentation only: its owner keeps the state, the timers and the write.
 * `pending` only while the write runs, `done` only once the server confirmed it, `attention` when it was refused or its
 * result is unknown.
 */
export type SaveTicket = {
  /** The record, the same from «Guardando…» to its check, so the capsule turns one into the other. */
  id: string;
  /** A new confirmation of the same owner is another subject: a touch begun on the old one never reaches it. */
  key?: string | number;
  state: 'pending' | 'done' | 'attention';
  title: string; detail?: string;
  action?: NoticeAction;
  onDismiss?: () => void; dismissLabel?: string; dismissTestID?: string; disabled?: boolean;
  /** What private mode may cover: a metric's own value («Peso: 78,4 kg») or a meal's calories. */
  figure?: { kind: 'metric'; name: string; message: string } | { kind: 'meal' };
  testID?: string;
};

/** Rewrites a ticket just before it is shown: Inicio covers its private figures here, whichever tab raised it. */
export const SaveTicketCover = createContext<(ticket: SaveTicket) => SaveTicket>(ticket => ticket);

const ORDER = { attention: 0, pending: 1, done: 2 } as const;
/** What cannot wait first: a failure, then what is still running, then what is done. */
export function leadingTicket(tickets: readonly SaveTicket[]): SaveTicket | undefined {
  return tickets.reduce<SaveTicket | undefined>((lead, ticket) => !lead || ORDER[ticket.state] <= ORDER[lead.state] ? ticket : lead, undefined);
}

/** The one capsule for everything being saved. Never two: the rest are behind «+N», each with its own state and recovery. */
export function SaveCapsule({ tickets, placement = 'tab', bottomOffset = 0 }: { tickets: readonly SaveTicket[]; placement?: NoticePlacement; bottomOffset?: number }) {
  const cover = useContext(SaveTicketCover);
  const [open, setOpen] = useState(false);
  const lead = leadingTicket(tickets), others = tickets.length - 1;
  // Folded again with a single record, so the next one never opens a list by itself.
  if (open && others < 1) setOpen(false);
  // One discreet tap when a record we saw running ends: success once the server confirmed it, error when it needs the person.
  const seen = useRef(new Map<string, SaveTicket['state']>());
  useEffect(() => {
    let feedback: 'done' | 'attention' | null = null;
    for (const { id, state } of tickets) if (seen.current.get(id) === 'pending' && state !== 'pending' && feedback !== 'attention') feedback = state;
    seen.current = new Map(tickets.map(({ id, state }) => [id, state]));
    if (feedback === 'done') triggerSavedHaptic(); else if (feedback) triggerHaptic('systemError');
  }, [tickets]);
  if (!lead) return null;
  const running = tickets.filter(ticket => ticket.state === 'pending').length;
  const shown = cover(lead), many = lead.state === 'pending' && running > 1;
  const subject = `${lead.id}:${lead.state === 'pending' ? '' : lead.key ?? ''}:${lead.state}`;
  return <TransientNotice testID={shown.testID ?? 'save-capsule'} subject={subject} announceKey={subject} announce placement={placement} bottomOffset={bottomOffset}
    state={shown.state} message={many ? `Guardando ${running} registros…` : shown.title} detail={many ? undefined : shown.detail}
    alert={shown.state === 'attention'} action={shown.action} disabled={shown.disabled}
    onDismiss={shown.onDismiss} dismissLabel={shown.dismissLabel} dismissTestID={shown.dismissTestID}
    more={others > 0 ? { count: others, counted: many, expanded: open, onPress: () => setOpen(!open) } : undefined}>
    {tickets.map(ticket => <TicketRow key={`${ticket.id}:${ticket.key ?? ''}`} ticket={cover(ticket)} />)}
  </TransientNotice>;
}

function TicketRow({ ticket }: { ticket: SaveTicket }) {
  const { colors } = useOwnlevelTheme(), large = useWindowDimensions().fontScale > 1.3;
  const { action, state } = ticket;
  return <View style={[styles.row, large && styles.rowLarge]} testID={`save-ticket-${ticket.id}`}>
    <View accessible accessibilityLabel={ticket.detail ? `${ticket.title}. ${ticket.detail}` : ticket.title} style={styles.lead}>
      {state === 'pending' ? <ActivityIndicator size="small" color={colors.textMuted} />
        : <AppIcon name={state === 'done' ? 'checkmark' : 'warning'} size={17} color={state === 'done' ? colors.primary : colors.text} />}
      <View style={styles.text}>
        <AppText variant="footnote" numberOfLines={large ? undefined : 1}>{ticket.title}</AppText>
        {ticket.detail ? <AppText muted numeric variant="caption" numberOfLines={large ? undefined : 1}>{ticket.detail}</AppText> : null}
      </View>
    </View>
    {action && state !== 'pending' ? <PressFeedback variant="text" accessibilityRole="button" accessibilityLabel={action.accessibilityLabel} accessibilityState={{ disabled: !!action.disabled }}
      disabled={action.disabled} onPress={action.onPress} style={[styles.action, action.disabled && styles.disabled]}>
      <AppText variant="footnote" style={{ color: colors.primary, fontWeight: '600' }}>{action.label}</AppText>
    </PressFeedback> : null}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, minHeight: layout.minTouch },
  rowLarge: { flexDirection: 'column', alignItems: 'stretch', paddingVertical: spacing.xs },
  lead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  text: { flexShrink: 1 },
  action: { minHeight: layout.minTouch, justifyContent: 'center', paddingLeft: spacing.sm },
  disabled: { opacity: 0.4 },
});
