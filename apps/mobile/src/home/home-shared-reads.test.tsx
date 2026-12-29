import { act, render, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';

import { clearConfirmedReads, invalidateConfirmedReads } from '@/api/confirmed-read-cache';
import { useNutritionReportResource } from '@/nutrition/report-resource';
import { TrainingScreen } from '@/training/training-screen';

import { useHomeResources } from './home-data';

/**
 * Inicio 2.0, I4: every request Inicio, Entrenar and the background readings send through the client, by moment. They are requests
 * over a simulated client: how many and which, never time, bytes or battery. HOME_READS_TABLE=1 prints them.
 */
type Screen = 'home' | 'train' | 'food';
const mockEffects: Record<string, (() => (() => void) | void)[]> = {};
const mockClient = { read: jest.fn<(options: { path: string }) => Promise<unknown>>() };
jest.mock('expo-router', () => {
  const react = jest.requireActual<typeof import('react')>('react'), Where = react.createContext('');
  return { Where, useRouter: () => ({ push: () => {}, replace: () => {} }), useFocusEffect: (effect: () => (() => void) | void) => {
    const list = mockEffects[react.useContext(Where)]!;
    react.useEffect(() => { list.push(effect); return () => { const i = list.indexOf(effect); if (i >= 0) list.splice(i, 1); }; }, [effect, list]);
  } };
});
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }), useApiResource: jest.requireActual<typeof import('@/api/resource')>('@/api/resource').useApiResource }));
jest.mock('@/design-system', () => ({ ScrollScreen: () => null, spacing: { xl: 0 }, useOwnlevelTheme: () => ({ colors: {}, isDark: true }) }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: () => {} } }));
jest.mock('@/integrations/use-integration-request', () => ({ useIntegrationRequest: () => {} }));
jest.mock('@/training/training-hub-dashboard', () => ({ TrainingHubSkeleton: () => null, TrainingHubDashboard: () => null, knownTrainedDays: () => ({ trained: new Set(), months: new Set() }) }));
jest.mock('@/training/training-week-calendar', () => ({ TrainingWeekCalendar: () => null }));
jest.mock('@/training/start-confirm-lock', () => ({ useStartConfirmPointerEvents: () => 'auto' }));
jest.mock('@/training/use-new-session', () => ({ useNewSession: () => ({ element: null, open: () => {} }) }));
jest.mock('@/training/use-session-starter', () => ({ useSessionStarter: () => ({ element: null, start: () => {} }) }));

const { Where } = jest.requireMock<{ Where: React.Context<string> }>('expo-router');
const START = Date.parse('2026-10-10T18:00:00Z');
let clock = START;
const now = () => new Date(clock);
const at = (screen: Screen) => function Wrapper({ children }: { children: ReactNode }) { return createElement(Where.Provider, { value: screen }, children); };
const settle = () => act(async () => { for (let i = 0; i < 120; i++) await Promise.resolve(); });
let blurs: (() => void)[] = [];
/** Leaves the screen in front and shows another one: both stay mounted, as the tabs do. */
async function go(screen: Screen | null) {
  act(() => { blurs.forEach(blur => blur()); blurs = screen ? mockEffects[screen]!.slice().map(effect => effect()).filter((blur): blur is () => void => !!blur) : []; });
  await settle();
}
const write = (path: string) => act(() => invalidateConfirmedReads(mockClient as never, `/api/mobile/v1/${path}`));
const nameOf = (path: string) => {
  const route = path.replace('/api/mobile/v1/', '').split('?')[0]!;
  return ({ home: 'resumen', training: 'mes', 'training/history': 'historial', 'progress/habits': 'hábitos', 'progress/body': 'cuerpo', 'progress/training/records': 'récords', 'nutrition/days': 'fondo', progress: 'fondo',
    'history/calendar': 'fondo', 'progress/views': 'fondo' } as Record<string, string>)[route] ?? (route.startsWith('history/days/') ? 'hoy' : route.startsWith('nutrition/') ? /from=2026-10-05/u.test(path) ? 'calorías' : 'fondo' : route);
};
const table: string[] = [];
async function sent(moment: string, run: () => Promise<unknown> | void) {
  mockClient.read.mockClear();
  await run(); await settle();
  const names: Record<string, number> = {};
  for (const [{ path }] of mockClient.read.mock.calls) names[nameOf(path)] = (names[nameOf(path)] ?? 0) + 1;
  table.push(`${moment}: ${mockClient.read.mock.calls.length} ${JSON.stringify(names)}`);
  return names;
}
const inicio = () => renderHook(() => useHomeResources(mockClient as never, now), { wrapper: at('home') });
const entrenar = () => render(createElement(TrainingScreen, { now }), { wrapper: at('train') });

