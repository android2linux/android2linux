# Apps for your Linux phone

Many services have no Linux app, only a web app designed for a desktop screen. Each folder here turns one of them into a phone app: the site in a Chromium app window that fits the screen, with a small extension that reworks the layout for a phone where it's needed, and an icon in your app grid.

## Catalogue

<!-- CATALOGUE:START -->
| App | What it is | Kind | Layouts | Last tested on |
|---|---|---|---|---|
| [Lichess](lichess/) | Free, open-source chess: play people or the computer, puzzles, study. The site already fits a phone screen. | site | phone, desktop | Xiaomi Redmi Note 9 Pro Max (excalibur), postmarketOS v26.06, Phosh (2026-11-21) |
| [WhatsApp](whatsapp/) | WhatsApp Web with a phone layout: one pane at a time, a back button, a bottom bar. | site | phone, desktop | Xiaomi Redmi Note 9 Pro Max (excalibur), postmarketOS v26.06, Phosh (2026-11-21) |
<!-- CATALOGUE:END -->

## Install an app

On the phone (postmarketOS with Phosh, or similar, with Chromium installed), from a clone of this repository:

```sh
sh apps/install whatsapp --copy-profile --hide-web-app
```

`--copy-profile` copies your Chromium profile so you stay logged in to the site (close Chromium first); without it, you log in once in the new app. `--hide-web-app` hides an older web-app icon for the same site. `sh apps/install whatsapp --uninstall` removes it. The installer's header explains what it creates and why.

## How an app is made

```
apps/<id>/
  app.json        the app's record: name, kind, URL, description, icon, categories, where it was tested
  extension/      a Chromium extension (Manifest V3) that adapts the layout, if the site needs one;
                  its folder is the one adapter.js is in, and it must hold manifest.json
  icon.png        optional, 512×512, named by icon.file; or icon.url, fetched at install time
  README.md       what it does, how it works, its limits and risks, credit
```

`app.json`:

```json
{
  "id": "whatsapp",
  "kind": "site",
  "name": "WhatsApp",
  "description": "One line on what it is.",
  "icon": { "name": "", "url": "", "file": "", "text": "W", "ink": false },
  "color": "#128c4a",
  "categories": ["Network", "InstantMessaging"],
  "layouts": ["phone", "desktop"],
  "entry": "https://web.whatsapp.com/",
  "window": null,
  "adapter": { "css": "extension/adapter.css", "js": "extension/adapter.js", "runAt": "document-idle" },
  "uses": ["notifications"],
  "version": "2026.11.21",
  "tested": [{ "date": "2026-11-21", "device": "…", "os": "…" }],
  "notes": "Anything a user should know first."
}
```

- `id`: `[a-z0-9-]{1,40}`, also the folder's name.
- `kind`: `shell`, `site`, `pwa` or `light`.
- `name`: 1 to 60 characters.
- `description`: one line, at most 300 characters.
- `icon`: `name` (an icon of the shell's own set), `url` (https), `file` (beside this record, e.g. `icon.png`), `text` (a letter or two drawn on the colour) and `ink` (draw the letter dark); each empty when unused.
- `color`: `#rrggbb`, the tile's and the bars' colour; `""` when the app has none.
- `categories`: at most 10 short strings.
- `layouts`: the screens it suits, `phone` and/or `desktop`.
- `entry`: the site's https URL for `site` and `pwa`; the bundle's index (an https URL or a path relative to the catalogue's base) for `light`; `""` for `shell`.
- `window`: a desktop's `{ "width", "height", "bare" }`, or `null` for the default.
- `adapter`: a site's phone layout, with `css` and `js` paths beside this record and `runAt` (`document-idle` or `document-start`), or `null`.
- `uses`: what it asks carlOS for, e.g. `notifications`, `location`, `files:pictures`.
- `version`: its version, `""` when it has none.
- `tested`: at most 10 entries of `date`, `device` and `os`, newest first.
- `notes`: an extra field for the folder's README; the generator leaves it out of the catalogue.
- `source`: set to `catalogue` by the generator, so it is not written here.

WhatsApp's `extension/manifest.json` stays for the Phosh installer, which loads the extension into Chromium; carlOS injects `adapter.css` and `adapter.js` into the app's own frame and does not need it.

After adding or changing an app, run `python3 apps/catalogue.py`. It regenerates the table above, and [`catalogue.json`](catalogue.json), the same apps for programs: an app store (LightOS's Store) or an installer reads it instead of every folder.

## Build a new one

The method is in [dev/](dev/): run the site on the phone with DevTools, map its layout with the structure probe (it never reads content), and change CSS live while you look at the phone. Rules for an adapter:

- Select by ids, roles and `data-testid` attributes, never by generated class names.
- If an anchor is missing, switch the whole adapter off: the stock site is better than a broken one.
- Only change layout. Never read, store or send the user's content.
- Check the service's terms, and say plainly in the app's README what they are.

With the carlOS skill installed, ask your assistant to "build a phone app for <site>" and it will follow this method with you.
