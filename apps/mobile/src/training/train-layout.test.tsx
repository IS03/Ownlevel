import type { PropsWithChildren } from 'react';
import { render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';

import TrainLayout from '../../app/(tabs)/train/_layout';

const mockScreen = jest.fn();

jest.mock('expo-router', () => ({
  Stack: Object.assign(
    ({ children }: PropsWithChildren) => children,
    { Screen: ({ name, options }: { name: string; options: object }) => {
      mockScreen(name, options);
      return null;
    } },
  ),
}));
jest.mock('@/navigation/use-stack-screen-options', () => ({
  useStackScreenOptions: () => ({}),
}));

describe('Training stack', () => {
  it('keeps the native session back header as Entrenar, distinct from the content title', () => {
    render(<TrainLayout />);
    expect(mockScreen).toHaveBeenCalledWith('session/[id]', { title: 'Entrenar' });
  });

  it.each([
    ['history/exercise/[id]', 'Ejercicio'],
    ['correct/[id]', 'Corregir sesión'],
  ])('%s hides the native bar: the app draws its header', (name, title) => {
    render(<TrainLayout />);
    expect(mockScreen).toHaveBeenCalledWith(name, { headerShown: false, title });
  });

  it.each(['exercises/index', 'exercises/[id]', 'history/[id]', 'routines/[id]'])('%s stays on the native bar (search, menus or large-title math)', name => {
    render(<TrainLayout />);
    const options = mockScreen.mock.calls.filter(call => call[0] === name).at(-1)?.[1] as { headerShown?: boolean };
    expect(options.headerShown).toBeUndefined();
  });
});
