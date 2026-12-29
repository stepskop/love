/**
 * The steps that bring an older database up to date, in order. Each one runs once.
 * Never change a step that people may already have run. Add a new one.
 */
export const MIGRATIONS = [
  `
  CREATE TABLE users (
    id       uuid PRIMARY KEY,
    last_seq bigint NOT NULL DEFAULT 0
  );

  -- Every edit ever made. This is the only copy of the data that can't be made again.
  CREATE TABLE changes (
    user_id     uuid   NOT NULL REFERENCES users,
    seq         bigint NOT NULL,
    id          uuid   NOT NULL,
    edit_id     text   NOT NULL,
    entity      text   NOT NULL,
    entity_id   uuid   NOT NULL,
    field       text   NOT NULL,
    value       json   NOT NULL,
    edited_at   bigint NOT NULL,
    device_id   text   NOT NULL,
    received_at bigint NOT NULL,
    PRIMARY KEY (user_id, seq),
    UNIQUE (user_id, id)
  );
  CREATE INDEX changes_edit ON changes (user_id, edit_id);
  CREATE INDEX changes_object ON changes (user_id, entity, entity_id);

  -- The current values, worked out from the changes. versions has the change that each value came from.
  CREATE TABLE objects (
    user_id  uuid    NOT NULL REFERENCES users,
    kind     text    NOT NULL,
    id       uuid    NOT NULL,
    deleted  boolean NOT NULL,
    data     jsonb   NOT NULL,
    versions jsonb   NOT NULL,
    PRIMARY KEY (user_id, kind, id)
  );
  `,

  // 2. Accounts. Before them everyone shared one user, who has no email until the first account takes it over.
  `
  ALTER TABLE users ADD COLUMN email text UNIQUE, ADD COLUMN password text;

  -- Every place where someone is signed in. Only a hash is saved, so a copy of the database signs nobody in.
  CREATE TABLE sessions (
    token_hash bytea  PRIMARY KEY,
    user_id    uuid   NOT NULL REFERENCES users ON DELETE CASCADE,
    used_at    bigint NOT NULL
  );
  CREATE INDEX sessions_user ON sessions (user_id);
  `,

  // 3. Outside services, such as Trading 212. The keys are encrypted, see vault.ts.
  `
  CREATE TABLE connections (
    user_id       uuid   NOT NULL REFERENCES users ON DELETE CASCADE,
    service       text   NOT NULL,
    keys          bytea  NOT NULL,
    -- What was fetched. It can be fetched again.
    saved         json   NOT NULL,
    refreshed_at  bigint NOT NULL,
    last_requests int    NOT NULL,
    PRIMARY KEY (user_id, service)
  );

  -- How many requests were sent in a month. Stays after disconnecting.
  CREATE TABLE service_requests (
    user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    service text NOT NULL,
    month   text NOT NULL,
    count   int  NOT NULL,
    PRIMARY KEY (user_id, service, month)
  );
  `,
];
