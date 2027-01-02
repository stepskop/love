import type { PlanData } from '../plan/plan';

/** What is filled in. Each one is a step of the first start. */
export interface Steps {
  /** What the person had at some point. Without it, free money would only be a difference. */
  have: boolean;
  earn: boolean;
  spend: boolean;
}

export const stepsOf = ({ start, corrections = [], streams, spending }: Pick<PlanData, 'start' | 'corrections' | 'streams' | 'spending'>): Steps => ({
  have: start !== undefined || corrections.some(({ amount }) => 'set' in amount),
  earn: streams.some(({ items }) => items.length > 0),
  spend: spending.length > 0,
});

/** Whether there is enough for the Overview. Somebody can have only an income, or only expenses. */
export const canShow = ({ have, earn, spend }: Steps) => have && (earn || spend);
export const allDone = ({ have, earn, spend }: Steps) => have && earn && spend;
