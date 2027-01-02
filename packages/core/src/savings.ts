import { amountIn, type ChangingAmount } from './income';
import { addMonths, happensIn, monthsBetween, type Month, type Schedule } from './months';

/** One time that money was put in (positive) or taken out (negative). */
export interface SavingsMove {
  id: string;
  month: Month;
  minor: number;
  /** Missing money or interest isn't from free money: it only changes what is saved. */
  fromFreeMoney: boolean;
}

/** What is put in regularly. */
export interface SavingsPlan {
  id: string;
  amount: ChangingAmount;
  schedule: Schedule;
  /**
   * Ends for good when this much is saved, and the last time puts in only what is missing. 0 for no such end.
   * It is the goal from when the plan was made, so another goal never changes what was already put in.
   */
  until: number;
}

/** Money that is put aside for something. */
export interface Savings {
  id: string;
  name: string;
  currency: string;
  /** What was there before it was added here. It never was a part of free money. */
  opening: number;
  /** 0 without one. */
  goal: number;
  /** Usually one. The others are over. */
  plans: readonly SavingsPlan[];
  moves: readonly SavingsMove[];
}

export interface SavingsMonth {
  month: Month;
  /** What comes from free money. Negative when more is taken out. */
  put: number;
  /** The part of it that each plan puts in, by its id. */
  byPlan: Record<string, number>;
  /** At the end of the month. */
  saved: number;
}

type Counted = Pick<Savings, 'opening' | 'goal' | 'plans' | 'moves'>;

const firstMonthOf = (schedule: Schedule): Month => (schedule.kind === 'once' ? schedule.month : schedule.from);

/** Every month from the first one in which something happens, to `to`. */
export function savingsMonths({ opening, plans, moves }: Counted, to: Month): SavingsMonth[] {
  const first = [...moves.map(({ month }) => month), ...plans.map(({ schedule }) => firstMonthOf(schedule))].sort()[0];
  if (first === undefined) return [];
  let saved = opening;
  const over = new Set<SavingsPlan>();
  return monthsBetween(first, to).map((month) => {
    let put = 0;
    for (const move of moves) {
      if (move.month !== month) continue;
      saved += move.minor;
      if (move.fromFreeMoney) put += move.minor;
    }
    const byPlan: Record<string, number> = {};
    for (const plan of plans) {
      if (over.has(plan) || month < firstMonthOf(plan.schedule)) continue;
      const planned = happensIn(plan.schedule, month) ? amountIn(plan.amount, month) : 0;
      const minor = plan.until > 0 ? Math.max(0, Math.min(planned, plan.until - saved)) : planned;
      saved += minor;
      put += minor;
      if (minor !== 0) byPlan[plan.id] = minor;
      if (plan.until > 0 && saved >= plan.until) over.add(plan);
    }
    return { month, put, byPlan, saved };
  });
}

/** What is saved at the end of a month. */
export const savedIn = (savings: Counted, month: Month): number => savingsMonths(savings, month).at(-1)?.saved ?? savings.opening;

/** How many months ahead a goal is looked for. */
const FAR = 1200;

/** The month from `now` on in which the goal is reached. Undefined without a goal, or when it never is. */
export function goalReachedIn(savings: Counted, now: Month): Month | undefined {
  if (savings.goal <= 0) return undefined;
  if (savedIn(savings, now) >= savings.goal) return now;
  return savingsMonths(savings, addMonths(now, FAR)).find(({ month, saved }) => month > now && saved >= savings.goal)?.month;
}

/** The most that can be taken out in a month, so that nothing is below 0 in it or later. */
export function mostToTakeOut(savings: Counted, month: Month, now: Month): number {
  const last = [month, now, ...savings.moves.map((move) => move.month)].sort().at(-1)!;
  const later = savingsMonths(savings, last).filter((one) => one.month > month);
  return Math.max(0, Math.min(savedIn(savings, month), ...later.map(({ saved }) => saved)));
}

/** After an earlier payment is changed or removed: the first month with less than 0 in it, if there was more before. */
export function overdrawnIn(before: Counted, after: Counted, now: Month): Month | undefined {
  const last = [now, ...[...before.moves, ...after.moves].map(({ month }) => month)].sort().at(-1)!;
  const was = new Map(savingsMonths(before, last).map(({ month, saved }) => [month, saved]));
  return savingsMonths(after, last).find(({ month, saved }) => saved < 0 && saved < (was.get(month) ?? before.opening))?.month;
}

/** What a plan put in until the end of a month. */
export const putInBy = (savings: Counted, planId: string, until: Month): number => savingsMonths(savings, until).reduce((sum, { byPlan }) => sum + (byPlan[planId] ?? 0), 0);

/** Whether a plan puts nothing in after `now` any more. */
export function isOver(savings: Counted, plan: SavingsPlan, now: Month): boolean {
  const { schedule, until } = plan;
  if (schedule.kind === 'once' ? schedule.month <= now : schedule.to !== undefined && schedule.to <= now) return true;
  return until > 0 && savingsMonths(savings, now).some(({ month, saved }) => month >= firstMonthOf(schedule) && saved >= until);
}

/** The same plan from the month after `now` on, for what may not change the months before. */
export function fromNext({ amount, schedule }: Pick<SavingsPlan, 'amount' | 'schedule'>, now: Month): Pick<SavingsPlan, 'amount' | 'schedule'> {
  const next = addMonths(now, 1);
  if (schedule.kind === 'once' || schedule.from >= next) return { amount, schedule };
  // A yearly one stays in its month.
  const from = monthsBetween(next, addMonths(next, 11)).find((month) => schedule.kind === 'months' || happensIn({ ...schedule, to: undefined }, month)) ?? next;
  const changes = amount.changes?.filter((change) => change.from > from) ?? [];
  return { amount: { minor: amountIn(amount, from), ...(changes.length > 0 && { changes }) }, schedule: { ...schedule, from } };
}
