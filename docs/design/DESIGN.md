# Ivy Alley — DESIGN.md

How every screen of the game "담쟁이 골목" (`ivy-alley`) looks and where things sit. What must be on each screen and what it means is in the game design doc (`2026-12-26-ivy-alley-design.md`, section "화면"); this file only decides place, shape, size and state. The mock that follows these rules is `2026-12-26-ivy-alley-screens/index.html`. The art that the rules ask for is ordered in `2026-12-26-ivy-alley-resource-order.md` (bundle 5).

All on-screen text is Korean. Strings quoted here are the longest ones the layout was checked with.

## Overview

| Topic | Decision |
|---|---|
| Look | Pixel art from the chosen art style (style B, "ivy village alley"). Place, size, scale, states, text sizes and input in this file are settled. **The look is not**: the material and weight of the frames, the shape of the buttons and the UI colours are still open (the remark made on seeing the mock is in the game design doc, "희원님의 말"). Until it is decided, the colour values in "Color" and the frame builds in "Components" (wood-framed paper panels, an orange action colour) are stand-ins. What each colour means and the contrast each pairing has to reach are settled and carry over to the new look |
| One point size | A UI point is the same size as a board point wherever the window allows it (see Scale). Nothing on screen mixes two point sizes except in the small windows listed there |
| What comes first | The board. In play, things that stay on screen sit only in the left column, the right column and the top band; the bottom centre stays empty |
| Round shape vs. square shape | Round = something to press during a run (jump). Square wood frame = information. Square button = menu action |
| Colour is never the only signal | Owner = colour + hat shape, streak = number, pressed = shape shift, spent = grey + empty pips |
| No confirm dialogs | The result closes by itself. The only two-step action is going home from a solo round |
| Leaving a room | No button for it (chosen from the mock: "두지 않음"). Closing or reloading the tab leaves. The private room lobby has no way back to home |

What matters most on each screen, most important first (the "중요한 차례" column of the game design doc, "화면"). When a window is too small for everything, what comes later gives way first.

| Screen | Order |
|---|---|
| Home | Join, controls line, logo, private room, code, solo. While they show: progress is first, the reason line second |
| Private room lobby | Start (host) or waiting for the host, invite link, code, head count, controls line |
| Play | Board, my ring, jump and jumps left, countdown guide, start arrow, streak marks, my score, alive count, map, notices, gain, sound, solo |
| Spectate | Board (or "waiting for the board"), my result (first for `SPECTATE_AFTER_SECONDS`), spectate guide, then alive count, map, notices, streak marks, sound and solo |
| Result | Winner, list of ten, my result, time to next round, then map, notices, sound and solo |
| Any room screen | Reconnecting is first while it shows |

## Screens

Five screens, as in the game design doc. Rows are the states the mock can open (`?screen=…&state=…`).

| Screen | States | Orientation |
|---|---|---|
| Home (`home`) | idle, loading art, joining a room, came by invite link, reason + solo, no room feature, typing a code | landscape and portrait |
| Private room lobby (`lobby`) | host, guest, link copied, reconnecting | landscape and portrait |
| Play (`play`) | countdown, running, notices + gain, jumps spent, solo, solo where rooms do not exist, solo pressed once, reconnecting | landscape and portrait |
| Spectate (`watch`) | just eliminated, following a human, following an AI (every human is out), joined mid-round, came back after a drop, waiting for the board, solo, reconnecting | landscape and portrait |
| Result (`result`) | eliminated and a human won, I won, eliminated and an AI won, no winner, did not play, came late (no board), came back after a drop (no board), solo (I won), solo and eliminated (an AI won), reconnecting | landscape and portrait |

Devices: phones held sideways, tablets and PCs. 16:9 landscape is the base, and the Forkomos listing says Mobile friendly, Landscape. The board fills the window whatever its shape, so portrait works too: the game never locks orientation and never asks the player to rotate.

### How much of the board shows

These are the game design doc's rules ("판이 보이는 범위와 배율"). This file does not change them; the UI is laid out around them.

| Topic | Rule |
|---|---|
| Scale | A 24 × 24 point cell is enlarged by whole numbers only (`BOARD_SCALE`, see Scale), chosen so that about `VIEW_CELLS` = 15 cells fit the window's short side |
| Filling the window | The board fills the window. A larger window shows more of the map; there are no bars and no fractional stretch |
| Aspect ratio | Short side: 15–16.7 cells at the checked sizes, 7.5 at the 320×180 DPR 1 floor, and 22.5 → 11.3 where the scale flips (959×539 → 960×540 at DPR 1). Long side: 26.7 cells at 16:9, up to 35 on longer phones, 21 at 4:3. The extra view on long screens is not cropped |
| Follow | The camera follows me directly. Only while I run along the window's short side it leads by `VIEW_LEAD_CELLS` = 2, moving there over about `VIEW_LEAD_SECONDS` = 1 s. It moves in whole device px. Spectate has no lead (see Spectate) |
| Map edges | Up and down the camera stops at the map's edge (at the top it shows the houses, 4 cells above the top row). Left and right it shows up to `VIEW_OUTSIDE_CELLS` = 8 cells outside the wall. Spectate shows more below the map and the result more on every side (see Spectate, Result) |
| Portrait | Same rules; the long side is vertical |

### Supported window range

The layout is defined for a layout space of **320 × 180 u or larger** in either orientation (u is defined in Scale). Below that the game still runs but nothing here is promised.

Checked sizes (CSS px, DPR), all of them full screen:

| Kind | Sizes |
|---|---|
| Phone, landscape | 667×375 (2), 844×390 (3), 915×412 (2.625), 932×430 (3) |
| Phone, portrait | 375×667 (2), 390×844 (3) |
| Tablet, landscape | 1024×768 (2), 1180×820 (2) |
| Tablet, portrait | 820×1180 (2), 810×1080 (2), 1024×1366 (2) |
| PC | 1280×720 (1), 1280×800 (1), 1920×1080 (1), 1440×900 (1), 1600×900 (1), 1280×1024 (1), and the browser window of a 13-inch laptop, 1470×840 (2) |

Forkomos opens the game in a frame before full screen. What each frame gives:

