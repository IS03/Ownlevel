/**
 * OWNLEVEL · tokens de diseño
 * Fuente única de verdad para mobile (Expo) y web (Tailwind).
 * Paleta: azul nocturno + champagne (30/12/2026, #1013). Web conserva grafito + champagne en
 * `webPalette` hasta M9.4.
 *
 * Reglas que el código no puede imponer, pero hay que respetar:
 * - Un solo acento. Champagne = lo importante (CTA, serie activa, récord).
 * - En claro, el acento de texto/íconos es #66552E (AA 4,5:1); #C9B68A solo para fondos/hero.
 * - Sin semáforo rojo/verde sobre datos del usuario. `error` es solo para fallas
 *   del sistema (sync, pagos) y acciones destructivas.
 * - Subas/bajas se marcan con flecha, no con color.
 * - Gráficos: máximo 4 series, etiqueta directa, champagne = serie principal.
 * - Vidrio SOLO en controles (tab bar, botones flotantes, barra superior al hacer
 *   scroll, controles sobre fotos/gráficos, temporizador flotante). Tarjetas,
 *   filas, listas, inputs y hero van sólidos.
 * - Íconos: SF Symbols en iOS (expo-symbols), Lucide en Android/web. Trazo 2.
 *   Tamaños 24 (tab bar), 20 (filas y botones), 17 (junto a texto Body).
 *   Gris secundario en reposo, accent cuando está activo.
 * - Respetar "Reducir movimiento": sin resortes, solo fundidos.
 *
 * Decisiones (canvas): 77 B · Equilibrado, 78 A, 79 A, 80 B · Nativo,
 * 81 B · Compañero de gym, 82 B · Vista previa de ejemplo.
 */

export type ColorScheme = 'dark' | 'light';

type PaletteColors = Record<
  | 'bg' | 'surface' | 'elevated' | 'border' | 'text' | 'textMuted' | 'accent' | 'accentSoft' | 'onAccent'
  | 'heroFrom' | 'heroTo' | 'onHero' | 'error' | 'errorSoft' | 'field' | 'fieldBorder' | 'action' | 'onAction', string>;

/** Todo lo que una paleta define para un modo. Los `rgb` van sin alfa ("r,g,b"): cada degradado pone la suya. */
export type PaletteScheme = {
  colors: PaletteColors;
  /** Series de gráficos, en orden de uso. Máximo 4 por gráfico. */
  chart: readonly [string, string, string, string, string, string];
  /** Escala de intensidad/constancia (calendario, heatmap): 0 = nada, 4 = máximo. */
  intensity: readonly [string, string, string, string, string];
  /** Resplandor del fondo: `glow` arriba a la derecha y `low` abajo a la izquierda. */
  glow: string;
  low: string;
  /** Banda destacada, con su texto secundario. */
  band: string;
  bandTextMuted: string;
  /** Acento de texto sobre vidrio teñido. */
  accentStrong: string;
  /** Luz de los campos: `sheen` arriba, `base` el campo, `deep` donde se asienta. `glow`: brillo de los accesos. */
  fieldLight: { sheen: string; base: string; deep: string; glow: string };
  /** Opacidad de la marca de un día parcial: distinta de la completa y visible sobre el fondo (3:1). */
  partial: number;
  /** Trazo neutro que llega a 3:1 sobre el fondo: día sin datos y borde de los controles sin vidrio. */
  outline: string;
};
/** Una paleta es completa: siempre define los dos modos. El modo (Sistema/Claro/Oscuro) se elige aparte. */
export type BrandPalette = Record<ColorScheme, PaletteScheme>;

const champagne = { heroFrom: '#DCCBA3', heroTo: '#A8935F', onHero: '#1A1710', action: '#C9B68A', onAction: '#1A1710' } as const;

