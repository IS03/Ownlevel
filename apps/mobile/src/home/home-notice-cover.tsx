import { usePathname } from 'expo-router';
import { useMemo, type PropsWithChildren } from 'react';

import { useMobileAuth } from '@/auth';

import { useHomePreferences } from './home-preferences-storage';
import { NoticeCoverProvider } from './home-view';

/** Around the tabs' notices. On Inicio, private mode covers their figures too, also those of a notice raised in Nutrición. */
export function HomeNoticeCover({ children }: PropsWithChildren) {
  const onHome = usePathname() === '/home';
  const { snapshot } = useHomePreferences(useMobileAuth().session?.user.id);
  const { privateCalories, privateMode } = snapshot.preferences;
  const calories = privateCalories || snapshot.status === 'unreadable';
  const covered = onHome && (privateMode || snapshot.status === 'unreadable');
  return <NoticeCoverProvider value={useMemo(() => covered ? { body: true, calories } : null, [calories, covered])}>{children}</NoticeCoverProvider>;
}