| Frame | Typical size | Layout space | What changes |
|---|---|---|---|
| 16:9 on a phone held upright | 360–430 × 203–242 CSS px | 360–430 × 203–242 u, cell 12–16 u | Short tier (see Layout). Everything fits and stays pressable |
| 4:3 on a desktop page | about 640×480 to 1024×768 CSS px | 360–719 × 270–539 u at DPR 1, 420–559 × 315–419 u at DPR 2 | Regular tier; narrow ones use the tight home. The result is in one column, except in frames from 720×540 to 775×581 CSS px at DPR 1 (360–387.5 u wide, 270–290.5 u tall), and in a solo round in frames under 476 u wide and 321 u tall |
| 9:16 | 320–430 CSS px wide | portrait tier | Same as a phone held upright in full screen |

Known limits inside the supported range. c = one cell in u (see Scale); the top band is 36 u tall. Every width, height and overlap here and in "Clear zone" is counted from the size of a panel or chip. The 1 u outer line the game draws outside that size (see Components) is not counted: it reaches 1 u further than these figures, so in any window it can lap 1 u onto a wall cell at the map's edge or onto the edge of a streak mark.

| Where | What is not kept | Windows it touches |
|---|---|---|
| c < 24 (a UI point is larger than a board point) | While I run in the top row of the map the top band can cover my streak mark. c = 12: anything in the band covers it. c = 16: the mark's top is 30 u from the window top, so only what reaches lower covers it: the score strip and chip in the regular tier (32 u), and, in a solo round, the solo tool while it shows text in a window 480 u or wider (36 u). Spectate has the same limit for the one I follow: at c = 12 the notices, which sit in the top band in the short tier, cover its streak mark while it runs in the top row | c = 12: the 16:9 frame on 375 and 414 px wide DPR 2 phones. c = 16: layouts 270–299 u tall, or 480 u or wider in a solo round. No 16:9 phone frame |
| `Hu < 7c + 110` | While I run toward the bottom edge the top band can cover my streak mark | Layouts shorter than 278 u (c = 24), 222 u (c = 16) or 194 u (c = 12). Among phone frames the 203 u tall ones (360 px wide at DPR 3, 412 px wide at DPR 2.625), where the score strip covers the top 2 u of the mark |
| `Hu < 7c + 76` | The top band reaches into the clear zone. At the 320×180 floor at DPR 1 it covers my character while I run toward the bottom edge | Layouts shorter than 244 u (c = 24) or 188 u (c = 16): windows near the floor, no phone frame |
| `Hu < 7c + 100`, or `Hu < 3c + 176` where the countdown controls line wraps to two | The line reaches into the far edge of the clear zone. At the 320×180 floor it can cover my streak mark | One line: layouts shorter than 268 u (c = 24), 212 u (c = 16) or 184 u (c = 12). Two lines, which happens only in layouts narrower than about 371 u with the keyboard wording and 341 u with the touch wording: shorter than 224 u (c = 16) or 212 u (c = 12). Among phone frames the 203 u tall ones, and only with the keyboard wording (it wraps to two there; the touch wording fits on one) |
| Spectate, `270 ≤ Hu < 298` | The bottom band covers the lower notices. Where the band stacks (stack tier): the second notice under 274 u tall and the third under 298 u (278 u where `Wu < 360`). Where `Wu ≥ 360`, while "탈락" shows: the third under 278 u | Low windows and the 4:3 frame from 720×540 to 794×595 CSS px at DPR 1. No checked full-screen size |
| Result (see Layout) | The list has no streak cells where it is in two columns. The map and the notices give way where the centred panel reaches them. The winner's character is behind the panel where no strip beside or under it is large enough | No checked full-screen size loses the streak cells or the winner's character. Two columns: layouts under 289 u tall, or under 321 u (319 u where `Wu < 360`) where the panel cannot go up beside the tools. The windows for the other two are listed under Result |

## Scale

Three kinds of pixel are used in these docs; they are never called just "px".

| Name | Meaning |
|---|---|
| point | One pixel of the source art. A cell is 24×24 points |
| device px | One physical pixel: CSS px × `devicePixelRatio` (DPR) |
| CSS px | The browser's layout unit |
| u | One UI point on screen: `UI_SCALE` device px. Every length below is in u |

`Wd`, `Hd` = window size in device px, rounded.

| Name | Formula | Owner |
|---|---|---|
| `BOARD_SCALE` (Z) | `max(1, round(min(Wd, Hd) / (24 × 15)))` | Prototype. Not changed here |
| `UI_SCALE` (U) | `max(ceil(DPR), min(Z, floor(Wd / 320), floor(Hd / 180)))` | This doc |
| Layout space | `Wu = Wd / U`, `Hu = Hd / U` | This doc |

- Art is only ever drawn at integer multiples of device px. No fractional scaling, no smoothing.
- `min(Z, …)` makes UI points equal board points. The two floors stop the layout space from falling under 320 × 180 u when the board scale is large for the window (narrow portrait windows on DPR 1).
- `ceil(DPR)` keeps a UI point at 1 CSS px or more, so 15 u text is never under 15 CSS px. It is the only case where a UI point is larger than a board point.
- Positions snap to device px, sizes to u.
- The old rule (short side ÷ 250, clamped to 1.5–2, times DPR) gave a 64 × 42.7 CSS px jump button at DPR 1.5 under 417 px and DPR 2.25 under 389 px. It is replaced by the table above.

Computed, not measured on devices (`cell` = one board cell; jump art is 64 u, the smallest touch target 44 u, text 15 u):

