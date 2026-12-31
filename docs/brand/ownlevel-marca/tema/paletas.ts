/**
 * OWNLEVEL · paletas y acentos elegibles (#1046). Solo Mobile: Web no lee este archivo.
 *
 * Dos piezas independientes: la **paleta** pone fondo, superficies, texto, luz y error; el **acento** pone acciones, selección,
 * gráficos, anillos e intensidad. `composePalette` las combina en un `BrandPalette` completo, con los dos modos.
 * Azul nocturno + champagne es la predeterminada y devuelve `azulNocturno` tal cual está en tokens.ts.
 *
 * Para sumar una paleta o un acento: agregarlo acá y en `paletteAccents`. La prueba de contraste recorre todas las combinaciones.
 */
import { azulNocturno, type BrandPalette, type ColorScheme, type PaletteScheme } from './tokens';

export type PaletteId = 'azul' | 'grafito' | 'oliva' | 'cobre';
export type AccentId = 'champagne' | 'perla' | 'acero' | 'salvia' | 'cobre' | 'malva';

type Ground = Pick<PaletteScheme['colors'], 'bg' | 'surface' | 'elevated' | 'border' | 'text' | 'textMuted' | 'error' | 'errorSoft' | 'field' | 'fieldBorder'>
  & Pick<PaletteScheme, 'glow' | 'low' | 'band' | 'partial' | 'outline'>
  & { /** Día vacío del calendario. */ zero: string; fieldLight: Omit<PaletteScheme['fieldLight'], 'glow'> };

const azulGround = ({ colors, intensity, glow, low, band, partial, outline, fieldLight }: PaletteScheme): Ground => ({
  bg: colors.bg, surface: colors.surface, elevated: colors.elevated, border: colors.border, text: colors.text, textMuted: colors.textMuted,
  error: colors.error, errorSoft: colors.errorSoft, field: colors.field, fieldBorder: colors.fieldBorder, zero: intensity[0], glow, low, band, partial, outline, fieldLight,
});

/** Fondo, superficies, texto y luz de cada paleta. */
export const palettes: Record<PaletteId, { name: string; grounds: Record<ColorScheme, Ground> }> = {
  azul: { name: 'Azul nocturno', grounds: { dark: azulGround(azulNocturno.dark), light: azulGround(azulNocturno.light) } },
  // Sin matiz: negro y gris puros, para que el único color sea el acento.
  grafito: {
    name: 'Grafito neutro',
    grounds: {
      dark: {
        bg: '#0B0B0D', surface: '#1D1D20', elevated: '#2E2E32', border: 'rgba(255,255,255,0.08)', text: '#F4F4F5', textMuted: '#B2B2B9',
        error: '#F4A298', errorSoft: 'rgba(244,162,152,0.12)', field: '#2E2E32', fieldBorder: 'rgba(255,255,255,0.06)', zero: '#1D1D20',
        glow: '50,50,55', low: '31,31,35', band: '27,27,30', partial: 0.6, outline: 'rgba(178,178,185,0.6)',
        fieldLight: { sheen: '56,56,61', base: '46,46,50', deep: '40,40,43' },
      },
      light: {
        bg: '#E7E7EA', surface: '#F8F8F9', elevated: '#D1D1D6', border: '#C8C8CE', text: '#18181B', textMuted: '#52525A',
        error: '#93291F', errorSoft: 'rgba(147,41,31,0.09)', field: '#FBFBFC', fieldBorder: '#CDCDD2', zero: '#DADADF',
        glow: '217,217,220', low: '221,221,224', band: '220,220,223', partial: 0.75, outline: 'rgba(82,82,90,0.76)',
        fieldLight: { sheen: '255,255,255', base: '251,251,252', deep: '241,241,244' },
      },
    },
  },
  oliva: {
    name: 'Oliva mineral',
    grounds: {
      dark: {
        bg: '#0C100B', surface: '#1D231A', elevated: '#2C3426', border: 'rgba(255,255,255,0.08)', text: '#F3F5F0', textMuted: '#B0B7A4',
        error: '#F4A298', errorSoft: 'rgba(244,162,152,0.12)', field: '#2C3426', fieldBorder: 'rgba(255,255,255,0.06)', zero: '#1D231A',
        glow: '43,53,36', low: '30,38,26', band: '26,32,23', partial: 0.6, outline: 'rgba(176,183,164,0.6)',
        fieldLight: { sheen: '53,63,46', base: '44,52,38', deep: '38,45,33' },
      },
      light: {
        bg: '#E5E8DD', surface: '#F7F8F3', elevated: '#CFD4C3', border: '#C5CBB8', text: '#171A14', textMuted: '#4F5548',
        error: '#93291F', errorSoft: 'rgba(147,41,31,0.09)', field: '#FAFBF7', fieldBorder: '#CACFBE', zero: '#D8DCCD',
        glow: '217,226,200', low: '220,228,206', band: '218,226,203', partial: 0.75, outline: 'rgba(79,85,72,0.76)',
        fieldLight: { sheen: '254,255,252', base: '250,251,247', deep: '239,242,232' },
      },
    },
  },
  cobre: {
    name: 'Cobre oscuro',
    grounds: {
      dark: {
        bg: '#120C09', surface: '#271C17', elevated: '#392A23', border: 'rgba(255,255,255,0.08)', text: '#F6F2F0', textMuted: '#BAADA4',
        error: '#F4A298', errorSoft: 'rgba(244,162,152,0.12)', field: '#392A23', fieldBorder: 'rgba(255,255,255,0.06)', zero: '#271C17',
        glow: '66,43,33', low: '41,29,23', band: '35,25,20', partial: 0.6, outline: 'rgba(186,173,164,0.6)',
        fieldLight: { sheen: '69,52,44', base: '57,42,35', deep: '50,36,30' },
      },
      light: {
        bg: '#EFE6E0', surface: '#FBF7F4', elevated: '#DFD1C7', border: '#D3C5BB', text: '#1E1613', textMuted: '#5A4E47',
        error: '#8F261D', errorSoft: 'rgba(143,38,29,0.09)', field: '#FDFAF8', fieldBorder: '#D7CAC1', zero: '#E4D8CF',
        glow: '242,220,206', low: '240,224,213', band: '241,221,208', partial: 0.75, outline: 'rgba(90,78,71,0.76)',
        fieldLight: { sheen: '255,254,253', base: '253,250,248', deep: '246,239,234' },
      },
    },
  },
};

