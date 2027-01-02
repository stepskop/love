import { addMonths, amountIn, formatAmount, formatMoney, fromNext, goalReachedIn, isOver, mostToTakeOut, parseMoney, putInBy, savedIn, savingsMonths, type Edit, type Month, type Savings, type SavingsMove, type SavingsPlan } from '@love/core';

import { changedOnly, readDraft, toDraft, type Draft, type Problems } from '../items/draft';
import { CURRENCY, monthName, nameOf, shortName } from '../items/items';

const kc = (minor: number) => formatMoney({ minor, currency: CURRENCY });
const typed = (minor: number) => formatAmount({ minor, currency: CURRENCY });
export const WRONG = 'Enter a number, such as 72 369,50';

/** What is typed in the form. Text stays text until it is saved. */
export interface SavingsDraft {
  name: string;
  /** Empty without one. */
  goal: string;
  /** For savings that exist: money that moves from or to free money, or what is there now. */
  mode: 'move' | 'set';
  /** Without a sign. */
  move: string;
  out: boolean;
  month: Month;
  /** What is saved now. */
  have: string;
  regular: boolean;
  /** How it is put in regularly. Its name isn't used. */
  plan: Draft;
  /** Without a last month, it ends when the goal is reached. */
  untilGoal: boolean;
}

/** The one that goes on. The ones that are over can't be changed, because free money of earlier months counts with them. */
export const currentPlan = (savings: Savings | undefined, now: Month): SavingsPlan | undefined => savings?.plans.findLast((plan) => !isOver(savings, plan, now));

export function toSavingsDraft(savings: Savings | undefined, year: number, now: Month): SavingsDraft {
  const plan = currentPlan(savings, now);
  const draft = toDraft(plan && { name: '', ...plan }, year);
  return {
    name: savings?.name ?? '',
    goal: savings && savings.goal > 0 ? typed(savings.goal) : '',
    mode: 'move',
    move: '',
    out: false,
    month: now,
    have: savings ? typed(savedIn(savings, now)) : '',
    regular: plan !== undefined,
    // A new one starts in the next month, so that it doesn't change the current one by surprise.
    plan: plan ? draft : { ...draft, amounts: [{ text: '', from: addMonths(now, 1) }] },
    // Nobody has chosen something else while there was no goal.
    untilGoal: !plan || plan.until > 0 || savings!.goal === 0,
  };
}

/** Whether something would be lost. Looking at the other way to change the amount isn't a change, and a month without an amount neither. */
export function isChanged(draft: SavingsDraft, first: SavingsDraft): boolean {
  const { name, goal, mode, move, have, regular } = draft;
  const exists = first.name !== '';
  if (name !== first.name || goal !== first.goal || regular !== first.regular) return true;
  if (exists && mode === 'move' ? move.trim() !== '' : have !== first.have) return true;
  return regular && JSON.stringify([draft.plan, draft.untilGoal]) !== JSON.stringify([first.plan, first.untilGoal]);
}

export interface SavingsProblems {
  name?: string;
  goal?: string;
  move?: string;
  have?: string;
  plan: Problems;
}

/** For what is new. Made when the form opens, so that trying again after a problem saves the same things. */
export interface NewIds {
  savings: string;
  move: string;
  plan: string;
}

interface Read {
  problems: SavingsProblems;
  /** As it would be saved, for what the form says. As far as it can be read. */
  after: Savings;
  /** Missing while something is wrong. */
  edits?: Edit[];
}