| Window (CSS px, DPR) | Z | U | u in CSS px | Layout space (u) | Cell (CSS px / u) | Jump art (CSS px) | 44 u (CSS px) | 15 u text (CSS px) |
|---|---|---|---|---|---|---|---|---|
| 667×375 (2) | 2 | 2 | 1 | 667×375 | 24 / 24 | 64 | 44 | 15 |
| 844×390 (3) | 3 | 3 | 1 | 844×390 | 24 / 24 | 64 | 44 | 15 |
| 915×412 (2.625) | 3 | 3 | 1.143 | 800.7×360.7 | 27.4 / 24 | 73.1 | 50.3 | 17.1 |
| 375×667 (2) | 2 | 2 | 1 | 375×667 | 24 / 24 | 64 | 44 | 15 |
| 390×844 (3) | 3 | 3 | 1 | 390×844 | 24 / 24 | 64 | 44 | 15 |
| 1024×768 (2) | 4 | 4 | 2 | 512×384 | 48 / 24 | 128 | 88 | 30 |
| 1280×720 (1) | 2 | 2 | 2 | 640×360 | 48 / 24 | 128 | 88 | 30 |
| 1280×800 (1) | 2 | 2 | 2 | 640×400 | 48 / 24 | 128 | 88 | 30 |
| 1920×1080 (1) | 3 | 3 | 3 | 640×360 | 72 / 24 | 192 | 132 | 45 |
| 932×430 (3) | 4 | 4 | 1.333 | 699×322.5 | 32 / 24 | 85.3 | 58.7 | 20 |
| 1180×820 (2) | 5 | 5 | 2.5 | 472×328 | 60 / 24 | 160 | 110 | 37.5 |
| 820×1180 (2) | 5 | 5 | 2.5 | 328×472 | 60 / 24 | 160 | 110 | 37.5 |
| 810×1080 (2) | 5 | 5 | 2.5 | 324×432 | 60 / 24 | 160 | 110 | 37.5 |
| 1024×1366 (2) | 6 | 6 | 3 | 341.3×455.3 | 72 / 24 | 192 | 132 | 45 |
| 1440×900 (1) | 3 | 3 | 3 | 480×300 | 72 / 24 | 192 | 132 | 45 |
| 1600×900 (1) | 3 | 3 | 3 | 533.3×300 | 72 / 24 | 192 | 132 | 45 |
| 1280×1024 (1) | 3 | 3 | 3 | 426.7×341.3 | 72 / 24 | 192 | 132 | 45 |
| 1470×840 (2) | 5 | 5 | 2.5 | 588×336 | 60 / 24 | 160 | 110 | 37.5 |
| 3840×2160 (1) | 6 | 6 | 6 | 640×360 | 144 / 24 | 384 | 264 | 90 |
| 2560×1080 (1) | 3 | 3 | 3 | 853.3×360 | 72 / 24 | 192 | 132 | 45 |
| 768×1024 (2) | 4 | 4 | 2 | 384×512 | 48 / 24 | 128 | 88 | 30 |
| 16:9 frame 375×211 (2) | 1 | 2 | 1 | 375×211 | 12 / 12 | 64 | 44 | 15 |
| 16:9 frame 390×219 (3) | 2 | 3 | 1 | 390×219 | 16 / 16 | 64 | 44 | 15 |
| 16:9 frame 412×232 (2.625) | 2 | 3 | 1.143 | 360.7×203 | 18.3 / 16 | 73.1 | 50.3 | 17.1 |
| 16:9 frame 360×203 (3) | 2 | 3 | 1 | 360×203 | 16 / 16 | 64 | 44 | 15 |
| 4:3 frame 800×600 (1) | 2 | 2 | 2 | 400×300 | 48 / 24 | 128 | 88 | 30 |
| 4:3 frame 640×480 (1) | 1 | 1 | 1 | 640×480 | 24 / 24 | 64 | 44 | 15 |
| Floor 320×180 (1) | 1 | 1 | 1 | 320×180 | 24 / 24 | 64 | 44 | 15 |
| Floor 320×180 (2) | 1 | 2 | 1 | 320×180 | 12 / 12 | 64 | 44 | 15 |
| Floor 320×180 (3) | 2 | 3 | 1 | 320×180 | 16 / 16 | 64 | 44 | 15 |

Where rounding flips (the window one px smaller, then at the edge):

| Flip | Before | After |
|---|---|---|
| Z 1→2 at DPR 1 | 959×539: U 1, layout 959×539 u, 22.5 cells on the short side | 960×540: U 2, layout 480×270 u, 11.3 cells |
| Z 2→3 at DPR 1 | 1599×899: U 2, 799.5×449.5 u, 18.7 cells | 1600×900: U 3, 533.3×300 u, 12.5 cells |
| Z 3→4 at DPR 1 | 2239×1259: U 3, 746.3×419.7 u, 17.5 cells | 2240×1260: U 4, 560×315 u, 13.1 cells |
| Z 1→2 at DPR 2 | 479×269: Z 1, U 2, 479×269 u, cell 12 u | 480×270: Z 2, U 2, 480×270 u, cell 24 u |
| Z 2→3 at DPR 2 | 799×449: U 2, 799×449 u | 800×450: U 3, 533.3×300 u |
| Z 2→3 at DPR 3 | 533×299: Z 2, U 3, 533×299 u, cell 16 u | 534×300: Z 3, U 3, 534×300 u, cell 24 u |
| Z 3→4 at DPR 3 | 746×419: U 3, 746×419 u | 747×420: U 4, 560.3×315 u |
| Width floor, portrait DPR 1 | 639×900: Z 2, U 1, 639×900 u, cell 48 u | 640×900: U 2, 320×450 u, cell 24 u |

Over every window from 320×180 to 3840×2160 CSS px in 1 px steps at DPR 1, 1.25, 1.5, 2, 2.25, 2.625, 3 whose layout space is in range (47,070,733 cases): a UI point is never under 1 CSS px, 44 u is never under 44 CSS px, and a cell is one of six sizes.

| Cell (u) | Z, U | When | Example |
|---|---|---|---|
| 24 | U = Z | The usual case (93% of the cases) | 667×375 (2) |
| 12 | 1, 2 | The board point is under 1 CSS px: DPR above 1 up to 2, short side under 540 device px | 375×211 (2) |
| 16 | 2, 3 | The same at DPR above 2 up to 3, short side under 900 device px | 390×219 (3) |
| 32 | 4, 3 | The width floor holds U under Z: windows that are about square or taller | 1260×1260 (1) |
| 36 | 3, 2 | The same | 900×900 (1), 460×800 (2) |
| 48 | 2, 1 | The same | 540×540 (1), 639×900 (1) |

## Layout

### Tiers

Tiers are chosen from the layout space, never from the device type.

| Tier | Condition | Effect |
|---|---|---|
| Small | `Hu < 270` or `Wu < 360` | `EDGE` 6 u, `MAP` 68 u, `JUMP_PAD` 4 u |
| Regular | otherwise | `EDGE` 8 u, `MAP` 84 u, `JUMP_PAD` 8 u |
| Short | `Hu < 270` | Short variants of lobby, spectate and notices (below) |
| Portrait | `Hu > Wu` | Menus stack; two notices instead of three |
| Stack | `Wu < 480` | Bottom band panels stack. While the solo tool is armed the sound tool hides |
| No labels | `Wu < 560` | The solo tool shows the icon only (armed, it shows its text instead) |
| Tight home | `Hu < 270`, or `Wu < 480` and `Hu < 400` | Home uses the tight variant |
| Result columns | one: `Hu ≥ T + 273 + EDGE`, T being the panel's top limit (289 u or 321 u in the regular tier). two: the rest | See Result |

