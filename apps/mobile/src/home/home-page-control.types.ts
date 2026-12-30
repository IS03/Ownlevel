import type { Animated } from 'react-native';

export type HomePageControlProps = {
  labels: string[];
  offset: Animated.Value;
  onScrub: (position: number) => void;
  onSelect: (page: number) => void;
  page: number;
  /** What the pages summarize, for VoiceOver on iOS. */
  summary?: string;
  width: number;
};
