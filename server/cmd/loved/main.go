// Command loved is the Love server: it syncs changes and serves the web app.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"love/server/internal/store"
	"love/server/internal/sync"
	"love/server/internal/web"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "address to listen on")
	data := flag.String("data", "data", "folder for the database files")
	dev := flag.String("dev", "", "address of the Expo development server, to use instead of the built-in web app")
	flag.Parse()

	// main only reports the error. Deferred calls don't run after os.Exit, so the work is in run.
	if err := run(*addr, *data, *dev); err != nil {
		slog.Error("stopped", "error", err)
		os.Exit(1)
	}
}

func run(addr, data, dev string) error {
	// There is no sign-in yet, so everyone who can reach the server shares this one account.
	account, err := store.Open(filepath.Join(data, "users", "test.db"))
	if err != nil {
		return err
	}
	defer account.Close()

	app := web.Handler()
	if dev != "" {
		target, err := url.Parse(dev)
		if err != nil {
			return fmt.Errorf("read -dev: %w", err)
		}
		app = &httputil.ReverseProxy{Rewrite: func(r *httputil.ProxyRequest) {
			r.SetURL(target)
			// Expo refuses live updates that come from another address than its own.
			if r.In.Header.Get("Origin") != "" {
				r.Out.Header.Set("Origin", dev)
			}
		}}
	}

	mux := http.NewServeMux()
	// Refuses changes sent by other websites open in the same browser.
	mux.Handle("/api/", http.NewCrossOriginProtection().Handler(sync.Handler(account, time.Now)))
	mux.Handle("/", app)

	server := &http.Server{Addr: addr, Handler: mux, ReadHeaderTimeout: 10 * time.Second}

	// The context ends on Ctrl+C or when the system asks the program to stop.
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// ListenAndServe blocks, so it runs in a goroutine and reports back through a channel.
	failed := make(chan error, 1)
	go func() { failed <- server.ListenAndServe() }()
	slog.Info("Love is running", "address", "http://"+addr)
	slog.Warn("There is no sign-in yet. Anyone who can reach this address can read and change the data.")

	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	// Let requests that are being answered finish.
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := server.Shutdown(ctx); err != nil && !errors.Is(err, context.DeadlineExceeded) {
		return err
	}
	return nil
}