/** What to save, or what is wrong. */
export function readSavings(draft: SavingsDraft, before: Savings | undefined, ids: NewIds, now: Month): Read {
  const read = (text: string): { minor: number; problem?: string } => {
    if (text.trim() === '') return { minor: 0 };
    const minor = parseMoney(text, CURRENCY)?.minor;
    return minor === undefined ? { minor: 0, problem: WRONG } : minor < 0 ? { minor: 0, problem: 'Enter it without a minus' } : { minor };
  };
  const name = draft.name.trim();
  const goal = read(draft.goal);
  const moved = before && draft.mode === 'move' ? read(draft.move) : { minor: 0 };
  const have = !before || draft.mode === 'set' ? read(draft.have) : { minor: 0 };

  const base: Savings = before ?? { id: ids.savings, name: '', currency: CURRENCY, opening: 0, goal: 0, plans: [], moves: [] };
  const most = mostToTakeOut(base, draft.month, now);
  const tooMuch = draft.out && moved.minor > most;
  const step = draft.out ? 0 - moved.minor : moved.minor;
  const missing = before && draft.mode === 'set' && !have.problem ? have.minor - savedIn(base, now) : 0;
  const move: SavingsMove | undefined =
    step !== 0 && !tooMuch ? { id: ids.move, month: draft.month, minor: step, fromFreeMoney: true } : missing !== 0 ? { id: ids.move, month: now, minor: missing, fromFreeMoney: false } : undefined;

  const old = currentPlan(before, now);
  const planned = draft.regular ? readDraft({ ...draft.plan, name: 'Plan' }, { ...(old && { item: { name: 'Plan', ...old } }), signed: false }) : undefined;
  const withMove: Savings = { ...base, name, goal: goal.minor, moves: move ? [...base.moves, move] : base.moves };
  const until = draft.untilGoal && draft.plan.to === '' ? goal.minor : 0;
  const plans = draft.regular && !planned?.fields ? base.plans : nextPlans(withMove, old, planned?.fields && { id: ids.plan, amount: planned.fields.amount, schedule: planned.fields.schedule, until }, now);
  const after = before ? { ...withMove, plans } : { ...withMove, plans, opening: openingFor({ ...withMove, plans }, draft.have.trim() === '' ? undefined : have.minor, now) };

  const problems: SavingsProblems = {
    ...(!name && { name: 'Enter a name' }),
    ...(goal.problem && { goal: goal.problem }),
    ...(moved.problem ? { move: moved.problem } : tooMuch && { move: `There is only ${kc(most)} to take out.` }),
    ...(have.problem && { have: have.problem }),
    plan: planned?.problems ?? { amounts: [] },
  };
  const wrong = problems.name ?? problems.goal ?? problems.move ?? problems.have;
  if (wrong !== undefined || (planned && !planned.fields)) return { problems, after };
  return { problems, after, edits: editsOf(before, after, move) };
}

/** What is there today has the payments of earlier months in it already. */
function openingFor(savings: Savings, have: number | undefined, now: Month): number {
  if (have === undefined) return 0;
  const opening = have - savedIn({ ...savings, opening: 0, plans: savings.plans.map((plan) => ({ ...plan, until: 0 })) }, now);
  // Not when the goal was reached before, because then less was put in.
  return savedIn({ ...savings, opening }, now) === have ? opening : have;
}

/** The plans after one is added, changed or stopped. What was already put in until now stays as it was, unless its own amount or months were changed. */
function nextPlans(savings: Savings, old: SavingsPlan | undefined, next: SavingsPlan | undefined, now: Month): readonly SavingsPlan[] {
  const { plans } = savings;
  if (!old) return next ? [...plans, next] : plans;
  const replace = (...by: SavingsPlan[]) => plans.flatMap((plan) => (plan === old ? by : plan));
  // It never put anything in, so it can go.
  const stopped = (plan: SavingsPlan): SavingsPlan[] => (putInBy({ ...savings, plans: replace(plan) }, plan.id, now) > 0 && plan.schedule.kind !== 'once' ? [{ ...plan, schedule: { ...plan.schedule, to: now } }] : []);
  if (!next) return replace(...stopped(old));
  const changed = { ...next, id: old.id };
  const until = (plan: SavingsPlan) => JSON.stringify(savingsMonths({ ...savings, plans: replace(plan) }, now));
  const as = { ...changed, until: old.until };
  if (until(changed) === until(as)) return replace(changed);
  // With the other goal, less would have been put in before. So this one ends, and another one goes on.
  const ended = replace(...stopped(as));
  const goesOn = next.until === 0 || savedIn({ ...savings, plans: ended }, now) < next.until;
  return goesOn ? [...ended, { ...next, ...fromNext(next, now) }] : ended;
}

