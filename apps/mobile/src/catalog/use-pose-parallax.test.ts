import { describe, expect, it } from '@jest/globals';

import { PARALLAX_ROOM, poseParallax } from './use-pose-parallax';

describe('the parallax of the catalog images', () => {
  it('rests still, stretches when pulled down and trails the content when scrolling', () => {
    expect(poseParallax(0, 390)).toEqual({ translateY: 0, scale: 1 });
    expect(poseParallax(-16, 390).scale).toBeGreaterThan(1); expect(poseParallax(-16, 390).translateY).toBe(0);
    expect(poseParallax(50, 390).scale).toBe(1);
    expect(poseParallax(50, 390).translateY).toBeGreaterThan(0); expect(poseParallax(50, 390).translateY).toBeLessThan(50);
  });
  it('never grows or moves past the space around the images, for any size', () => {
    for (const size of [320, 390, 780]) {
      expect(size * (poseParallax(-5000, size).scale - 1) / 2).toBeCloseTo(PARALLAX_ROOM);
      expect(poseParallax(5000, size).translateY).toBe(PARALLAX_ROOM);
    }
  });
});
