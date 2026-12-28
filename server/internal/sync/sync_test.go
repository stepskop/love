package sync

import (
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"love/server/internal/store"
)

const valid = `{"id":"01890a5d-ac96-774b-bcce-b302099a8057","editId":"e","entity":"income_rule","entityId":"01890a5d-ac96-774b-bcce-b302099a8058","field":"amount","value":{"minor":9007199254740991,"currency":"CZK"},"editedAt":1,"deviceId":"d"}`

func start(t *testing.T) *httptest.Server {
	t.Helper()
	s, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { s.Close() })
	server := httptest.NewServer(Handler(s, time.Now))
	t.Cleanup(server.Close)
	return server
}

func post(t *testing.T, server *httptest.Server, body string) (int, string) {
	t.Helper()
	res, err := http.Post(server.URL+"/api/v1/changes", "application/json", strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	text, err := io.ReadAll(res.Body)
	if err != nil {
		t.Fatal(err)
	}
	return res.StatusCode, string(text)
}

func get(t *testing.T, server *httptest.Server, path string) (int, string) {
	t.Helper()
	res, err := http.Get(server.URL + path)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	text, err := io.ReadAll(res.Body)
	if err != nil {
		t.Fatal(err)
	}
	return res.StatusCode, string(text)
}

func TestLargeAmountsComeBackExactly(t *testing.T) {
	server := start(t)
	if status, body := post(t, server, `{"changes":[`+valid+`]}`); status != http.StatusOK {
		t.Fatalf("got %d: %s", status, body)
	}
	if _, body := get(t, server, "/api/v1/changes"); !strings.Contains(body, `"minor":9007199254740991`) {
		t.Errorf("the amount changed: %s", body)
	}
}

func TestSendRefuses(t *testing.T) {
	server := start(t)
	long := `"` + strings.Repeat("x", maxValue) + `"`
	for name, body := range map[string]string{
		"not JSON":         `{`,
		"id not a UUIDv7":  `{"changes":[` + strings.Replace(valid, "774b", "474b", 1) + `]}`,
		"no value":         `{"changes":[` + strings.Replace(valid, `"value"`, `"other"`, 1) + `]}`,
		"no editId":        `{"changes":[` + strings.Replace(valid, `"editId":"e",`, ``, 1) + `]}`,
		"no field":         `{"changes":[` + strings.Replace(valid, `"field":"amount"`, `"field":""`, 1) + `]}`,
		"value too large":  `{"changes":[` + strings.Replace(valid, `{"minor":9007199254740991,"currency":"CZK"}`, long, 1) + `]}`,
		"too many changes": `{"changes":[` + strings.Repeat(valid+",", maxChanges) + valid + `]}`,
		// One bad change means that none are saved.
		"second is wrong": `{"changes":[` + valid + `,{}]}`,
	} {
		t.Run(name, func(t *testing.T) {
			if status, text := post(t, server, body); status != http.StatusBadRequest || !strings.Contains(text, `"message"`) {
				t.Errorf("got %d: %s", status, text)
			}
		})
	}
	if _, body := get(t, server, "/api/v1/changes"); body != `{"changes":[],"hasMore":false}`+"\n" {
		t.Errorf("something was saved: %s", body)
	}
}

func TestFetchRefusesBadNumber(t *testing.T) {
	server := start(t)
	for _, after := range []string{"-1", "x", "1.5"} {
		if status, _ := get(t, server, "/api/v1/changes?after="+after); status != http.StatusBadRequest {
			t.Errorf("after=%s: got %d, want 400", after, status)
		}
	}
}
