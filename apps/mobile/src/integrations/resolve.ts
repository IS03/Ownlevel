import { fetchMobileTraining, fetchRoutineDetail } from '@/api';
import type { MobileApiClient } from '@/api/client';
import { homeDay } from '@/home/home-day';

import { INTEGRATION_CATALOG } from './catalog';
import type { DestinationRequest, PendingIntegration } from './store';

export type IntegrationOutcome = {
  href: (typeof INTEGRATION_CATALOG)[keyof typeof INTEGRATION_CATALOG]['destination'] | `/(tabs)/train/session/${string}` | `/(tabs)/train/routines/${string}`;
  /** What the destination screen is asked to open once it is ready. */
  request?: DestinationRequest;
  notice?: string;
};

type ActiveSession = { status: 'active'; id: string } | { status: 'none' } | { status: 'unknown' };

async function readActiveSession(client: MobileApiClient): Promise<ActiveSession> {
  try {
    const result = await fetchMobileTraining(client, homeDay().today.slice(0, 7));
    if (result.status !== 'ok' || result.data.activeSession.status !== 'ok') return { status: 'unknown' };
    const session = result.data.activeSession.data;
    return session ? { status: 'active', id: session.id } : { status: 'none' };
  } catch { return { status: 'unknown' }; }
}

async function isOwnActiveRoutine(client: MobileApiClient, id: string): Promise<boolean> {
  try {
    const result = await fetchRoutineDetail(client, id);
    return result.status === 'ok' && result.data.kind === 'detail' && result.data.detail.routine.isActive;
  } catch { return false; }
}

/**
 * Where a request lands, decided with reads of the current account. Only GETs: nothing here starts, saves or changes anything.
 * A failed read never turns into "there is none".
 */
export async function resolveIntegration(client: MobileApiClient, pending: PendingIntegration): Promise<IntegrationOutcome> {
  const { action, params, date } = pending;
  const href = INTEGRATION_CATALOG[action].destination;
  if (action === 'train.resume') {
    const session = await readActiveSession(client);
    if (session.status === 'active') return { href: `/(tabs)/train/session/${session.id}` };
    return session.status === 'none' ? { href, notice: 'No tenés ningún entrenamiento en curso.' } : { href };
  }
  if (action === 'train.start') {
    const [session, routine] = await Promise.all([
      readActiveSession(client),
      params.routine ? isOwnActiveRoutine(client, params.routine) : Promise.resolve(false),
    ]);
    if (session.status === 'active') return { href, notice: 'Ya tenés un entrenamiento en curso. Podés continuarlo desde acá.' };
    // Without knowing whether one is running, Entrenar says what it can read; no sheet is pushed on top.
    if (session.status === 'unknown') return { href };
    if (params.routine && routine) return { href: `/(tabs)/train/routines/${params.routine}` };
    return { href, request: { action, date: null, params: {} } };
  }
  if (date === null) return { href };
  return { href, request: { action, date, params } as DestinationRequest };
}
