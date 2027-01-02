import { SETTINGS_ID } from '@love/core';
import type { Locator, Page } from '@playwright/test';

import type { TestServer } from '../server';
import { answer, click, expect, fill, row, sampleYear, seed, test } from './fixtures';

const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const PHONE = { width: 390, height: 844 };
/** Without motion there are only two frames, before and after. A slow machine doesn't draw many more. */
const AT_ONCE = 2;

test.use({ motion: true });

interface Seen {
  x: number;
  y: number;
  width: number;
  text: string;
  color: string;
}

async function open(page: Page, server: TestServer, path: string, ready: Locator) {
  await seed(server, sampleYear(year));
  await page.goto(server.url + path);
  await expect(ready).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('opening')).toHaveCount(0);
}

/** What something looks like in each frame while `act` changes it. Only frames that differ from the one before. */
async function frames(what: Locator, act: () => Promise<void>): Promise<Seen[]> {
  const page = what.page();
  await what.evaluate((node) => {
    const seen: Seen[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const { x, y, width } = node.getBoundingClientRect();
      const now = { x, y: y + window.scrollY, width, text: node.textContent ?? '', color: getComputedStyle(node).backgroundColor };
      if (JSON.stringify(now) !== JSON.stringify(seen.at(-1))) seen.push(now);
      if ((window as unknown as { seen: Seen[] }).seen === seen) requestAnimationFrame(look);
    };
    look();
  });
  await act();
  await page.waitForTimeout(700); // Longer than the longest move.
  return page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
}

/**
 * On its way from the first to the last one, without going back or past it. `moving` says whether the
 * browser was moving it. Without that, enough frames must show it, which a slow machine may not draw.
 */
function expectSteady(all: number[], moving?: boolean) {
  const [first, last] = [all[0]!, all.at(-1)!];
  const way = Math.sign(last - first);
  expect(way).not.toBe(0);
  if (moving === undefined) expect(all.length).toBeGreaterThan(AT_ONCE);
  else expect(moving).toBe(true);
  all.forEach((one, i) => i > 0 && expect((one - all[i - 1]!) * way).toBeGreaterThanOrEqual(-0.5));
}