`EDGE` is the margin from every window edge, added to the safe-area inset of that edge. The tool corner always uses 8 u so its touch targets stay inside the window. A panel's 1 u outer line lies outside its size (see Components), so it sits at `EDGE − 1`.

### Clear zone (play)

| Name | Value |
|---|---|
| `CLEAR_AHEAD_CELLS`, `CLEAR_SIDE_CELLS` | 3 |
| `CLEAR_BEHIND_CELLS` | 1 |

Nothing in the UI covers my character, my streak mark, or the cells of the clear zone that lie inside the map and its one-cell wall (panels counted by their size, as said under "Known limits"). This holds because:

- Things that stay on screen sit only in the left column (`EDGE + MAP` wide), the right column (`EDGE + 64 + 2 × JUMP_PAD` wide) and the top band (36 u tall at the tools, `EDGE + 24` u elsewhere).
- The camera already shows extra space outside the map's side walls equal to the wider column plus one cell (prototype rule, capped at `VIEW_OUTSIDE_CELLS`), and 4 cells above the top row.
- The countdown controls line moves to the side away from me.

The limits are in "Supported window range".

### Play

| Thing | Place | Size |
|---|---|---|
| Map panel | Top left, at (`EDGE`, `EDGE`) | `MAP` wide, `MAP + 20` tall. Map square `MAP − 12` u (72 u = 1 u per cell in regular) at 6 u from the panel edge; alive count in the 22 u row under it |
| Score strip | Right of the map panel, 4 u gap, top at `EDGE` | 24 u tall, width by content ("999999점" = 93 u) |
| Chip slot | Right of the score strip, 6 u gap, 3 u below its top | 18 u tall. Holds the gain ("+10") or the countdown ("출발 2"), never both |
| Notices | Under the map panel, 4 u gap | `MAP` wide, 22 u each, 2 u apart. 3 at most; 2 in short and portrait tiers |
| Tools | Top right, 8 u from both edges | 28 u tall, 16 u apart: sound (28 u square) and, in a solo round only, the solo tool to its left (119 u with its text, 28 u without) |
| Armed solo tool | The same tool, its right edge where it was. Nothing else appears | 69 u wide: "한 번 더" alone, no icon, in every tier. Stack tier: alone in the corner (the sound tool hides until it disarms), so the top band still holds the score strip and the chip at 320 u |
| Jump | Bottom right, `EDGE + JUMP_PAD` from both edges | Art 64 u; touch target `64 + 2 × JUMP_PAD` (80 u, 72 u in small) |
| Countdown controls line | Bottom band: centred between the left edge and the right column, bottom at `EDGE`. When my character's centre is lower than `Hu / 2 + 20`: top zone, centred between the map panel and the right edge, top at 46 u | One line (24 u); wraps to two when the zone is narrower than the text |
| Reconnecting | Scrim over everything, panel in the centre | Panel by content |
| Streak mark | Centred above each human's head, 1 u above the sprite | 16 u tall, `14 + 10 × digits` u wide (34 u for "99") |

Keyboard devices keep the jump button (it shows the jumps left and takes mouse clicks).

### Spectate

Map panel with the alive count, notices, tools and streak marks as in play; in a solo round the solo tool is there too. No score strip, no jump, no ring. The one I follow can be a human or an AI. An AI has no streak mark, so once every human is out the board shows none. Who I follow first, who comes next when the one I follow goes out, and the order the switch goes through are rules of the game design doc ("구경"); this file only places them.

| Thing | Place | Size |
|---|---|---|
| My result | Bottom band, left | Two lines: rank, score, streak / what I hit. "탈락" in 30 u above them for the first `SPECTATE_AFTER_SECONDS`. Short tier: one line, the cause as icons |
| Spectate guide | Bottom band, right, also when there is no "my result" (someone who joined mid-round or came back). Stack tier: bottom left, under my result when there is one. Not shown for the first `SPECTATE_AFTER_SECONDS` after I am eliminated | Two lines: why I am watching ("구경 중", "판이 도는 중에 들어왔다" or "끊겼다 돌아왔다") and "다음 판부터 뛴다", 12 u apart / the portrait of the one I follow between the two switch icons, and how to switch. Short tier: one line, with the follow icons first. In both, "다음 판부터 뛴다" drops to a line of its own when the band is narrower than the text ("판이 도는 중에 들어왔다" under about 400 u) |
| Notices (short tier) | In the top band, right of the map panel, side by side | `MAP` wide each |
| Camera | The one I follow stays in the centre of the window, up to the camera's limits. The camera never leads here: the lead (`VIEW_LEAD_CELLS`) is for the one who steers, and here it would put the character behind the bottom band in some windows (1180×820, the 800×600 frame, the low phone frames) | — |
| Board under the bottom band | The camera's lower limit is counted from the top of the bottom band, not from the bottom of the window: below the map it shows as much more as the band is tall, so the bottom row of the map stops above "my result" and the guide, and the one I follow is not behind them. Only this limit moves: the camera's values and its limits at the top and the sides stay as they are, and play keeps its own limit | The band's height: its tallest panel, or all of them where they stack, plus `EDGE`. For example, with `EDGE` at 8 u: 58 u with two-line panels, 92 u with "탈락", 112 u where two panels stack. In the short tier: 38 u with one one-line panel, 74 u with two stacked |
| Waiting for the board | Centred panel on a plain ground instead of the board. It is also what shows, with no time on it, after a round that was thrown away without a result, until the next round opens (game design doc, "여럿이 하는 판") | Up to 340 u wide |

### Result

One panel in the centre of the window holds the winner, the list, my result and the time to the next round, top to bottom, so they read as one block. The board stays visible around it. There is no button.

