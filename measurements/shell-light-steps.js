// The same run for the old shell and the new: set up and reload, unlock, open Messages from its tile,
// Home, open Music from the player, Home, the switcher, Home.
const click = (selector) => `const el = document.querySelector(${JSON.stringify(selector)}); if (el) el.click(); else throw new Error(${JSON.stringify("no " + selector)});`;
export default [
  { name: "setup", script: `localStorage.setItem("carlos.onboarded", "1"); setTimeout(() => location.reload(), 10);`, wait: 7000 },
  { name: "unlock", script: `if (window.__shell) window.__shell.unlock(); else { const lock = document.querySelector(".lock-handle"); if (lock && document.body.classList.contains("locked")) lock.click(); }`, wait: 1800 },
  { name: "open messages", script: click('[aria-label="Messages"]'), wait: 1500 },
  { name: "home", script: click('.navbar [aria-label="Home"]'), wait: 1200 },
  { name: "open music", script: click(".tile.player"), wait: 1500 },
  { name: "home again", script: click('.navbar [aria-label="Home"]'), wait: 1200 },
  { name: "switcher", script: click('.navbar [aria-label="Apps"]'), wait: 1200 },
  { name: "home from switcher", script: click('.navbar [aria-label="Home"]'), wait: 1200 },
];
