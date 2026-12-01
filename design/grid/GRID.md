# The Start grid

How the phone's home screen is measured: one rule for every tile, every row and the dock, on any
screen size. Written 2026-11-30 as part of the design work, to be published with the design.

## Why a grid with a formula

Start is a grid of square tiles, four columns across, in the tradition of Windows Phone. Until now
its pieces were sized one by one: tiles from the width, the dock a fixed 56 px, the search field
its own height. Every new tile was a small negotiation, and nothing said how many fit on a given
phone. This document turns the grid into a formula, so the layout follows from the screen.

## The two measures

Everything is built from the screen's width **W** and three constants:

| Constant | Value | What it is |
|---|---|---|
| margin **m** | 16 px | the space at each side of the grid |
| gap **g** | 6 px | the space between any two tiles |
| columns **c** | 4 | tiles across |

**The unit u** is the width (and the height) of one square tile:

    u = (W − 2m − (c − 1)·g) / c

**The step s** is half a row, measured with its gap:

    s = (u + g) / 2

A step is the grid's vertical unit. A row of square tiles is exactly two steps (2s = u + g), so a
half-height row (one step) and a full row (two steps) always line up, whatever the phone.

## Sizes, in columns and steps

A tile is **w columns wide** and **k steps tall**. Its size on screen:

    width(w)  = w·u + (w − 1)·g
    height(k) = k·s − g

| Name | Columns × steps | At 390 px wide |
|---|---|---|
| small (1×1) | 1 × 2 | 85 × 85 |
| wide (2×1) | 2 × 2 | 176 × 85 |
| large (2×2) | 2 × 4 | 176 × 176 |
| full (4×2) | 4 × 4 | 358 × 176 |
| strip, half height | 2 or 4 × 1 | 176 or 358 × 39.5 |
| tall strip (one and a half rows) | 4 × 3 | 358 × 130.5 |

Strips are new: a half-height row that holds the search field, the dock's buttons, or a player for
what is playing. Any height in steps is allowed, so a tile can be a row and a half.

## How many fit: the capacity

The grid lives between the status bar (44 px, plus 6 px of air) and the space kept clear for the
navigation bar (76 px). On a screen **H** tall, the grid's height is

    G = H − 44 − 6 − 76

and the number of steps that fit is

    N = floor((G + g) / s)

| Phone | Screen | u | s | Steps N | Rows | Left over |
|---|---|---|---|---|---|---|
| iPhone SE | 375 × 667 | 81.25 | 43.63 | 12 | 6 | 23.5 px |
| Redmi Note 9S (our phone), most Androids | 360 × 800 | 77.5 | 41.75 | 16 | 8 | 12 px |
| The design baseline | 390 × 844 | 85 | 45.5 | 15 | 7.5 | 41.5 px |
| Pixel 8 | 412 × 915 | 90.5 | 48.25 | 16 | 8 | 23 px |
| iPhone 15 Pro Max | 430 × 932 | 95 | 50.5 | 16 | 8 | 4 px |

What is left over is not stretched into the tiles: it stays as air between the tiles and the dock,
so tiles keep their exact squares. The dock itself is pinned to the bottom of the grid's area,
12 px above the navigation bar: its top is H − 76 − (s − g).

## A home is a list that fits

A home lists its tiles in reading order, each with its columns, steps and a **priority**. The
layout packs them into four columns, row by row (dense packing: a small tile fills a gap left by a
wide one). If the home needs more steps than N, tiles leave from the lowest priority up until it
fits, never cut in half. The dock is always the last row, always kept.

## Touch

A touch target is at least 44 px (GUIDELINES.md). A strip's height alone (s − g: 35.75 to
44.5 px) is under that on most phones, so a strip's touch area reaches into the gaps around it: a
strip answers to the whole step, s, which is 41.75 px on our phone and 45.5 px at the baseline,
and a strip's targets are at least two columns wide, except where its row holds nothing else
(the dock's square buttons are a full step tall and a column wide, s × u).

## The homes, measured

**Classic** (15 steps): Me 2×4 and Messages 2×4 (4 steps), Today 4×2 (2), the projects as four
wide tiles (4), eight sites (4), the dock (1). It fills the baseline exactly and has a step of air
on 360 × 800; on an iPhone SE the last row of sites leaves.

**New** (14 steps): Me 2×4 and Messages 2×4 (4), Today 4×4 (4), the player strip 4×1 in the
middle (1), the doors Browser, Runs, Hacker News and GitHub (2), Suggested as a wide tile 2×2
beside Files and the Workshop (2), the dock strip (1). A step of air at the baseline, two on our
phone; on an iPhone SE the lowest row (Suggested, Files, Workshop) leaves.

## Where it lives

- The constants and the formulas: `design/system/tokens.mjs` (grid).
- The reference board: `design/grid/` (traces over Start, the table, the homes).
- The shell: Start's grid is a CSS grid of steps (`grid-auto-rows: s − g`, `gap: g`), each tile
  spanning its steps; a home in `shell/app/src/lib/home.js` names columns, steps and priority.
