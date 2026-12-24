import { useEffect, useState } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';
import { useMobileAuth } from '@/auth';
import { iosVariant } from '@/config/ios-variant';
import { AppSheet, AppText, Button, ListGroup, ListRow, TransientNotice, brandTokens, useOwnlevelTheme } from '@/design-system';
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
import { copyText } from '@/platform/clipboard';
import { EditorialScreen, ScreenTitle, useEditorialLayout } from './editorial';
import { SettingIconButton, SettingLine, SettingSection } from './setting-rows';

/** The section is built and tested, and stays hidden until F2.2b publishes the icon menu: no action that does not exist yet. */
const SHOW_QUICK_ACTIONS = false;

const { space } = brandTokens;

/** How long «Enlace copiado» stays. */
const NOTICE_MS = 2200;

const STEPS = [
  'Tocá una acción de la lista para copiar su enlace.',
  'En la app Atajos, creá un atajo y agregá «Abrir direcciones URL». La encontrás buscando «Abrir URL».',
  'Pegá el enlace y ponele un nombre.',
];

function HowToSheet({ onClose }: { onClose: () => void }) {
  const { colors } = useOwnlevelTheme();
  return (
    <AppSheet closeLabel="Cerrar" onClose={onClose} style={{ backgroundColor: colors.background }} testID="integrations-how-to">
      <ScrollView contentContainerStyle={{ gap: space.lg, padding: space.xl, paddingBottom: space.xxxl }} showsVerticalScrollIndicator={false}>
        <AppText accessibilityRole="header" variant="title2">Cómo usarlo en Atajos</AppText>
        {STEPS.map((step, index) => (
          <View accessible accessibilityLabel={`${index + 1}. ${step}`} key={step} style={{ flexDirection: 'row', gap: space.md }}>
            <AppText muted numeric variant="headline">{index + 1}</AppText>
            <AppText style={{ flex: 1 }}>{step}</AppText>
          </View>
        ))}
        <AppText muted variant="footnote">Con un formulario o estos Ajustes abiertos, el enlace no te saca de ahí: volvé a una pestaña y probá de nuevo.</AppText>
      </ScrollView>
    </AppSheet>
  );
}

/** One card per part of the app; a row is an action, and tapping it copies its link. */
function ShortcutLinks({ onCopy }: { onCopy: (id: IntegrationActionId) => void }) {
  const [howTo, setHowTo] = useState(false);
  return (
    <View style={{ gap: space.xl }}>
      <View style={{ gap: space.md }}>
        <AppText muted>Tocá una acción para copiar su enlace. No guarda nada solo: confirmás vos.</AppText>
        <ListGroup compact>
          <ListRow accessibilityHint="Abre los pasos" icon="info" onPress={() => setHowTo(true)} testID="integrations-how-to-row" title="Cómo usarlo en Atajos" />
        </ListGroup>
      </View>
      {integrationActionsByDomain().map(({ domain, actions }) => (
        <View key={domain} style={{ gap: space.sm }}>
          <AppText accessibilityRole="header" muted variant="footnote">{domain}</AppText>
          <ListGroup compact>
            {actions.map(id => {
              const { icon, title } = integrationActionCopy(id);
              return <ListRow accessibilityHint="Copia el enlace para usarlo en Atajos" chevron={false} icon={icon} key={id} onPress={() => onCopy(id)} testID={`integration-action-${id}`} title={title} />;
            })}
          </ListGroup>
        </View>
      ))}
      <AppText muted variant="footnote">Los enlaces solo funcionan con tu sesión iniciada.</AppText>
      {howTo ? <HowToSheet onClose={() => setHowTo(false)} /> : null}
    </View>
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
  // `count` restarts the notice, and says it again, when another link is copied while it is up.
  const [notice, setNotice] = useState<{ count: number; message: string } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  const copy = (id: IntegrationActionId) => {
    let message = 'Enlace copiado';
    try { copyText(integrationActionUrl(id, scheme)); } catch { message = 'No pudimos copiar el enlace. Probá de nuevo.'; }
    setNotice(current => ({ count: (current?.count ?? 0) + 1, message }));
  };
  return (
    <>
      <EditorialScreen>
        <ScreenTitle>Integraciones</ScreenTitle>
        {showQuickActions ? <QuickActions owner={session?.user.id} scheme={scheme} /> : null}
        <ShortcutLinks onCopy={copy} />
      </EditorialScreen>
      {notice ? <TransientNotice announce announceKey={notice.count} message={notice.message} onDismiss={() => setNotice(null)} state={notice.message === 'Enlace copiado' ? 'done' : 'info'} testID="integrations-notice" /> : null}
    </>
  );
}