| Topic | Rule |
|---|---|
| Columns | One column of ten rows where `Hu ≥ T + 273 + EDGE`, otherwise two columns of five. 273 u is one column of 17 u rows and T is the top limit of a 300 u wide panel: in the regular tier one column starts at 289 u tall where the panel clears the tools and at 321 u where it does not (319 u where `Wu < 360`). Every checked full-screen size is in one column; two columns are for windows too low for ten rows, such as the 16:9 phone frames |
| Width | One column: 300 u. Two columns: `min(Wu − 2 × EDGE, 420)` u |
| Top limit T | `EDGE` where the panel ends left of the tools' touch targets, 40 u (4 u under the tools) where it does not. The targets take 44 u from the right edge for the sound tool alone and 88 u in a solo round, so the panel clears them when `(Wu − width) / 2` is that much or more: a 300 u panel from 388 u wide, from 476 u in a solo round |
| Row height | `clamp(17, floor((Hu − 2K − F) / rows), 22)` u: as tall as the window allows with K kept above and below the panel, and never under 17 u. K is 40 u. In one column where strip 1 for the winner's character (below) is too narrow, K is the height of strip 2 instead, as long as the window holds it (`Hu ≥ 2K + 273`). F is what the panel holds besides the rows: 103 u, or 47 u in the short tier. At c = 24 the rows grow from 17 u to 22 u between 363 u and 403 u tall with K = 40 u, and between 431 u and 471 u with strip 2 |
| Place | Centred across the window, and down it too, except that its top never rises above T. A window too low to centre it has it start at T and fill downwards: at the 320 × 180 floor it is 132 u tall in the 134 u left above `EDGE` |
| Tools | Where they are in play. While the panel's top is above 40 u the solo tool takes a narrower form wherever the wider one would reach over the panel: no label where `(Wu − width) / 2 < 179`, and while armed it stands alone (the sound tool hides, as in the stack tier) where that is under 129. Where the panel stays at 40 u a tool's 44 u touch target reaches 4 u below the panel's top edge; there the tool takes the press |
| Map panel (no alive count), notices | Where they are in play, each shown only while the panel stays 4 u or more away from it. When the panel comes closer than that to the notices they go; when it comes closer than that to the map, both go |
| Without a board | Someone who came late, or who dropped mid-round and came back, gets the ranks but not the board (game design doc, "결과"). The panel is sized and placed by the same rules, on the plain ground of spectate's "waiting for the board". There is no winner's character, no map and no notices; the tools stay |

| Part | `Hu ≥ 270` | Short tier |
|---|---|---|
| Winner | Two lines: crown, "1등" in 30 u, portrait, name / score, and for a human winner the streak mark + "연승". An AI winner has no streak, so that place is empty, not 0 | One 15 u line: crown, "1등", portrait, name, score, the streak mark for a human winner, and "안고 간다" when it is me |
| No winner | "1등 없음" in 30 u / "마지막에 함께 탈락했다" | Both on one 15 u line |
| List row, 17–22 u tall | Rank, portrait, name, streak, score. The streak cell is as wide as its content and only a human's row has one; in an AI's row the name runs up to the score. The streak number ends 10 u (one digit) before the score cell, so the two do not read as one number; the other parts of a row are 4 u apart (3 u in two columns). In two columns no row has a streak cell | Same |
| My result | One line under the list. Left: what I hit ("[portrait]의 담에 부딪혔다"), or "점수를 안고 간다" when I won. Right: "내 최고 999999점" | In the last line, before the time: the crash icon and what I hit as icons, then "내 최고 999999점" |
| Time to next round | Last line: "다음 판까지 3" and a bar | Same line as my result |

The winner's character. The camera shows the winner, human or AI, in the strip the panel leaves free, the character and its streak mark (humans only) together in the middle of that strip. With no winner it shows, the same way, the spot where the top row of the list went out: the one with the highest score among those who went out last.

| Order | Strip | Used when |
|---|---|---|
| 1 | Right of the panel, full window height | It is 2 cells wide or more, and never under 42 u (the 34 u streak mark with 4 u on each side): `Wu ≥ 300 + 4c` in one column and `Wu ≥ 420 + 4c` in two, with 84 in place of 4c where c < 24. At c = 24 that is 396 u and 516 u |
| 2 | Under the panel, full window width | Strip 1 is too narrow and this one is `49/24 × c + 25` u tall or more: the character with its mark (`49/24 × c + 17` u) and 4 u above and below, 74 u at c = 24. The panel's top is a whole number of u, which can leave the strip half a u short, so `49/24 × c + 24.5` u is enough. In one column the rows shrink to leave it (see Row height), so it is there from `Hu ≥ 323 + 49/12 × c`: 421 u at c = 24. In two columns the rows do not shrink for it, and it is there only at c = 12 in layouts 255–269 u tall (the panel is 157 u tall there and leaves 49–56 u under it) |
| 3 | None: the window centre, behind the panel | Neither is large enough |

- No checked full-screen size is in case 3, but a full-screen window of an unusual size can be: 1024×576 at DPR 1 is 512 × 288 u, 1 u short of one column and 4 u too narrow for strip 1 in two. Case 3 is every 16:9 phone frame, other two-column layouts narrower than `420 + 4c` u (516 u at c = 24, 504 u at c < 24) except the ones strip 2 serves (c = 12, 255–269 u tall), and one-column layouts both narrower than `300 + 4c` u and shorter than `323 + 49/12 × c` u (396 u and 421 u at c = 24). With c < 24 that width is 384 u and no one-column layout is that narrow: one column there needs 388 u.
- A solo round in a layout 388–475 u wide and 289–320 u tall is in two columns where a room's result is in one: the solo tool keeps the panel under 40 u. The winner is behind the panel there. That is the 4:3 frame at 800×600 and a 1280×960 window, full screen or not; no checked size.
- On this screen the camera is not held at the map's edges (the limits in "How much of the board shows" are for play and spectate): it shows as much of the outside of the map as it takes to put the winner in the strip, wherever on the map the winner stands.
- What the 4 u rule gives, to within 1 u of rounding: in one column the map shows from 492 u wide, or from 515 u tall (479 u where `Wu < 360`); in two columns from 612 u wide (576 u in the short tier). The notices show wherever the map does, except in one-column layouts narrower than 492 u and shorter than 615 u (579 u where `Wu < 360`). Among the checked sizes the map and the notices are gone at 1440×900, 1280×1024, 1180×820 and the three portrait tablet sizes, and show at the rest.
- Names are cut with "…" at the end; the full name is never wrapped. In one column a human's name has 128 u beside the "0" that everyone but the winner shows, or 118 u beside a winner's two-digit streak (10 u less for each digit more), and an AI's name 164 u, in every window, so a four-character Korean name (the longest an AI has, 60 u) is always whole. In two columns every name has `width / 2 − 119` u: 91 u in a 420 u panel, whole four-character Korean names from 358 u, and about two Korean characters at the floor width.
- Streaks are the numbers after the round (game design doc, "결과"): the winner's is one more than it was above their head in play, every other human's is 0, and an AI has none. The list, the winner line and the mark above the winner's head on the board show the same number, so that mark goes up by one as the result appears. With no winner every human's is 0. Play and spectate show the number carried into the round.
- My row has the `MINE` background and a 3 u `ACTION` bar on its left.
- Every row has a rank. With no winner, those who were left all went out in the same step and share a rank by rule 13 of the game design doc (two share rank 2, three share rank 3); the one with the higher score is on top, and the list goes on from the next rank.
- Whose row is highlighted and who has "my result" (game design doc, "결과"): someone who did not run that round has neither; someone who dropped mid-round and came back has the highlighted row but no "my result". Without "my result" its line is not drawn and the panel is 18 u shorter; in the short tier the last line then holds only the time. F in the row height rule stays the same.
- A name the screen does not know (game design doc, "결과": someone who ran and then left the room) is left empty, and nothing is written in its place. A list row keeps its rank, portrait, streak and score where they are, with the name cell blank. The winner line simply has no name, so in the short tier the score follows the portrait.
- A round thrown away without a result has no result screen: spectate's "waiting for the board" shows instead (see Spectate).

