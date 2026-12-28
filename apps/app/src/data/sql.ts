/** The little that the store needs from SQLite, so that tests can run it without a phone or a browser. */
export interface Sql {
  /** Runs statements that take no values. */
  exec(source: string): Promise<void>;
  run(source: string, values: SqlValue[]): Promise<void>;
  all<Row>(source: string, values: SqlValue[]): Promise<Row[]>;
}

export type SqlValue = string | number | null;
