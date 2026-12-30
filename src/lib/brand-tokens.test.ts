import { describe, expect, it } from "vitest";
import { chart, intensity, layout, palette, radius, routinePalette, space, typeScale, webPalette, webRoutinePalette } from "@brand/tokens";

// Tripwire against accidental edits: these are the values IDENTIDAD.md states in
// prose/tables. Changing one is a brand decision; update IDENTIDAD.md first.
describe("OWNLEVEL brand tokens (shared runtime entry)", () => {
  it("champagne is the single accent; light mode uses the readable dark champagne", () => {
    expect(palette.dark.accent).toBe("#C9B68A");
    expect(palette.light.accent).toBe("#66552E");
    expect(palette.dark.accentSoft).toBe("rgba(201,182,138,0.11)");
    expect(palette.light.accentSoft).toBe("rgba(201,182,138,0.28)");
    expect(chart.dark[0]).toBe(palette.dark.accent);
    expect(chart.light[0]).toBe(palette.light.accent);
    expect(intensity.dark[4]).toBe(palette.dark.accent);
    expect(intensity.light[4]).toBe(palette.light.accent);
  });

  it("azul nocturno: cold neutrals for dark and light", () => {
    expect(palette.dark).toMatchObject({ bg: "#090D15", surface: "#17202D", elevated: "#253041", text: "#F4F4F5", textMuted: "#A9B2C2" });
    expect(palette.light).toMatchObject({ bg: "#E3E8EF", surface: "#F6F8FB", elevated: "#C9D2DF", border: "#C2CCD9", text: "#141A24", textMuted: "#4C5563" });
    expect(palette.dark.heroFrom).toBe("#DCCBA3");
    expect(palette.dark.heroTo).toBe("#A8935F");
  });

  it("Web keeps its graphite values until M9.4 (#1013 changes Mobile only)", () => {
    expect(webPalette.dark).toMatchObject({ bg: "#09090B", surface: "#18181B", elevated: "#27272A", textMuted: "#9F9FA9", accentSoft: "rgba(201,182,138,0.16)", error: "#E5736B", field: "#27272A" });
    expect(webPalette.light).toMatchObject({ bg: "#F3F1EC", surface: "#E9E3D6", elevated: "#DFD8C8", border: "#D8D0BF", text: "#18181B", textMuted: "#5A5A62", accent: "#705F36", accentSoft: "rgba(201,182,138,0.32)", error: "#B4392F", field: "#FAF8F4" });
    expect(webRoutinePalette.dark).toEqual(routinePalette.dark);
    expect(webRoutinePalette.light).toEqual({ ...routinePalette.light, yellow: "#B08A3E", sand: "#A8935F" });
  });

  it("only a system error state exists: no success/warning token to judge user data", () => {
    expect(palette.dark.error).toBe("#F2978E");
    expect(palette.light.error).toBe("#932A22");
    for (const scheme of [palette.dark, palette.light]) {
      expect(Object.keys(scheme).filter(k => /success|warning|positive|negative|good|bad/i.test(k))).toEqual([]);
    }
    expect(Object.keys(palette.dark)).toEqual(Object.keys(palette.light));
  });

  it("system radii, spacing scale and fixed sizes", () => {
    expect(radius).toMatchObject({ card: 20, inner: 12, button: 14, chip: 10, input: 12, sheet: 28, tabBar: 26 });
    expect(Object.values(space)).toEqual([4, 8, 12, 16, 20, 24, 32, 40]);
    expect(layout).toMatchObject({ screenPadding: 16, cardPadding: 18, blockGap: 12, buttonHeight: 50, inputHeight: 48, rowHeight: 44, minTouch: 44 });
  });

  it("iOS type scale (size / weight)", () => {
    const sizes = Object.fromEntries(Object.entries(typeScale).map(([k, v]) => [k, `${v.fontSize}/${v.fontWeight}`]));
    expect(sizes).toEqual({
      largeTitle: "34/700", title1: "28/700", title2: "22/700", headline: "17/600",
      body: "17/400", subheadline: "15/400", footnote: "13/400", caption: "12/500", heroNumber: "56/700",
    });
  });
});
