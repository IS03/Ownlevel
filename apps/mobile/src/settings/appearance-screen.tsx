import { startTransition, useOptimistic, useState, type PropsWithChildren, type ReactNode } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, View, useColorScheme, useWindowDimensions } from 'react-native';
import {
  AppIcon, AppText, Button, PressFeedback, ThemeScope, accentOf, accents, appIconSize, brandTokens, defaultAppearance, depths, fonts, glassLevels, paletteAccents, palettes,
  radius, spacing, useOwnlevelTheme, type AccentId, type Appearance, type DepthId, type FontId, type GlassId, type PaletteId, type ThemeMode,
} from '@/design-system';
import { useSystemReduction } from '@/design-system/glass';
import { resolveThemeMode } from '@/design-system/theme';
import { haptics } from '@/platform/haptics';
import { AppearancePreview, PaletteMiniature } from './appearance-preview';
import { EditorialScreen, ScreenTitle } from './editorial';
import { SettingsSegmented } from './native-segmented';

const modes: { value: ThemeMode; label: string }[] = [{ value: 'system', label: 'Sistema' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }];
const keys = <T extends string>(options: Record<T, unknown>) => Object.keys(options) as T[];
const named = <T extends string>(options: Record<T, { name: string }>) => keys(options).map(value => ({ value, label: options[value].name }));
const depthOptions = named<DepthId>(depths), glassOptions = named<GlassId>(glassLevels);

/** One line for the row in Ajustes. */
export function appearanceSummary({ palette }: Appearance, mode: ThemeMode): string {
  return `${palettes[palette].name} · ${mode === 'system' ? 'modo del sistema' : mode === 'dark' ? 'modo oscuro' : 'modo claro'}`;
}

function Section({ title, value, note, children }: PropsWithChildren<{ title: string; value?: string; note?: ReactNode }>) {
  return <View style={styles.section}>
    <View style={styles.heading}>
      <AppText accessibilityRole="header" variant="headline">{title}</AppText>
      {value ? <AppText muted variant="subheadline">{value}</AppText> : null}
    </View>
    {children}
    {note ? <AppText muted variant="footnote">{note}</AppText> : null}
  </View>;
}

/** A choice that is seen before it is read: a ring around the chosen one, and its check, never the color alone. */
function Option({ label, selected, onPress, style, round = false, children }: PropsWithChildren<{ label: string; selected: boolean; onPress: () => void; style?: object; round?: boolean }>) {
  const { colors } = useOwnlevelTheme();
  return <PressFeedback variant="control" radius={round ? radius.full : radius.card} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: selected }}
    onPress={() => { if (!selected) { haptics.selection(); onPress(); } }}
    style={[round ? styles.round : styles.option, { borderColor: selected ? colors.primary : 'transparent' }, style]}>{children}</PressFeedback>;
}

function Carousel({ label, start = 0, children }: PropsWithChildren<{ label: string; start?: number }>) {
  // Opens with the chosen one in sight; from then on it only moves with the finger.
  const [contentOffset] = useState({ x: start, y: 0 });
  return <ScrollView horizontal contentOffset={contentOffset} accessibilityRole="radiogroup" accessibilityLabel={label} showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.track}>{children}</ScrollView>;
}

function Swatch({ selected }: { selected: boolean }) {
  const { colors, scheme } = useOwnlevelTheme();
  // The outline keeps a pale accent visible on a pale background.
  return <View style={[styles.swatch, { backgroundColor: colors.action, borderColor: scheme.outline }]}>{selected ? <AppIcon name="checkmark" color={colors.onAction} size={appIconSize.inline} /> : null}</View>;
}

/**
 * Ajustes → Apariencia (#1046, C5). Every choice applies at once in the whole app and is saved on this device; nothing is reloaded or
 * remounted, so a running workout, its rest and what was being written stay as they were.
 *
 * This screen answers the tap in the same frame; the tabs mounted behind it follow in a transition, so repainting all of them never
 * holds the finger.
 */
export function AppearanceSettingsScreen() {
  const { appearance, mode, setAppearance, setMode } = useOwnlevelTheme(), system = useColorScheme();
  const [shown, show] = useOptimistic({ appearance, mode }, (current, next: { appearance?: Partial<Appearance>; mode?: ThemeMode }) =>
    ({ appearance: { ...current.appearance, ...next.appearance }, mode: next.mode ?? current.mode }));
  const choose = (next: { appearance?: Partial<Appearance>; mode?: ThemeMode }) => startTransition(() => {
    show(next);
    if (next.appearance) setAppearance(next.appearance);
    if (next.mode) setMode(next.mode);
  });
  return <ThemeScope appearance={shown.appearance} mode={resolveThemeMode(shown.mode, system)}>
    <Choices mode={shown.mode} setMode={next => choose({ mode: next })} setAppearance={next => choose({ appearance: next })}
      reset={() => choose({ appearance: defaultAppearance, mode: 'system' })} />
  </ThemeScope>;
}

