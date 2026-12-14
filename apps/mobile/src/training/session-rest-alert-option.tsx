import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { AppText, Button } from '@/design-system';
import { restAlertStatus } from './session-rest-alert';

type Permission = Awaited<ReturnType<typeof restAlertStatus>> | 'unavailable';

export function useRestAlertPermission() {
  const [status, setStatus] = useState<Permission>();
  const [loading, setLoading] = useState(false);
  const revision = useRef(0);
  const requesting = useRef(false);
  const read = useCallback((request: boolean) => {
    if (requesting.current && !request) return;
    const current = ++revision.current;
    const publish = (next: Permission) => { if (current === revision.current) setStatus(next); };
    void restAlertStatus(request).then(publish, () => publish('unavailable')).finally(() => {
      if (request) {
        requesting.current = false;
        if (current === revision.current) setLoading(false);
      }
    });
  }, []);
  const request = () => {
    if (requesting.current) return;
    requesting.current = true;
    setLoading(true);
    read(true);
  };
  const invalidate = useCallback(() => { revision.current++; }, []);
  useEffect(() => {
    read(false);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') read(false); });
    return () => { invalidate(); subscription.remove(); };
  }, [invalidate, read]);
  return {
    status, loading, request,
    openSettings: () => {
      const current = revision.current;
      void Linking.openSettings().catch(() => { if (current === revision.current) setStatus('unavailable'); });
    },
  };
}

export function RestAlertOption({ permission }: { permission?: ReturnType<typeof useRestAlertPermission> } = {}) {
  return permission ? <RestAlertControl permission={permission} /> : <IndependentRestAlert />;
}

function IndependentRestAlert() {
  const permission = useRestAlertPermission();
  return <RestAlertControl permission={permission} />;
}

function RestAlertControl({ permission: { status, loading, request, openSettings } }: { permission: ReturnType<typeof useRestAlertPermission> }) {
  if (!status) return null;
  if (status === 'enabled') return <AppText muted variant="footnote">Este dispositivo permite los avisos de descanso.</AppText>;
  if (status === 'unavailable') return <AppText muted variant="footnote">El aviso no está disponible en este dispositivo.</AppText>;
  return <Button label={status === 'settings' ? 'Configurar avisos' : 'Avisarme con la pantalla bloqueada'} variant="quiet" loading={loading}
    onPress={status === 'settings' ? openSettings : request} />;
}
