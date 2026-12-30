import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Modal } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import type { MobileApiClient } from '@/api/client';
import type { HistorySearchRequest, HistorySearchResult } from '@/api/nutrition-history';
import { nutritionFixture } from './day-fixture.test-helper';
import { displayNutritionDate } from './day-format';
import { HistorySearchSheet } from './history-search-sheet';
import { HISTORY_SEARCH_PAUSE_MS } from './use-history-search';

const meal = (n: number, patch = {}) => {
  const day = nutritionFixture('2026-10-01').nutrition;
  if (day.status !== 'ok' || day.data.dayState !== 'recorded') throw new Error('fixture');
  return { ...day.data.meals[0], id: `10040000-0000-4000-8000-00000000000${n}`, title: `Tostadas ${n}`, description: '2 con queso', calories: 200, proteinG: null, ...patch };
};
const reply = (data: HistorySearchResult) => ({ status: 'ok' as const, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' as const }, data });
const failure = { status: 'unavailable' as const, reason: 'network' as const, meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' as const } };
type Sent = { method: string; path: string; body: HistorySearchRequest; signal?: AbortSignal };
function setup(answer: (sent: Sent) => Promise<unknown>, onCopy: jest.Mock | undefined = jest.fn()) {
  const request = jest.fn(answer), onClose = jest.fn(), onOpenDay = jest.fn();
  const client = { request } as unknown as MobileApiClient;
  render(<OwnlevelThemeProvider initialMode="light"><HistorySearchSheet client={client} onClose={onClose} onCopy={onCopy} onOpenDay={onOpenDay} /></OwnlevelThemeProvider>);
  return { request, onClose, onCopy, onOpenDay };
}
const pause = () => act(async () => { await jest.advanceTimersByTimeAsync(HISTORY_SEARCH_PAUSE_MS); });
const type = async (text: string) => { fireEvent.changeText(screen.getByLabelText('Buscar en tus registros'), text); await pause(); };
const modal = () => screen.UNSAFE_getAllByType(Modal)[0];
const dismiss = () => act(async () => { fireEvent(modal(), 'dismiss'); });
beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

const two: HistorySearchResult = { days: [{ date: '2026-10-01', meals: [meal(1)] }, { date: '2025-12-31', meals: [meal(2)] }], nextBefore: '2025-12-31' };

describe('«Buscar en el historial» (N4)', () => {
  it('asks only after two letters and a pause, once per text, and shows the days of any year', async () => {
    const { request } = setup(async () => reply(two));
    await type('t');
    expect(request).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByLabelText('Buscar en tus registros'), 'to');
    fireEvent.changeText(screen.getByLabelText('Buscar en tus registros'), 'tosta');
    expect(screen.getByTestId('history-search-loading')).toBeTruthy();
    await pause();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toMatchObject({ method: 'POST', path: '/api/mobile/v1/nutrition/history-search', body: { query: 'tosta', before: null } });
    expect(screen.getByText(displayNutritionDate('2025-12-31'))).toBeTruthy();
    expect(screen.getByText('Tostadas 1')).toBeTruthy();
  });

  it('older days come only on request, and a failed page keeps what is shown', async () => {
    let fail = true;
    const { request } = setup(async sent => !sent.body.before ? reply(two) : fail ? failure : reply({ days: [{ date: '2024-05-01', meals: [meal(3)] }], nextBefore: null }));
    await type('tosta');
    await act(async () => { fireEvent.press(screen.getByText('Ver días anteriores')); });
    expect(screen.getByText('No pudimos traer más días.')).toBeTruthy();
    expect(screen.getByText('Tostadas 1')).toBeTruthy();
    fail = false;
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: /Reintentar/ })); });
    expect(screen.getByText('Tostadas 3')).toBeTruthy();
    expect(request.mock.calls[2][0].body).toEqual({ query: 'tosta', before: '2025-12-31' });
    expect(screen.queryByText('Ver días anteriores')).toBeNull();
  });

  it('a failure is not «no results», and an answer to an earlier text is dropped', async () => {
    let first: (value: unknown) => void = () => {};
    const { request } = setup(sent => sent.body.query === 'uno' ? new Promise(resolve => { first = resolve; }) : sent.body.query === 'dos' ? Promise.resolve(failure) : Promise.resolve(reply({ days: [], nextBefore: null })));
    await type('uno'); await type('dos');
    expect(request.mock.calls[0][0].signal?.aborted).toBe(true);
    await act(async () => { first(reply(two)); });
    expect(screen.queryByText('Tostadas 1')).toBeNull();
    expect(screen.getByText('No pudimos buscar en tu historial.')).toBeTruthy();
    expect(screen.queryByTestId('history-search-empty')).toBeNull();
    await type('nada');
    expect(screen.getByText('No encontramos «nada» en tu historial.')).toBeTruthy();
  });

  it('a result shows its own nutrients; «Copiar a…» hands over that meal once the sheet is gone', async () => {
    const { onCopy, onClose, onOpenDay } = setup(async () => reply(two));
    await type('tosta');
    fireEvent.press(screen.getByTestId(`history-result-${meal(2).id}`));
    expect(screen.getByText('200 kcal')).toBeTruthy();
    expect(screen.getByText(/Proteína Sin dato/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('history-search-copy'));
    expect(onCopy).not.toHaveBeenCalled();
    expect(modal().props.visible).toBe(false);
    await dismiss();
    expect(onCopy).toHaveBeenCalledWith('2025-12-31', meal(2));
    expect(onClose).toHaveBeenCalledTimes(1); expect(onOpenDay).not.toHaveBeenCalled();
  });

  it('back returns to the same results without asking again; «Ver ese día» leaves to that day', async () => {
    const { request, onOpenDay, onCopy } = setup(async () => reply(two));
    await type('tosta');
    fireEvent.press(screen.getByTestId(`history-result-${meal(1).id}`));
    fireEvent.press(screen.getByLabelText('Volver'));
    expect(screen.getByText('Tostadas 2')).toBeTruthy();
    fireEvent.press(screen.getByTestId(`history-result-${meal(1).id}`));
    fireEvent.press(screen.getByTestId('history-search-day'));
    await dismiss();
    expect(onOpenDay).toHaveBeenCalledWith('2026-10-01'); expect(onCopy).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
