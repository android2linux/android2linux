# @carlos/host

carlOS's host API as a look package or a Light app reaches it (ARCHITECTURE.md, "The host API"):

- `whenCarlos(waitMs?)`: the client carlOS injects as `window.carlos`, once it is there.
- `follow(carlos, { method?, event, take })`: asks for a value once and takes every event that
  carries it; answers the stop, for a controller's `$own`.
- `isLines`, `isMusic`: the shapes the lock and the home are sent, checked.
- `lightThemeOf(theme)`: the theme carlOS gives a look as a Light theme object, for `applyTheme`.
- `@carlos/host/dev`'s `installDevCarlos({ id, name, answers })`: a stand-in for working on a look
  outside the shell (only when the page is opened on its own).

The look packages (`apps/lock-mustache`, `apps/lock-glance`, `apps/home-mustache`) link it
(`"@carlos/host": "link:../../packages/carlos-host"`). `npm test` runs its tests under node.
