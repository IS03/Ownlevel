/**
 * pulido-02 · En claro `colors.primary` (#705F36) es el champagne de texto e íconos y no se usa como relleno (IDENTIDAD.md,
 * «Campos y acción»): botones, selecciones y estados activos llevan `action` con `onAction`. Las marcas de datos (barras,
 * puntos, líneas) siguen en `primary`. En oscuro ambos valen lo mismo, así que nada cambia.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from '@jest/globals';

import { darkColors, lightColors } from './tokens';

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Archivos con rellenos de botón, selección o estado activo (cambiados en pulido-02). */
const FILL_FILES = [
  'progress/range-calendar.tsx', 'metrics/metric-icon-picker.tsx', 'training/summary-scale.tsx', 'nutrition/quick-pins-editor.tsx',
  'training/routine-row.tsx', 'training/training-feelings.tsx', 'training/training-hub-dashboard.tsx', 'training/training-week-calendar-rn.tsx',
  'training/training-week-calendar.ios.tsx', 'training/finish-save-animation.tsx', 'nutrition/day-calendar.tsx', 'nutrition/meal-detail-sheet.tsx',
  'body/body-editor.tsx', 'nutrition/metric-entry-sheet.tsx', 'training/new-session-sheet-rn.tsx', 'training/new-session-sheet.ios.tsx',
];
/** `onPrimary` que queda a propósito: texto blanco sobre `danger` (acciones destructivas) o sobre el gris de la otra mitad del rango. */
const ALLOWED_ON_PRIMARY: Record<string, number> = { 'progress/range-calendar.tsx': 1 };

describe('rellenos de acción en claro (pulido-02)', () => {
  it('el relleno de acción es champagne claro con texto oscuro, en ambos modos', () => {
    expect(lightColors.action).toBe('#C9B68A');
    expect(lightColors.onAction).toBe('#1A1710');
    expect(darkColors.action).toBe('#C9B68A');
    expect(contrast(lightColors.onAction, lightColors.action)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(darkColors.onAction, darkColors.action)).toBeGreaterThanOrEqual(4.5);
  });

  it('en oscuro primary y action valen lo mismo: los rellenos nuevos no cambian nada', () => {
    expect(darkColors.primary).toBe(darkColors.action);
    expect(darkColors.onPrimary).toBe(darkColors.onAction);
  });

  it('en claro primary es el champagne de texto, no de relleno', () => {
    expect(lightColors.primary).toBe('#705F36');
    expect(lightColors.primary).not.toBe(lightColors.action);
  });

  it.each(FILL_FILES)('%s no usa primary ni onPrimary como relleno de selección o botón', (file) => {
    const source = readFileSync(join(__dirname, '..', file), 'utf8');
    const count = (source.match(/\bonPrimary\b/g) ?? []).length;
    expect(count).toBe(ALLOWED_ON_PRIMARY[file] ?? 0);
    // El relleno de un botón nunca es `primary` con texto claro: si hay `backgroundColor: colors.primary`, es una marca de datos.
    expect(source).not.toMatch(/backgroundColor: (?:selected|pinned|start|mark|dot|primary|accent)[^,}]*\? colors\.primary/);
    expect(source).not.toMatch(/(?:accent|trained|isToday|selected)[^\n]{0,60}backgroundColor: colors\.primary/);
  });
});