/** Azul nocturno: fondo frío y profundo, champagne como única luz cálida. */
export const azulNocturno = {
  dark: {
    colors: {
      ...champagne,
      bg: '#090D15',
      surface: '#17202D',
      elevated: '#253041',
      border: 'rgba(255,255,255,0.08)',
      text: '#F4F4F5',
      textMuted: '#A9B2C2',
      accent: '#C9B68A',
      accentSoft: 'rgba(201,182,138,0.11)',
      onAccent: '#1A1710',
      error: '#F2978E',
      errorSoft: 'rgba(242,151,142,0.12)',
      field: '#253041',
      fieldBorder: 'rgba(255,255,255,0.06)',
    },
    chart: ['#C9B68A', '#7FA3C9', '#A99BD6', '#D08C6A', '#6FB3AA', '#8E8E96'],
    intensity: ['#17202D', '#505354', '#777366', '#A09478', '#C9B68A'],
    glow: '34,50,72',
    low: '21,31,46',
    band: '21,29,41',
    bandTextMuted: '#A9B2C2',
    accentStrong: '#C9B68A',
    fieldLight: { sheen: '46,59,79', base: '37,48,65', deep: '32,42,57', glow: '201,182,138' },
    partial: 0.6,
    outline: 'rgba(169,178,194,0.6)',
  },
  // Las tarjetas son más claras que el fondo, sin llegar a blanco.
  light: {
    colors: {
      ...champagne,
      bg: '#E3E8EF',
      surface: '#F6F8FB',
      elevated: '#C9D2DF',
      border: '#C2CCD9',
      text: '#141A24',
      textMuted: '#4C5563',
      accent: '#66552E',
      accentSoft: 'rgba(201,182,138,0.28)',
      onAccent: '#FFFFFF',
      error: '#932A22',
      errorSoft: 'rgba(147,42,34,0.09)',
      field: '#F9FBFD',
      fieldBorder: '#C6CFDB',
    },
    chart: ['#66552E', '#3F6A96', '#6B5BA8', '#A3573A', '#2F7A72', '#6A6A72'],
    intensity: ['#D6DDE7', '#BDB28E', '#9A8A62', '#7E6D42', '#66552E'],
    glow: '211,222,238',
    low: '216,225,238',
    band: '213,223,238',
    bandTextMuted: '#4C5563',
    accentStrong: '#574825',
    fieldLight: { sheen: '253,254,255', base: '249,251,253', deep: '238,242,248', glow: '201,182,138' },
    partial: 0.75,
    outline: 'rgba(76,85,99,0.76)',
  },
} as const satisfies BrandPalette;

/** La identidad vigente. Otra paleta se suma como otro `BrandPalette`; no hay selector todavía (#1013). */
export const basePalette = azulNocturno;

export const palette = { dark: basePalette.dark.colors, light: basePalette.light.colors } as const;

export type ColorToken = keyof PaletteColors;

/**
 * Grafito + champagne, la paleta que Web sigue mostrando. Congelada: Web adopta la identidad en M9.4.
 * Mobile no la usa.
 */
export const webPalette = {
  dark: {
    bg: '#09090B',
    surface: '#18181B',
    elevated: '#27272A',
    border: 'rgba(255,255,255,0.08)',
    text: '#F4F4F5',
    textMuted: '#9F9FA9',
    accent: '#C9B68A',
    accentSoft: 'rgba(201,182,138,0.16)',
    onAccent: '#1A1710',
    heroFrom: '#DCCBA3',
    heroTo: '#A8935F',
    onHero: '#1A1710',
    error: '#E5736B',
    errorSoft: 'rgba(229,115,107,0.14)',
    // Campos (inputs, buscador, accesos de Rápido) y relleno de la acción principal (22/11).
    field: '#27272A',
    fieldBorder: 'rgba(255,255,255,0.06)',
    action: '#C9B68A',
    onAction: '#1A1710',
  },
  light: {
    bg: '#F3F1EC',
    surface: '#E9E3D6',
    elevated: '#DFD8C8',
    border: '#D8D0BF',
    text: '#18181B',
    textMuted: '#5A5A62',
    accent: '#705F36',
    accentSoft: 'rgba(201,182,138,0.32)',
    onAccent: '#FFFFFF',
    heroFrom: '#DCCBA3',
    heroTo: '#A8935F',
    onHero: '#1A1710',
    error: '#B4392F',
    errorSoft: 'rgba(180,57,47,0.10)',
    // Campos casi blancos y cálidos sobre el fondo, con borde fino; la acción principal en champagne con texto oscuro
    // (#705F36 queda para texto e íconos). 22/11.
    field: '#FAF8F4',
    fieldBorder: '#E3DDD0',
    action: '#C9B68A',
    onAction: '#1A1710',
  },
} as const satisfies Record<ColorScheme, Record<string, string>>;

/**
 * Colores de rutina (C4): identidad mediante tira/punto, nunca acento de acciones o estados.
 * Amarillo y arena claros se oscurecieron con el mismo matiz para llegar a 3:1 sobre el fondo (30/12/2026).
 */
