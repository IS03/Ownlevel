import { act, fireEvent, render } from '@testing-library/react-native';
import { beforeEach, expect, it, jest } from '@jest/globals';
import * as RN from 'react-native';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NoticeHost, NoticeOutlet, OwnlevelThemeProvider, SaveTicketCover, leadingTicket, type SaveTicket } from '@/design-system';

const mockSaved = jest.fn(), mockHaptic = jest.fn();
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ ...jest.requireActual<object>('@/platform/haptics'), triggerSavedHaptic: () => mockSaved(), triggerHaptic: (event: string) => mockHaptic(event) }));
beforeEach(() => { jest.restoreAllMocks(); mockSaved.mockClear(); mockHaptic.mockClear(); });

const press = () => jest.fn<() => void>();
const pending = (id: string, title: string, detail = 'Milanesa · 640 kcal'): SaveTicket => ({ id, state: 'pending', title, detail });
const done = (id: string, more: Partial<SaveTicket> = {}): SaveTicket => ({ id, state: 'done', title: 'Comida registrada', detail: 'Milanesa · 640 kcal', ...more });
const failed = (id: string, more: Partial<SaveTicket> = {}): SaveTicket => ({ id, state: 'attention', title: 'No se guardó', detail: 'Agua: 2 L', ...more });
const tree = (home: SaveTicket[], nutrition: SaveTicket[] = []) => <GestureHandlerRootView><SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
  <OwnlevelThemeProvider initialMode="dark"><NoticeHost><NoticeOutlet tickets={home} /><NoticeOutlet tickets={nutrition} /></NoticeHost></OwnlevelThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
const capsules = (view: ReturnType<typeof render>) => view.queryAllByTestId('save-capsule-capsule');

it('goes from its spinner to its check in the same capsule, with one light touch, only when it really ends', () => {
  const view = render(tree([pending('meal', 'Guardando comida…')]));
  expect(view.getByLabelText('Guardando comida…. Milanesa · 640 kcal')).toBeTruthy(); expect(view.UNSAFE_queryByType(RN.ActivityIndicator)).not.toBeNull();
  expect(view.queryByTestId('save-capsule-icon')).toBeNull(); expect(mockSaved).not.toHaveBeenCalled();
  view.rerender(tree([done('meal')]));
  expect(view.getByLabelText('Comida registrada. Milanesa · 640 kcal')).toBeTruthy(); expect(view.UNSAFE_queryByType(RN.ActivityIndicator)).toBeNull();
  expect(view.getByTestId('save-capsule-icon')).toBeTruthy(); expect(mockSaved).toHaveBeenCalledTimes(1);
  view.rerender(tree([done('meal')])); expect(mockSaved).toHaveBeenCalledTimes(1);
});
it('never celebrates what it did not see being saved, and an unsaved one feels like an error', () => {
  const view = render(tree([done('meal')])); expect(mockSaved).not.toHaveBeenCalled();
  view.rerender(tree([pending('metric', 'Guardando agua…')])); view.rerender(tree([failed('metric')]));
  expect(mockHaptic).toHaveBeenCalledWith('systemError'); expect(mockSaved).not.toHaveBeenCalled();
});
it('is one capsule for every tab: it counts what runs and lists each record with its own state', () => {
  const view = render(tree([pending('metric', 'Guardando agua…', '500 ml')], [pending('meal', 'Guardando comida…'), pending('plate', 'Guardando plato…', 'Cena')]));
  expect(capsules(view)).toHaveLength(1); expect(view.getByText('Guardando 3 registros…')).toBeTruthy(); expect(view.queryByText('500 ml')).toBeNull();
  fireEvent.press(view.getByRole('button', { name: 'Ver los registros' }));
  for (const text of ['500 ml', 'Milanesa · 640 kcal', 'Cena']) expect(view.getByText(text)).toBeTruthy();
  // The last one answers first: only it is done, and the list says which.
  view.rerender(tree([pending('metric', 'Guardando agua…', '500 ml')], [done('meal'), pending('plate', 'Guardando plato…', 'Cena')]));
  expect(view.getByText('Guardando 2 registros…')).toBeTruthy(); expect(view.getByLabelText('Comida registrada. Milanesa · 640 kcal')).toBeTruthy();
  // Folded again once there is a single record.
  view.rerender(tree([], [done('meal')])); view.rerender(tree([pending('metric', 'Guardando agua…')], [done('meal')]));
  expect(view.getByRole('button', { name: 'Ver 1 registro más' })).toBeTruthy();
});
it('what failed leads, stays without a way to swipe it away, and keeps its recovery at hand', () => {
  const review = press();
  const view = render(tree([failed('metric', { action: { label: 'Revisar', accessibilityLabel: 'Revisar lo que no se guardó', onPress: review } })], [pending('meal', 'Guardando comida…'), done('plate')]));
  expect(view.getByRole('alert')).toHaveTextContent('No se guardó'); expect(view.getByLabelText('No se guardó. Agua: 2 L').props.accessibilityActions).toBeUndefined();
  fireEvent.press(view.getByRole('button', { name: 'Revisar lo que no se guardó' })); expect(review).toHaveBeenCalledTimes(1);
  expect(leadingTicket([done('a'), pending('b', 'x'), failed('c')])?.id).toBe('c'); expect(leadingTicket([done('a'), pending('b', 'x')])?.id).toBe('b'); expect(leadingTicket([])).toBeUndefined();
});
it('a swipe begun on one confirmation never dismisses the one that took its place', () => {
  const first = press(), second = press();
  const view = render(tree([done('meal', { key: 1, onDismiss: first })]));
  const gesture = () => getByGestureTestId('transient-notice-dismiss');
  act(() => fireGestureHandler(gesture(), [{ state: State.BEGAN, translationX: 0, translationY: 0 }, { state: State.ACTIVE, translationX: 0, translationY: 60 }, { state: State.END, translationX: 0, translationY: 60 }]));
  expect(first).toHaveBeenCalledTimes(1);
  view.rerender(tree([done('meal', { key: 2, onDismiss: second })])); expect(second).not.toHaveBeenCalled();
});
it('says each change once to a screen reader, title and record together', () => {
  const say = jest.spyOn(RN.AccessibilityInfo, 'announceForAccessibility');
  const view = render(tree([pending('meal', 'Guardando comida…')])); view.rerender(tree([pending('meal', 'Guardando comida…')])); view.rerender(tree([done('meal')]));
  expect(say.mock.calls.map(([text]) => text)).toEqual(['Guardando comida…. Milanesa · 640 kcal', 'Comida registrada. Milanesa · 640 kcal']);
});
it('large text wraps instead of cutting the name', () => {
  jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({ width: 390, height: 844, fontScale: 1.6, scale: 3 });
  const view = render(tree([pending('meal', 'Guardando comida…', 'Sándwich de jamón crudo, queso brie y rúcula en pan de campo')]));
  expect(view.getByText('Guardando comida…').props.numberOfLines).toBeUndefined(); expect(view.getByText(/Sándwich/).props.numberOfLines).toBeUndefined();
});
it('covers what Inicio keeps private in the capsule and in its list', () => {
  const view = render(<SaveTicketCover.Provider value={ticket => ({ ...ticket, detail: 'cubierto' })}>{tree([done('a'), done('b')])}</SaveTicketCover.Provider>);
  fireEvent.press(view.getByRole('button', { name: 'Ver 1 registro más' }));
  expect(view.queryByText(/kcal/)).toBeNull(); expect(view.getAllByText('cubierto')).toHaveLength(3);
});
