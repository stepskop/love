// Package sync answers the requests that send and fetch changes.
package sync

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"time"

	"love/server/internal/api"
	"love/server/internal/store"
)

const (
	maxBody    = 10 << 20 // 10 MB, enough for maxChanges of the largest size.
	maxChanges = 500      // In one request. The same number is in api/openapi.yaml.
	maxValue   = 16 << 10
	maxName    = 64
)

var uuidV7 = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

// Handler returns the routes. now is passed in so that tests can set the time.
func Handler(s *store.Store, now func() time.Time) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/changes", func(w http.ResponseWriter, r *http.Request) { fetch(w, r, s) })
	mux.HandleFunc("POST /api/v1/changes", func(w http.ResponseWriter, r *http.Request) { send(w, r, s, now) })
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusNotFound, "This address doesn't exist. The app and the server may be different versions.")
	})
	return mux
}

func fetch(w http.ResponseWriter, r *http.Request, s *store.Store) {
	var after int64
	if text := r.URL.Query().Get("after"); text != "" {
		var err error
		if after, err = strconv.ParseInt(text, 10, 64); err != nil || after < 0 {
			writeError(w, http.StatusBadRequest, "after must be a whole number, 0 or more")
			return
		}
	}
	changes, hasMore, err := s.After(r.Context(), after, maxChanges)
	if err != nil {
		slog.Error("fetch changes", "error", err)
		writeError(w, http.StatusInternalServerError, "The server could not read the changes")
		return
	}
	writeJSON(w, http.StatusOK, api.FetchedChanges{Changes: changes, HasMore: hasMore})
}

func send(w http.ResponseWriter, r *http.Request, s *store.Store, now func() time.Time) {
	var body api.SentChanges
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBody)).Decode(&body); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			writeError(w, http.StatusRequestEntityTooLarge, "Too much data in one request")
			return
		}
		writeError(w, http.StatusBadRequest, "The request is not valid JSON")
		return
	}
	if len(body.Changes) > maxChanges {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Send at most %d changes at once", maxChanges))
		return
	}
	for i, c := range body.Changes {
		if err := check(c); err != nil {
			writeError(w, http.StatusBadRequest, fmt.Sprintf("Change %d: %v", i+1, err))
			return
		}
	}
	accepted, err := s.Append(r.Context(), body.Changes, now().UnixMilli())
	if err != nil {
		slog.Error("save changes", "error", err)
		writeError(w, http.StatusInternalServerError, "The server could not save the changes")
		return
	}
	writeJSON(w, http.StatusOK, api.AcceptedChanges{Changes: accepted})
}

// check looks at the size and shape only. The server doesn't know what the fields mean, so a new
// field in the app needs no change here.
func check(c api.Change) error {
	switch {
	case !uuidV7.MatchString(c.Id):
		return errors.New("id must be a lowercase UUIDv7")
	case !uuidV7.MatchString(c.EntityId):
		return errors.New("entityId must be a lowercase UUIDv7")
	case c.EditId == "" || len(c.EditId) > maxName:
		return fmt.Errorf("editId must have 1 to %d characters", maxName)
	case c.Entity == "" || len(c.Entity) > maxName:
		return fmt.Errorf("entity must have 1 to %d characters", maxName)
	case c.Field == "" || len(c.Field) > maxName:
		return fmt.Errorf("field must have 1 to %d characters", maxName)
	case c.DeviceId == "" || len(c.DeviceId) > maxName:
		return fmt.Errorf("deviceId must have 1 to %d characters", maxName)
	case len(c.Value) == 0:
		return errors.New("value is missing")
	case len(c.Value) > maxValue:
		return fmt.Errorf("value is larger than %d bytes", maxValue)
	case c.EditedAt <= 0:
		return errors.New("editedAt must be above 0")
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		slog.Warn("write response", "error", err) // Usually the device lost its connection.
	}
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, api.Error{Message: message})
}