const kc = (text: string) => Number(text.replace('−', '-').replace(/[^\d-]/g, ''));
const title = (page: Page) => page.getByText('Free money at the end of').first();
const main = (page: Page) => title(page).locator('xpath=following-sibling::*[1]');
const column = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}, (projected )?free money`) });
const highlight = (page: Page) => column(page, 'January').locator('xpath=preceding-sibling::*[1]');
const color = (place: Locator) => place.locator('> div > div').first();

test('free money counts to the picked month, and the highlight slides there', async ({ tab: page, server }) => {
  await open(page, server, '/', title(page));
  await column(page, 'January').click();
  await page.waitForTimeout(700);
  const amounts = (await frames(main(page), () => column(page, 'October').click())).map(({ text }) => kc(text));
  expect(amounts[0]).toBe(96_839);
  expect(amounts.at(-1)).toBe(705_890);
  expectSteady(amounts);
  expectSteady((await frames(highlight(page), () => column(page, 'February').click())).map(({ x }) => x));

  // Only a click moves it, not the mouse.
  expect(await frames(highlight(page), () => column(page, 'June').hover())).toHaveLength(1);

  // The bars move into another range.
  const bar = column(page, 'January').locator('> div > div').first();
  expect((await frames(highlight(page), () => click(page, 'Next 5 years'))).length).toBeGreaterThan(AT_ONCE);
  await expect(bar).toHaveCount(0);
  await expect(page.getByRole('heading', { name: String(year), exact: true, level: 1 })).toBeVisible();
});

test('what is beside free money stays in place when the amount gets longer', async ({ tab: page, server }) => {
  const split = [{ name: 'World shares', share: 100, yearlyReturn: 0.08 }];
  const autoInvest = { currency: 'CZK', monthly: 1_000_00, day: 5, invested: { minor: 98_000_00, on: `${year - 1}-12-01` }, goal: 10_000_000_00, until: `${year + 20}-04-08`, split };
  await seed(server, [{ kind: 'settings', id: SETTINGS_ID, fields: { autoInvest } }]);
  await open(page, server, '/', title(page));
  await column(page, 'January').click();
  await page.waitForTimeout(700);
  expect(await main(page).innerText()).toMatch(/^\d\d\s\d{3}\sKč$/);
  for (const [beside, month] of [['Lowest in this range', 'December'], ['Total invested', 'January']] as const) {
    const seen = await frames(page.getByText(beside), () => column(page, month).hover());
    expect(new Set(seen.map(({ x }) => x)).size).toBe(1);
  }
  await column(page, 'December').click();
  await page.waitForTimeout(700);
  expect(await main(page).innerText()).toMatch(/^\d{3}\s\d{3}\sKč$/);
});

/** Where the window or the pull-up is in every frame, also while a copy of it leaves the screen. */
async function form(page: Page, act: () => Promise<void>) {
  await page.evaluate(() => {
    const seen: { y: number; opacity: number; moving: boolean }[] = [];
    Object.assign(window, { forms: seen });
    const look = () => {
      const save = [...document.querySelectorAll('body > div:not(#root) *')].find((one) => one.childElementCount === 0 && one.textContent === 'Save');
      let sheet = save as HTMLElement | null | undefined;
      while (sheet && !/transform/.test(sheet.style.willChange) && !sheet.style.transform) sheet = sheet.parentElement;
      if (sheet) {
        const moving = document.getAnimations().some(({ effect }) => (effect as KeyframeEffect).target?.contains(sheet!));
        seen.push({ y: sheet.getBoundingClientRect().y, opacity: Number(getComputedStyle(sheet).opacity), moving });
      }
      if ((window as unknown as { forms: unknown }).forms === seen) requestAnimationFrame(look);
    };
    look();
  });
  await act();
  await page.waitForTimeout(700);
  return page.evaluate(() => (window as unknown as { forms: { y: number; opacity: number; moving: boolean }[] }).forms);
}
const moved = (all: { moving: boolean }[]) => all.some(({ moving }) => moving);
/** Without frames that are the same as the one before. */
const steps = (all: number[]) => all.filter((one, i) => one !== all[i - 1]);

test('a form fades in and rises, and leaves the same way, over a page that stays', async ({ tab: page, server }) => {
  await open(page, server, '/income', row(page, 'Base pay'));
  const below = row(page, 'Office rental');
  await below.scrollIntoViewIfNeeded(); // The press would scroll to it.
  let opened: Awaited<ReturnType<typeof form>> = [];
  expect(await frames(below, async () => void (opened = await form(page, () => row(page, 'Base pay').click())))).toHaveLength(1);
  expectSteady(steps(opened.map(({ opacity }) => opacity)), moved(opened));
  expectSteady(steps(opened.map(({ y }) => y)), moved(opened));
  expect(opened.at(-1)!.opacity).toBe(1);

  // It closes, and the amounts count from what they were.
  await fill(page, { 'Amount in Kč': '99 000' });
  const total = page.getByText('In the bank', { exact: true }).locator('xpath=following-sibling::*[1]');
  let closed: typeof opened = [];
  expectSteady((await frames(total, async () => void (closed = await form(page, () => click(page, 'Save'))))).map(({ text }) => kc(text)));
  expectSteady(steps(closed.map(({ opacity }) => opacity)), moved(closed));
  expect(closed.at(-1)!.opacity).toBeLessThan(0.2);
  await expect(page.getByLabel('Name')).toHaveCount(0);
  await expect(row(page, 'Base pay')).toContainText('99\u00a0000');

  await row(page, 'Base pay').click();
  await click(page, 'Remove Base pay');
  await expect(row(page, 'Base pay')).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Undo', exact: true }).scrollIntoViewIfNeeded();
  // The message goes away while the line unfolds, so what is below moves by less than a line.
  const undone = (await frames(below, () => click(page, 'Undo'))).map(({ y }) => y);
  expect(Math.max(...undone) - Math.min(...undone)).toBeLessThan((await below.boundingBox())!.height);
  await expect(row(page, 'Base pay')).toBeVisible();
});

test('the color of the current place slides to the next one', async ({ tab: page, server }) => {
  await open(page, server, '/', title(page));
  const income = page.getByRole('link', { name: /^Income/ });
  const from = (await color(page.getByRole('link', { name: /^Overview/ })).boundingBox())!;
  await page.evaluate(() => {
    const seen: number[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const here = [...document.querySelectorAll('[aria-current]')].find((one) => one.textContent!.startsWith('Income') && one.getBoundingClientRect().width > 0);
      if (here) seen.push(here.querySelector(':scope > div > div')!.getBoundingClientRect().x);
      requestAnimationFrame(look);
    };
    look();
  });
  await income.click();
  await expect(row(page, 'Base pay')).toBeVisible();
  await page.waitForTimeout(500);
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
  expect(seen[0]).toBeCloseTo(from.x, 0); // Not in the new place first.
  expectSteady(seen);
  expect(seen.at(-1)).toBeCloseTo((await income.boundingBox())!.x, 0);
});

test('nothing plays when coming back to a page', async ({ tab: page, server }) => {
  await open(page, server, '/', title(page));
  const before = kc(await main(page).innerText());
  await page.getByRole('link', { name: /^Expenses/ }).click();
  await row(page, 'Rent').click();
  await page.waitForTimeout(700); // Save moves while the form unfolds, and a click would miss.
  await fill(page, { 'Amount in Kč': '30 000' });
  await click(page, 'Save');
  await expect(page.getByLabel('Amount in Kč')).toHaveCount(0);
  await page.waitForTimeout(700);
  const amounts = (await frames(main(page), () => page.getByRole('link', { name: /^Overview/ }).click())).map(({ text }) => kc(text));
  expect(amounts.at(-1)).not.toBe(before);
  expect(new Set(amounts).size).toBe(1);
});

test('the bar towards the limit follows what is postponed, and changes its color at the limit', async ({ tab: page, server }) => {
  await open(page, server, '/taxes', page.getByRole('heading', { name: 'Postpone income' }));
  const bar = page.getByRole('img', { name: /of the limit/ }).locator('> div > div').first();
  const list = await frames(bar, () => page.getByRole('checkbox', { checked: true }).first().click());
  expectSteady(list.map(({ width }) => width));
  // Below the limit it has one color and past it another. In between it is still the first one.
  expect(list.at(-1)!.color).not.toBe(list[0]!.color);
  expect(list[1]!.color).toBe(list[0]!.color);
});

test('on a phone both ends of the color start where it was, also when the places in the bar move', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server, '/income', row(page, 'Base pay'));
  const bar = page.getByRole('navigation', { name: 'Main' });
  for (const name of ['Investments', 'Overview', 'Expenses', 'Incomes']) {
    const from = (await bar.locator('[aria-current]').boundingBox())!;
    await bar.evaluate((node) => {
      const seen: { left: number; right: number }[] = [];
      Object.assign(window, { seen });
      const ink = getComputedStyle(document.querySelector('h1')!).color;
      const look = () => {
        const all = [...node.querySelectorAll('div')].filter((one) => getComputedStyle(one).backgroundColor === ink);
        const { left, right } = all[0]?.getBoundingClientRect() ?? { left: NaN, right: NaN };
        seen.push({ left, right });
        if ((window as unknown as { seen: unknown }).seen === seen) requestAnimationFrame(look);
      };
      look();
    });
    await bar.getByRole('link', { name }).click();
    await page.waitForTimeout(600);
    const seen = await page.evaluate(() => (window as unknown as { seen: { left: number; right: number }[] }).seen);
    const to = (await bar.locator('[aria-current]').boundingBox())!;
    for (const [side, first, last] of [
      ['left', from.x, to.x],
      ['right', from.x + from.width, to.x + to.width],
    ] as const) {
      const all = [first, ...seen.map((one) => one[side])];
      expect(all.at(-1)).toBeCloseTo(last, 0);
      if (Math.abs(last - first) > 1) expectSteady(all, true);
    }
  }
});

test('on a phone the icon and the name of a place turn light only where its color already is', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server, '/income', row(page, 'Base pay'));
  const expenses = page.getByRole('link', { name: 'Expenses' });
  await expenses.evaluate((link) => {
    const seen: object[] = [];
    Object.assign(window, { seen });
    const light = getComputedStyle(document.querySelector('[aria-label=Main] [aria-current] [aria-hidden] svg path')!).stroke;
    const look = () => {
      const [under, over] = [...link.querySelectorAll('svg')].map((svg) => ({ x: svg.getBoundingClientRect().x, light: getComputedStyle(svg.querySelector('path')!).stroke === light }));
      const names = [...link.querySelectorAll('div')].filter((one) => one.childElementCount === 0 && one.textContent === 'Expenses').map((one) => one.getBoundingClientRect().x);
      if (over) seen.push({ icons: over.x - under!.x, names: names[1]! - names[0]!, light: [under!.light, over.light] });
      if ((window as unknown as { seen: unknown }).seen === seen) requestAnimationFrame(look);
    };
    look();
  });
  await expenses.click();
  await page.waitForTimeout(600);
  const seen = await page.evaluate(() => (window as unknown as { seen: { icons: number; names: number; light: boolean[] }[] }).seen);
  expect(seen.length).toBeGreaterThan(0);
  for (const one of seen) {
    // The light ones are inside the color, which cuts them off. It moves, and they stay over the others.
    expect(one.icons).toBeCloseTo(0, 0);
    expect(one.names).toBeCloseTo(0, 0);
    expect(one.light).toEqual([false, true]);
  }
});

test('on a phone the color of the current place moves to Settings and back, in one move', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server, '/income', row(page, 'Base pay'));
  const settings = page.getByRole('link', { name: 'Settings' });
  // The color is the only thing in the navigation as dark as the text.
  const color = async (act: () => Promise<void>) => {
    await page.evaluate(() => {
      const seen: { x: number; y: number }[] = [];
      Object.assign(window, { seen });
      const ink = getComputedStyle(document.querySelector('h1')!).color;
      const look = () => {
        const all = [...document.querySelectorAll('a[aria-label] div')].filter((one) => getComputedStyle(one).backgroundColor === ink);
        if (all.length === 1) seen.push(all[0]!.getBoundingClientRect());
        if ((window as unknown as { seen: unknown }).seen === seen) requestAnimationFrame(look);
      };
      look();
    });
    await act();
    await page.waitForTimeout(600);
    return page.evaluate(() => (window as unknown as { seen: DOMRect[] }).seen.map(({ x, y }) => ({ x, y })));
  };
  const up = await color(() => settings.click());
  expect(up[0]!.y).toBeGreaterThan(700);
  expectSteady(steps(up.map(({ y }) => y)), true);
  const box = (await settings.boundingBox())!;
  expect(up.at(-1)).toEqual({ x: box.x, y: box.y });
  expect(box.width).toBe(44);

  const down = await color(() => page.getByRole('link', { name: 'Taxes' }).click());
  expectSteady(steps(down.map(({ y }) => y)), true);
  expect(down.at(-1)!.y).toBeGreaterThan(700);
});

test('on a phone the title stays as it is when the page scrolls behind it, and the page gets blurred there', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server, '/taxes', page.getByRole('heading', { name: 'Postpone income' }));
  const head = page.getByRole('heading', { level: 1, name: 'Taxes' });
  const before = (await head.boundingBox())!;
  const content = page.getByTestId('under-title').filter({ visible: true });
  const top = (await content.boundingBox())!.y;
  expect(top).toBeGreaterThan(before.y + before.height);
  const glass = page.getByTestId('glass').filter({ visible: true }).locator('div').first();
  await expect(glass).toHaveCSS('opacity', '0');
  await page.mouse.move(195, 500);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(600);
  expect(await head.boundingBox()).toEqual(before);
  await expect(glass).toHaveCSS('opacity', '1');
  await expect(glass).toHaveCSS('visibility', 'visible');
  expect(await glass.evaluate((one) => getComputedStyle(one).backdropFilter || getComputedStyle(one).getPropertyValue('-webkit-backdrop-filter'))).toContain('blur');
  // It goes on a little under the title.
  const box = (await glass.boundingBox())!;
  expect([box.x, box.y]).toEqual([0, 0]);
  expect(box.height).toBeGreaterThan(before.y + before.height);
  // Only by what it was scrolled.
  expect((await content.boundingBox())!.y).toBeCloseTo(top - 300, 0);
  await expect(page.getByRole('link', { name: 'Settings' })).toBeInViewport();
  await page.mouse.wheel(0, -300);
  await expect(glass).toHaveCSS('opacity', '0');
});

test('on a phone a form slides up and down, and a finger can pull it down', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server, '/income', row(page, 'Base pay'));
  const opening = await form(page, () => row(page, 'Base pay').click());
  const opened = opening.map(({ y }) => y);
  expect(opened[0]).toBeGreaterThan(opened.at(-1)!); // From under the screen. A slow machine draws its first frame when it is well on its way.
  expectSteady(steps(opened), moved(opening));
  const top = opened.at(-1)!;
  expect(top).toBeCloseTo(28, 0);

  const head = page.getByRole('heading', { name: 'Base pay' });
  const rest = (await head.boundingBox())!.y;
  /** On a slow machine the form can still be coming up after any fixed time. */
  const isUp = () => expect.poll(async () => (await head.boundingBox())?.y).toBe(rest);
  const pull = async (by: number) => {
    const before = (await head.boundingBox())!.y;
    await page.mouse.move(195, top + 12);
    await page.mouse.down();
    await page.mouse.move(195, top + 12 + 40); // All at once, as on a slow phone.
    await page.mouse.move(195, top + 12 + by, { steps: 6 });
    // It stays under the finger. Moves in the same millisecond are left out, and a finger always moves again.
    const under = async () => {
      await page.mouse.move(195, top + 12 + by);
      return (await head.boundingBox())!.y - before;
    };
    await expect.poll(under).toBeCloseTo(by, 0);
    await page.waitForTimeout(100); // It was fast, but then it stopped.
    await page.mouse.up();
  };
  // Not far enough, so it comes back up.
  expect((await form(page, () => pull(100))).at(-1)!.y).toBeCloseTo(top, 0);
  // Also when the browser selects text meanwhile, as Safari does while a field has the keyboard.
  await page.evaluate(() => {
    const select = ({ clientY }: MouseEvent) => {
      if (clientY < 80) return;
      document.removeEventListener('mousemove', select);
      const text = document.evaluate('//*[@role="dialog"]//text()[.="Repeats"]', document, null, XPathResult.FIRST_ORDERED_NODE_TYPE).singleNodeValue!;
      getSelection()!.setBaseAndExtent(text, 0, text, 7);
    };
    document.addEventListener('mousemove', select);
  });
  await pull(100);
  await page.evaluate(() => getSelection()!.removeAllRanges());
  await page.waitForTimeout(400);
  // It asks before changes would be lost, and stays up for that.
  await fill(page, { Name: 'Salary' });
  expect((await form(page, () => pull(400))).at(-1)!.y).toBeCloseTo(top, 0);
  await answer(page, 'Keep editing');
  await fill(page, { Name: 'Base pay' });
  await pull(400);
  await expect(page.getByLabel('Name')).toHaveCount(0);

  await page.waitForTimeout(400);
  await row(page, 'Base pay').click();
  await isUp();
  const closing = await form(page, () => click(page, 'Back to Incomes'));
  const closed = closing.map(({ y }) => y);
  expectSteady(steps(closed), moved(closing));
  expect(closed.at(-1)).toBeGreaterThan(PHONE.height * 0.8);

  // Phones have their own animation for going back. Two would play.
  await row(page, 'Base pay').click();
  await isUp();
  expect(steps((await form(page, async () => void (await page.goBack()))).map(({ y }) => y))).toHaveLength(1);
  await expect(page.getByLabel('Name')).toHaveCount(0);
});

test('on a phone a preset slides in, and the list comes back from the other side', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server, '/taxes/presets', page.getByRole('heading', { name: 'How are you taxed?' }));
  // The title of the page that is shown, in every frame.
  const watch = async (act: () => Promise<void>) => {
    await page.evaluate(() => {
      const seen: { x: number; text: string }[] = [];
      Object.assign(window, { seen });
      const look = () => {
        const title = [...document.querySelectorAll('h1')].find((one) => one.checkVisibility({ visibilityProperty: true }));
        if (title) seen.push({ x: title.getBoundingClientRect().x, text: title.textContent! });
        if ((window as unknown as { seen: unknown }).seen === seen) requestAnimationFrame(look);
      };
      look();
    });
    await act();
    await page.waitForTimeout(600);
    return page.evaluate(() => (window as unknown as { seen: { x: number; text: string }[] }).seen);
  };
  const xOf = (all: { x: number; text: string }[], text: string) => all.filter((one) => one.text === text).map(({ x }) => x);
  const preset = page.getByRole('button', { name: /^Paušální výdaje/ });

  const opened = xOf(await watch(() => preset.click()), 'Paušální výdaje');
  expect(opened[0]).toBeGreaterThan(opened.at(-1)!); // From the right. A slow machine draws its first frame when it is well on its way.
  expectSteady(opened);
  const back = xOf(await watch(() => click(page, 'Back to How are you taxed?')), 'How are you taxed?').slice(1);
  expect(Math.min(...back)).toBeLessThan(opened.at(-1)!); // From the left, also when a slow machine misses its first frames.
  expect(back.at(-1)).toBeCloseTo(opened.at(-1)!, 0);

  // Browsers have their own animation for going back.
  await preset.click();
  await expect.poll(async () => (await page.getByRole('heading', { name: 'Paušální výdaje', level: 1 }).boundingBox())?.x).toBe(opened.at(-1)!);
  const swiped = xOf(await watch(async () => void (await page.goBack())), 'How are you taxed?');
  expect(new Set(swiped.map(Math.round)).size).toBe(1);
});

/** Where the two parts of each page that can be seen are, and how much of the title, in every frame. Pages are named after what is first under their title. */
async function pages(page: Page, act: () => Promise<void>) {
  await page.evaluate(() => {
    const seen: Record<string, number>[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const now: Record<string, number> = {};
      for (const title of document.querySelectorAll('h1')) {
        const content = title.closest('[style*="opacity"]')?.parentElement!.querySelector('[data-testid=under-title]');
        if (!content || !content.checkVisibility({ visibilityProperty: true }) || title.textContent === '') continue;
        now[title.textContent!] = Math.round(content.getBoundingClientRect().x);
        const head = title.closest('[style*="opacity"]')!;
        if (getComputedStyle(head).opacity !== '0') now[`${title.textContent!} title ${getComputedStyle(head).opacity}`] = Math.round(title.getBoundingClientRect().x);
      }
      if (JSON.stringify(now) !== JSON.stringify(seen.at(-1))) seen.push(now);
      if ((window as unknown as { seen: unknown }).seen === seen) requestAnimationFrame(look);
    };
    look();
  });
  await act();
  await page.waitForTimeout(700);
  const all = await page.evaluate(() => (window as unknown as { seen: Record<string, number>[] }).seen);
  return { all, of: (name: string) => all.filter((one) => name in one).map((one) => one[name]!) };
}

/** A finger, which Playwright only has in Chromium. */
async function finger(page: Page, way: [number, number][]) {
  const touch = (type: string, [x, y]: [number, number]) =>
    page.evaluate(
      ([type, x, y]) => {
        const target = type === 'touchstart' ? document.elementFromPoint(x, y)! : (window as unknown as { touched: Element }).touched;
        Object.assign(window, { touched: target });
        const one = { identifier: 1, target, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, force: 1 };
        target.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches: type === 'touchend' ? [] : [one], changedTouches: [one] }));
      },
      [type, x, y] as const,
    );
  await touch('touchstart', way[0]!);
  for (const at of way.slice(1)) await touch('touchmove', at);
  await touch('touchend', way.at(-1)!);
}
const line = (from: number, to: number) => Array.from({ length: 7 }, (_, i): [number, number] => [from + ((to - from) * i) / 6, 500]);

test('on a phone the pages slide beside each other, and the title changes at once', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server, '/', title(page));
  await page.getByRole('link', { name: 'Incomes' }).click();
  await page.waitForTimeout(800); // The pages beside it are drawn.
  const to = await pages(page, () => page.getByRole('link', { name: 'Expenses' }).click());
  expectSteady(to.of('Incomes'), true);
  expect(to.of('Incomes').at(-1)).toBeLessThan(-PHONE.width * 0.8);
  expectSteady(to.of('Expenses'), true);
  expect(to.of('Expenses')[0]).toBeGreaterThan(16); // From the right. A slow machine draws its first frame when it is well on its way.
  expect(to.of('Expenses').at(-1)).toBe(16);
  // One title in each frame, never a half of one, and the new one from the start of the slide.
  const titles = to.all.map((one) => Object.keys(one).filter((name) => name.includes(' title')));
  expect(titles.every((one) => one.length === 1)).toBe(true);
  expect(new Set(titles.flat())).toEqual(new Set(['Incomes title 1', 'Expenses title 1']));
  expect(to.all.filter((one) => 'Expenses' in one).every((one) => one['Expenses title 1'] === 16)).toBe(true);
  expect(Object.keys(to.all.at(-1)!)).toEqual(['Expenses', 'Expenses title 1']);

  // Phones have their own animation for going back.
  const back = await pages(page, async () => void (await page.goBack()));
  expect(back.all.flatMap((one) => Object.values(one)).every((x) => x === 16)).toBe(true);
});

test('in a browser a finger does not slide between the pages', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server, '/income', row(page, 'Base pay'));
  await page.waitForTimeout(800); // The pages beside it are drawn.
  const pulled = await pages(page, () => finger(page, line(350, 100)));
  expect(pulled.all).toEqual([{ Incomes: 16, 'Incomes title 1': 16 }]);
  await expect(page).toHaveURL(/income$/);
});

test('on a computer the next page is just there', async ({ tab: page, server }) => {
  await open(page, server, '/income', row(page, 'Base pay'));
  const to = await pages(page, () => page.getByRole('link', { name: /^Expenses/ }).click());
  for (const name of ['Incomes', 'Expenses']) expect(new Set(to.of(name)).size).toBeLessThanOrEqual(1);
  expect(to.all.filter((one) => 'Incomes' in one && 'Expenses' in one)).toEqual([]);
});

test('the color of a switch slides to the chosen option', async ({ tab: page, server }) => {
  await open(page, server, '/income', row(page, 'Base pay'));
  await row(page, 'Base pay').click();
  await page.waitForTimeout(400);
  const ink = page.getByRole('group', { name: 'Repeats' }).locator('> div > div > div').first();
  expectSteady((await frames(ink, () => click(page, 'Once'))).map(({ x }) => x));
  const [has, wants] = [(await ink.boundingBox())!, (await page.getByRole('button', { name: 'Once', exact: true }).boundingBox())!];
  for (const side of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(has[side] - wants[side])).toBeLessThan(0.6);
});

test('with less motion everything changes at once', async ({ tab: page, server }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, server, '/', title(page));
  await column(page, 'January').click();
  await page.waitForTimeout(100);
  expect(await frames(main(page), () => column(page, 'October').click())).toHaveLength(AT_ONCE);
  expect(await frames(highlight(page), () => column(page, 'February').click())).toHaveLength(AT_ONCE);
  await page.getByRole('link', { name: /^Income/ }).click();
  await expect(row(page, 'Base pay')).toBeVisible();
  expect(steps((await form(page, () => row(page, 'Base pay').click())).map(({ y }) => y)).length).toBeLessThanOrEqual(AT_ONCE);
  expect(steps((await form(page, () => click(page, 'Close'))).map(({ y }) => y))).toHaveLength(1);
  await expect(row(page, 'Base pay')).toBeVisible();
});
