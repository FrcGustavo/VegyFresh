import { describe, expect, it } from "vitest";
import { createAppTheme, darkRoles } from "./useAppTheme";

const luminance = (hex: string) => {
  const values = [1, 3, 5].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
};
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

describe("dark theme role contrast", () => {
  const { palette } = createAppTheme("dark");
  it("keeps normal text and semantic colors readable on the highest surface", () => {
    for (const color of [palette.text.primary, palette.text.secondary,
      palette.primary.main, palette.secondary.main, palette.success.main,
      palette.warning.main, palette.error.main, palette.info.main]) {
      expect(contrast(color, darkRoles.high)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("keeps control outlines and focus distinct from elevated surfaces", () => {
    expect(contrast(darkRoles.outline, darkRoles.high)).toBeGreaterThanOrEqual(3);
    expect(contrast(palette.primary.main, darkRoles.high)).toBeGreaterThanOrEqual(3);
  });
  it("keeps filled actions and selected navigation readable including hover", () => {
    for (const fill of [palette.primary.main, palette.primary.dark]) {
      expect(contrast(palette.primary.contrastText, fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("keeps secondary text readable on selected elevated surfaces", () => {
    const [red, green, blue, opacity] = palette.action.selected.match(/[\d.]+/g)!.map(Number);
    const selectedSurface = "#" + [red, green, blue].map((channel, index) => {
      const base = parseInt(darkRoles.high.slice(1 + index * 2, 3 + index * 2), 16);
      return Math.round(channel * opacity + base * (1 - opacity)).toString(16).padStart(2, "0");
    }).join("");
    expect(contrast(palette.text.secondary, selectedSurface)).toBeGreaterThanOrEqual(4.5);
  });
  it("preserves light brand roles", () => {
    const light = createAppTheme("light").palette;
    expect(light.background.default).toBe("#f9fbf7");
    expect(light.background.paper).toBe("#ffffff");
    expect(light.primary.main).toBe("#12664f");
  });
});
