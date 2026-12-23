import { useState } from 'react';
import { AccessibilityInfo, Platform, Share, View } from 'react-native';
import { useMobileAuth } from '@/auth';
import { iosVariant } from '@/config/ios-variant';
import { AppText, Button, brandTokens } from '@/design-system';
import { integrationActionCopy, integrationActionUrl, integrationActionsByDomain } from '@/integrations/action-copy';
import type { IntegrationActionId } from '@/integrations/catalog';
import {
  addQuickAction,
  ELIGIBLE_QUICK_ACTIONS,
  moveQuickAction,
  QUICK_ACTION_LIMIT,
  quickActionItems,
  removeQuickAction,
  type QuickActionId,
} from '@/integrations/quick-actions';
import { useQuickActions } from '@/integrations/quick-actions-storage';
import { EditorialScreen, ScreenTitle, useEditorialLayout } from './editorial';
import { SettingIconButton, SettingLine, SettingSection } from './setting-rows';

/** The section is built and tested, and stays hidden until F2.2b publishes the icon menu: no action that does not exist yet. */
const SHOW_QUICK_ACTIONS = false;

const { space } = brandTokens;

function ShortcutLinks({ scheme }: { scheme: string }) {
  const [failed, setFailed] = useState<IntegrationActionId | null>(null);
  const share = async (id: IntegrationActionId) => {
    setFailed(null);
    const url = integrationActionUrl(id, scheme);
    try {
      await Share.share(Platform.OS === 'ios' ? { url } : { message: url });
    } catch {
      setFailed(id);
      AccessibilityInfo.announceForAccessibility('No pudimos abrir Compartir. Probá de nuevo.');
    }
  };
  return (
    <SettingSection title="Atajos y enlaces">
      <AppText muted>Cada acción tiene un enlace que abre OWNLEVEL en ese lugar.</AppText>
      <View style={{ gap: space.xs, paddingTop: space.xs }}>
        <AppText accessibilityRole="header" variant="headline">Cómo usarlos en Atajos</AppText>
        <AppText>1. Tocá compartir en la acción que quieras y elegí Copiar.</AppText>
        <AppText>2. En la app Atajos, creá un atajo y agregá la acción «Abrir direcciones URL». La encontrás buscando «Abrir URL».</AppText>
        <AppText>3. Pegá el enlace y ponele un nombre al atajo.</AppText>
        <AppText muted variant="footnote">
          Si tenés algo abierto, como un formulario o estos Ajustes, el enlace no te saca de ahí. Volvé a una pestaña y probá de nuevo.
        </AppText>
      </View>
      {integrationActionsByDomain().map(({ domain, actions }) => (
        <View key={domain} style={{ paddingTop: space.md }}>
          <AppText accessibilityRole="header" muted variant="footnote">{domain}</AppText>
          {actions.map(id => {
            const { title, opens, saving } = integrationActionCopy(id);
            return (
              <View key={id} testID={`integration-action-${id}`}>
                <SettingLine>
                  <View accessible accessibilityLabel={`${title}. ${opens} ${saving}`} style={{ flex: 1, gap: space.xxs }}>
                    <AppText variant="headline">{title}</AppText>
                    <AppText muted variant="footnote">{`${opens} ${saving}`}</AppText>
                  </View>
                  <SettingIconButton icon="share" label={`Compartir enlace de ${title}`} onPress={() => void share(id)} />
                </SettingLine>
                {failed === id ? (
                  <AppText accessibilityLiveRegion="polite" muted variant="footnote" style={{ paddingTop: space.xs }}>
                    No pudimos abrir Compartir. Probá de nuevo.
                  </AppText>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </SettingSection>
  );
}

/** In the picker the training favorite is one choice, whatever the menu will call it at each moment. */
const pickerTitle = (id: QuickActionId) => id === 'train.start' ? 'Iniciar o continuar entrenamiento' : integrationActionCopy(id).title;

function QuickActions({ owner, scheme }: { owner: string | undefined; scheme: string }) {
  const { snapshot, store } = useQuickActions(owner);
  // With large text the three controls of a row would squeeze its name until words break: they go below it.
  const { largeText } = useEditorialLayout();
  if (!store) return null;
  if (snapshot.status === 'loading') {
    return <SettingSection title="Acciones rápidas"><AppText muted>Cargando tus acciones</AppText></SettingSection>;
  }
  if (snapshot.status === 'unreadable') {
    return (
      <SettingSection title="Acciones rápidas">
        <AppText muted>No pudimos leer tus acciones rápidas en este iPhone.</AppText>
        <View style={{ alignItems: 'flex-start' }}>
          <Button label="Reintentar" variant="quiet" onPress={() => void store.load()} />
        </View>
      </SettingSection>
    );
  }
  const { favorites } = snapshot;
  const full = favorites.length >= QUICK_ACTION_LIMIT;
  const move = (id: QuickActionId, offset: -1 | 1) => {
    const next = moveQuickAction(favorites, id, offset);
    void store.update(() => next);
    AccessibilityInfo.announceForAccessibility(`${pickerTitle(id)}, ${next.indexOf(id) + 1} de ${next.length}`);
  };
  const rest = ELIGIBLE_QUICK_ACTIONS.filter(id => !favorites.includes(id));
  const preview = quickActionItems(favorites, 'none', scheme);
  return (
    <SettingSection title="Acciones rápidas">
      <AppText muted>Elegí hasta {QUICK_ACTION_LIMIT} para el menú del ícono, en el orden que quieras.</AppText>
      <View style={{ paddingTop: space.xs }}>
        <AppText accessibilityRole="header" muted numeric variant="footnote">{`Elegidas · ${favorites.length} de ${QUICK_ACTION_LIMIT}`}</AppText>
        {favorites.map((id, index) => (
          <View key={id} testID={`quick-action-${id}`}>
            <SettingLine stacked={largeText} testID={`quick-action-line-${id}`}>
              <AppText variant="headline" style={largeText ? undefined : { flex: 1 }}>{pickerTitle(id)}</AppText>
              <View style={{ flexDirection: 'row', gap: space.xs }}>
                <SettingIconButton icon="chevronUp" label={`Subir ${pickerTitle(id)}`} disabled={index === 0} onPress={() => move(id, -1)} />
                <SettingIconButton icon="chevronDown" label={`Bajar ${pickerTitle(id)}`} disabled={index === favorites.length - 1} onPress={() => move(id, 1)} />
                <SettingIconButton icon="close" label={`Quitar ${pickerTitle(id)}`} onPress={() => void store.update(current => removeQuickAction(current, id))} />
              </View>
            </SettingLine>
          </View>
        ))}
      </View>
      {rest.length ? (
        <View style={{ paddingTop: space.md }}>
          <AppText accessibilityRole="header" muted variant="footnote">Para agregar</AppText>
          {full ? <AppText muted variant="footnote" style={{ paddingTop: space.xs }}>Ya elegiste {QUICK_ACTION_LIMIT}. Quitá una para agregar otra.</AppText> : null}
          {rest.map(id => (
            <SettingLine key={id}>
              <AppText variant="headline" muted={full} style={{ flex: 1 }}>{pickerTitle(id)}</AppText>
              <SettingIconButton icon="plus" label={`Agregar ${pickerTitle(id)}`} disabled={full} onPress={() => void store.update(current => addQuickAction(current, id))} />
            </SettingLine>
          ))}
        </View>
      ) : null}
      <View testID="quick-actions-preview" style={{ paddingTop: space.md }}>
        <AppText accessibilityRole="header" muted variant="footnote">Así va a quedar el menú</AppText>
        {preview.length ? preview.map(item => <SettingLine key={item.id}><AppText style={{ flex: 1 }}>{item.title}</AppText></SettingLine>)
          : <AppText muted style={{ paddingTop: space.xs }}>Sin acciones elegidas, el menú no muestra ninguna de OWNLEVEL.</AppText>}
        <AppText muted variant="footnote" style={{ paddingTop: space.sm }}>
          {favorites.includes('train.start') ? 'Con un entrenamiento en curso, «Continuar entrenamiento» pasa al primer lugar. ' : ''}
          iOS decide cuántas muestra.
        </AppText>
      </View>
      {snapshot.persistenceFailed ? (
        <AppText accessibilityLiveRegion="polite" muted variant="footnote">El cambio se ve, pero no pudimos guardarlo en este iPhone.</AppText>
      ) : null}
    </SettingSection>
  );
}

export function IntegrationsSettingsScreen({ showQuickActions = SHOW_QUICK_ACTIONS }: { showQuickActions?: boolean }) {
  const { session } = useMobileAuth();
  const scheme = iosVariant().scheme;
  return (
    <EditorialScreen>
      <ScreenTitle>Integraciones</ScreenTitle>
      {showQuickActions ? <QuickActions owner={session?.user.id} scheme={scheme} /> : null}
      <ShortcutLinks scheme={scheme} />
      <SettingSection title="Seguridad">
        <AppText>Para usar un enlace tenés que tener la sesión iniciada.</AppText>
        <AppText>Un enlace nunca guarda datos: abre la app y confirmás vos.</AppText>
        <AppText>Otra cuenta no hereda tus acciones.</AppText>
      </SettingSection>
    </EditorialScreen>
  );
}
