import { readFile } from 'node:fs/promises';
import { describe, expect, test } from 'vitest';

import { themeSource } from '../../../../scripts/theme.mjs';
import { accentNames, colorsFor, type ColorName, type Mode } from './colors';

const modes: Mode[] = ['light', 'dark'];
const every = modes.flatMap((mode) => accentNames.map((accent) => [mode, accent] as const));

/** Contrast as in WCAG 2. */
function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
      const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [high = 0, low = 0] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** Text on what it is used on, from the usage texts in tokens.json and the components. */
const TEXT_ON: [ColorName, ColorName[]][] = [
  ['ink', ['page', 'card', 'field', 'buttonQuiet', 'accentTint']],
  ['inkSoft', ['page', 'card', 'field', 'accentTint']],
  ['inkMuted', ['page', 'card', 'field']],
  ['onInk', ['ink']],
  ['onAccent', ['accent']],
  ['accentText', ['page', 'card', 'accentTint']],
  ['accentTextHover', ['page', 'card']],
  ['profit', ['page', 'card']],
  ['loss', ['page', 'card']],
  ['onLossTint', ['lossTint']],
];

test('the theme is made from the current design system. If this fails, run npm run generate', async () => {
  expect(await readFile(new URL('./tokens.ts', import.meta.url), 'utf8')).toBe(await themeSource());
});

describe('colors', () => {
  test('there are eleven accents, and blue is first', () => {
    expect(accentNames).toHaveLength(11);
    expect(accentNames[0]).toBe('blue');
  });

  test.each(every)('%s %s: only real colors, and all text can be read', (mode, accent) => {
    const colors = colorsFor(mode, accent);
    for (const color of Object.values(colors)) expect(color).toMatch(/^#[0-9A-F]{6}$/);
    const hard = TEXT_ON.flatMap(([text, backgrounds]) =>
      backgrounds
        .map((on) => ({ pair: `${text} on ${on}`, contrast: contrast(colors[text], colors[on]) }))
        .filter((result) => result.contrast < 4.5),
    );
    expect(hard).toEqual([]);
  });

  test.each(every)('%s %s: the accent never changes profit and loss', (mode, accent) => {
    const { profit, loss } = colorsFor(mode, accent);
    const green = colorsFor(mode, 'green');
    expect([profit, loss]).toEqual([green.profit, green.loss]);
  });

  test.each(every)('%s %s: investing is a paler shade of the accent, not the same color', (mode, accent) => {
    const { chartIncome, chartInvesting, accent: main } = colorsFor(mode, accent);
    expect(chartIncome).toBe(main);
    expect(chartInvesting).not.toBe(chartIncome);
  });

  test('an accent replaces what the design system says', () => {
    const blue = colorsFor('light', 'blue');
    expect(blue).toMatchObject({ accent: '#1F5FD0', accentText: '#1F5FD0', accentTint: '#E3ECFC', chartBand: '#9DBDF2', chartInvesting: '#9DBDF2', chartIncome: '#1F5FD0', onAccent: '#FFFFFF' });
    const yellow = colorsFor('light', 'yellow');
    expect(yellow).toMatchObject({ accent: '#F2BC0C', accentText: '#18181B', onAccent: '#18181B', chartIncome: '#F2BC0C', chartOnce: '#2B6CB0' });
  });
});
