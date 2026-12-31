import { act, render } from '@testing-library/react-native';
import { describe, expect, it } from '@jest/globals';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AppTextInput } from './app-text-input';
import { ChartText } from './chart-text';
import { fonts, type FontId } from './fonts';
import { AppText, Heading } from './primitives';
import { OwnlevelThemeProvider, useOwnlevelTheme } from './theme';

let theme: ReturnType<typeof useOwnlevelTheme>;
const capture = (value: typeof theme) => { theme = value; };
function Probe() { const value = useOwnlevelTheme(); useEffect(() => { capture(value); }); return null; }
const app = (font?: FontId) => <OwnlevelThemeProvider initialAppearance={font ? { font } : undefined}>
  <Probe /><AppText testID="text" numeric variant="title1">111,5 kg</AppText><Heading testID="heading">Hoy</Heading>
  <AppTextInput testID="input" defaultValue="60" style={{ fontSize: 17 }} /><ChartText x={10} y={20} size={11} color="#000000">8</ChartText>
</OwnlevelThemeProvider>;
const style = (view: ReturnType<typeof render>, id: string) => StyleSheet.flatten(view.getByTestId(id).props.style);

describe('typefaces', () => {
  it('the default names no family, as before', () => {
    const view = render(app());
    for (const id of ['text', 'heading', 'input']) expect(style(view, id)).not.toHaveProperty('fontFamily');
  });
  it.each(['redondeada', 'serif'] as const)('%s reaches text, headings, inputs and chart labels, and keeps size, weight and tabular figures', font => {
    const view = render(app()), before = style(view, 'text');
    act(() => theme.setAppearance({ font }));
    expect(style(view, 'text')).toEqual({ ...before, fontFamily: fonts[font].family });
    expect(style(view, 'text').fontVariant).toEqual(['tabular-nums']);
    for (const id of ['heading', 'input']) expect(style(view, id).fontFamily).toBe(fonts[font].family);
    expect(StyleSheet.flatten(view.getByText('8').props.style)).toMatchObject({ fontFamily: fonts[font].family, fontSize: 11 });
  });

  it('the serif typeface has no arrows: they are drawn in the system one, never as an emoji', () => {
    const texts = (font: FontId) => render(<OwnlevelThemeProvider initialAppearance={{ font }}><AppText testID="up">{'↘ 750 kcal'}</AppText>
      <AppText testID="mixed">{'60'} → {65} kg</AppText><AppText testID="plain">750 kcal</AppText></OwnlevelThemeProvider>);
    const serif = texts('serif');
    expect(serif.getByText('↘').props.style).toEqual({ fontFamily: 'system-ui' });
    expect(serif.getByText('→').props.style).toEqual({ fontFamily: 'system-ui' });
    expect(serif.getByTestId('up')).toHaveTextContent('↘ 750 kcal');
    expect(serif.getByTestId('mixed')).toHaveTextContent('60 → 65 kg');
    expect(serif.getByTestId('plain').props.children).toBe('750 kcal');
    serif.unmount();
    expect(texts('redondeada').getByTestId('up').props.children).toBe('↘ 750 kcal');
  });

  // Anything drawn around these would stay in SF Pro when the person picks another typeface.
  it('every text, input and native label goes through the shared pieces', () => {
    const root = join(__dirname, '..'), offenders: string[] = [];
    const visit = (dir: string) => readdirSync(dir, { withFileTypes: true }).forEach(entry => {
      const path = join(dir, entry.name), name = path.slice(root.length + 1);
      if (entry.isDirectory()) { visit(path); return; }
      // The entry keeps the brand's own look; Live Activities are drawn by the system, outside the app.
      if (!/\.tsx$/.test(name) || /test|^entry\/|live-activity/.test(name)) return;
      const source = readFileSync(path, 'utf8');
      if (/<TextInput\s+(?!\|)/.test(source) && name !== 'design-system/app-text-input.tsx') offenders.push(`${name}: TextInput`);
      if (/SvgText/.test(source) && name !== 'design-system/chart-text.tsx') offenders.push(`${name}: SvgText`);
      if (/^\s+Text,$|[{,]\s*Text\s*[,}]/m.test(source.match(/import[^;]*from 'react-native';/)?.[0] ?? '') && name !== 'design-system/primitives.tsx') offenders.push(`${name}: Text`);
      if (/\bfont\(\{/.test(source) && !/useNativeFont\(\)/.test(source)) offenders.push(`${name}: font`);
    });
    visit(root);
    expect(offenders).toEqual([]);
  });
});
