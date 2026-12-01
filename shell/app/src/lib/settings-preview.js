/**
 * @file The Look page's miniature of Start, as geometry only: the phone's grid (design/grid/GRID.md)
 * and the new home's entries, packed the way Start packs them. The view draws the tiles; this module
 * says where each one goes and which ones a short screen keeps, the same maths the real menu uses.
 */

export const PREVIEW_WIDTH = 390;
export const PREVIEW_HEIGHT = 844;
const MARGIN = 16;
const GAP = 6;
const COLUMNS = 4;
const STATUS = 44;
const AIR = 6;
const CLEAR = 76;
const CHROME = 120;

/**
 * @typedef {{ id: string, cols: number, steps: number, priority: number, row?: number, col?: number }} Tile
 * @typedef {{ x: number, y: number, width: number, height: number }} Box
 */

/** @type {ReadonlyArray<Tile>} */
export const PREVIEW_TILES = Object.freeze([
  { id: "me", cols: 2, steps: 4, priority: 9 },
  { id: "messages", cols: 2, steps: 4, priority: 9 },
  { id: "today", cols: 4, steps: 4, priority: 9 },
  { id: "player", cols: 4, steps: 1, priority: 7 },
  { id: "browser", cols: 1, steps: 2, priority: 6 },
  { id: "runs", cols: 1, steps: 2, priority: 6 },
  { id: "hn", cols: 1, steps: 2, priority: 5 },
  { id: "github", cols: 1, steps: 2, priority: 5 },
  { id: "suggested", cols: 2, steps: 2, priority: 6 },
  { id: "files", cols: 1, steps: 2, priority: 4 },
  { id: "workshop", cols: 1, steps: 2, priority: 4 },
]);

/** @type {ReadonlyArray<{ id: string, cols: number }>} */
export const PREVIEW_DOCK = Object.freeze([
  { id: "phone", cols: 1 },
  { id: "field", cols: 2 },
  { id: "camera", cols: 1 },
]);

/**
 * The unit `u`, the step `s` and the number of steps `N` that fit a Start W wide on an H tall screen.
 * @param {number} width
 * @param {number} height
 * @returns {{ u: number, s: number, N: number }}
 */
export const measure = (width, height) => {
  const u = (width - 2 * MARGIN - (COLUMNS - 1) * GAP) / COLUMNS;
  const s = (u + GAP) / 2;
  const N = Math.max(0, Math.floor((height - CHROME) / s));
  return { u, s, N };
};

const PHONE = measure(PREVIEW_WIDTH, PREVIEW_HEIGHT);

/**
 * Dense packing into four columns of steps: each tile takes the first free place scanning rows from
 * the top and columns from the left.
 * @param {ReadonlyArray<Tile>} tiles
 * @returns {Tile[]}
 */
export const pack = (tiles) => {
  /** @type {boolean[][]} */
  const filled = [];
  /**
   * @param {number} row
   * @param {number} col
   * @returns {boolean}
   */
  const at = (row, col) => filled[row] !== undefined && filled[row][col] === true;
  /** @type {Tile[]} */
  const placed = [];
  for (const tile of tiles) {
    let done = false;
    for (let row = 0; !done && row < 400; row += 1)
      for (let col = 0; col + tile.cols <= COLUMNS && !done; col += 1) {
        let free = true;
        for (let r = row; r < row + tile.steps && free; r += 1)
          for (let c = col; c < col + tile.cols; c += 1)
            if (at(r, c)) free = false;

        if (!free) continue;
        for (let r = row; r < row + tile.steps; r += 1) {
          filled[r] = filled[r] || [];
          for (let c = col; c < col + tile.cols; c += 1) filled[r][c] = true;
        }
        placed.push({ ...tile, row, col });
        done = true;
      }

  }
  return placed;
};

/**
 * @param {ReadonlyArray<Tile>} placed
 * @returns {number}
 */
export const stepsOf = (placed) => Math.max(0, ...placed.map((tile) => (tile.row ?? 0) + tile.steps));

/**
 * The tiles the home keeps: the dock always takes the last step, so the tiles may use N - 1. Tiles
 * leave from the lowest priority, the last of that priority first, until the rest fits.
 * @param {ReadonlyArray<Tile>} tiles
 * @param {number} N
 * @returns {Tile[]}
 */
export const fit = (tiles, N) => {
  const kept = tiles.slice();
  const limit = Math.max(0, N - 1);
  while (kept.length > 0 && stepsOf(pack(kept)) > limit) {
    let lowest = Infinity;
    for (const tile of kept) lowest = Math.min(lowest, tile.priority);
    let last = -1;
    for (let index = 0; index < kept.length; index += 1)
      if (kept[index].priority === lowest) last = index;

    if (last < 0) break;
    kept.splice(last, 1);
  }
  return kept;
};

/**
 * @param {number} col
 * @param {number} row
 * @param {number} cols
 * @param {number} steps
 * @returns {{ box: Box, pos: string }}
 */
const geometry = (col, row, cols, steps) => {
  const x = MARGIN + col * (PHONE.u + GAP);
  const y = STATUS + AIR + row * PHONE.s;
  const width = cols * PHONE.u + (cols - 1) * GAP;
  const height = steps * PHONE.s - GAP;
  return { box: { x, y, width, height }, pos: -x + "px " + -y + "px" };
};

/**
 * The whole miniature: the placed tiles and the dock with their boxes.
 * @returns {{ tiles: (Tile & { box: Box, pos: string })[], dock: ({ id: string, cols: number, box: Box })[] }}
 */
export const previewLayout = () => {
  const kept = fit(PREVIEW_TILES, PHONE.N);
  const placed = pack(kept).map((tile) => {
    const { box, pos } = geometry(tile.col ?? 0, tile.row ?? 0, tile.cols, tile.steps);
    return { ...tile, box, pos };
  });
  const dockY = PREVIEW_HEIGHT - CLEAR - (PHONE.s - GAP);
  let col = 0;
  const dock = PREVIEW_DOCK.map((entry) => {
    const box = { x: MARGIN + col * (PHONE.u + GAP), y: dockY, width: entry.cols * PHONE.u + (entry.cols - 1) * GAP, height: PHONE.s - GAP };
    col += entry.cols;
    return { ...entry, box };
  });
  return { tiles: placed, dock };
};
