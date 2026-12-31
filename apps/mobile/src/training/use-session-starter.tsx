import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import { useMobileApi } from '@/api';

import { sessionStartCover } from './session-start-cover';
import { useWorkoutStart } from './use-workout-start';

export type SessionStartRequest = { free?: boolean; routineId?: string };

const AMBIGUOUS = 'No pudimos iniciar el entrenamiento. Revisá la conexión e intentá nuevamente.';

/**
 * Starts the chosen session with no chooser UI: the same shared flow as before (active
 * session check, idempotency key, explicit retry with the same key, conflicts), with native
 * alerts for the cases that need a decision.
 */
function HeadlessStart({ attempt, onDone, onSession, request }: { attempt: number; onDone: () => void; onSession: (id: string) => void; request: SessionStartRequest }) {
  const isCurrent = () => sessionStartCover.isStarting(attempt);
  const flow = useWorkoutStart({ initialFree: request.free, initialRoutineId: request.routineId, isCurrent, onClose: onDone, onStarted: onSession });
  const submitted = useRef(false);
  const alerted = useRef<string | null>(null);
  const activeState = flow.active.state;
  const activeRead = activeState.status === 'ready' && !activeState.refreshing ? activeState.current.data.activeSession : null;
  const activeUnknown = activeState.status === 'unavailable' || (activeRead !== null && activeRead.status !== 'ok');
  const ready = flow.selected?.kind === 'routine' ? flow.routineConfirmed : flow.selected?.kind === 'free';
  const routineGone = !!request.routineId && flow.routineConfirmed && flow.selected === null;

  useEffect(() => {
    if (!isCurrent()) return;
    const once = (key: string, show: () => void) => { if (alerted.current !== key) { alerted.current = key; show(); } };
    if (flow.activeSession) {
      const active = flow.activeSession;
      once(`active:${active.id}`, () => Alert.alert('Ya tenés una sesión en curso', `${active.name}. Solo puede haber una a la vez.`, [
        { onPress: onDone, style: 'cancel', text: 'Cancelar' },
        { onPress: () => onSession(active.id), text: 'Continuar' },
      ]));
      return;
    }
    if (activeUnknown && !submitted.current) {
      once('verify', () => Alert.alert('No pudimos verificar tu sesión', 'No sabemos si tenés una sesión en curso. Revisá la conexión e intentá nuevamente.', [
        { onPress: onDone, style: 'cancel', text: 'Cancelar' },
        { onPress: () => { if (!isCurrent()) return; alerted.current = null; void flow.active.refresh(); }, text: 'Reintentar' },
      ]));
      return;
    }
    if (routineGone && !submitted.current) {
      once('gone', () => Alert.alert('La rutina ya no está disponible', undefined, [{ onPress: onDone, text: 'OK' }]));
      return;
    }
    if (flow.error) {
      const error = flow.error;
      // Only an ambiguous result can be retried, and always with the same idempotency key.
      once(`error:${error}`, () => Alert.alert('No pudimos iniciar el entrenamiento', error === AMBIGUOUS ? 'Revisá la conexión e intentá nuevamente.' : error,
        error === AMBIGUOUS
          ? [{ onPress: onDone, style: 'cancel', text: 'Cancelar' }, { onPress: () => { alerted.current = null; void flow.submit(); }, text: 'Reintentar' }]
          : [{ onPress: onDone, text: 'OK' }]));
      return;
    }
    if (!submitted.current && flow.verifiedNoActive && ready) {
      submitted.current = true;
      void flow.submit();
    }
  });
  return null;
}

/**
 * One start at a time in the whole app; `start` is safe to call from a confirmation or after a sheet closes. "Iniciando…" stays from here
 * until the session is complete on screen (#1049): `onSession` navigates once that cover is opaque.
 */
export function useSessionStarter({ onSession }: { onSession: (id: string) => void }): { element: ReactNode; start: (request: SessionStartRequest) => void } {
  const { client } = useMobileApi();
  const [request, setRequest] = useState<(SessionStartRequest & { attempt: number }) | null>(null);
  const starting = useRef<number | null>(null);
  // Its screen left before the start had an answer: nobody else would take "Iniciando…" away.
  useEffect(() => () => { if (starting.current !== null) sessionStartCover.cancel(starting.current); }, []);
  // An answer or an alert button may arrive when its attempt is long gone, with another start on its way: then it does nothing.
  const end = (attempt: number, finish: () => void) => {
    if (!sessionStartCover.isStarting(attempt)) return;
    starting.current = null;
    setRequest(null);
    finish();
  };
  const element = request ? (
    <HeadlessStart attempt={request.attempt} key={request.attempt} onDone={() => end(request.attempt, () => sessionStartCover.cancel(request.attempt))}
      onSession={id => end(request.attempt, () => sessionStartCover.open(request.attempt, client, id, () => onSession(id)))} request={request} />
  ) : null;
  return { element, start: next => {
    const attempt = sessionStartCover.begin();
    if (attempt === null) return;
    starting.current = attempt;
    setRequest({ ...next, attempt });
  } };
}
