# Notes

Notes is carlOS's first Light app distributed as a bundle: a list of notes, newest first, each
titled by its first line and showing when it changed. Tap one to edit it in a full-screen textarea
that saves as you type; New makes a note and Delete asks first.

It runs at its own origin, `http://notes.apps.localhost:8471/`, so its IndexedDB store is its own:
nothing is shared with carlOS, the Browser or another app. It asks carlOS for nothing (`uses` is
empty), reaches no network and loads no fonts or analytics.

The look follows carlOS's design language: a dark ground, the app's amber `#f0a30a` top bar, flat
square surfaces, and the system's sans (Noto Sans where it is installed).

## Structure

| Path | What |
|---|---|
| `src/app.js` | The web host, the dark scheme and the root base |
| `src/models/note.js` | A note: its text, and when it was made and changed |
| `src/controllers/notes.js` | The live list, newest first, and create, save and delete |
| `src/views/app-root.js` | The amber top bar, Back and New, and `<app-container>` |
| `src/views/notes-list.js` | The list, each note's first line and changed time |
| `src/views/note-editor.js` | The textarea that saves on input, and Delete |
| `src/routes.js` | `/` and `/note/:id` |
| `src/styles.css` | The dark carlOS look, sized for 390 × 844 and a desktop window |
| `test/notes.test.js` | The controller's create, title, save, order and delete |
| `app.json` | The catalogue record: kind `light`, version and entry `bundle/` |
| `build.sh` | Builds with `light build` and writes `bundle/` and `files.json` |

## Build

The app links a light checkout (see `package.json`), so install once with `pnpm install`, then:

```sh
sh build.sh
```

`build.sh` runs `light build`, replaces `bundle/` with the build's files and writes
`bundle/files.json`: the version from `app.json` and every file with its size, sorted by path.
`bundle/` is committed so the catalogue can serve it from GitHub. Raise `version` in `app.json`
on every change before rebuilding.
