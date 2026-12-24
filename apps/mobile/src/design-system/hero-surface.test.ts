import { describe, expect, it } from '@jest/globals';

import { palette } from './brand';

const channel = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => [1, 3, 5].map(at => channel(parseInt(hex.slice(at, at + 2), 16) / 255)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!, 0);
const contrast = (a: string, b: string) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high! + 0.05) / (low! + 0.05); };

describe('the hero gradient of achievements (pulido-07)', () => {
  it.each(['light', 'dark'] as const)('its text reads at 4.5:1 or more on both ends, in %s', scheme => {
    const { heroFrom, heroTo, onHero } = palette[scheme];
    expect(contrast(onHero, heroFrom)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(onHero, heroTo)).toBeGreaterThanOrEqual(4.5);
  });
});
