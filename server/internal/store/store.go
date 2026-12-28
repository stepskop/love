// Package store keeps one account's changes in one SQLite file.
package store

import (
	"context"
	"database/sql"
	"fmt"
	"net/url"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite" // Registers the "sqlite" driver. Pure Go, so builds need no C compiler.

	"love/server/internal/api"
)

// migrations bring an older file up to date, in order. Each one runs once.
// Never change one that people may already have run. Add a new one.
//
// The changes are the only copy of the data: devices work out the current values from them.
// STRICT makes SQLite enforce the column types, which it doesn't do by default.
var migrations = []string{
	// 1. The sync test.
	`CREATE TABLE IF NOT EXISTS changes (
		seq         INTEGER PRIMARY KEY AUTOINCREMENT,
		id          TEXT    NOT NULL UNIQUE,
		entity      TEXT    NOT NULL,
		entity_id   TEXT    NOT NULL,
		field       TEXT    NOT NULL,
		value       TEXT    NOT NULL,
		edited_at   INTEGER NOT NULL,
		device_id   TEXT    NOT NULL,
		received_at INTEGER NOT NULL
	) STRICT;`,

	// 2. Changes that were saved together have the same edit_id. Older ones count as saved alone.
	`ALTER TABLE changes ADD COLUMN edit_id TEXT NOT NULL DEFAULT '';
	UPDATE changes SET edit_id = id;`,
}

// Store is safe to use from several goroutines.
type Store struct {
	db *sql.DB
}

// Open opens the file, and creates it and its folder if they don't exist.
func Open(path string) (*Store, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, fmt.Errorf("create data folder: %w", err)
	}
	// FULL means that a change is on the disk before the device is told it was saved.
	options := url.Values{"_pragma": {"journal_mode(WAL)", "synchronous(FULL)", "busy_timeout(5000)"}}
	db, err := sql.Open("sqlite", "file:"+filepath.ToSlash(path)+"?"+options.Encode())
	if err != nil {
		return nil, fmt.Errorf("open %s: %w", path, err)
	}
	// sql.DB is a pool of connections, not one connection. SQLite allows one writer at a time, so a
	// pool of one makes requests wait their turn here instead of failing with "database is locked".
	// It also means that a change can never become visible after one with a higher seq.
	db.SetMaxOpenConns(1)
	if err := migrate(db); err != nil {
		db.Close()
		return nil, fmt.Errorf("prepare %s: %w", path, err)
	}
	return &Store{db: db}, nil
}

func (s *Store) Close() error { return s.db.Close() }

func migrate(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback() // Does nothing once Commit has succeeded.

	var done int // SQLite keeps this number in the file for programs to use. It starts at 0.
	if err := tx.QueryRow(`PRAGMA user_version`).Scan(&done); err != nil {
		return err
	}
	if done > len(migrations) {
		return fmt.Errorf("the file is from a newer version of the server (%d, this one knows %d)", done, len(migrations))
	}
	for i, step := range migrations[done:] {
		if _, err := tx.Exec(step); err != nil {
			return fmt.Errorf("migration %d: %w", done+i+1, err)
		}
	}
	// PRAGMA doesn't accept ? values. This is safe because the number is our own.
	if _, err := tx.Exec(fmt.Sprintf(`PRAGMA user_version = %d`, len(migrations))); err != nil {
		return err
	}
	return tx.Commit()
}

// Append saves all the changes, or none. A change id that is already saved is left as it is, and
// is answered like the first time, so sending is safe to repeat.
//
// receivedAt is in milliseconds since 1970. An edit can't be newer than that: a device with a
// wrong clock would otherwise win every conflict until its date arrives.
func (s *Store) Append(ctx context.Context, changes []api.Change, receivedAt int64) ([]api.AcceptedChange, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback() // Does nothing once Commit has succeeded.

	accepted := make([]api.AcceptedChange, 0, len(changes))
	for _, c := range changes {
		_, err := tx.ExecContext(ctx, `
			INSERT INTO changes (id, edit_id, entity, entity_id, field, value, edited_at, device_id, received_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT (id) DO NOTHING`,
			c.Id, c.EditId, c.Entity, c.EntityId, c.Field, string(c.Value), min(c.EditedAt, receivedAt), c.DeviceId, receivedAt)
		if err != nil {
			return nil, fmt.Errorf("save change %s: %w", c.Id, err)
		}
		a := api.AcceptedChange{Id: c.Id}
		err = tx.QueryRowContext(ctx, `SELECT seq, edited_at FROM changes WHERE id = ?`, c.Id).Scan(&a.Seq, &a.EditedAt)
		if err != nil {
			return nil, fmt.Errorf("read change %s: %w", c.Id, err)
		}
		accepted = append(accepted, a)
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return accepted, nil
}

// After returns up to limit changes with a seq above the given one, in order, and whether there are more.
// It leaves out the start of an edit that doesn't fit, so that no device ever has a part of one.
func (s *Store) After(ctx context.Context, seq int64, limit int) ([]api.StoredChange, bool, error) {
	// Asking for one extra row shows whether there are more.
	rows, err := s.db.QueryContext(ctx, `
		SELECT seq, id, edit_id, entity, entity_id, field, value, edited_at, device_id
		FROM changes WHERE seq > ? ORDER BY seq LIMIT ?`, seq, limit+1)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()

	changes := []api.StoredChange{} // Not nil, which would become null in JSON.
	for rows.Next() {
		var c api.StoredChange
		var value string
		if err := rows.Scan(&c.Seq, &c.Id, &c.EditId, &c.Entity, &c.EntityId, &c.Field, &value, &c.EditedAt, &c.DeviceId); err != nil {
			return nil, false, err
		}
		c.Value = []byte(value)
		changes = append(changes, c)
	}
	if err := rows.Err(); err != nil {
		return nil, false, err
	}
	if len(changes) <= limit {
		return changes, false, nil
	}
	end := limit
	for end > 0 && changes[end-1].EditId == changes[limit].EditId {
		end--
	}
	if end == 0 {
		// One edit fills more than a page. The app never makes one, but stopping here would mean
		// that the device could never fetch what comes after it.
		end = limit
	}
	return changes[:end], true, nil
}
