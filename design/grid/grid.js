// The Start grid's maths (GRID.md), shared by every design page that draws Start: the reference board
// (index.html) and the comparison page (../compare.html). The shell has its own copy in
// light's lc-tile-grid (packages/components/utils/tile-grid.js); the two must agree, and GRID.md is the source for both.

export const MARGIN = 16, GAP = 6, COLUMNS = 4, STATUS = 44, AIR = 6, CLEAR = 76;

/** The unit u (a square tile's side), the step s (half a row) and the capacity N in steps. */
export const measure = (W, H) => {
  const u = (W - 2 * MARGIN - (COLUMNS - 1) * GAP) / COLUMNS;
  const s = (u + GAP) / 2;
  const height = H - STATUS - AIR - CLEAR;
  const N = Math.floor((height + GAP) / s);
  // The dock is pinned to the bottom of the grid's area, just above the navigation bar; the air
  // left over sits between the tiles and the dock.
  return { u, s, N, free: height + GAP - N * s, dockY: H - CLEAR - (s - GAP) };
};

/** Where things go: x of a column, y of a step, the size of w columns and k steps. */
export const geometry = ({ u, s }) => ({
  x: (c) => MARGIN + c * (u + GAP),
  y: (r) => STATUS + AIR + r * s,
  width: (w) => w * u + (w - 1) * GAP,
  height: (k) => k * s - GAP,
});

/** Dense packing into four columns of steps, as CSS grid's dense flow does: each tile at the first
    place where its columns and steps are free, in order. */
export const pack = (tiles) => {
  const filled = [];
  const free = (r, c) => !(filled[r] && filled[r][c]);
  return tiles.map((tile) => {
    for (let r = 0; ; r++) for (let c = 0; c + tile.cols <= COLUMNS; c++) {
      let ok = true;
      for (let rr = r; rr < r + tile.steps && ok; rr++) for (let cc = c; cc < c + tile.cols; cc++) if (!free(rr, cc)) ok = false;
      if (!ok) continue;
      for (let rr = r; rr < r + tile.steps; rr++) { filled[rr] = filled[rr] || []; for (let cc = c; cc < c + tile.cols; cc++) filled[rr][cc] = true; }
      return { ...tile, row: r, col: c };
    }
  });
};

/** The tiles that fit above the dock (N − 1 steps): the lowest priority leaves first, the last of
    that priority first, until the rest fits. Answers the placed tiles and those left out. */
export const fit = (tiles, N) => {
  let kept = tiles.slice();
  let placed = pack(kept);
  const used = (p) => Math.max(0, ...p.map((t) => t.row + t.steps));
  while (kept.length > 0 && used(placed) > N - 1) {
    const low = Math.min(...kept.map((t) => t.priority));
    const at = kept.map((t) => t.priority).lastIndexOf(low);
    kept.splice(at, 1);
    placed = pack(kept);
  }
  return { placed, left: tiles.filter((t) => !kept.includes(t)), used: used(placed) };
};

/** The two homes, in columns, steps and priority (GRID.md, "The homes, measured"). */
export const HOMES = {
  classic: {
    name: "Classic",
    tiles: [
      { id: "me", label: "Me", cols: 2, steps: 4, priority: 9 }, { id: "messages", label: "Messages", cols: 2, steps: 4, priority: 9 },
      { id: "today", label: "Today", cols: 4, steps: 2, priority: 9 },
      { id: "p1", label: "carlOS", cols: 2, steps: 2, priority: 5 }, { id: "p2", label: "android2linux", cols: 2, steps: 2, priority: 5 },
      { id: "p3", label: "Lisbon trip", cols: 2, steps: 2, priority: 4 }, { id: "p4", label: "Taxes", cols: 2, steps: 2, priority: 4 },
      ...["WhatsApp", "X", "Instagram", "Claude"].map((label) => ({ id: label, label, cols: 1, steps: 2, priority: 3 })),
      ...["DeepSeek", "Hacker News", "Lobsters", "GitHub"].map((label) => ({ id: label, label, cols: 1, steps: 2, priority: 2 })),
    ],
    dock: [{ id: "browser", label: "Browser", cols: 1 }, { id: "field", label: "Search", cols: 2 }, { id: "files", label: "Files", cols: 1 }],
  },
  new: {
    name: "New",
    tiles: [
      { id: "me", label: "Me", cols: 2, steps: 4, priority: 9 }, { id: "messages", label: "Messages", cols: 2, steps: 4, priority: 9 },
      { id: "today", label: "Today", cols: 4, steps: 4, priority: 9 },
      { id: "player", label: "Now playing", cols: 4, steps: 1, priority: 7 },
      { id: "browser", label: "Browser", cols: 1, steps: 2, priority: 6 }, { id: "runs", label: "Runs", cols: 1, steps: 2, priority: 6 },
      { id: "hn", label: "Hacker News", cols: 1, steps: 2, priority: 5 }, { id: "github", label: "GitHub", cols: 1, steps: 2, priority: 5 },
      { id: "suggested", label: "Suggested", cols: 2, steps: 2, priority: 6 },
      { id: "files", label: "Files", cols: 1, steps: 2, priority: 4 }, { id: "workshop", label: "Workshop", cols: 1, steps: 2, priority: 4 },
    ],
    dock: [{ id: "phone", label: "Phone", cols: 1 }, { id: "field", label: "Search or ask", cols: 2 }, { id: "camera", label: "Camera", cols: 1 }],
  },
};
