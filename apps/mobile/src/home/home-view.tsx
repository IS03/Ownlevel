import { createContext, useContext } from 'react';

import { AppText, type AppTextVariant, type SaveTicket } from '@/design-system';

import { homeLayouts, type HomeLayout } from './home-layout';

/** What private mode (D5) covers right now. `body`: weight and measures; `calories`: calories and what gives them away. */
export type HomePrivacy = { body: boolean; calories: boolean };
export type HomeViewOptions = { layout: HomeLayout; privacy: HomePrivacy };

const HomeViewContext = createContext<HomeViewOptions>({ layout: homeLayouts.comfortable, privacy: { body: false, calories: false } });
export const HomeViewProvider = HomeViewContext.Provider;
export const useHomePrivacy = () => useContext(HomeViewContext).privacy;
/** Inicio's vertical rhythm for the density in use (D6). */
export const useHomeLayout = () => useContext(HomeViewContext).layout;

/** Past this text size Compacta would crowd what already wraps: Inicio uses Cómoda. */
export const COMPACT_MAX_FONT_SCALE = 1.3;

export const HIDDEN_VALUE = '••••';
export const HIDDEN_LABEL = 'oculto';

const BODY_UNIT = /^(kg|kgs|kilos?|kilogramos?|lbs?|libras?|cms?|cent[ií]metros?|mm|mil[ií]metros?|in|pulgadas?)$/iu;
const CALORIE_UNIT = /^(k?cal|calor[ií]as?|kilocalor[ií]as?|kj)$/iu;
// Without accents. Naming something private that is not costs a covered figure; the other way round would show it.
const BODY_NAME = /\b(peso|pesaje|cintura|cadera|pecho|torax|busto|cuello|hombros?|(ante)?brazos?|biceps|muslos?|piernas?|gemelos?|pantorrillas?|abdomen|panza|contorno|perimetro|medidas?|talle|imc|masa|grasa corporal)\b/u;
const CALORIE_NAME = /\b(k?cal|calorias?|kilocalorias?|proteinas?|carbos?|carbohidratos?|hidratos|grasas?|macros?|deficit|superavit)\b/u;
/** A metric the user created can hold a weight, a measure, calories or a macro. Nothing marks it as such: its unit or its name says so. */
export function isPrivateMetric({ name, unit }: { name: string; unit?: string | null }, privacy: HomePrivacy): boolean {
  const measure = unit?.trim() ?? '', called = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return (privacy.body && (BODY_UNIT.test(measure) || BODY_NAME.test(called))) || (privacy.calories && (CALORIE_UNIT.test(measure) || CALORIE_NAME.test(called)));
}

/** «Peso: 78,4 kg» → «Peso: guardado» when private mode covers that metric. */
function metricNoticeText(message: string, privacy: HomePrivacy | null): string {
  const cut = message.lastIndexOf(': ');
  if (!privacy || cut < 0) return message;
  const name = message.slice(0, cut), undone = message.endsWith(' · deshecho');
  const value = message.slice(cut + 2).replace(/ · deshecho$/u, '');
  return isPrivateMetric({ name, unit: value.split(/\s/u).at(-1) }, privacy) ? `${name}: ${undone ? 'deshecho' : 'guardado'}` : message;
}
/** «Milanesa · 640 kcal» → «Milanesa» when private mode covers calories. */
const mealNoticeText = (message: string, privacy: HomePrivacy | null) => privacy?.calories ? message.replace(/ · [^·]*kcal$/u, '') : message;
/** The same for what the shared capsule shows, running or done. */
export function coverTicket(ticket: SaveTicket, privacy: HomePrivacy | null): SaveTicket {
  const { figure, detail } = ticket;
  if (!privacy || !figure || !detail) return ticket;
  if (figure.kind === 'meal') return { ...ticket, detail: mealNoticeText(detail, privacy) };
  const text = metricNoticeText(figure.message, privacy);
  // Only a confirmed one may say «guardado».
  return text === figure.message ? ticket : { ...ticket, detail: ticket.state === 'done' ? text : ticket.state === 'pending' ? undefined : figure.name };
}

/** A covered figure: dots on screen and «oculto» for a screen reader, never the number. */
export function HiddenValue({ testID, unit, variant = 'headline' }: { testID?: string; unit?: string; variant?: AppTextVariant }) {
  return <AppText accessibilityLabel={HIDDEN_LABEL} testID={testID} variant={variant}>{unit ? `${HIDDEN_VALUE} ${unit}` : HIDDEN_VALUE}</AppText>;
}