function editsOf(before: Savings | undefined, after: Savings, move: SavingsMove | undefined): Edit[] {
  const { id, name, currency, opening, goal } = after;
  const fields = changedOnly<Partial<Savings>>({ name, currency, opening, goal }, before);
  const { id: moveId, ...moved } = move ?? { id: '' };
  const gone = before?.plans.filter((plan) => !after.plans.some((one) => one.id === plan.id)) ?? [];
  return [
    ...(Object.keys(fields).length > 0 ? [{ kind: 'savings' as const, id, fields }] : []),
    ...(move ? [{ kind: 'savings_move' as const, id: moveId, fields: { savingsId: id, ...moved } }] : []),
    ...after.plans.flatMap(({ id: planId, ...plan }) => {
      const old = before?.plans.find((one) => one.id === planId);
      const changed = changedOnly({ savingsId: id, ...plan }, old && { savingsId: id, ...old });
      return Object.keys(changed).length > 0 ? [{ kind: 'savings_plan' as const, id: planId, fields: changed }] : [];
    }),
    ...gone.map((plan) => ({ kind: 'savings_plan' as const, id: plan.id, deleted: true })),
  ];
}

/** "every month", "every April" or "in Jan, Apr" */
function when({ schedule }: Pick<SavingsPlan, 'schedule'>): string {
  if (schedule.kind === 'once') return `in ${monthName(schedule.month)}`;
  if (schedule.kind === 'months') return `in ${schedule.months.map((month) => shortName(`2000-${String(month).padStart(2, '0')}`)).join(', ')}`;
  return schedule.every === 1 ? 'every month' : schedule.every === 12 ? `every ${nameOf(schedule.from)}` : `every ${schedule.every} months`;
}

/** "April", and with the year when it isn't this one. */
export const inYear = (month: Month, now: Month) => (month.slice(0, 4) === now.slice(0, 4) ? nameOf(month) : monthName(month));

/** What the move does, before it is saved. */
export function describeMove({ move, out, month }: SavingsDraft, after: Savings, now: Month): string {
  const name = inYear(month, now);
  const minor = parseMoney(move, CURRENCY)?.minor ?? 0;
  if (minor === 0) return `It moves from or to your free money in ${name}.`;
  return `Free money in ${name} goes ${out ? 'up' : 'down'} by ${kc(minor)}.${month <= now ? ` ${kc(savedIn(after, now))} saved.` : ''}`;
}

/** What is put in regularly, before it is saved. */
export function describePlan(draft: SavingsDraft, { after, problems }: Pick<Read, 'after' | 'problems'>, before: Savings | undefined, now: Month): string {
  const old = currentPlan(before, now);
  const put = (savings: Savings | undefined, plan: SavingsPlan | undefined) => (savings && plan ? putInBy(savings, plan.id, now) : 0);
  if (!draft.regular) {
    const soFar = put(before, old);
    return old && soFar > 0 ? `Nothing more is put in from ${monthName(addMonths(now, 1))}. The ${kc(soFar)} put in so far stays.` : '';
  }
  if (problems.plan.to || problems.plan.months || problems.plan.amounts.some((one) => one.text || one.from)) return 'Each time, it is taken off free money.';
  const plan = currentPlan(after, now);
  if (!plan) return after.goal > 0 && savedIn(after, now) >= after.goal ? 'The goal is reached, so nothing more is put in.' : 'This ends before the next month.';
  const from = plan.schedule.kind === 'once' || plan.schedule.from > now ? now : addMonths(now, 1);
  const later = plan.amount.changes?.filter((change) => change.from > from) ?? [];
  const soFar = put(after, plan);
  const reached = goalReachedIn(after, now);
  return [
    `Free money goes down by ${kc(amountIn(plan.amount, from))} ${when(plan)}${later.map((change) => `, from ${monthName(change.from)} by ${kc(change.minor)}`).join('')}.`,
    ...(soFar > 0 ? [`${kc(soFar)} put in this way so far.`] : []),
    ...(after.goal <= 0 || reached === now ? [] : [reached ? `You reach the goal in ${monthName(reached)}.` : 'This doesn’t reach the goal.']),
  ].join(' ');
}

/** How far it is, in one line: "72 000 Kč to go, until April 2029" */
export function describeSavings(savings: Savings, now: Month): { saved: number; share?: number; text: string } {
  const saved = savedIn(savings, now);
  const { goal } = savings;
  if (goal > 0) {
    const reached = goalReachedIn(savings, now);
    return { saved, share: Math.min(1, saved / goal), text: saved >= goal ? 'Goal reached' : `${kc(goal - saved)} to go${reached ? `, until ${monthName(reached)}` : ''}` };
  }
  const plan = currentPlan(savings, now);
  return { saved, text: plan ? `${kc(amountIn(plan.amount, now))} ${when(plan)}` : 'No goal' };
}