### Home

| Thing | Regular | Tight |
|---|---|---|
| Board behind | Empty alley under a `SCRIM` | Same |
| Logo | Art, 192 × 72 u, left. On top when the window is portrait or under 480 u wide (the two side by side need 480 u) | The title in 30 u text instead of the art |
| Controls line | Under the logo, up to 280 u wide: one line (the keyboard wording is 269 u). It wraps to two only where the window leaves it less: logo and card side by side under about 560 u | Right of the title, up to 140 u wide, wrapped; hidden while a status line shows |
| Card | 248 u wide, right of the logo, or under it | `min(100%, 420)` u wide, under the title |
| Status line (progress or reason) | First line of the card | Same |
| Join | 52 u tall, 30 u text, full card width. "혼자 하기" sits right of it when shown | 46 u tall |
| Private room / code | "비밀방 만들기" full width, then the code field (30 u text) + "들어가기" | One row: "비밀방 만들기", "코드로 들어가기" (opens the code field) |
| Typing a code | Only the code row stays, pinned to the top of the window in every tier: top at `EDGE` under the safe-area inset, `min(100%, 320)` u wide, centred. The height an on-screen keyboard takes differs by device, so the row never sits lower | Same |

While art loads or a room is being joined, buttons are disabled and the status line says which. An invite-link visitor sees only the status line. Where rooms do not exist the private-room and code controls are absent.

### Private room lobby

| Thing | Regular | Short |
|---|---|---|
| Card | 300 u wide: label + head count (alive icon, "10/10명"), code in 30 u, link + copy button, start (52 u, primary) or "방장이 시작하기를 기다리는 중…" | `min(100%, 420)` u wide. Label and head count across the top, 8 u or more apart. Under them the code on the left, as wide as its text, and link + copy on the right in the rest. Start or waiting across the bottom. Where the link box would be under 45 u wide (layouts under 345 u wide) it is left out and the copy button takes its width |
| Controls line | Under the card, one line (up to 280 u) | Above the card, from the left edge of the window, one line |
| Place | Card and controls line together are centred in the window | Same |
| Tools | None: no sound tool, and no button for leaving (see Overview) | Same |
| Copy feedback | The copy button turns into "복사됨" + check for `COPIED_SECONDS` = 2 s. It keeps the width it has with "링크 복사" (110 u), so the link box does not move | Same |

## Color

Values are from the art style's palette; names are ours.

| Name | Value | Used for | Contrast |
|---|---|---|---|
| `INK` | `#4a2f45` | Text and icons on paper | 10.8 on `PAPER`, 8.1 on `PAPER_SHADE` |
| `INK_DEEP` | `#2b1409` | Text and icons on `ACTION` | 6.2 on `ACTION` |
| `PAPER` | `#fff4da` | Panel and button fill; text on `SCRIM` | 14.9 on `NIGHT` |
| `PAPER_SHADE` | `#ecd3ae` | Button underside, bar track, waiting box | |
| `FIELD` | `#fffdf4` | Code field, code and link boxes | `INK` 11.6 |
| `WOOD` / `WOOD_DARK` | `#b0703c` / `#74433a` | Panel frame / button outline and panel outer line | |
| `ACTION` | `#ee7a2c` | Primary button, jump, chip, my-row bar, time bar | |
| `ACTION_LIGHT` / `ACTION_DARK` | `#ff9f47` / `#7c2f2a` | Top light and outline of `ACTION` shapes | |
| `VALUE` | `#b93a26` | Numbers that are game values (score, rank, counts) | 5.2 on `PAPER` |
| `MUTED` | `#75655f` | Placeholder text | 5.1 on `PAPER` |
| `SPENT` / `SPENT_DARK` | `#c0ad92` / `#8f7c6d` | Disabled and used-up fills | `INK` 5.4 on `SPENT` |
| `WARN` | `#8c1f38` | Reason line, armed solo tool | 8.1 on `PAPER` |
| `GOOD` | `#35713f` | "복사됨" | 5.4 on `PAPER` |
| `MINE` | `#ffe9a8` | My row in the list | `INK` 9.8 |
| `NIGHT` | `#2b1d18` | Streak mark plate (number in `PAPER`), logo outline | |
| `SCRIM` | `NIGHT` at 72% | Behind menus and the reconnecting panel | |
| `MAP_GROUND` | `#e3cda9` | Map square | `INK` 7.6 |
| Owner colours | The ten ramps of the art style | Map dots, portraits | Never used for UI chrome |

- `PAPER` text on `ACTION` (2.6) and `INK` on `ACTION` (4.2) are not used; text on `ACTION` is `INK_DEEP`.
- Panels have to read over paving, faded walls and all ten wall colours: the `WOOD_DARK` outer line is what separates paper from light roofs and paving.

## Type

