import * as Application from 'expo-application';
import { openLegal } from '@/platform/legal';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { useMobileAuth } from '@/auth';
import { AppText, Button, Heading, PressFeedback, SkeletonBlock, UnavailableState, radius, useOwnlevelTheme, Skeleton } from '@/design-system';
import { useHapticsPreference } from '@/platform/haptics';
import { useMealMomentBands } from '@/nutrition/moment-bands-provider';
import { bandsSummary } from './meal-moments-screen';
import { appearanceSummary } from './appearance-screen';
import { AccountAvatar } from './account-avatar';
import { CountingNumber, EditorialRow, EditorialScreen, Reveal } from './editorial';
import { stageNames } from './settings-model';
import { useSettingsOverview } from './use-settings-overview';
import { useNoticePreferences } from '@/notices/notice-preferences';
import { noticesSummary } from './notices-model';
import { useHomePreferences } from '@/home/home-preferences-storage';
import { homeSummary } from './home-settings-screen';
import { CATALOG_ATTRIBUTION, catalogEnabled } from '@/catalog/catalog-feature';

export function appVersionLabel() {
  const version = Application.nativeApplicationVersion ?? Constants.expoConfig?.version;
  const build = Application.nativeBuildVersion;
  return version ? `OWNLEVEL ${version}${build ? ` (${build})` : ''}` : 'OWNLEVEL';
}
export function SettingsScreen() {
  const router = useRouter();
  const { session } = useMobileAuth();
  const notices = useNoticePreferences(session?.user.id);
  const homePreferences = useHomePreferences(session?.user.id).snapshot;
  const { appearance, colors, mode } = useOwnlevelTheme();
  const haptics = useHapticsPreference();
  const overview = useSettingsOverview();
  const moments = useMealMomentBands();
  const { configuration, stages, identity, metrics } = overview;
  const config = configuration?.state.config;
  const name = identity?.displayName ?? null;
  const stage = stages?.current;
  const physical = config?.physical.status === 'ok' ? config.physical.data : null;
  const energy = config?.energy.status === 'ok' ? config.energy.data : null;
  const plan = config?.plan.status === 'ok' ? config.plan.data : null;
  const date = stages?.today ?? config?.today;
  const weekday = date ? new Date(`${date}T12:00:00Z`).getUTCDay() || 7 : null;
  const kcal =
    (stage?.weekdays ?? plan?.weekdays)?.find((d) => d.weekday === weekday)?.calorieTargetKcal ??
    null;
  const summary = (children: ReactNode) =>
    !config ? (
      configuration?.state.readError ? (
        <AppText muted>No disponible ahora</AppText>
      ) : (
        <Skeleton style={{ width: '100%' }}><SkeletonBlock height={18} width="65%" /></Skeleton>
      )
    ) : (
      children
    );
  // A denied read closes the summaries; Cuenta stays reachable, since signing out may be what fixes it.
  if (overview.denied) return (
    <EditorialScreen>
      <Heading>Ajustes</Heading>
      <UnavailableState title="Necesitás iniciar sesión de nuevo" description="No mostramos tus datos hasta revalidar la sesión."
        action={<Button label="Reintentar" onPress={overview.retry} />} />
      <EditorialRow large title="Cuenta" onPress={() => router.push('/settings/account')}>Cerrar sesión o eliminar la cuenta</EditorialRow>
    </EditorialScreen>
  );
  return (
    <EditorialScreen>
      {/* Only who you are: your name and your photo (which opens Cuenta). The plan lives in its own row below. */}
      <Reveal>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          {overview.identityLoading && !identity ? (
            <Skeleton label="Cargando tu nombre" style={{ flex: 1 }}><SkeletonBlock height={41} width="60%" /></Skeleton>
          ) : (
            <Heading style={{ flex: 1 }}>{name ?? 'Ajustes'}</Heading>
          )}
          <PressFeedback
            variant="control"
            radius={radius.full}
            accessibilityRole="button"
            accessibilityLabel="Cuenta"
            onPress={() => router.push('/settings/account')}
          >
            <AccountAvatar name={name} size={44} />
          </PressFeedback>
        </View>
      </Reveal>
      <View>
        {[
          <EditorialRow
            key="plan"
            large
            title="Plan"
            onPress={() => router.push('/settings/stages')}
          >
            {summary(
              <>
                <AppText style={{ color: colors.primary }}>
                  {stage?.kind ? stageNames[stage.kind] : 'Plan'} ·{' '}
                </AppText>
                <CountingNumber value={kcal} />
                {kcal === null ? null : <AppText style={{ color: colors.primary }}> kcal</AppText>}
              </>,
            )}
          </EditorialRow>,
          <EditorialRow
            key="energy"
            large
            title="Energía"
            onPress={() => router.push('/settings/energy')}
          >
            {summary(
              config?.energy.status === 'unavailable' ? (
                <AppText muted>No disponible ahora</AppText>
              ) : (
                <>
                  <CountingNumber value={energy?.usedBaseKcal ?? null} />
                  {energy?.usedBaseKcal == null ? null : (
                    <AppText style={{ color: colors.primary }}> kcal por día</AppText>
                  )}
                </>
              ),
            )}
          </EditorialRow>,
          <EditorialRow
            key="physical"
            large
            title="Datos físicos"
            onPress={() => router.push('/settings/physical')}
          >
            {summary(
              config?.physical.status === 'unavailable' ? (
                <AppText muted>No disponible ahora</AppText>
              ) : (
                <>
                  <CountingNumber value={physical?.heightCm ?? null} />
                  <AppText style={{ color: colors.primary }}>{physical?.heightCm == null ? ' · ' : ' cm · '}</AppText>
                  <CountingNumber value={physical?.weightKg ?? null} />
                  {physical?.weightKg == null ? null : <AppText style={{ color: colors.primary }}> kg</AppText>}
                </>
              ),
            )}
          </EditorialRow>,
          <EditorialRow
            key="metrics"
            large
            title="Métricas"
            onPress={() => router.push('/settings/metrics')}
          >
            {overview.metricsLoading && !metrics ? (
              <Skeleton style={{ width: '100%' }}><SkeletonBlock height={18} width="65%" /></Skeleton>
            ) : metrics ? (
              metrics.definitions
                .filter((d) => d.isActive)
                .map((d) => d.name)
                .join(', ') || 'Ninguna activa'
            ) : (
              'No disponibles ahora'
            )}
          </EditorialRow>,
          <EditorialRow
            key="nutrition"
            large
            title="Nutrición"
            onPress={() => router.push('/settings/nutrition')}
          >{moments ? `Comidas ${bandsSummary(moments).replace(/^No/u, 'no')}` : 'Balance estimado'}</EditorialRow>,
          <EditorialRow
            key="home"
            large
            title="Inicio"
            onPress={() => router.push('/settings/home')}
          >{homeSummary(homePreferences)}</EditorialRow>,
          <EditorialRow
            key="appearance"
            large
            title="Apariencia"
            onPress={() => router.push('/settings/appearance')}
          >{appearanceSummary(appearance, mode)}</EditorialRow>,
          <EditorialRow
            key="app"
            large
            title="App"
            onPress={() => router.push('/settings/app')}
          >{haptics.enabled ? 'Con vibración' : 'Sin vibración'}</EditorialRow>,
          <EditorialRow
            key="notices"
            large
            title="Avisos"
            onPress={() => router.push('/settings/notices')}
          >{notices.ready ? noticesSummary(notices.preferences) : session ? 'Cargando preferencias' : 'Preferencias no disponibles'}</EditorialRow>,
          // Deep links and, later, App Intents and the icon menu: iOS only.
          ...(Platform.OS === 'ios' ? [<EditorialRow
            key="integrations"
            large
            title="Integraciones"
            onPress={() => router.push('/settings/integrations')}
          >Atajos y enlaces</EditorialRow>] : []),
          <EditorialRow
            key="account"
            large
            title="Cuenta"
            onPress={() => router.push('/settings/account')}
          >{`${session?.user.app_metadata.provider === 'google' ? 'Google' : 'Tu cuenta'} · ${session?.user.email ?? 'Sin email'}`}</EditorialRow>,
        ].map((row, i) => (
          <Reveal key={row.key} index={i + 1}>
            {row}
          </Reveal>
        ))}
      </View>
      {configuration?.state.intent || configuration?.state.phase === 'blocked' ? (
        <EditorialRow
          title="Terminá de confirmar tu cambio"
          onPress={() => {
            const op = configuration.state.intent?.intent.operation;
            if (!configuration.state.intent) void configuration.controller.recover();
            else if (op === 'energy' || op === 'physical') router.push(`/settings/${op}`);
            else configuration.controller.showRecovery();
          }}
        >
          {configuration.state.intent
            ? 'Tu cambio sigue guardado en este teléfono.'
            : 'No pudimos guardar el cambio en este teléfono.'}
        </EditorialRow>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        {__DEV__ ? (
          <PressFeedback
            variant="text"
            accessibilityRole="button"
            accessibilityLabel={`${appVersionLabel()}. Abrir diagnóstico`}
            onPress={() => router.push('/settings/diagnostics')}
            style={{ minHeight: 44, justifyContent: 'center', flex: 1 }}
          >
            <AppText muted variant="footnote">
              {appVersionLabel()}
            </AppText>
          </PressFeedback>
        ) : (
          <AppText muted variant="footnote" style={{ flex: 1 }}>
            {appVersionLabel()}
          </AppText>
        )}
        {(['privacy', 'terms'] as const).map(page => (
          <PressFeedback
            variant="text"
            key={page}
            accessibilityRole="link"
            onPress={() => openLegal(page)}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <AppText muted variant="footnote">
              {page === 'privacy' ? 'Privacidad' : 'Términos'}
            </AppText>
          </PressFeedback>
        ))}
      </View>
      {catalogEnabled() ? (
        <AppText muted variant="caption" testID="settings-catalog-attribution">
          {CATALOG_ATTRIBUTION}
        </AppText>
      ) : null}
    </EditorialScreen>
  );
}
