// Turns design/system into TypeScript: tokens.json into the theme, and the icon files into paths.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { root } from './run.mjs';

const system = join(root, 'design/system');
const target = join(root, 'apps/app/src/ui/tokens.ts');

const camel = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());
const colorValue = (value) => value.replace(/^\{(.+)\}$/, (_, name) => `{${camel(name)}}`);
const pixels = (value) => Number(/^([\d.]+)px$/.exec(value)[1]);
const byName = (tokens, prefix = '') => Object.fromEntries(tokens.map(({ name, value }) => [camel(name.replace(prefix, '')), pixels(value)]));

/** What each accent token replaces, from the usage texts in tokens.json. */
const REPLACES = { '': ['accent', 'accentText'], band: ['chartBand'], tint: ['accentTint'], pale: ['chartIncomeOnce'], on: ['onAccent'], text: ['accentText'], once: ['chartOnce'], savings: ['chartSavings'] };

export async function themeSource() {
  const { color, type, spacing, radius, size } = JSON.parse(await readFile(join(system, 'tokens.json'), 'utf8'));

  const base = { light: {}, dark: {} };
  const accents = { blue: { light: {}, dark: {} } };
  for (const { name, value } of color.tokens) {
    const [, accent, part = ''] = /^accent-(?!text|tint)([a-z]+)(?:-(\w+))?$/.exec(name) ?? [];
    for (const mode of ['light', 'dark']) {
      if (accent) {
        accents[accent] ??= { light: {}, dark: {} };
        for (const replaced of REPLACES[part]) accents[accent][mode][replaced] = colorValue(value[mode]);
      } else base[mode][camel(name)] = colorValue(value[mode]);
    }
  }

  const styles = type.groups.flatMap((group) => group.styles.map((style) => ({ family: group.family, ...style })));
  const text = Object.fromEntries(
    styles.map(({ name, family, fontSize, lineHeight, letterSpacing, fontWeight }) => {
      const px = pixels(fontSize);
      return [
        camel(name),
        {
          family,
          weight: fontWeight,
          fontSize: px,
          lineHeight: Math.round(px * lineHeight),
          letterSpacing: letterSpacing ? Math.round(px * Number.parseFloat(letterSpacing) * 100) / 100 : 0,
        },
      ];
    }),
  );

  const icons = {};
  for (const file of (await readdir(join(system, 'assets/Icons'))).sort()) {
    if (!file.endsWith('.svg')) continue;
    const svg = await readFile(join(system, 'assets/Icons', file), 'utf8');
    const read = (attribute) => new RegExp(` ${attribute}="([^"]+)"`).exec(svg)[1];
    icons[basename(file, '.svg')] = {
      width: Number(read('width')),
      height: Number(read('height')),
      lineWidth: Number(read('stroke-width')),
      path: read('d'),
    };
  }

  const write = (name, value) => `export const ${name} = ${JSON.stringify(value, null, 2)} as const;\n`;
  return [
    '// Generated from design/system by pnpm generate. Do not edit.\n',
    '/** "{accent}" means the same color as `accent`. */',
    write('colorTokens', base),
    '/** The colors that each accent replaces. Blue is the default and replaces nothing. */',
    write('accentTokens', accents),
    write('textTokens', text),
    write('space', byName(spacing.tokens, 'space-')),
    write('radius', byName(radius.tokens, 'radius-')),
    write('size', byName(size.tokens, 'size-')),
    write('icons', icons),
  ].join('\n');
}

export async function generateTheme() {
  await writeFile(target, await themeSource());
}