beforeEach(() => {
  clock = START; blurs = []; for (const screen of ['home', 'train', 'food']) mockEffects[screen] = [];
  jest.spyOn(Date, 'now').mockImplementation(() => clock); jest.spyOn(console, 'info').mockImplementation(() => undefined);
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: () => {} }) as never);
  const session = { id: 's', routineId: null, logDate: '2026-10-06', startedAt: '2026-10-06T12:00:00Z', endedAt: '2026-10-06T13:00:00Z', completedSets: 3, durationMilliseconds: 1 };
  mockClient.read.mockImplementation(async ({ path }) => ({ status: 'ok', meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' },
    data: path.includes('/training/history') ? { sessions: [session], nextCursor: null } : path.includes('/nutrition/days?') ? [] : {} }));
});
afterEach(() => { if (process.env.HOME_READS_TABLE) process.stdout.write(`${table.splice(0).join('\n')}\n`); clearConfirmedReads(mockClient as never); jest.restoreAllMocks(); });

it('Entrenar opens with the week Inicio has just read, and Inicio with the one Entrenar read', async () => {
  const cold = await sent('Abrir Inicio', async () => { inicio(); await settle(); await go('home'); });
  expect(cold).toEqual({ resumen: 1, hoy: 1, calorías: 1, hábitos: 1, historial: 1, cuerpo: 1, récords: 1, fondo: 5 });
  clock += 5_000;
  const hub = await sent('Entrenar 5 s después', async () => { await go(null); entrenar(); await settle(); await go('train'); });
  expect(hub).toEqual({ mes: 1 });
  clock += 31_000; await go(null); await go('train'); clock += 5_000;
  const back = await sent('Volver a Inicio, pasados 30 s, desde Entrenar recién leído', () => go('home'));
  expect(back).toMatchObject({ hoy: 1, calorías: 1, hábitos: 1, cuerpo: 1, récords: 1 });
  expect(back.resumen).toBeUndefined(); expect(back.historial).toBeUndefined();
});
it('after a finished session each shared reading is asked for once between the two screens', async () => {
  inicio(); entrenar(); await settle(); await go('home'); await go('train'); await go(null);
  clock += 5_000; write('training/sessions/s/finish');
  const home = await sent('Terminar una sesión y volver a Inicio', () => go('home'));
  expect(home).toMatchObject({ resumen: 1, hoy: 1, calorías: 1, historial: 1, récords: 1 });
  clock += 5_000;
  expect(await sent('Entrenar 5 s después de eso', () => go('train'))).toEqual({ mes: 1 });
  // The next write counts again: nothing older than it answers.
  clock += 5_000; await go(null); write('training/sessions/s2/finish');
  expect(await sent('Otra sesión, ahora Entrenar', () => go('train'))).toMatchObject({ resumen: 1, historial: 1, mes: 1 });
});
it('a write of no known domain still reads everything again', async () => {
  inicio(); await settle(); await go('home'); await go(null); clock += 1_000; write('profile');
  expect(await sent('Escritura sin dominio', () => go('home'))).toMatchObject({ resumen: 1, hoy: 1, calorías: 1, hábitos: 1, historial: 1, cuerpo: 1, récords: 1 });
});
it('a meal saved in Nutrición: the week report it already read again answers Inicio', async () => {
  inicio(); renderHook(() => useNutritionReportResource(mockClient as never, { period: 'custom', from: '2026-10-05', to: '2026-10-10' }), { wrapper: at('food') });
  await settle(); await go('home'); clock += 1_000; await go('food');
  expect(await sent('Guardar una comida en Nutrición', () => write('nutrition/days/2026-10-10/meals'))).toMatchObject({ calorías: 1 });
  clock += 5_000;
  const home = await sent('Volver a Inicio', () => go('home'));
  expect(home).toMatchObject({ resumen: 1, hoy: 1, hábitos: 1 }); expect(home.calorías).toBeUndefined();
});
it('starting a session asks only for what is on screen and follows its writes; the rest is read once, on the way back', async () => {
  const hook = inicio(); await settle(); await go('home'); clock += 5_000;
  const start = await sent('Arrancar una sesión desde Inicio', async () => {
    write('training/sessions'); const current = hook.result.current as { followSession?: () => unknown; refresh: () => unknown };
    act(() => { void (current.followSession ?? current.refresh)(); }); await go(null);
  });
  expect(start).toEqual({ resumen: 1, calorías: 1 });
  clock += 60_000;
  expect(await sent('Volver a Inicio después de entrenar', () => go('home'))).toMatchObject({ resumen: 1, hoy: 1, calorías: 1, hábitos: 1, historial: 1, cuerpo: 1, récords: 1 });
});
it('going back to Inicio does not prepare Progreso again while nothing moved it', async () => {
  inicio(); await settle(); await go('home'); await go(null); clock += 31_000;
  // Nutrición's week is still prepared: its day also feeds the reminders of today.
  expect(await sent('Volver a Inicio pasados 30 s', () => go('home'))).toMatchObject({ resumen: 1, historial: 1, fondo: 1 });
  await go(null); clock += 1_000; write('nutrition/days/2026-10-10/meals');
  expect((await sent('Volver a Inicio después de una comida', () => go('home'))).fondo).toBe(5);
});
