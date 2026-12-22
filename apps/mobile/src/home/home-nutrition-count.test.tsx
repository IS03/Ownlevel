import { act, fireEvent, render } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { MobileHomeResponse } from '@/api/home';
import type { HistoryDay } from '@/api/history';
import { OwnlevelThemeProvider } from '@/design-system';
import { HomeNutrition } from './home-nutrition';
import type { HomeResource } from './home-resource';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('./home-add-menu', () => ({ HomeAddMenu: () => null }));

const today: HomeResource<HistoryDay> = { confirmedAt: null, data: undefined, status: 'loading' };
function screen(calories: number, proteinG: number, date = '2026-12-22') {
  const data = { date, nutrition: { status: 'ok', data: { calories, calorieTarget: 2100, proteinG, proteinTargetG: 160 } } } as unknown as MobileHomeResponse;
  return <OwnlevelThemeProvider initialMode="dark"><HomeNutrition home={{ confirmedAt: 1, data, status: 'ready' }} today={today}
    onConfigure={() => undefined} onMealEntry={() => undefined} onRetry={() => undefined} /></OwnlevelThemeProvider>;
}

describe('Inicio · calories and protein after a meal', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });
  const shown = (view: ReturnType<typeof render>, id: string) => view.getByTestId(id, { includeHiddenElements: true }).props.accessibilityLabel;

  it('both count to the new total in under half a second; the card already says the final one', () => {
    const view = render(screen(1240, 80));
    expect(shown(view, 'home-calorie-value')).toBe('1.240');
    view.rerender(screen(1860, 128));
    expect(view.getByLabelText('Calorías consumidas: 1.860 de 2.100 kcal, 240 restantes')).toBeTruthy();
    expect(view.getByLabelText('Proteína: 128 de 160 g')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(100); });
    expect(shown(view, 'home-calorie-value')).toMatch(/^1\.[2-8]\d\d$/);
    expect(['1.240', '1.860']).not.toContain(shown(view, 'home-calorie-value'));
    expect(shown(view, 'home-protein-value')).toMatch(/^\d+ \/ 160 g$/);
    act(() => { jest.advanceTimersByTime(400); });
    expect(shown(view, 'home-calorie-value')).toBe('1.860');
    expect(shown(view, 'home-protein-value')).toBe('128 / 160 g');
  });
  it('what is left counts through zero when a meal goes past the goal, never from one excess to another', () => {
    const view = render(screen(1900, 80));
    fireEvent.press(view.getByTestId('home-calories'));
    act(() => { jest.advanceTimersByTime(500); });
    expect(shown(view, 'home-calorie-value')).toBe('200');
    view.rerender(screen(2200, 80));
    const seen: number[] = [];
    for (let i = 0; i < 30; i++) { act(() => { jest.advanceTimersByTime(16); }); seen.push(Number(shown(view, 'home-calorie-value'))); }
    expect(Math.min(...seen)).toBeLessThan(60);
    expect(shown(view, 'home-calorie-value')).toBe('100');
  });
  it('another day never counts from the day before', () => {
    const view = render(screen(1860, 128));
    view.rerender(screen(300, 20, '2026-12-23'));
    expect(shown(view, 'home-calorie-value')).toBe('300');
  });
});
