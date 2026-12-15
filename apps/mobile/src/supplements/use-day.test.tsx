import { act, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Text } from 'react-native';
import type { SupplementCompleted, SupplementController, SupplementState } from './controller';
import { useSupplementDay, useSupplementNutritionSync } from './use-day';

const mockFocus: (() => (() => void) | void)[] = [];
const mockController = { watchDay: jest.fn(), refreshDay: jest.fn() };
let mockState: SupplementState;
let mockPresent = true;
jest.mock('expo-router', () => ({ useFocusEffect: (callback: () => (() => void) | void) => { mockFocus.push(callback); } }));
jest.mock('./provider', () => ({
  useOptionalSupplements: () => ({ controller: mockPresent ? (mockController as unknown as SupplementController) : null, state: mockState }),
}));

const state = (completed: SupplementCompleted | null): SupplementState => ({ load: 'ready', catalog: null, days: {}, write: 'idle', intent: null, notice: null, completed });
const done = (seq: number, nutritionTouched: boolean): SupplementCompleted => ({ seq, operation: 'register', supplementId: null, origin: null, date: '2026-12-15', nutritionTouched, operationId: null });

beforeEach(() => { jest.clearAllMocks(); mockFocus.length = 0; mockPresent = true; mockState = state(null); mockController.watchDay.mockReturnValue(jest.fn()); });

describe('useSupplementNutritionSync', () => {
  function Probe({ onInvalidate }: { onInvalidate: () => void }) { useSupplementNutritionSync(onInvalidate); return null; }
  it('runs once per confirmed write that touched a meal, never for the others nor for one already settled when it mounted', () => {
    const onInvalidate = jest.fn();
    mockState = state(done(3, true));
    const view = render(<Probe onInvalidate={onInvalidate} />);
    expect(onInvalidate).not.toHaveBeenCalled();
    mockState = state(done(4, false));
    view.rerender(<Probe onInvalidate={onInvalidate} />);
    expect(onInvalidate).not.toHaveBeenCalled();
    mockState = state(done(5, true));
    view.rerender(<Probe onInvalidate={onInvalidate} />);
    expect(onInvalidate).toHaveBeenCalledTimes(1);
    view.rerender(<Probe onInvalidate={onInvalidate} />);
    expect(onInvalidate).toHaveBeenCalledTimes(1);
  });
  it('uses the latest callback and is inert without a controller', () => {
    mockPresent = false;
    const first = jest.fn(), second = jest.fn();
    const view = render(<Probe onInvalidate={first} />);
    view.rerender(<Probe onInvalidate={second} />);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });
});

describe('useSupplementDay', () => {
  function Probe({ date }: { date: string }) { const { entry } = useSupplementDay(date); return <Text>{entry ? 'has-entry' : 'no-entry'}</Text>; }
  it('watches the day while shown and revalidates it on focus (the controller decides whether a read is needed)', () => {
    const stop = jest.fn();
    mockController.watchDay.mockReturnValue(stop);
    const view = render(<Probe date="2026-12-15" />);
    expect(mockController.watchDay).toHaveBeenCalledWith('2026-12-15');
    expect(mockController.refreshDay).not.toHaveBeenCalled();
    act(() => { mockFocus[mockFocus.length - 1](); });
    expect(mockController.refreshDay).toHaveBeenCalledWith('2026-12-15');
    view.rerender(<Probe date="2026-12-16" />);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(mockController.watchDay).toHaveBeenLastCalledWith('2026-12-16');
    view.unmount();
    expect(stop).toHaveBeenCalledTimes(2);
  });
  it('reads nothing when there is no controller (signed out) and exposes the day entry of the state', () => {
    mockPresent = false;
    render(<Probe date="2026-12-15" />);
    expect(mockController.watchDay).not.toHaveBeenCalled();
    act(() => { mockFocus[mockFocus.length - 1](); });
    expect(mockController.refreshDay).not.toHaveBeenCalled();
    mockPresent = true;
    mockState = { ...state(null), days: { '2026-12-15': { load: 'ready', day: null, outdated: false } } };
    expect(render(<Probe date="2026-12-15" />).getByText('has-entry')).toBeTruthy();
  });
});
