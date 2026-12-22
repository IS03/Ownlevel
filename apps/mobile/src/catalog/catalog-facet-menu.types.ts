export type CatalogFacetMenuProps<T extends string> = {
  /** Nombre de la faceta: es lo que muestra el botón sin nada elegido. */
  title: string;
  options: readonly { value: T; label: string }[];
  selected: readonly T[];
  onToggle: (value: T) => void;
  onClear: () => void;
};

/** «Grupo», «Pecho», «Pecho +1»: el valor elegido a la vista, corto aunque haya varios. */
export function facetLabel<T extends string>({ title, options, selected }: Pick<CatalogFacetMenuProps<T>, 'title' | 'options' | 'selected'>): string {
  const labels = options.filter((option) => selected.includes(option.value)).map((option) => option.label);
  return labels.length ? `${labels[0]}${labels.length > 1 ? ` +${labels.length - 1}` : ''}` : title;
}

/** Lo que lee VoiceOver: todas las opciones elegidas, no el resumen. */
export function facetAccessibilityLabel<T extends string>({ title, options, selected }: Pick<CatalogFacetMenuProps<T>, 'title' | 'options' | 'selected'>): string {
  const labels = options.filter((option) => selected.includes(option.value)).map((option) => option.label);
  return `${title}: ${labels.length ? labels.join(', ') : 'todos'}`;
}