export const routinePalette = {
  light: {
    violet: '#6B5BA8', indigo: '#4A5694', blue: '#3F6A96', cyan: '#2F7A72',
    green: '#5E7346', yellow: '#9A7420', orange: '#A3573A', rose: '#9C4A6B',
    sand: '#8F7F56', stone: '#8A7F72', slate: '#5B6B7A', graphite: '#3F3F46',
  },
  dark: {
    violet: '#A99BD6', indigo: '#8E97D0', blue: '#7FA3C9', cyan: '#6FB3AA',
    green: '#9DB07F', yellow: '#D4B26A', orange: '#D08C6A', rose: '#CF8AA6',
    sand: '#DCCBA3', stone: '#B8AC9C', slate: '#9AAABB', graphite: '#A1A1AA',
  },
} as const;

/** Web conserva los tonos claros anteriores de amarillo y arena, iguales a su CSS, hasta M9.4. */
export const webRoutinePalette = {
  ...routinePalette,
  light: { ...routinePalette.light, yellow: '#B08A3E', sand: '#A8935F' },
} as const;

export const chart = { dark: basePalette.dark.chart, light: basePalette.light.chart } as const;

export const intensity = { dark: basePalette.dark.intensity, light: basePalette.light.intensity } as const;

/**
 * Tipografía: SF Pro (fuente del sistema en iOS). En Android cae en Roboto,
 * en web en la fuente del sistema. Hanken Grotesk solo vive en el logotipo (SVG).
 * Tamaños = estilos de texto de iOS, en pt.
 */
export const typeScale = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -0.4 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.4 },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.4 },
  subheadline: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.2 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.1 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: 0 },
  /** Número destacado: solo el número principal de una hoja o un héroe (kcal de una comida, valor que se carga). Siempre tabular. */
  heroNumber: { fontSize: 56, lineHeight: 64, fontWeight: '700', letterSpacing: -0.6 },
} as const;

export type TypeStyle = keyof typeof typeScale;

/** Radios (pt/px). Sistema 77 B · Equilibrado. */
export const radius = {
  card: 20,
  inner: 12, // filas de series y elementos dentro de una tarjeta
  button: 14,
  chip: 10,
  input: 12,
  sheet: 28, // hojas modales (bottom sheet), esquinas superiores
  tabBar: 26, // barra de pestañas flotante
  full: 999, // avatares, botones circulares flotantes
} as const;

/** Escala de espacios: todo múltiplo de 4. Nada fuera de esta lista. */
export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

/** Medidas de layout del sistema 77 B. */
export const layout = {
  screenPadding: 16,
  cardPadding: 18, // única excepción a la escala, a propósito (aire interno de tarjeta)
  blockGap: 12,
  rowHeight: 44,
  buttonHeight: 50,
  inputHeight: 48,
  chipHeight: 34,
  tabBarHeight: 62,
  tabBarInset: 16, // separación de la barra flotante a los bordes
  minTouch: 44,
} as const;

/** Vidrio (imitación para Android/web; en iOS 26 usar el vidrio del sistema). */
export const glass = {
  dark: { fill: 'rgba(37,48,65,0.55)', border: 'rgba(255,255,255,0.12)', highlight: 'rgba(255,255,255,0.14)', blur: 22 },
  light: { fill: 'rgba(255,255,255,0.62)', border: 'rgba(255,255,255,0.90)', highlight: 'rgba(255,255,255,0.90)', blur: 22 },
} as const;

/** Movimiento · 80 B · Nativo: resortes suaves sin rebote visible. */
export const motion = {
  duration: { fast: 200, base: 300, slow: 450 },
  /** Curva para animaciones por tiempo (fundidos, colores). */
  easing: [0.2, 0, 0, 1] as const,
  /** Resorte para movimientos (entrar, presionar, expandir). Amortiguación ~0,9: sin rebote visible. */
  spring: { damping: 28, stiffness: 240, mass: 1 },
  pressScale: 0.95,
} as const;

/**
 * Vibración · 80 B. Nombre del evento → tipo de vibración.
 * (La implementación con expo-haptics está en mobile/haptics.ts.)
 */
export const hapticsMap = {
  stepperChange: 'selection', // cambiar peso o reps
  setComplete: 'impactMedium', // terminar una serie
  restEnd: 'impactHeavy', // fin del descanso
  personalRecord: 'success', // récord
  workoutComplete: 'success', // terminar entrenamiento
  systemError: 'error', // falla de sync, pago, etc.
} as const;

export type HapticEvent = keyof typeof hapticsMap;
