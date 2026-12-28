// Package web serves the web build of the app from inside the program.
package web

import (
	"embed"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"strings"
)

// "npm run build" copies the web build into dist before compiling. The all: prefix includes files
// that start with "." or "_", which embed leaves out by default. Expo's folder is called _expo.
//
//go:embed all:dist
var files embed.FS

func init() {
	// Go asks the system for file types. On Windows the registry can answer text/plain for .js,
	// and browsers then refuse to run it.
	for ext, kind := range map[string]string{".js": "text/javascript; charset=utf-8", ".wasm": "application/wasm"} {
		if err := mime.AddExtensionType(ext, kind); err != nil {
			panic(err)
		}
	}
}

// Handler serves the web build, and index.html for the app's own addresses.
func Handler() http.Handler {
	dist, err := fs.Sub(files, "dist")
	if err != nil {
		panic(err) // Only possible if the embed line above is wrong.
	}
	server := http.FileServerFS(dist)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		switch {
		case strings.HasPrefix(name, "_expo/static/") || strings.HasPrefix(name, "assets/"):
			// These names contain a hash of the contents, so they never change.
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		default:
			w.Header().Set("Cache-Control", "no-cache")
		}
		if _, err := fs.Stat(dist, name); name != "" && err != nil && path.Ext(name) == "" {
			r.URL.Path = "/"
		}
		if _, err := fs.Stat(dist, "index.html"); err != nil && r.URL.Path == "/" {
			http.Error(w, "This build has no web app. Run: npm run build", http.StatusNotFound)
			return
		}
		server.ServeHTTP(w, r)
	})
}
