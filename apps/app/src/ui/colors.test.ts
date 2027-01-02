import { readFile } from 'node:fs/promises';
import { describe, expect, test } from 'vitest';

import { themeSource } from '../../../../scripts/theme.mjs';
import { accentNames, colorsFor, contrast, shades, type ColorName, type Mode } from './colors';

const modes: Mode[] = ['light', 'dark'];
const every = modes.flatMap((mode) => accentNames.map((accent) => [mode, accent] as const));

/** A color with some of `shade` over it, which ends with how much. */
function under(shade: string, color: string): string {
  const parts = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  const much = Number.parseInt(shade.slice(7), 16) / 255;
  const over = parts(shade);
  return `#${parts(color).map((part, i) => Math.round(part + (over[i]! - part) * much).toString(16).padStart(2, '0')).join('')}`;
}

/** Text on what it is used on, from the usage texts in tokens.json and the components. */
const TEXT_ON: [ColorName, ColorName[]][] = [
  ['ink', ['page', 'card', 'field', 'buttonQuiet', 'accentTint']],
  ['inkSoft', ['page', 'card', 'field', 'accentTint']],
  ['inkMuted', ['page', 'card', 'field']],
  ['onInk', ['ink']],
  ['onAccent', ['accent']],
  ['accentText', ['page', 'card', 'accentTint']],
  ['accentTextHover', ['page', 'card', 'field', 'accentTint']], // `field` is behind a line under the mouse.
  ['profit', ['page', 'card']],
  ['loss', ['page', 'card']],
  ['onLossTint', ['page', 'card', 'lossTint']], // Without the tint, it is `loss` under the mouse.
];

test('the theme is made from the current design system. If this fails, run pnpm generate', async () => {
  expect(await readFile(new URL('./tokens.ts', import.meta.url), 'utf8')).toBe(await themeSource());
});

describe('colors', () => {
  test('there are eleven accents, and blue is first', () => {
    expect(accentNames).toHaveLength(11);
    expect(accentNames[0]).toBe('blue');
  });

  test.each(every)('%s %s: only real colors, and all text can be read', (mode, accent) => {
    const colors = colorsFor(mode, accent);
    // Only the veil lets through what is under it.
    for (const [name, color] of Object.entries(colors)) expect(color).toMatch(name === 'veil' ? /^rgba\(\d+, \d+, \d+, 0\.\d+\)$/ : /^#[0-9A-F]{6}$/);
    const hard = TEXT_ON.flatMap(([text, backgrounds]) =>
      backgrounds
        .map((on) => ({ pair: `${text} on ${on}`, contrast: contrast(colors[text], colors[on]) }))
        .filter((result) => result.contrast < 4.5),
    );
    expect(hard).toEqual([]);
  });

  test.each(every)('%s %s: all text can be read under the mouse, and the background changes', (mode, accent) => {
    const colors = colorsFor(mode, accent);
    const { quiet, accent: strong } = shades(colors);
    const pairs: [ColorName, ColorName, string][] = [
      ['ink', 'field', quiet],
      ['ink', 'buttonQuiet', quiet],
      ['ink', 'page', quiet],
      ['inkSoft', 'page', quiet],
      ['inkSoft', 'card', quiet],
      ['accentText', 'card', quiet],
      ['onAccent', 'accent', strong],
    ];
    const hard = pairs.map(([text, on, shade]) => ({ pair: `${text} on ${on}`, contrast: contrast(colors[text], under(shade, colors[on])) })).filter((result) => result.contrast < 4.5);
    expect(hard).toEqual([]);
    expect(contrast(under(strong, colors.accent), colors.accent)).toBeGreaterThan(1.1);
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
    expect(yellow).toMatchObject({ accent: '#F2BC0C', accentText: '#18181B', onAccent: '#18181B', chartIncome: '#F2BC0C', chartOnce: '#2B6CB0', chartIncomeOnce: yellow.chartBand });
  });
});
