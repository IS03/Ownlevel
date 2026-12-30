import { useCallback, useState, type ReactElement, type ReactNode } from 'react';
import type { ScrollViewProps } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ScrollHeader, type AppIconName, type ScrollHeaderAction } from '@/design-system';
import { FixedFooterContext } from './fixed-save';

/** ScrollHeader wired to the router: back through the retained stack, or to `fallback` on a cold entry. The route layout hides its native bar. */
export function ScrollHeaderScreen({ title, icon, action, children, compact = false, fallback = '/(tabs)/progress' }: {
  title: string; icon?: AppIconName; action?: ScrollHeaderAction; children: ReactElement<ScrollViewProps>; compact?: boolean; fallback?: Href;
}) {
  const router = useRouter();
  const [footer, setFooter] = useState<ReactNode>(null);
  const register = useCallback((content: ReactNode) => setFooter(content), []);
  return <FixedFooterContext.Provider value={register}><ScrollHeader title={title} icon={icon} action={action} compact={compact} footer={footer} onBack={() => {
    if (router.canGoBack?.()) router.back(); else router.replace(fallback);
  }}>{children}</ScrollHeader></FixedFooterContext.Provider>;
}
