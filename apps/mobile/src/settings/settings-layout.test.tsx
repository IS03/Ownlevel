import { render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import type { ReactNode } from 'react';
import { OwnlevelThemeProvider } from '@/design-system';
import SettingsLayout from '../../app/settings/_layout';

const mockScreens: { name: string; title?: string }[] = [];
const mockTransparentHeaders: string[] = [];
const mockLargeTitles: string[] = [];
jest.mock('expo-router', () => {
  function Stack({ children }: { children: ReactNode }) { return children; }
  function Screen({ name, options }: { name: string; options?: { title?: string; headerTransparent?: boolean; headerLargeTitleEnabled?: boolean } }) { mockScreens.push({ name, title: options?.title }); if (options?.headerTransparent) mockTransparentHeaders.push(name); if (options?.headerLargeTitleEnabled) mockLargeTitles.push(name); return null; }
  Stack.Screen = Screen;
  return { Stack };
});

describe('Settings stack', () => {
  it('titles every settings screen; /settings/metrics and /settings/diagnostics stay where they were', () => {
    render(<OwnlevelThemeProvider initialMode="light"><SettingsLayout /></OwnlevelThemeProvider>);
    expect(mockScreens).toEqual([
      { name: 'index', title: 'Ajustes' },
      { name: 'metrics', title: 'Métricas' },
      { name: 'meal-moments', title: 'Horarios de comidas' },
      { name: 'nutrition', title: 'Nutrición' },
      { name: 'diagnostics', title: 'Diagnóstico' },
      { name: 'account', title: 'Cuenta' },
      { name: 'delete-account', title: 'Eliminar cuenta' },
      { name: 'appearance', title: 'Apariencia' },
      { name: 'app', title: 'App' },
      { name: 'home', title: 'Inicio' },
      { name: 'notices', title: 'Avisos' },
      { name: 'integrations', title: 'Integraciones' },
      { name: 'energy', title: 'Energía' },
      { name: 'physical', title: 'Datos físicos' },
      { name: 'stages', title: 'Etapas' },
      { name: 'stage-action', title: 'Tu plan' },
      { name: 'stage-plan', title: 'Plan nutricional' },
      { name: 'stage-sequence', title: 'Programar etapas' },
    ]);
    expect(mockTransparentHeaders).toEqual(expect.arrayContaining(['index', 'diagnostics']));
    // iOS: one title per screen, the native large title (big, then small in the bar while scrolling); the screen draws none.
    expect(mockLargeTitles).toEqual(['metrics', 'meal-moments', 'nutrition', 'account', 'delete-account', 'appearance', 'app', 'home', 'notices', 'integrations', 'energy', 'physical', 'stages', 'stage-plan', 'stage-sequence']);
  });
});
