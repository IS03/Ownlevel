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
function HeadlessStart({ onDone, onSession, request }: { onDone: () => void; onSession: (id: string) => void; request: SessionStartRequest }) {
  const flow = useWorkoutStart({ initialFree: request.free, initialRoutineId: request.routineId, onClose: onDone, onStarted: onSession });
  const submitted = useRef(false);
  const alerted = useRef<string | null>(null);
  const activeState = flow.active.state;
  const activeRead = activeState.status === 'ready' && !activeState.refreshing ? activeState.current.data.activeSession : null;
  const activeUnknown = activeState.status === 'unavailable' || (activeRead !== null && activeRead.status !== 'ok');
  const ready = flow.selected?.kind === 'routine' ? flow.routineConfirmed : flow.selected?.kind === 'free';
  const routineGone = !!request.routineId && flow.routineConfirmed && flow.selected === null;

  useEffect(() => {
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
        { onPress: () => { alerted.current = null; void flow.active.refresh(); }, text: 'Reintentar' },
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
  const [request, setRequest] = useState<(SessionStartRequest & { id: number }) | null>(null);
  const counter = useRef(0);
  const starting = useRef(false);
  // Its screen left before the start had an answer: nobody else would take "Iniciando…" away.
  useEffect(() => () => { if (starting.current) sessionStartCover.cancel(); }, []);
  const leave = () => { starting.current = false; setRequest(null); };
  const element = request ? (
    <HeadlessStart key={request.id} onDone={() => { leave(); sessionStartCover.cancel(); }}
      onSession={id => { leave(); sessionStartCover.open(client, id, () => onSession(id)); }} request={request} />
  ) : null;
  return { element, start: next => { if (sessionStartCover.begin()) { starting.current = true; setRequest({ ...next, id: ++counter.current }); } } };
}
