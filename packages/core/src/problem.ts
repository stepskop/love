import { FormulaError } from './formula';

/**
 * Something the user typed can't be calculated. The whole calculation stops, because a total that
 * quietly leaves an item out would be wrong. `itemId` says which item to fix.
 */
export class PlanError extends Error {
  constructor(
    readonly itemId: string,
    name: string,
    readonly problem: string,
  ) {
    super(`${name}: ${problem}`);
  }
}

/** Says which item a formula error belongs to. */
export function inside<T>(item: { id: string; name: string }, calculate: () => T): T {
  try {
    return calculate();
  } catch (error) {
    if (error instanceof FormulaError) throw new PlanError(item.id, item.name, error.message);
    throw error;
  }
}
