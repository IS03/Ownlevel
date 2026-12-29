import { fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Pressable, Text } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { SessionPreview, SessionPreviewLink } from './session-preview';

const mockRead = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockLinkPress = jest.fn<(prevented: boolean) => void>();
jest.mock('@/api/history-session', () => ({ peekHistorySession: () => undefined, readHistorySession: (...args: unknown[]) => mockRead(...args) }));
// The link itself is expo-router's: what is checked here is that its own press never navigates.
jest.mock('expo-router', () => {
  const { cloneElement } = jest.requireActual<typeof import('react')>('react');
  const Trigger = ({ children }: { children: React.ReactElement }) => children;
  const Preview = () => null;
  const Link = ({ children, onPress }: { children: React.ReactElement<{ children: React.ReactElement<{ onPress: () => void }> }>[]; onPress: (event: { preventDefault: () => void }) => void }) => {
    const row = children[0].props.children;
    return cloneElement(row, { onPress: () => { row.props.onPress(); let prevented = false; onPress({ preventDefault: () => { prevented = true; } }); mockLinkPress(prevented); } });
  };
  return { Link: Object.assign(Link, { Trigger, Preview }), useLocalSearchParams: () => ({}) };
});

const set = (reps: number, extra: object = {}) => ({ setNumber: 1, isCompleted: true, actualWeightKg: 20, actualReps: reps, actualDurationSeconds: null, ...extra });
const exercise = (index: number) => ({ id: `e${index}`, exerciseId: `x${index}`, nameSnapshot: `Ejercicio ${index}`, muscleGroupLabelSnapshot: null, implementSnapshot: null,
  weightModeSnapshot: 'Peso total', payload: { sets: [set(8 + index)] } });
const detail = (count: number) => ({ session: { id: 's1', name: 'Torso', routineColor: null, startedAt: '2026-12-01T12:00:00Z', endedAt: '2026-12-01T13:00:00Z', logDate: '2026-12-01',
  status: 'completed', updatedAt: 'v1', metadata: { energyLevel: null, performanceLevel: null, painLevel: null, notes: null } }, exercises: Array.from({ length: count }, (_, index) => exercise(index + 1)) });
const client = {} as never;
beforeEach(() => { mockRead.mockReset(); mockLinkPress.mockReset(); });

describe('#814 · D9: session preview', () => {
  it('shows what was done, with a limit', async () => {
    mockRead.mockResolvedValue({ status: 'ok', data: { detail: detail(8) } });
    render(<SessionPreview client={client} sessionId="s1" />, { wrapper: OwnlevelThemeProvider });
    expect(screen.getByLabelText('Cargando sesión')).toBeTruthy();
    expect(await screen.findByText('Torso')).toBeTruthy();
    expect(screen.getByText('Ejercicio 1')).toBeTruthy();
    // The library's default font scale is large text: three exercises, then the rest is counted.
    expect(screen.queryByText('Ejercicio 4')).toBeNull();
    expect(screen.getByText('y 5 ejercicios más')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('says so when it could not be read, with nothing invented', async () => {
    mockRead.mockResolvedValue({ status: 'unavailable' });
    render(<SessionPreview client={client} sessionId="s1" />, { wrapper: OwnlevelThemeProvider });
    expect(await screen.findByText(/No pudimos leer la sesión/)).toBeTruthy();
  });
  it('leaves the tap of the row as it was and reads nothing until the preview opens', () => {
    const open = jest.fn();
    render(<SessionPreviewLink client={client} sessionId="s1" href="/(tabs)/train/history/s1"><Pressable testID="row" onPress={open}><Text>Fila</Text></Pressable></SessionPreviewLink>);
    fireEvent.press(screen.getByTestId('row'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(mockLinkPress).toHaveBeenCalledWith(true);
    expect(mockRead).not.toHaveBeenCalled();
  });
});
