import { Fragment, createContext, useContext, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type PropsWithChildren, type ReactNode } from 'react';

import { SaveCapsule, type SaveTicket } from './save-capsule';
import { NoticeStack, type NoticePlacement } from './transient-notice';

type Entry = { node: ReactNode; bottomOffset: number; tickets: readonly SaveTicket[] };

/** The notices every screen raised, in the order their owners first showed one. Presentation only: owners keep state and timers. */
class NoticeHub {
  private entries = new Map<string, Entry>();
  private listeners = new Set<() => void>();
  private snapshot: [string, Entry][] = [];
  set(id: string, entry: Entry | null) {
    if (entry) this.entries.set(id, entry); else if (!this.entries.delete(id)) return;
    this.snapshot = [...this.entries];
    this.listeners.forEach(listener => listener());
  }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => this.snapshot;
}

/**
 * #635: one saving confirmation on screen across Inicio and Nutrición. The newest claim retires the previous owner's
 * confirmation for good (its owner drops it and its Undo): closing or outliving the newest never reveals an older one.
 */
export class ConfirmationSlot {
  private holder: { owner: string; key: string; retire: () => void } | null = null;
  claim(owner: string, key: string, retire: () => void) {
    const previous = this.holder;
    this.holder = { owner, key, retire };
    if (previous && previous.owner !== owner) previous.retire();
  }
  release(owner: string) { if (this.holder?.owner === owner) this.holder = null; }
}

const Hub = createContext<NoticeHub | null>(null);
const Slot = createContext<ConfirmationSlot | null>(null);

/**
 * One dock above the native tabs for the notices a screen raises (Inicio, Nutrición): a confirmation outlives the tab it was
 * raised in. Each tab is its own native view and hides everything inside it when another tab is shown, so a notice rendered in
 * its screen vanished on «Entrenar» and came back on return. Here it stays visible until its owner's window ends or it is
 * dismissed; its Undo still acts through the owner's controllers, which stay mounted with their tab.
 */
export function NoticeHost({ children, bottomOffset = 0 }: PropsWithChildren<{ /** What floats between the tab bar and the notices (the running rest). */ bottomOffset?: number }>) {
  const [hub] = useState(() => new NoticeHub());
  const [slot] = useState(() => new ConfirmationSlot());
  return <Hub.Provider value={hub}><Slot.Provider value={slot}>{children}<HostStack hub={hub} base={bottomOffset} /></Slot.Provider></Hub.Provider>;
}

function HostStack({ hub, base }: { hub: NoticeHub; base: number }) {
  const entries = useSyncExternalStore(hub.subscribe, hub.getSnapshot, hub.getSnapshot);
  // Always mounted, so a notice can play its exit when its owner drops it.
  const bottomOffset = base + Math.max(0, ...entries.map(([, entry]) => entry.bottomOffset));
  const tickets = useMemo(() => entries.flatMap(([id, entry]) => entry.tickets.map(ticket => ({ ...ticket, id: `${id}${ticket.id}` }))), [entries]);
  return <NoticeStack placement="tab" bottomOffset={bottomOffset} testID="notice-host">
    {entries.map(([id, entry]) => <Fragment key={id}>{entry.node}</Fragment>)}
    <SaveCapsule tickets={tickets} />
  </NoticeStack>;
}

const NONE: readonly SaveTicket[] = [];
/**
 * A screen's notices: through the tabs' host when there is one, in place (the same stack) otherwise. `tickets`: what the screen is
 * saving, for the single capsule all screens share (#1038).
 */
export function NoticeOutlet({ children, tickets = NONE, placement = 'tab', bottomOffset = 0, testID }: PropsWithChildren<{ tickets?: readonly SaveTicket[]; placement?: NoticePlacement; bottomOffset?: number; testID?: string }>) {
  const hub = useContext(Hub);
  const id = useId();
  // The owner's latest notices on every render (their handlers close over its latest state), and gone with the owner.
  useLayoutEffect(() => { hub?.set(id, { node: children, bottomOffset, tickets }); });
  useLayoutEffect(() => () => { hub?.set(id, null); }, [hub, id]);
  return hub ? null : <NoticeStack placement={placement} bottomOffset={bottomOffset} testID={testID}>{children}<SaveCapsule tickets={tickets} placement={placement} /></NoticeStack>;
}

/** The shared place for one owner's confirmation: claimed when its key appears, `retire` runs when another owner's newer one takes it. */
export function useConfirmationSlot(key: string | null, retire: () => void) {
  const slot = useContext(Slot);
  const owner = useId();
  const latest = useRef(retire);
  useLayoutEffect(() => { latest.current = retire; });
  useLayoutEffect(() => {
    if (!slot) return;
    if (key) slot.claim(owner, key, () => latest.current()); else slot.release(owner);
  }, [slot, owner, key]);
  useLayoutEffect(() => () => { slot?.release(owner); }, [slot, owner]);
}
