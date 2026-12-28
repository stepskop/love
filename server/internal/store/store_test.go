package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"path/filepath"
	"sync"
	"testing"

	"love/server/internal/api"
)

func open(t *testing.T) *Store {
	t.Helper()
	s, err := Open(filepath.Join(t.TempDir(), "users", "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

func change(id string, editedAt int64, value string) api.Change {
	return api.Change{Id: id, EditId: id, Entity: "income_rule", EntityId: "item", Field: "amount", Value: json.RawMessage(value), EditedAt: editedAt, DeviceId: "device"}
}

func TestAppendTwiceSavesOnce(t *testing.T) {
	s := open(t)
	first, err := s.Append(context.Background(), []api.Change{change("a", 10, `1`)}, 100)
	if err != nil {
		t.Fatal(err)
	}
	// The second time it arrives later and with another value. The first one must stay.
	second, err := s.Append(context.Background(), []api.Change{change("a", 20, `2`)}, 200)
	if err != nil {
		t.Fatal(err)
	}
	if first[0] != second[0] {
		t.Errorf("answers differ: %+v and %+v", first[0], second[0])
	}
	saved, _, err := s.After(context.Background(), 0, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(saved) != 1 || string(saved[0].Value) != "1" {
		t.Errorf("got %+v, want only the first change", saved)
	}
}

func TestAppendBringsFutureEditsBack(t *testing.T) {
	s := open(t)
	got, err := s.Append(context.Background(), []api.Change{change("past", 50, `1`), change("future", 500, `1`)}, 100)
	if err != nil {
		t.Fatal(err)
	}
	if got[0].EditedAt != 50 || got[1].EditedAt != 100 {
		t.Errorf("got %d and %d, want 50 and 100", got[0].EditedAt, got[1].EditedAt)
	}
}

func TestAfterReturnsPages(t *testing.T) {
	s := open(t)
	var changes []api.Change
	for i := range 5 {
		changes = append(changes, change(fmt.Sprint(i), 1, `1`))
	}
	if _, err := s.Append(context.Background(), changes, 100); err != nil {
		t.Fatal(err)
	}
	var seq int64
	var ids string
	for _, want := range []struct {
		count int
		more  bool
	}{{2, true}, {2, true}, {1, false}, {0, false}} {
		page, more, err := s.After(context.Background(), seq, 2)
		if err != nil {
			t.Fatal(err)
		}
		if len(page) != want.count || more != want.more {
			t.Fatalf("got %d changes and more=%v, want %+v", len(page), more, want)
		}
		for _, c := range page {
			ids += c.Id
			seq = c.Seq
		}
	}
	if ids != "01234" {
		t.Errorf("got order %s", ids)
	}
}

func TestAfterNeverSplitsAnEdit(t *testing.T) {
	s := open(t)
	var changes []api.Change
	for i, edit := range []string{"a", "b", "b", "b", "c"} {
		c := change(fmt.Sprint(i), 1, `1`)
		c.EditId = edit
		changes = append(changes, c)
	}
	if _, err := s.Append(context.Background(), changes, 100); err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		after int64
		limit int
		want  int
		more  bool
	}{
		{0, 3, 1, true},  // b would be cut, so only a.
		{1, 3, 3, true},  // All of b.
		{1, 4, 4, false}, // b and c.
		{1, 2, 2, true},  // b can't fit, but the reader must still get further.
	} {
		page, more, err := s.After(context.Background(), test.after, test.limit)
		if err != nil {
			t.Fatal(err)
		}
		if len(page) != test.want || more != test.more {
			t.Errorf("after %d, limit %d: got %d changes and more=%v, want %d and %v", test.after, test.limit, len(page), more, test.want, test.more)
		}
	}
}

func TestOpenUpdatesAnOlderFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "test.db")
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(migrations[0] + `INSERT INTO changes VALUES (7, 'a', 'income_rule', 'item', 'amount', '1', 1, 'd', 1)`); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	for range 2 { // The second time there is nothing left to do.
		s, err := Open(path)
		if err != nil {
			t.Fatal(err)
		}
		got, _, err := s.After(context.Background(), 0, 10)
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 1 || got[0].Seq != 7 || got[0].EditId != "a" {
			t.Errorf("got %+v", got)
		}
		s.Close()
	}
}

// A reader that asks for "everything after N" while others write must never miss a change.
func TestReaderMissesNothingWhileOthersWrite(t *testing.T) {
	s := open(t)
	const writers, each = 8, 25
	var wg sync.WaitGroup
	for w := range writers {
		wg.Go(func() {
			for i := range each {
				if _, err := s.Append(context.Background(), []api.Change{change(fmt.Sprintf("%d-%d", w, i), 1, `1`)}, 100); err != nil {
					t.Error(err)
				}
			}
		})
	}
	done := make(chan struct{})
	go func() { wg.Wait(); close(done) }()

	seen := 0
	var seq int64
	for finished := false; ; {
		page, more, err := s.After(context.Background(), seq, 10)
		if err != nil {
			t.Fatal(err)
		}
		for _, c := range page {
			seq = c.Seq
			seen++
		}
		if finished && !more {
			break
		}
		select {
		case <-done:
			finished = true // Read once more: the last changes may have come after this page.
		default:
		}
	}
	if seen != writers*each {
		t.Errorf("the reader saw %d changes, want %d", seen, writers*each)
	}
}
