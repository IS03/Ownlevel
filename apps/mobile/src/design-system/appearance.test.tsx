import { act, render, waitFor } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { accentOf, APPEARANCE_KEY, createAppearanceStorage, defaultAppearance, parseAppearance } from './appearance';
import { composePalette, defaultAccent } from './palettes';
import { OwnlevelThemeProvider, ThemeScope, useOwnlevelTheme } from './theme';

function memoryPort(initial?: string) {
  const memory = new Map<string, string>(initial === undefined ? [] : [[APPEARANCE_KEY, initial]]);
  return { memory, port: { getItem: jest.fn(async (k: string) => memory.get(k) ?? null), setItem: jest.fn(async (k: string, v: string) => { memory.set(k, v); }) } };
}
let theme: ReturnType<typeof useOwnlevelTheme>, mounts = 0;
const capture = (value: typeof theme) => { theme = value; };
const mounted = () => { mounts += 1; };
/** Like any screen: it holds something of its own (a draft, a running clock) that a new look must not lose. */
function Screen() {
  const value = useOwnlevelTheme(), [draft] = useState(() => Math.random());
  useEffect(() => { capture(value); });
  useEffect(mounted, []);
  return <View testID="page" accessibilityLabel={String(draft)} style={{ backgroundColor: value.colors.background }} />;
}
const app = (port: Parameters<typeof createAppearanceStorage>[0]) => <OwnlevelThemeProvider initialMode="dark" appearancePersistence={createAppearanceStorage(port)}><Screen /></OwnlevelThemeProvider>;
const page = (view: ReturnType<typeof render>) => StyleSheet.flatten(view.getByTestId('page').props.style).backgroundColor;
const bg = (palette: Parameters<typeof composePalette>[0]) => composePalette(palette, defaultAccent(palette)).dark.colors.bg;

describe('appearance', () => {
  it('starts as azul nocturno and applies a palette at once in both modes, keeping the mode and what the screen holds', async () => {
    const { port, memory } = memoryPort();
    const view = render(app(port));
    const draft = view.getByTestId('page').props.accessibilityLabel, before = mounts;
    expect(page(view)).toBe(bg('azul'));
    act(() => theme.setAppearance({ palette: 'oliva' }));
    expect(page(view)).toBe(bg('oliva'));
    expect(theme.mode).toBe('dark');
    act(() => theme.setMode('light'));
    expect(page(view)).toBe(composePalette('oliva', defaultAccent('oliva')).light.colors.bg);
    expect(view.getByTestId('page').props.accessibilityLabel).toBe(draft);
    expect(mounts).toBe(before);
    await waitFor(() => expect(JSON.parse(memory.get(APPEARANCE_KEY)!)).toMatchObject({ palette: 'oliva' }));
    view.unmount();
    const restarted = render(app(port));
    await waitFor(() => expect(page(restarted)).toBe(bg('oliva')));
  });

  it('unreadable or unknown values fall back to the default, field by field', () => {
    for (const raw of [null, '', 'oliva', '{', 'null', '[]', '7', '{"palette":"violeta"}', '{"palette":3}', '{"palette":"toString"}']) expect(parseAppearance(raw)).toEqual({});
    expect(parseAppearance('{"palette":"cobre","otro":"x"}')).toEqual({ palette: 'cobre' });
    expect(parseAppearance('{"palette":"violeta","font":"serif"}')).toEqual({ font: 'serif' });
    expect(parseAppearance('{"palette":"oliva","font":"comic"}')).toEqual({ palette: 'oliva' });
  });

  it('a choice made before the saved one arrives wins, and is what stays', async () => {
    const { port, memory } = memoryPort('{"palette":"cobre"}');
    let arrive!: () => void;
    port.getItem.mockImplementationOnce(() => new Promise(resolve => { arrive = () => resolve('{"palette":"cobre"}'); }));
    const view = render(app(port));
    act(() => theme.setAppearance({ palette: 'grafito' }));
    expect(port.setItem).not.toHaveBeenCalled();
    await act(async () => { arrive(); });
    expect(page(view)).toBe(bg('grafito'));
    await waitFor(() => expect(JSON.parse(memory.get(APPEARANCE_KEY)!)).toMatchObject({ palette: 'grafito' }));
  });

  it('an accent changes actions, charts and selection at once, leaves the ground alone, and each palette remembers its own', async () => {
    const { port, memory } = memoryPort();
    const view = render(app(port));
    const ground = theme.colors.background, error = theme.colors.danger;
    act(() => theme.setAppearance({ accents: { ...theme.appearance.accents, azul: 'acero' } }));
    const { dark } = composePalette('azul', 'acero');
    expect(theme.colors).toMatchObject({ background: ground, danger: error, primary: dark.colors.accent, action: dark.colors.action, onAction: dark.colors.onAction });
    expect(theme.scheme.chart[0]).toBe(dark.colors.accent);
    act(() => theme.setAppearance({ palette: 'oliva' }));
    expect(accentOf(theme.appearance)).toBe('salvia');
    act(() => theme.setAppearance({ palette: 'azul' }));
    expect(accentOf(theme.appearance)).toBe('acero');
    await waitFor(() => expect(JSON.parse(memory.get(APPEARANCE_KEY)!)).toMatchObject({ palette: 'azul', accents: { azul: 'acero' } }));
    view.unmount();
  });

  it('drops an accent the palette does not offer and keeps the rest; an early choice does not lose the saved ones', async () => {
    expect(parseAppearance('{"palette":"oliva","accents":{"oliva":"malva","azul":"perla","otra":"perla","cobre":4}}')).toEqual({ palette: 'oliva', accents: { azul: 'perla' } });
    const { port, memory } = memoryPort('{"palette":"oliva","accents":{"oliva":"perla"}}');
    render(app(port));
    act(() => theme.setAppearance({ palette: 'grafito', accents: { grafito: 'malva' } }));
    await waitFor(() => expect(JSON.parse(memory.get(APPEARANCE_KEY)!)).toMatchObject({ palette: 'grafito', accents: { oliva: 'perla', grafito: 'malva' } }));
  });

  it('a failed save keeps the change on screen and says so; a failed read keeps the default', async () => {
    const { port } = memoryPort();
    port.getItem.mockRejectedValueOnce(new Error('storage unavailable'));
    const view = render(app(port));
    await act(async () => undefined);
    expect(theme.appearance).toEqual(defaultAppearance);
    port.setItem.mockRejectedValueOnce(new Error('full'));
    await act(async () => theme.setAppearance({ palette: 'cobre' }));
    expect(page(view)).toBe(bg('cobre'));
    expect(theme.persistenceFailed).toBe(true);
    await act(async () => theme.setAppearance({ palette: 'oliva' }));
    expect(theme.persistenceFailed).toBe(false);
  });

  it('a miniature shows another look without changing the choice', () => {
    const { port } = memoryPort();
    const view = render(<OwnlevelThemeProvider initialMode="dark" appearancePersistence={createAppearanceStorage(port)}>
      <ThemeScope mode="light" appearance={{ palette: 'cobre' }}><Screen /></ThemeScope></OwnlevelThemeProvider>);
    expect(page(view)).toBe(composePalette('cobre', defaultAccent('cobre')).light.colors.bg);
    expect(port.setItem).not.toHaveBeenCalled();
  });
});
