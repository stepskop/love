// What Hermes has on phones, and isn't in the `lib` of tsconfig.json yet. Look for the name in Hermes itself before you add one.
interface Array<T> {
  findLast(found: (value: T, index: number, all: T[]) => unknown, self?: unknown): T | undefined;
}
interface ReadonlyArray<T> {
  findLast(found: (value: T, index: number, all: readonly T[]) => unknown, self?: unknown): T | undefined;
}