function Choices({ mode, setMode, setAppearance, reset: restore }: { mode: ThemeMode; setMode: (mode: ThemeMode) => void; setAppearance: (patch: Partial<Appearance>) => void; reset: () => void }) {
  const { appearance, colors, persistenceFailed } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions(), large = fontScale > 1.3, tile = large ? 168 : 112;
  const systemSolid = useSystemReduction() === true;
  const accent = accentOf(appearance);
  const chooseAccent = (id: AccentId) => setAppearance({ accents: { ...appearance.accents, [appearance.palette]: id } });
  const reset = () => Alert.alert('¿Restaurar la apariencia?', 'Vuelven Azul nocturno con Champagne, el modo del sistema, la tipografía Sistema, el fondo Normal y el vidrio del sistema. Tus datos no cambian.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Restaurar', onPress: restore },
  ]);
  return <EditorialScreen>
    <ScreenTitle>Apariencia</ScreenTitle>
    <AppearancePreview />
    <Section title="Modo"><SettingsSegmented accessibilityLabel="Modo" options={modes} value={mode} onChange={setMode} /></Section>
    <Section title="Paleta" value={palettes[appearance.palette].name}>
      <Carousel label="Paleta" start={Math.max(0, keys<PaletteId>(palettes).indexOf(appearance.palette) - 1) * (tile + spacing.xs)}>{keys<PaletteId>(palettes).map(id => <Option key={id} label={palettes[id].name} selected={id === appearance.palette} onPress={() => setAppearance({ palette: id })}
        style={{ width: tile }}>
        <ThemeScope appearance={{ palette: id }}><PaletteMiniature /></ThemeScope>
        <AppText muted={id !== appearance.palette} variant="footnote" style={styles.caption}>{palettes[id].name}</AppText>
      </Option>)}</Carousel>
    </Section>
    <Section title="Acento" value={accents[accent].name}>
      <Carousel label="Acento">{paletteAccents[appearance.palette].map(id => <Option key={id} round label={accents[id].name} selected={id === accent} onPress={() => chooseAccent(id)}>
        <ThemeScope appearance={{ accents: { [appearance.palette]: id } }}><Swatch selected={id === accent} /></ThemeScope>
      </Option>)}</Carousel>
    </Section>
    <Section title="Tipografía" note={Platform.OS === 'ios' ? 'Los títulos de arriba, la barra de pestañas y los menús de iOS conservan la suya.' : undefined}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Tipografía" style={[styles.fonts, large && styles.column]}>
        {keys<FontId>(fonts).map(id => <Option key={id} label={fonts[id].name} selected={id === appearance.font} onPress={() => setAppearance({ font: id })}
          style={[styles.font, !large && styles.fill, { backgroundColor: colors.surface }]}>
          <ThemeScope appearance={{ font: id }}>
            <AppText variant="title1">Aa</AppText>
            <AppText muted={id !== appearance.font} variant="footnote">{fonts[id].name}</AppText>
          </ThemeScope>
        </Option>)}
      </View>
    </Section>
    <Section title="Profundidad del fondo" note="El entrenamiento en curso conserva un fondo liso."><SettingsSegmented accessibilityLabel="Profundidad del fondo" options={depthOptions} value={appearance.depth} onChange={depth => setAppearance({ depth })} /></Section>
    {/* Only iOS draws glass and blur; elsewhere the controls are already solid. */}
    {Platform.OS === 'ios' ? <Section title="Transparencia de los controles"
      note={systemSolid ? 'Tenés activada «Reducir transparencia» en iOS: los controles se ven sólidos con cualquier opción.' : 'La barra de pestañas la dibuja iOS y sigue su ajuste «Reducir transparencia».'}>
      <SettingsSegmented accessibilityLabel="Transparencia de los controles" options={glassOptions} value={appearance.glass} onChange={glass => setAppearance({ glass })} disabled={systemSolid} />
    </Section> : null}
    <View style={styles.reset}>
      {persistenceFailed ? <AppText accessibilityLiveRegion="polite" muted variant="footnote">El cambio se ve, pero no pudimos guardarlo en este dispositivo.</AppText> : null}
      <Button label="Restaurar apariencia predeterminada" onPress={reset} variant="quiet" />
    </View>
  </EditorialScreen>;
}

const EDGE = brandTokens.layout.screenPadding;
const styles = StyleSheet.create({
  section: { gap: spacing.md }, heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: spacing.md },
  bleed: { marginHorizontal: -EDGE }, track: { paddingHorizontal: EDGE - 4, gap: spacing.xs },
  option: { borderWidth: 2, borderRadius: radius.card, padding: 4, gap: spacing.xs }, caption: { textAlign: 'center', paddingBottom: 2 },
  round: { borderWidth: 2, borderRadius: radius.full, padding: 4 }, swatch: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  fonts: { flexDirection: 'row', gap: spacing.sm }, column: { flexDirection: 'column' }, fill: { flex: 1 }, font: { alignItems: 'center', paddingVertical: spacing.md },
  reset: { alignItems: 'center', gap: spacing.sm },
});