/** `fill`: relleno de acción y acento en oscuro. `fillLight`: relleno en claro, si el otro se pierde contra el fondo. `ink`: acento de texto, íconos y datos en claro. `series`: el resto de los gráficos, sin su familia. */
type Series = 'champagne' | 'blue' | 'violet' | 'copper' | 'teal' | 'grey';
export const accents: Record<AccentId, { name: string; fill: string; fillLight?: string; ink: string; series: readonly [Series, Series, Series, Series, Series] }> = {
  champagne: { name: 'Champagne', fill: '#C9B68A', ink: '#66552E', series: ['blue', 'violet', 'copper', 'teal', 'grey'] },
  perla: { name: 'Perla', fill: '#D3D6DC', fillLight: '#A3A8B2', ink: '#3E434C', series: ['blue', 'copper', 'violet', 'teal', 'champagne'] },
  acero: { name: 'Acero', fill: '#8FB9E0', ink: '#285680', series: ['champagne', 'copper', 'violet', 'teal', 'grey'] },
  salvia: { name: 'Salvia', fill: '#A9C28C', ink: '#435C29', series: ['blue', 'copper', 'violet', 'champagne', 'grey'] },
  cobre: { name: 'Cobre', fill: '#DCA06E', ink: '#7C451B', series: ['blue', 'violet', 'teal', 'champagne', 'grey'] },
  malva: { name: 'Malva', fill: '#C2ABDD', ink: '#5B4585', series: ['champagne', 'blue', 'teal', 'copper', 'grey'] },
};
const seriesColors: Record<Series, Record<ColorScheme, string>> = {
  champagne: { dark: '#C9B68A', light: '#66552E' }, blue: { dark: '#7FA3C9', light: '#3F6A96' }, violet: { dark: '#A99BD6', light: '#6B5BA8' },
  copper: { dark: '#D08C6A', light: '#A3573A' }, teal: { dark: '#6FB3AA', light: '#2F7A72' }, grey: { dark: '#8E8E96', light: '#6A6A72' },
};

/** Los acentos que combinan con cada paleta. El primero es el propio: el que trae al elegirla. */
export const paletteAccents: Record<PaletteId, readonly AccentId[]> = {
  azul: ['champagne', 'acero', 'perla', 'cobre', 'malva'],
  grafito: ['perla', 'champagne', 'acero', 'salvia', 'cobre', 'malva'],
  oliva: ['salvia', 'champagne', 'perla', 'cobre'],
  cobre: ['cobre', 'champagne', 'perla', 'salvia'],
};
export const defaultPalette: PaletteId = 'azul';
export const defaultAccent = (palette: PaletteId): AccentId => paletteAccents[palette][0]!;

const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex = (rgb: number[]) => '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase();
/** De `from` a `to`: 0 es `from`, 1 es `to`. */
export const mixHex = (from: string, to: string, amount: number) => { const b = channels(to); return hex(channels(from).map((c, i) => c + (b[i]! - c) * amount)); };

function composeScheme(mode: ColorScheme, ground: Ground, accent: (typeof accents)[AccentId]): PaletteScheme {
  const dark = mode === 'dark', { ink, series } = accent, fill = dark ? accent.fill : accent.fillLight ?? accent.fill, main = dark ? fill : ink, rgb = channels(fill).join(',');
  const { zero, glow, low, band, partial, outline, fieldLight, ...colors } = ground;
  const onAction = mixHex(fill, '#000000', 0.88);
  return {
    colors: {
      ...colors, accent: main, accentSoft: `rgba(${rgb},${dark ? 0.11 : 0.28})`, onAccent: dark ? onAction : '#FFFFFF',
      action: fill, onAction, heroFrom: mixHex(fill, '#FFFFFF', 0.35), heroTo: mixHex(fill, '#000000', 0.19), onHero: onAction,
    },
    chart: [main, ...series.map(key => seriesColors[key][mode])] as unknown as PaletteScheme['chart'],
    // Del día vacío al acento. En claro pasa por el relleno, que tiene más color que el tono de texto.
    intensity: dark
      ? [zero, mixHex(zero, fill, 0.32), mixHex(zero, fill, 0.54), mixHex(zero, fill, 0.77), fill]
      : [zero, mixHex(zero, mixHex(fill, ink, 0.35), 0.5), mixHex(fill, ink, 0.5), mixHex(fill, ink, 0.76), ink],
    glow, low, band, bandTextMuted: colors.textMuted, accentStrong: dark ? fill : mixHex(ink, '#000000', 0.15),
    fieldLight: { ...fieldLight, glow: rgb }, partial, outline,
  };
}

export function composePalette(palette: PaletteId, accent: AccentId): BrandPalette {
  if (palette === 'azul' && accent === 'champagne') return azulNocturno;
  const { grounds } = palettes[palette];
  return { dark: composeScheme('dark', grounds.dark, accents[accent]), light: composeScheme('light', grounds.light, accents[accent]) };
}