| Topic | Decision |
|---|---|
| Font | **Galmuri14** (designed at 15 px on a 15 px line, 1 em = 15 u). One font for everything, including the streak mark |
| Licence | SIL Open Font License 1.1, "Copyright (c) 2019–2025 Lee Minseo (quiple@quiple.dev)", no Reserved Font Name (checked in the distributed `ofl.md` / `dist/LICENSE.txt`) |
| Source | Releases of `quiple/galmuri` on GitHub, or the npm package `galmuri` (`dist/Galmuri14.woff2`, about 552 KB) |
| Coverage | All 11,172 Hangul syllables and all 95 printable ASCII characters (read from the font's cmap, package version 2.40.3) |
| Shipping | The game bundles the WOFF2 inside the folder that is deployed (`/game`). Galmuri's licence text, copyright line included, sits unchanged in the same subfolder as the font (for example `game/fonts/OFL.txt`); if the game is built, the built folder has to hold it too. The top of this repo holds no OFL file: two licence files there make GitHub report the licence as unknown, and the Forkomos deploy is then refused (`license_required`). This repo's README names the font's maker, where it was taken from and its licence (Forkomos doc `licenses/rights`). The font stays under OFL 1.1; it does not become MIT with the game code and art. A subset is allowed (no reserved name) but not needed at this size |
| Sizes | 15 u (everything) and 30 u (join button, "1등", room code, code field, "탈락", titles). Nothing else: other sizes blur a bitmap font |
| Line | 18 u for 15 u text, 34 u for 30 u text |
| Rendering | No smoothing; glyphs snap to device px |
| Digits | Tabular figures (`tnum`): every digit is 10 u wide at 15 u, so changing numbers do not shift |
| Glyphs (15 u) | Hangul 15 u wide; digit 10 u; space 6 u; Latin lower case about 9 u; a 39-character login name about 335 u. Hangul and digits are 14 u tall, so a 16 u plate or an 18 u line holds them |

The mock uses the device's fonts (it may not load outside files); the layout check injects Galmuri14.

## Components

"Art" = ordered in bundle 5; "code" = drawn by the game. Frames are nine-slice: 24×24 points, corners 8 points, edges and centre stretched. Text is always drawn by the game. Every size in this file is the size of the frame art as drawn; outlines named below are inside it unless the row says otherwise.

| Component | Shape and size | States | Sits on | Art or code |
|---|---|---|---|---|
| Panel (`panel`) | Paper with a 3 u wood frame (the art). The game draws a 1 u `WOOD_DARK` line around it, outside the panel's size. Smallest 16 × 16 u. Padding inside the frame depends on the use (table below) | One | Board (any ground), `SCRIM` | Art: 1 frame. Outer line: code |
| Primary button (`button-primary`) | Orange frame, 2 u outline, 3 u darker underside. 52 u tall with 30 u text (46 u in the tight home, 44 u in the short lobby) | Normal, pressed (underside gone, content 3 u lower), disabled (shared) | `PAPER` | Art: 2 frames |
| Button (`button`) | Paper frame, same build. 44 u tall, 10 u side padding. Also the 28 u tools (4 u side padding) | Normal, pressed, disabled (shared), focused | `PAPER`, board (tools) | Art: 2 frames |
| Disabled button (`button-disabled`) | `SPENT` fill, no underside | One | `PAPER` | Art: 1 frame |
| Field (`field`) | `FIELD` fill, 2 u outline, 3 u inner top shade. 44 u tall, 6 u side padding | Empty (placeholder in `MUTED`), filled, focused. Disabled: drawn with the `button-disabled` frame instead, placeholder in `INK` | `PAPER` | Art: 1 frame |
| Shown code and link (lobby card) | Not the `field` frame: a flat `FIELD` rectangle with a 1 u `PAPER_SHADE` line inside its size, so it does not read as something to type in. Code: 36 u tall, 30 u text, letters 4 u apart, centred. Link: 44 u tall, 6 u side padding, one line, cut with "…" | — | `PAPER` | Code |
| Jump button | Round, 64 × 64 u, not stretched. The jump icon is part of the art (rows 8–24). The game draws "담 넘기" (rows 25–41) and three 8 u pips 3 u apart (rows 44–52) | Ready, pressed, spent (grey, all pips empty). A pip is `PAPER` when left, `ACTION_DARK` when used | Board | Art: 3 pictures. Label and pips: code |
| Chip | Flat `ACTION` rectangle 18 u tall with 4 u side padding, and a 1 u `ACTION_DARK` line outside that size | Gain, countdown | Board | Code |
| Notice | Panel, `MAP` × 22 u: portrait of who went out, crash icon, then the owner's portrait or a cause icon (tree, rock, village thing, map wall, faded wall) or the exit icon (left the room) | One; removed after `NOTICE_SECONDS` | Board | Panel art + icons |
| Map square | `MAP_GROUND` square. Others: 5 u squares, owner colour inside a 1 u `INK` line. Me (or the one I follow): 7 u, with a `PAPER` ring and `INK` line. No walls or obstacles | — | Panel | Code |
| Alive count | Alive icon + "10/10" (alive in `VALUE`). The lobby's head count is the same icon before "10/10명" | — | Map panel, lobby card | Icon art + text |
| Streak mark | `NIGHT` plate, 16 u tall and `14 + 10 × digits` u wide. `icon-streak-small` 3 u from the left and top; the number in 15 u `PAPER` text, each digit in a 10 u cell, the first cell 12 u from the left, the 14 u tall digits 1 u from the top and bottom. Humans only, 0 included; an AI never has one, not even when it wins. Always drawn above everything on the board | — | Board | Code + `icon-streak-small` |
| Tool: sound | 28 u button, 16 u icon | On, off (icon changes), pressed, focused | Board | Button frame + 2 icons |
| Tool: solo | 28 u button, in a solo round only; "혼자 하는 중" + icon, icon only below 560 u and beside a raised result panel (see Result) | Normal, pressed, focused, armed. Armed lasts `EXIT_ARM_SECONDS` = 3 s after one press: `WARN` outline and "한 번 더" in `WARN`, no icon, in every tier. Where rooms do not exist it is disabled on play, spectate and result alike: the `button-disabled` frame, never armed | Board | Button frame + 1 icon |
| List row | See Result | Normal, mine | Panel | Code + portraits and icons |
| Time bar | 6 u tall, `ACTION` on `PAPER_SHADE`, shrinks in whole u | — | Panel | Code |
| Reconnecting | `SCRIM` + panel: "다시 붙는 중…" in 30 u, "붙을 때까지 조작이 먹지 않는다" | — | Everything | Panel art |
| Focus ring | 2 u `INK` line, 2 u outside the control | Keyboard focus only | Any | Code |
| My ring, start arrow | From the board art (bundles 1 and 2), board scale | — | Board | Art (not bundle 5) |
| Logo | 192 × 72 points: Korean title "담쟁이 골목" with ivy and a tiled wall. Transparent ground; has to read on `SCRIM` | — | `SCRIM` | Art: 1 |
| Cover | 1280 × 720 PNG (640 × 360 points at 2×): two characters with one gap between two walls of different colours, and the logo. Until it arrives the game ships a screenshot of play | — | Forkomos listing | Art: 1 |

Icons (art, 16 × 16 points, one colour family each, no text, no frame): sound on, sound off, streak, crown (winner), alive, exit (in notices only), solo, copy, check, crash, warning, previous, next, and five causes (tree, rock, village thing, map wall, faded wall). Plus `icon-streak-small`, 8 × 10 points. File names are the `icon-…` names in the order sheet ("묶음 5의 요소"). Portraits (art, 16 × 16 points): the head of each of the ten characters.

Padding inside the panel's 3 u frame:

| Use | Top and bottom | Left and right |
|---|---|---|
| Text panels: my result and guide in spectate, waiting for the board, reconnecting | 4 u | 6 u |
| One-line panels: score strip, countdown controls line (24 u tall = 3 + 18 + 3) | 0 | 6 u |
| Notice (22 u tall = 3 + 16 + 3) | 0 | 0; content centred, 4 u apart |
| Map panel | 0 | 0; the map square is 3 u inside the frame |
| Result panel | 3 u (1 u in the short tier) | 0; the winner lines, my result, the time line and each row have 6 u (rows 4 u in two columns) |
| Home card and lobby card | 8 u (4 u in the tight home; 4 u in the short lobby) | 8 u (4 u in the tight home; 6 u in the short lobby) |

The player's own streak appears only above their head (and in spectate and result panels); the score strip shows the score alone, so the streak is not shown twice during play.

## Input

| Topic | Rule |
|---|---|
| Touch target | 44 × 44 u or more (44 CSS px or more at every supported size). Primary actions are 52 u tall (44–46 u in the short and tight variants). The jump target is 72–80 u |
| Spacing | Targets never overlap. Tools are 16 u apart so their 44 u targets touch without overlapping; buttons in a card are 4–6 u apart |
| Thumb reach | Jump is at the bottom right in both orientations. Tools are at the top, away from the thumbs |
| Swipes | A swipe that starts anywhere on the board turns, panels included. One that starts on the jump button turns too: a press there that moves `SWIPE_PX` within `JUMP_PRESS_SECONDS` is a turn, otherwise a jump (game design doc, "조작"). A touch that starts on a tool or on any other button belongs to that button and never turns |
| Solo → home | Press the solo tool, then press it again while it is armed (`EXIT_ARM_SECONDS`). One press never goes home |
| Code field | 30 u text so mobile browsers do not zoom on focus; upper case, 6 characters, the keyboard's enter key submits. While it has focus, letter keys and Enter go to the code only |
| Keyboard in play (countdown and running) | Arrow keys or WASD turn. Space always jumps, also while a tool has focus. M turns sound on and off. Tab reaches the tools; a focused tool is pressed with Enter only. A tool pressed with the mouse or a finger does not keep focus |
| Keyboard on the other screens | Tab moves through the buttons in reading order; Enter and Space both press the focused one. With nothing focused, Enter presses "게임 참여" on home and "시작" for the host in the lobby. Spectate: Left and Right (A, D) change who I follow (the one before and the one after, in the order of the game design doc), M turns sound on and off |
| Keyboard, solo → home | Enter with nothing focused counts as one press of the solo tool, so going home takes two presses of Enter |
| Mouse | Every button works with a click; hover changes nothing |
| Hint text | The controls line names swipe + button on touch devices and arrow keys + Space where a fine pointer and hover exist |
| Browser gestures | No text selection, callout, pull-to-refresh or pinch zoom on the game surface; the code field stays selectable |
| Full screen | The game adds no full-screen button (Forkomos has one) |

## Motion

Pixel art moves in steps, never on smooth curves. One step is `STEP_MS` = 50 ms.

| What | Motion | Length |
|---|---|---|
| Button press | Content drops 3 u, underside disappears | Immediate |
| Chip appears (gain, each countdown number) | 2 u up, then back | 2 steps |
| Notice enters / leaves | Slides in from the left edge in 8 u steps / disappears | 3 steps / immediate |
| Jump button turns spent | Swap to the spent picture | Immediate |
| Solo tool armed | Outline and text change at once, the icon goes and the tool becomes 69 u wide; it reverts by itself | `EXIT_ARM_SECONDS` |
| Countdown controls line changes side | Never while it is visible; the side is chosen when the countdown starts | — |
| Spectate target changes, by me or because the one I follow went out | Board covered with `NIGHT`, then shown again (game design doc) | 3 steps each way |
| Spectate's lower limit moves (I go out near the bottom of the map, or the band changes height), or the lead ends because I went out | The board moves to its new place the way the camera's lead does, in whole device px, never in one jump | About `VIEW_LEAD_SECONDS` |
| Result appears | The panel appears at once; the time bar shrinks in whole u | `RESULT_SECONDS` |
| Reconnecting | Scrim and panel appear at once; the "…" cycles | 1 dot per 6 steps |

With "reduce motion" on: no slides and no bounce; things appear and disappear in place. The spectate cover stays (it exists to prevent a fast pan).

## Do and don't

| Do | Don't |
|---|---|
| Size and place everything in u | Use CSS px or percentages for UI art |
| Keep the bottom centre of the play screen empty | Put a panel, toast or tutorial over the clear zone |
| Use `panel` for information and buttons for actions | Make an information panel look pressable |
| Show the longest string and the largest number when checking a layout | Check with short placeholder text |
| Cut long names with "…" | Shrink text below 15 u or wrap a name |
| Use 15 u or 30 u text only | Scale the font to fit |
| Use `INK_DEEP` on `ACTION` | Put `PAPER` or `INK` text on `ACTION` |
| Let the result close by itself | Add a confirm button or a dialog |
| Ask twice before going home from a solo round, on the tool itself | Go home on a single press, or ask with a dialog or a prompt line |
| Pick the tier from the layout space | Branch on "mobile" or "desktop" |
