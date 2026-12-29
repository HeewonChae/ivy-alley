# Ivy Alley — DESIGN.md

How every screen of the game "담쟁이 골목" (`ivy-alley`) looks and where things sit. What must be on each screen and what it means is in the game design doc (`2026-12-26-ivy-alley-design.md`, section "화면"); this file only decides place, shape, size and state. The mock that follows these rules is `2026-12-26-ivy-alley-screens/index.html`. The art that the rules ask for is ordered in `2026-12-26-ivy-alley-resource-order.md` (bundle 5).

All on-screen text is Korean. Strings quoted here are the longest ones the layout was checked with.

**Tone.** Guidance ends in "~해요", says why, and says what to do next. Names, numbers and the labels of buttons stay short ("3등", "담 넘기").

## Overview

| Topic | Decision |
|---|---|
| Look | Pixel art from the chosen art style (style B, "ivy village alley"). The UI frames are **roof tile over white plaster**: a panel is a plaster wall with a row of ivy-green tiles along its top edge, and actions are ivy green. The received art is `game/sprites/ui.png` |
| Point size of the art | 48 points to a cell of the board, 2 points to a `u`. See "point" under Scale. Text is not pixel art: it is drawn smooth at device resolution (see Type) |
| What comes first | The board. In play, things that stay on screen sit only in the left column, the right column and the top band; the bottom centre stays empty |
| Round shape vs. square shape | Round = something to press during a run (jump). Square with a tiled top = information. Square button = menu action |
| Colour is never the only signal | Owner = colour + hat shape, streak = number, pressed = shape shift, spent jump = grey + how far it has filled up again |
| No confirm dialogs | The result closes by itself. The only two-step action is going home from a solo round |
| Leaving a room | No button for it (chosen from the mock: "두지 않음"). Closing or reloading the tab leaves. The private room lobby has no way back to home |

What matters most on each screen, most important first (the "중요한 차례" column of the game design doc, "화면"). When a window is too small for everything, what comes later gives way first.

| Screen | Order |
|---|---|
| Home | Join, controls line, logo, private room, code, solo. While they show: progress is first, the reason line second |
| Private room lobby | Start (host) or who the room is waiting for, AI switch (host), invite link, code, head count, controls line |
| Play | Board, my ring, jump and how full it is, countdown guide, start arrow, streak marks, my score, alive count, map, notices, gain, sound, solo |
| Spectate | Board (or "waiting for the board"), my rank and score (first for `SPECTATE_AFTER_SECONDS`), spectate guide, then alive count, map, notices, streak marks, sound and solo |
| Result | Winner, list of everyone who ran, my result, time to next round, then map, notices, sound and solo |
| Any room screen | Reconnecting is first while it shows |

## Screens

Five screens, as in the game design doc. Rows are the states the mock can open (`?screen=…&state=…`).

| Screen | States | Orientation |
|---|---|---|
| Home (`home`) | idle, loading art, joining a room, reason + solo, no room feature, typing a code. Someone who came by an invite link sees the idle state; the invite state of the mock is an older plan | landscape and portrait |
| Private room lobby (`lobby`) | host, guest, link copied, reconnecting | landscape and portrait |
| Play (`play`) | countdown, running, notices + gain, jump pressed, jump just used, jump half filled, jump filled again, solo, solo where rooms do not exist, solo pressed once, reconnecting | landscape and portrait |
| Spectate (`watch`) | just eliminated, following a human, following an AI (every human is out), three notices, joined mid-round, came back after a drop, waiting for the board, solo, reconnecting | landscape and portrait |
| Result (`result`) | eliminated and a human won, I won, eliminated and an AI won, no winner, did not play, came late (no board), came back after a drop (no board), solo (I won), solo and eliminated (an AI won), reconnecting | landscape and portrait |

Devices: phones, tablets and PCs. A phone held upright and a phone held sideways count the same: every screen is laid out for both, and neither is the fallback of the other. The Forkomos listing says Mobile friendly, **Any**. The board fills the window whatever its shape. The game never locks orientation and never asks the player to rotate.

### How much of the board shows

These are the game design doc's rules ("판이 보이는 범위와 배율"). This file does not change them; the UI is laid out around them.

| Topic | Rule |
|---|---|
| Scale | A cell is `24 × BOARD_SCALE` device px (see Scale), chosen so that about `VIEW_CELLS` = 15 cells fit the window's short side |
| Filling the window | The board fills the window. A larger window shows more of the map; there are no bars |
| Aspect ratio | Short side: 12.5–16.7 cells at the checked full-screen sizes, 9.2 at the smallest supported window at DPR 1, and 22.5 → 11.3 where the scale flips (959×539 → 960×540 at DPR 1). Long side: 26.7 cells at 16:9, up to 39 on longer phones, 21 at 4:3. The extra view on long screens is not cropped |
| Follow | The camera follows me directly. Only while I run along the window's short side it leads by `VIEW_LEAD_CELLS` = 2, moving there over about `VIEW_LEAD_SECONDS` = 1 s. It moves in whole device px. Spectate has no lead (see Spectate) |
| Map edges | Up and down the camera stops at the map's edge (at the top it shows the houses, 4 cells above the top row). Left and right it shows up to `VIEW_OUTSIDE_CELLS` = 8 cells outside the wall. Spectate shows more below the map and the result more on every side (see Spectate, Result) |
| Portrait | Same rules; the long side is vertical |

### Supported window range

The layout is defined for a layout space **300 u wide and 220 u tall or larger** (u is defined in Scale). Below that the game still runs but nothing here is promised. The two numbers were measured on the mock: under 300 u wide the lobby's link box no longer fits beside the code, and the result needs 219 u (217 u and the 1 u outer line above and below). They hold the smallest frames a 360 px wide phone gets, 328×246 upright and about 409×230 sideways with the address bar showing. No frame is as small as 307×230 any more; it stays among the checked sizes as the sample close to the limit. A phone 320 px wide is not a target; it is not blocked either.

Checked sizes (CSS px, DPR):

| Kind | Sizes |
|---|---|
| Phone, upright | 360×640 (3), 375×667 (2), 390×844 (3), 412×915 (2.625), 430×932 (3) |
| Phone, sideways | 640×360 (3), 667×375 (2), 844×390 (3), 915×412 (2.625), 932×430 (3); each 50 px lower with the address bar showing: 640×310, 667×325, 844×340, 915×362, 932×380 |
| Tablet, landscape | 1024×768 (2), 1180×820 (2) |
| Tablet, portrait | 820×1180 (2), 810×1080 (2), 1024×1366 (2) |
| PC | 1280×720 (1), 1280×800 (1), 1920×1080 (1), 1440×900 (1), 1600×900 (1), 1280×1024 (1), and the browser window of a 13-inch laptop, 1470×840 (2) |
| 4:3 frame, phone upright | 328×246 (3), 343×257 (2), 358×269 (3), 380×285 (2.625), 398×299 (3) |
| 16:9 frame, phone sideways | 409×230 (3), 462×260 (3), 498×280 (3), 524×295 (2), 551×310 (3), 590×332 (2.625), 622×350 (3). All are estimates: the height is the screen less the 80 px the page takes above and below, the width is 16:9 of it |
| 4:3 frame, PC | 640×480 (1), 800×600 (1), 1024×768 (1) |
| Close to the smallest window, not a frame | 307×230 (3) |

Forkomos opens the game in a frame before full screen. It is 16:9 on a phone held sideways, no taller than fits the screen, and 4:3 everywhere else:

| Frame | Typical size | Layout space | What changes |
|---|---|---|---|
| On a phone held upright | 328–398 × 246–299 CSS px | 328–398 × 246–299 u, cell 12 u or 16 u | Short tier (see Layout), and the result in its "line" arrangement with the winner behind the panel. Only 398×299 is taller: regular tier, "tight", the winner beside the panel |
| On a phone held sideways | about 409–622 × 230–350 CSS px | 409–622 × 230–350 u, cell 16 u or 24 u | Short tier under 270 u tall (409×230 and 462×260). The winner is beside the result in all of them |
| On a desktop page | about 640×480 to 1024×768 CSS px | 360–719 × 270–539 u at DPR 1, 420–559 × 315–419 u at DPR 2 | Regular tier |

Known limits inside the supported range. c = one cell in u (see Scale); the top band is 36 u tall. Every width, height and overlap here and in "Clear zone" is counted from the size of a panel or chip. The 1 u outer line the game draws outside that size (see Components) is not counted: it reaches 1 u further than these figures, so in any window it can lap 1 u onto a wall cell at the map's edge or onto the edge of a streak mark.

| Where | What is not kept | Windows it touches |
|---|---|---|
| c < 24 | While I run in the top row of the map my streak mark stops under the top band (see Play) and covers part of my character: about 1 u of the hat at c = 16, more than half of the character at c = 12 | c = 12: windows at DPR above 1 up to 2 whose short side is under 540 device px (under 432 CSS px at DPR 1.25, 360 at 1.5, 270 at 2), among the frames 343×257. c = 16: DPR above 2 up to 3, short side under 900 device px |
| `Hu < 7c + 110` | While I run toward the bottom edge my streak mark can stop under the top band and cover part of my character | Layouts shorter than 278 u (c = 24) or 222 u (c = 16). No phone frame |
| `Hu < 7c + 76` | The top band reaches into the clear zone. At 300×220 at DPR 1 it covers my character while I run toward the bottom edge | Layouts shorter than 244 u at c = 24: low windows at DPR 1, no phone frame |
| `Hu < 7c + 100` | The countdown controls line reaches into the far edge of the clear zone | Layouts shorter than 268 u at c = 24: low windows at DPR 1, no phone frame |
| `Wu < 7c + 148` | The jump button reaches into the side of the clear zone | Layouts 300–315 u wide at c = 24. No phone, no frame |
| Result (see Result) | The map and the notices give way where the centred panel reaches them. The winner's character is behind the panel where no strip beside or under it is large enough | No checked full-screen size loses the winner's character. The windows for each are listed under Result |

## Scale

Three kinds of pixel are used in these docs; they are never called just "px".

| Name | Meaning |
|---|---|
| point | One pixel of the source art. A cell of the board is 48 points and **1 u is 2 points**, for the board and the UI alike. The number was picked in `HeewonChae/ivy-alley#27`; the size of a cell on screen and `u` do not depend on it. The game resizes each picture once to its size on screen and then draws it 1:1 (`HeewonChae/ivy-alley#30`): board art by Z ÷ 2, UI art by U ÷ 2, so always by a whole number or a half. Where a cell is 24 u or more, the points of the UI art are never coarser than the board's. This file gives every size in u, the resource order gives the art in points. How to draw at 48 points is in the resource order, "48점에서 지킬 것" |
| device px | One physical pixel: CSS px × `devicePixelRatio` (DPR) |
| CSS px | The browser's layout unit |
| u | The unit of layout: `UI_SCALE` device px. Every length below is in u. In the usual window a cell of the board is 24 u |

`Wd`, `Hd` = window size in device px, rounded.

| Name | Formula | Owner |
|---|---|---|
| `BOARD_SCALE` (Z) | `max(1, round(min(Wd, Hd) / (24 × 15)))`. One cell is `24 × Z` device px | Prototype. Not changed here |
| `UI_SCALE` (U) | `max(ceil(DPR), min(Z, floor(Wd / 320), floor(Hd / 180)))` | This doc |
| Layout space | `Wu = Wd / U`, `Hu = Hd / U` | This doc |

- `min(Z, …)` keeps a cell at 24 u in the usual window. The width term (÷ 320) keeps the layout space from getting narrower than 320 u when the board scale is large for the window (narrow upright windows at DPR 1); the height term (÷ 180) never decides in the supported range.
- `ceil(DPR)` keeps 1 u at 1 CSS px or more, so 12 u text is never under 12 CSS px. It is the only case where a cell is smaller than 24 u.
- Positions of panels, buttons and art snap to device px, their sizes to u. Text snaps its start and baseline to device px and nothing else (see Type).
- The old rule (short side ÷ 250, clamped to 1.5–2, times DPR) gave a 64 × 42.7 CSS px jump button at DPR 1.5 under 417 px and DPR 2.25 under 389 px. It is replaced by the table above.

Computed, not measured on devices (`cell` = one board cell; jump button 64 u, the smallest touch target 44 u, small text 12 u):

| Window (CSS px, DPR) | Z | U | u in CSS px | Layout space (u) | Cell (CSS px / u) | Jump button (CSS px) | 44 u (CSS px) | 12 u text (CSS px) |
|---|---|---|---|---|---|---|---|---|
| 667×375 (2) | 2 | 2 | 1 | 667×375 | 24 / 24 | 64 | 44 | 12 |
| 844×390 (3) | 3 | 3 | 1 | 844×390 | 24 / 24 | 64 | 44 | 12 |
| 915×412 (2.625) | 3 | 3 | 1.143 | 800.7×360.7 | 27.4 / 24 | 73.1 | 50.3 | 13.7 |
| 375×667 (2) | 2 | 2 | 1 | 375×667 | 24 / 24 | 64 | 44 | 12 |
| 390×844 (3) | 3 | 3 | 1 | 390×844 | 24 / 24 | 64 | 44 | 12 |
| 412×915 (2.625) | 3 | 3 | 1.143 | 360.7×800.7 | 27.4 / 24 | 73.1 | 50.3 | 13.7 |
| 430×932 (3) | 4 | 4 | 1.333 | 322.5×699 | 32 / 24 | 85.3 | 58.7 | 16 |
| 1024×768 (2) | 4 | 4 | 2 | 512×384 | 48 / 24 | 128 | 88 | 24 |
| 1280×720 (1) | 2 | 2 | 2 | 640×360 | 48 / 24 | 128 | 88 | 24 |
| 1280×800 (1) | 2 | 2 | 2 | 640×400 | 48 / 24 | 128 | 88 | 24 |
| 1920×1080 (1) | 3 | 3 | 3 | 640×360 | 72 / 24 | 192 | 132 | 36 |
| 932×430 (3) | 4 | 4 | 1.333 | 699×322.5 | 32 / 24 | 85.3 | 58.7 | 16 |
| 1180×820 (2) | 5 | 5 | 2.5 | 472×328 | 60 / 24 | 160 | 110 | 30 |
| 820×1180 (2) | 5 | 5 | 2.5 | 328×472 | 60 / 24 | 160 | 110 | 30 |
| 810×1080 (2) | 5 | 5 | 2.5 | 324×432 | 60 / 24 | 160 | 110 | 30 |
| 1024×1366 (2) | 6 | 6 | 3 | 341.3×455.3 | 72 / 24 | 192 | 132 | 36 |
| 1440×900 (1) | 3 | 3 | 3 | 480×300 | 72 / 24 | 192 | 132 | 36 |
| 1600×900 (1) | 3 | 3 | 3 | 533.3×300 | 72 / 24 | 192 | 132 | 36 |
| 1280×1024 (1) | 3 | 3 | 3 | 426.7×341.3 | 72 / 24 | 192 | 132 | 36 |
| 1470×840 (2) | 5 | 5 | 2.5 | 588×336 | 60 / 24 | 160 | 110 | 30 |
| 3840×2160 (1) | 6 | 6 | 6 | 640×360 | 144 / 24 | 384 | 264 | 72 |
| 2560×1080 (1) | 3 | 3 | 3 | 853.3×360 | 72 / 24 | 192 | 132 | 36 |
| 768×1024 (2) | 4 | 4 | 2 | 384×512 | 48 / 24 | 128 | 88 | 24 |
| 4:3 frame 343×257 (2) | 1 | 2 | 1 | 343×257 | 12 / 12 | 64 | 44 | 12 |
| 4:3 frame 358×269 (3) | 2 | 3 | 1 | 358×269 | 16 / 16 | 64 | 44 | 12 |
| 4:3 frame 380×285 (2.625) | 2 | 3 | 1.143 | 332.7×249.3 | 18.3 / 16 | 73.1 | 50.3 | 13.7 |
| 4:3 frame 328×246 (3) | 2 | 3 | 1 | 328×246 | 16 / 16 | 64 | 44 | 12 |
| 4:3 frame 800×600 (1) | 2 | 2 | 2 | 400×300 | 48 / 24 | 128 | 88 | 24 |
| 4:3 frame 640×480 (1) | 1 | 1 | 1 | 640×480 | 24 / 24 | 64 | 44 | 12 |
| Smallest 300×220 (1) | 1 | 1 | 1 | 300×220 | 24 / 24 | 64 | 44 | 12 |
| Smallest 300×220 (2) | 1 | 2 | 1 | 300×220 | 12 / 12 | 64 | 44 | 12 |
| Smallest 300×220 (3) | 2 | 3 | 1 | 300×220 | 16 / 16 | 64 | 44 | 12 |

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
| Width term, upright at DPR 1 | 639×900: Z 2, U 1, 639×900 u, cell 48 u | 640×900: U 2, 320×450 u, cell 24 u |

Over every window from 300×220 to 3840×2160 CSS px in 1 px steps at DPR 1, 1.25, 1.5, 2, 2.25, 2.625, 3 whose layout space is in range (46,229,109 cases): 1 u is never under 1 CSS px, 44 u is never under 44 CSS px, and a cell is one of six sizes.

| Cell (u) | Z, U | When | Example |
|---|---|---|---|
| 24 | U = Z | The usual case (95% of the cases) | 667×375 (2) |
| 12 | 1, 2 | `24 × Z` device px would leave 1 u under 1 CSS px: DPR above 1 up to 2, short side under 540 device px | 343×257 (2) |
| 16 | 2, 3 | The same at DPR above 2 up to 3, short side under 900 device px | 358×269 (3) |
| 32 | 4, 3 | The width term holds U under Z: windows that are about square or taller | 1260×1260 (1) |
| 36 | 3, 2 | The same | 900×900 (1), 460×800 (2) |
| 48 | 2, 1 | The same | 540×540 (1), 639×900 (1) |

## Layout

### Tiers

Tiers are chosen from the layout space, never from the device type.

| Tier | Condition | Effect |
|---|---|---|
| Small | `Hu < 270` or `Wu < 360` | `EDGE` 6 u, `MAP` 60 u, `JUMP_PAD` 4 u |
| Regular | otherwise | `EDGE` 8 u, `MAP` 68 u, `JUMP_PAD` 8 u |
| Short | `Hu < 270` | Short variant of text panels; two notices instead of three |
| Portrait | `Hu > Wu` | Two notices instead of three |
| Stack | `Wu < 480` | While the solo tool is armed the sound tool hides (not where the two stand one above the other, see Result) |
| No labels | `Wu < 560` | The solo tool shows the icon only (armed, it shows its text instead) |
| Home and lobby arrangement | regular, tight or text title, by the height they can use | See Home |
| Result arrangement | regular, tight or line, by the height the result can use | See Result |

`EDGE` is the margin from every window edge, added to the safe-area inset of that edge. The tool corner always uses 8 u so its touch targets stay inside the window. A panel's 1 u outer line lies outside its size (see Components), so it sits at `EDGE − 1`.

**The site's corner.** The bottom right 52 × 52 CSS px of the window, safe area not added, belong to Forkomos: it lays its full-screen button over the game there (44 px on touch devices, 40 px on a PC, 8 px from both edges). The size is in CSS px because the button does not follow the scale of the game. Nothing to press goes there, and no text. On home and in the lobby the last row of the card ends before it when the card reaches that far down and that far right. One exception: in the frames 328×246, 343×257 and 358×269, and at 307×230, the bottom right corner of the result reaches 12 px into it, and with it the last digit of the scores and the end of the time bar by 1 px or less.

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
| Map panel | Top left, at (`EDGE`, `EDGE`) | `MAP` wide, `MAP + 20` tall. Map square `MAP − 12` u (56 u, 48 u in small) at 6 u from the panel edge on every side; the alive count under it, its middle 14 u above the panel's bottom edge |
| Score strip | Right of the map panel, 4 u gap, top at `EDGE` | 24 u tall, width by content ("999999점" = 76 u; see `panel-low` under Components for the formula) |
| Chip slot | Right of the score strip, 6 u gap, 3 u below its top | 18 u tall. Holds the gain ("+10") or the countdown ("출발 2"), never both. The gain stays `NOTICE_SECONDS`; what I gain meanwhile is added to it ("+20") |
| Notices | Under the map panel, 4 u gap | `MAP` wide, 22 u each, 2 u apart: portrait, icon and icon every 20 u, the three together in the middle (56 u, which leaves 2 u at each end in small). 3 at most; 2 in short and portrait tiers |
| Tools | Top right, 8 u from both edges | 28 u tall, 16 u apart: sound (28 u square) and, in a solo round only, the solo tool to its left (90 u with its text, 28 u without) |
| Armed solo tool | The same tool, its right edge where it was. Nothing else appears | 49 u wide: "한 번 더" alone, no icon, in every tier. Its touch target also keeps the place the tool had before, so pressing the same spot twice works while the tool stays in its row. When the result opens or closes in between and moves the tool under the sound tool or back beside it, the second press goes to where it now stands. Stack tier: alone in the corner (the sound tool hides until it disarms), so the top band still holds the score strip and the chip in the narrowest window |
| Jump | Bottom right. The touch target ends `EDGE` from the right edge and above the site's corner (see Tiers): `max(EDGE + the safe-area inset, 52 CSS px)` from the bottom edge. The circle is `JUMP_PAD` inside it | 64 u; touch target `64 + 2 × JUMP_PAD` (80 u, 72 u in small) |
| Countdown controls line | Bottom band: centred between the left edge and the right column, bottom at `EDGE`. When my character's centre is lower than `Hu / 2 + 20`: top zone, centred between the map panel and the right edge, top at 46 u | One line, 24 u tall, 204 u wide with the keyboard wording and 180 u with the touch wording; it fits in every supported window |
| Reconnecting | Scrim over everything, panel in the centre | Panel by content |
| Streak mark | Centred above each human's head, 1 u above the sprite. It goes no higher than the lower edge of the top band (36 u), also during a jump, and covers the hat instead; it leaves the window together with a character that runs up out of it | 16 u tall, `14 + 10 × digits` u wide (34 u for "99") |

Keyboard devices keep the jump button (it shows how far the jump has filled up again and takes mouse clicks).

### Spectate

Map panel with the alive count, notices, tools and streak marks as in play; in a solo round the solo tool is there too. Where the score strip was stand my rank and my score in one panel (someone who was not eliminated has nothing there). My streak and what I hit are not shown: the notice under the map already tells what I hit. No jump, no ring. The one I follow can be a human or an AI. An AI has no streak mark, so once every human is out the board shows none. Who I follow first, who comes next when the one I follow goes out, and the order the switch goes through are rules of the game design doc ("구경"); this file only places them.

The mock still draws the older screen: a large "탈락", "my result" at the bottom, a guide made of words, and the short tier's notices side by side. For this screen the table below wins.

| Thing | Place | Size |
|---|---|---|
| My rank and score | The place of the score strip: right of the map panel, 4 u gap, top at `EDGE`. From the moment I am eliminated until the result. It takes the strip's place at once, without motion. Both are those of the settled round, never predicted ones | "7등 15점", built like the score strip: `panel-low`, 24 u tall, width by content ("10등 999999점" = 108 u). The rank comes first, 6 u before the score, and stands out: only its number is in `VALUE`, the rest in `INK`. The longest one ends 42 u left of the solo tool in the narrowest supported window |
| Spectate guide | Bottom centre in every tier, bottom at `EDGE`: the button for the one before, the portrait of the one I follow, the button for the next one. No words. Not shown for the first `SPECTATE_AFTER_SECONDS` after I am eliminated; until then the bottom is empty. Someone who was not eliminated has it from the first frame of the board | 148 × 44 u: button 44 × 44, 4 u, `panel-low` 52 × 44 with the portrait at 32 u, 4 u, button 44 × 44. On the buttons `icon-prev` and `icon-next` drawn at 24 u; where a fine pointer and hover exist, "←" and "→" in 24 u text, like the keys. Names for screen readers: "앞 사람 보기", "다음 사람 보기" |
| Why I am watching | Above the guide, 4 u gap, centred. Only for someone who was not eliminated (joined mid-round or came back). The board, the guide and this line take its place together, at once, without motion; the board never waits for this line. It leaves at once, `SPECTATE_REASON_SECONDS` after the board first shows or when the result shows, whichever comes first, and does not come back. In the shortest supported window it stands 6 u below the notices | One line in `panel-low`, 24 u tall, width by content. "판이 도는 중에 들어왔어요. 다음 판부터 함께 달려요" = 260 u; "끊겼다 돌아왔어요. 다음 판부터 함께 달려요" = 228 u |
| Notices | As in play, in every tier: the same place and the same number. In the narrowest supported window the guide starts 10 u right of them | Same |
| Camera | The one I follow stays in the centre of the window, up to the camera's limits. The camera never leads here: the lead (`VIEW_LEAD_CELLS`) is for the one who steers, and here it would put the character behind the guide in some windows (1180×820, the 800×600 frame, the low phone frames) | — |
| Board under the guide | While the guide shows, the camera's lower limit is counted from the top of the guide, not from the bottom of the window: below the map it shows as much more, so the bottom row of the map stops above the guide and the one I follow is not behind it. Only this limit moves: the camera's values and its limits at the top and the sides stay as they are, and play keeps its own limit | `EDGE + 44` u: 52 u with `EDGE` at 8 u, 50 u at 6 u. 28 u more while "why I am watching" shows, so that line does not cover them either. 0 while the guide is not shown |
| Waiting for the board | Centred panel on a plain ground instead of the board. It is also what shows, with no time on it, after a round that was thrown away without a result, until the next round opens (game design doc, "여럿이 하는 판"). Its second line is "지금 판이 끝나면 함께 출발해요"; in a solo round, where nobody else is running, "곧 새 판이 열려요". While the connection is lost it gives way to the reconnecting panel, which stands in the same place. A room that closed or could not be joined goes to home instead (see Home) | Up to 340 u wide |

### Result

One panel in the centre of the window holds the winner, the list, my result and the time to the next round, top to bottom, so they read as one block. The list is always one column with a row for each runner: ten, or 2 to 10 in a private room without AI. The board stays visible around the panel. There is no button.

The mock still draws what I hit in my result. For this screen this section wins.

| Topic | Rule |
|---|---|
| Arrangement | Picked by `room = Hu − 2K`, the height the panel can use. K is 8 u; where the winner's character stands under the panel (below) K is the height of its strip, 74 u at c = 24. **Regular** where rows of 24 u fit (344 u of room for ten), **tight** where rows of 17 u fit (264 u for ten), **line** below that |
| Row height | `clamp(17, floor((room − F) / n), 24)` u for n rows. F is what the panel holds besides the rows: 104 u, 94 u or 47 u. A row never goes under 17 u because a portrait is 16 u. In windows under 233 u tall ten rows stop at 17 u and the 217 u panel eats into the 8 u kept above and below it |
| Width | `min(300, Wu − 16)` u; beside the sound tool (next row) `min(300, Wu − 48)` u |
| Place | Centred across the window and down it. Where that puts its top above 40 u and its right edge past `Wu − 40`, it stands to the left of the sound tool instead, its right edge at `Wu − 40` (4 u from the button). The tool's 44 u touch target reaches 4 u over the panel's edge there; the tool takes the press |
| Tools | Where they are in play. In a solo round, while the panel's top is above 40 u, the solo tool narrows by the free width beside a 300 u panel, `s = (Wu − 300) / 2`: no label where `s < 150`; armed, it stands alone (the sound tool hides, as in the stack tier) where `s < 109`; and where `s < 88` it moves under the sound tool, 16 u below it, icon only. In that last case both tools stay while it is armed, and "한 번 더" reaches over the panel. With the panel's top at 40 u or lower (phones and tablets held upright) the tools stay side by side as in play |
| Map panel (no alive count), notices | Where they are in play. Without the alive count the map panel is `MAP` tall and the notices stand 4 u under that. Each is shown only while the panel stays 4 u or more away from it. When the panel comes closer than that to the notices they go; when it comes closer than that to the map, both go |
| Without a board | Someone who came while a result showed, or who never received the round they came into, gets the ranks but not the board (game design doc, "결과"). The panel is sized and placed by the same rules, on the plain ground of spectate's "waiting for the board". There is no winner's character, no map and no notices; the tools stay |

Heights from the top of the panel, in u:

| Part | Regular | Tight | Line |
|---|---|---|---|
| Space above | 9 | 7 | 7 |
| First winner line | 24 | 24 | 16 |
| Space | 4 | 1 | — |
| Second winner line | 16 | 16 | — |
| Space | 5 | 4 | 2 |
| n rows | n × row | n × row | n × row |
| Space | 5 | 4 | 2 |
| My result | 16 | 16 | 14, the time included |
| Space | 3 | 1 | — |
| Time to next round | 14 | 14 | — |
| Space below | 8 | 7 | 6 |

| Part | Regular and tight | Line |
|---|---|---|
| Winner | Two lines: crown, "1등" in 24 u, portrait, name / score, and for a human winner the streak mark + "연승". An AI winner has no streak, so that place is empty, not 0 | One 12 u line: crown, "1등", portrait, name, and at the right end the streak mark + "연승" for a human winner, then the score |
| No winner | "1등이 없어요" in 24 u / "마지막에 함께 탈락했어요" in 12 u | Both on one 12 u line |
| List row, 17–24 u tall | Rank, portrait, name, streak, score. The rank ends 32 u from the panel's left edge, the portrait starts 6 u after it and the name 6 u after that. The score ends 11 u from the right edge. The streak cell is as wide as its content and only a human's row has one; in an AI's row the name runs up to the score. The streak number ends 7.7 u (one digit) before a six-digit score, so the two do not read as one number; its flame is 2 u before it, and the name ends 4 u before the flame | Same |
| My result | One line under the list. Left: "점수를 안고 가요" when I won and the next round will open, otherwise nothing. Right: "내 최고 999999점" | In the last line, before the time: "안고 가요" in the same case, then "내 최고 999999점" |
| Time to next round | Last line: "다음 판까지 3" and a bar in the rest of the line. When the room goes back to the lobby instead (alone in a private room without AI), "대기실까지 3" in the same place | Same line as my result. The bar takes the width that is left and is not drawn where that is under 8 u |

The winner's character. The camera shows the winner, human or AI, in the strip the panel leaves free, the character and its streak mark (humans only) together in the middle of that strip. With no winner it shows, the same way, the spot where the top row of the list went out: the one with the highest score among those who went out last.

| Order | Strip | Used when |
|---|---|---|
| 1 | Right of the panel, full window height | `Wu ≥ 300 + 4c`, and never under 384 u (the 34 u streak mark with 4 u on each side): 396 u at c = 24, 384 u at c < 24 |
| 2 | Under the panel, full window width. It is `49/24 × c + 25` u tall: the character with its mark and 4 u above and below | Not 1, and `Hu ≥ 144 + 17n + 49/12 × c`: 412 u for ten rows at c = 24. With ten rows no supported window with c < 24 is that tall |
| 3 | None: the window centre, behind the panel | The rest |

- With ten rows, order 3 is every window narrower than 396 u and shorter than 412 u at c = 24, and narrower than 384 u at c < 24. No checked full-screen size and no frame of a phone held sideways is in it. The upright phone frames 328×246, 343×257, 358×269 and 380×285 are, and so is 307×230.
- Fewer rows make the panel lower and never move the winner behind it where ten rows left a strip. The upright phone frames get a strip under it with two rows; with three, 328×246 and 380×285 still do not.
- On this screen the camera is not held at the map's edges (the limits in "How much of the board shows" are for play and spectate): it shows as much of the outside of the map as it takes to put the winner in the strip, wherever on the map the winner stands.
- The winner lands if the round ended in the air, comes to rest and then repeats the winner's pictures on that spot, over the same ground point and shadow as in play. There is no ring.
- What the 4 u rule gives at c = 24, to within 1 u of rounding: the map shows from 460 u wide (440 u in the small tier). In narrower windows it shows from 504 u tall, or from 412 u where `Wu < 360`. The notices show with it from 460 u wide, and in narrower windows from 604 u tall (584 u where `Wu < 360`). Among the checked sizes both are gone at 1280×1024 and in every frame narrower than 460 u, and the three upright tablet sizes show the map without the notices; both show at the rest.
- Names are cut with "…" at the end; the full name is never wrapped. In a 300 u panel with six-digit scores a human's name has 145 u beside the "0" that everyone but the winner shows and 137 u beside a winner's two-digit streak, and an AI's name 178 u. A narrower panel takes the difference from the name: beside a two-digit streak 117 u is left in the narrowest frame, 328×246, and 96 u at 307×230. A four-character Korean name (the longest an AI has, 42 u) is always whole.
- Streaks are the numbers after the round (game design doc, "결과"): the winner's is one more than it was above their head in play, every other human's is 0, and an AI has none. The list, the winner line and the mark above the winner's head on the board show the same number, so that mark goes up by one as the result appears. With no winner every human's is 0. Play and spectate show the number carried into the round.
- My row has the `MINE` background, from 3 u inside the panel's left edge to 3 u inside its right edge, and a 3 u `ACTION` bar at its left end.
- Every row has a rank. With no winner, those who were left all went out in the same step and share a rank by rule 13 of the game design doc (two share rank 2, three share rank 3); the one with the higher score is on top, and the list goes on from the next rank.
- Whose row is highlighted and who has "my result" (game design doc, "결과"): someone who did not run that round has neither; someone who dropped mid-round and came back has the highlighted row but no "my result". Without "my result" its line and the space after it are not drawn, so the panel is 19 u shorter in regular and 17 u in tight; in line the last line then holds only the time and the height stays. F in the row height rule stays the same. With the board behind it (they watched the round) this shorter panel is the one the winner's strip and the 4 u rule are counted from.
- A name the screen does not know (game design doc, "결과": someone who ran and then left the room) is left empty, and nothing is written in its place. A list row keeps its rank, portrait, streak and score where they are, with the name cell blank. The winner line simply has no name.
- A round thrown away without a result has no result screen: spectate's "waiting for the board" shows instead (see Spectate).

### Home

Logo, controls line and card stand under one another, centred across the safe area, on every window. The arrangement goes by the height that can be used: the window without the safe-area insets and `EDGE` above and below.

| Thing | Regular: from 330 u | Tight: 254 to 329 u | Text title: under 254 u |
|---|---|---|---|
| Board behind | Empty alley under a `SCRIM` | Same | Same |
| Logo | Art, 192 × 72 u | Same | The title in 24 u text |
| Controls line (hidden while a reason shows) | 12 u under the logo, one line (the keyboard wording is 181 u) | Same | 8 u right of the title, two lines broken after the comma |
| Card | 252 u wide, 12 u under the controls line, 6 u between its rows | 252 u wide, 6 u under the controls line, 4 u between its rows | `min(100%, 420)` u wide, 6 u under the title, 4 u between its rows |
| Status (progress or reason) | Progress is on the button itself. The reason stands 8 u above the button | The reason stands 4 u above it | As tight |
| Join (the start button) | 52 u tall, 24 u text, full card width. "혼자 하기" sits right of it when shown | 46 u tall | 46 u tall |
| Private room / code | "비밀방 만들기" full width, then the code field (24 u text) + "들어가기" | One row: "비밀방 만들기", "코드로 들어가기" (opens the code field) | As tight |
| Typing a code | Only the code row stays, from the moment the field (or, from the keyboard, "들어가기") has focus until it loses it, pinned to the top of the window: top at `EDGE` under the safe-area inset, `min(100%, 316)` u wide, centred. The height an on-screen keyboard takes differs by device, so the row never sits lower | Same | Same |

- 330 u and 254 u are what the logo and the card with a reason take. 252 u is the narrowest card that keeps every reason on one line in Pretendard. If the font does not arrive, the two longest reasons lose up to 9 u at each end in Windows' own font; they still read.
- With the art logo the card rises by the 30 u of the controls line while a reason shows.
- The logo stays in one place in every state and in the lobby. The card keeps its top and grows downwards, and the whole stands high enough for a reason.

| State | Start button | Above it in the card |
|---|---|---|
| Receiving the art | "불러오고 있어요", disabled. The primary picture covers the disabled one from the left as far as the art has arrived | — |
| All received | "게임 참여" | — |
| Joining | "들어가고 있어요…", disabled | — |
| Art did not arrive | "다시 받기" | "그림을 받지 못했어요" in 24 u, "인터넷 연결을 확인하고 다시 받아 주세요" |
| Could not join, or the room closed | "다시 들어가기" | What happened in 24 u ("방에 들어가지 못했어요", "방이 닫혔어요"), why in `WARN`, "버튼을 누르면 새 방에 들어가요". When it was a private room and it is gone, "친구와 하려면 비밀방을 다시 만들어 주세요" instead |
| Out of a private room that may still be there | "다시 들어가기" | "방에서 나왔어요" in 24 u, why in `WARN`, "버튼을 누르면 있던 비밀방에 다시 들어가요" |

- They appear in this order: logo, alley, button. "불러오고 있어요" shows only when the logo has stood for `PROGRESS_AFTER_SECONDS` and art is still missing; otherwise the button first appears as "게임 참여".
- The private-room and code controls can be pressed only while the start button enters a room: not while the art is coming, while joining, or when the art did not arrive.
- A code that did not get in, from the field or from an invite link, stays in the field.
- The alley is the game's own art laid out from one fixed seed, with the map's top edge at the top of the window. There is no sound tool here.
- Until the UI art has arrived, frames are flat colours; without the logo its place stays empty.
- Without rooms the private-room and code controls are absent.

### Private room lobby

The logo or title, the controls line and the place under them are home's; only the card is different.

| Thing | Regular | Tight and text title |
|---|---|---|
| Card | `min(100%, 340)` u wide: label + head count (alive icon, "10/10명"), code in 24 u, link + copy button, last row 52 u tall (see "Last row"). 6 u between its rows | As wide, `min(100%, 420)` u under the text title. Label and head count across the top, 8 u or more apart. Under them the code on the left, as wide as its text, and link + copy on the right in the rest. The last row across the bottom, 44 u tall. 4 u between its rows |
| Last row | Host: the AI switch, 4 u, then start (primary) in the rest. Alone with the switch off the host cannot start, and "친구를 기다리고 있어요…" stands where start was. Guest: "방장이 시작하기를 기다리고 있어요…" across the whole row. Both texts on flat `PAPER_SHADE` | Same |
| Behind | The alley of home under the `SCRIM` | Same |
| Tools | None: no sound tool, and no button for leaving (see Overview) | Same |
| Copy feedback | The copy button turns into "복사됨" + check for `COPIED_SECONDS` = 2 s. It keeps the width it has with "링크 복사" (87 u), so the link box does not move. When the browser refuses to copy, nothing changes | Same |

- The link is shown without its "https://"; the copy has it.
- Home's "들어가고 있어요…" stays until the room says what it is, so nothing else flashes in between, and the lobby stays until the round is on screen. A room without AI that comes back here from the result takes the whole result, its tools and all sound away in the same frame.
- Head count: everyone who holds a seat, someone whose connection dropped included. The host can therefore see "2/10명" and still wait: only friends who are connected count for start.

## Color

Most values were made for the UI and are not in the art style's palette; the owner colours are. Contrast is for text, cut to one decimal; every pairing used is 4.5 or more.

| Name | Value | Used for | Contrast as text |
|---|---|---|---|
| `INK` | `#25423a` | Text and icons on panels, buttons and fields | 9.9 on `PAPER`, 10.8 on `BUTTON`, 8.1 on `BUTTON_DOWN`, 10.9 on `FIELD`, 8.6 on `MINE`, 7.6 on `PAPER_SHADE` |
| `PAPER` | `#f7f4ea` | Panel fill | |
| `PAPER_SHADE` | `#dcd8c8` | Panel shade, the line of the shown code and link, waiting box | |
| `FIELD` | `#ffffff` | Code field, shown code and link | |
| `LINE` | `#1f3f36` | Outer line of a panel | |
| `ACTION` | `#3a7a40` | Primary button, jump, chip, my-row bar, time bar | |
| `ACTION_LIGHT` / `ACTION_DARK` | `#b9dc70` / `#1f3f36` | Top light of the primary button and the lightest step of the tiles / outline of the primary button, jump and chip | |
| `ACTION_DOWN` | `#28593b` | Primary button and jump while pressed | |
| `ON_ACTION` | `#fffdf4` | Text on dark grounds | 5.1 on `ACTION`, 7.9 on `ACTION_DOWN`, 11.3 on `NIGHT`, 4.8 on `SCRIM` over pure white, the worst case |
| `BUTTON` / `BUTTON_DOWN` | `#fffefa` / `#e3dfd0` | Button fill / the same while pressed | |
| `BUTTON_LINE` | `#4c6a5c` | Outline of buttons and the code field | |
| `VALUE` | `#2f7038` | Numbers that are game values (score, rank, streak, counts) | 5.4 on `PAPER`, 4.7 on `MINE` |
| `MUTED` | `#667068` | Placeholder text | 5.1 on `FIELD`, 4.6 on `PAPER` |
| `SPENT` / `SPENT_DARK` | `#cfcbbc` / `#a19d8d` | Fill / outline of disabled buttons and fields; fill of the spent jump | |
| `ON_SPENT` | `#465249` | Text on `SPENT` | 5.0 on `SPENT` |
| `WARN` | `#a02a3c` | Reason line, text and line of the armed solo tool | 6.6 on `PAPER`, 7.1 on `BUTTON`, 5.4 on `BUTTON_DOWN` |
| `GOOD` | `#2f7038` | "복사됨" | 5.4 on `PAPER`, 5.9 on `BUTTON` |
| `MINE` | `#d9ebba` | My row in the list | |
| `NIGHT` | `#1f3f36` | Outline of the streak number, logo outline, the ground where there is no board | |
| `SCRIM` | `NIGHT` at 72% | Behind menus and the reconnecting panel | |
| `MAP_GROUND` | `#28593b` at 72% | Map square. The board shows through it. Over the worst spot of the board every owner colour stays 19 or more from it (OKLab distance × 100; teal is the closest) for normal colour vision. See "Map colours" for colour blindness | |
| `BAR_TRACK` | `#d3cfbe` | Empty part of the time bar | |
| Owner colours | The ten ramps of the art style. On the map one step of each: see "Map colours" | Map squares, portraits | Never used for UI chrome |

- Text on `ACTION` is `ON_ACTION`, never `INK` or `PAPER`.
- `MUTED` on `PAPER` and `VALUE` on `MINE` have little to spare: neither ground gets darker.
- Panels have to read over paving, faded walls and all ten wall colours: the `LINE` around them is what separates the plaster from light roofs and paving.

### Map colours

The middle step of each owner's ramp, except where it comes too close to `MAP_GROUND`: blue and teal are one step lighter, black is the darkest step.

| Orange | Red | Purple | Blue | Pink | Teal | Yellow | White | Black | Sky |
|---|---|---|---|---|---|---|---|---|---|
| `#ee7a2c` | `#cf3140` | `#7d50c8` | `#5f99ec` | `#ee82b0` | `#4cc6a6` | `#f4c232` | `#f1e6da` | `#17131f` | `#7dcdec` |

- **On the map only**, the rule that the ten colours also stay apart for red–green colour blindness is given up: the red square falls to 0 from the ground over a tree or a red wall for protan eyes, and to 4 for deutan eyes. The user knew this and chose it (2026-12-27, #43). Characters and walls on the board keep the rule.
- The mock still draws the map in its old colours. For the map this section wins.

## Type

| Topic | Decision |
|---|---|
| Font | **Pretendard SemiBold** (600), version 1.3.9. One font for everything, including the streak mark |
| Licence | SIL Open Font License 1.1, "Copyright (c) 2021, Kil Hyung-jin (https://github.com/orioncactus/pretendard), with Reserved Font Name Pretendard." |
| Source | `web/static/woff2/Pretendard-SemiBold.woff2` in `Pretendard-1.3.9.zip`, from the releases of `orioncactus/pretendard` on GitHub. 785,856 bytes, SHA-256 `c863f76a7de5c1ddc1ed8b2fa794964530774592c4f31407a84e2a2ae93f17f0` |
| Coverage | All 11,172 Hangul syllables, the 95 printable ASCII characters, "…", "←" and "→" |
| Shipping | The game bundles the WOFF2 **exactly as received**: `game/fonts/Pretendard-SemiBold.woff2`, with the licence text as received (`Pretendard-LICENSE.txt`) beside it. No subset and no edit: the name is reserved, so a changed file may not carry it. If the game is built, the built folder has to hold both files too. The top of this repo holds no OFL file: two licence files there make GitHub report the licence as unknown, and the Forkomos deploy is then refused (`license_required`). This repo's README names the font's maker, where it was taken from and its licence (Forkomos doc `licenses/rights`). The font stays under OFL 1.1; it does not become MIT with the game code and art |
| Sizes | 12 u (everything) and 24 u (join and start buttons, "1등", room code, code field, titles, the ← → of the spectate guide). Nothing else |
| Line | 16 u for 12 u text on one line, 18 u for each line where it runs over two or more, 24 u for 24 u text |
| Rendering | Drawn at `size × U` device px over the art, smooth (anti-aliased), never drawn small and enlarged. The start of a line and its baseline snap to device px |
| Middle | Inside a CSS line box Hangul and digits sit in the middle. On a canvas the baseline goes 0.36 em under the middle |
| Digits | Tabular figures (`font-variant-numeric: tabular-nums`): every digit is 0.6416 em wide, 7.7 u at 12 u, so changing numbers do not shift |
| Widths (12 u) | Hangul 10.4 u, space 2.8 u, Latin lower case 6.3 u on average, a 39-character login name about 239 u. Double at 24 u |

The mock uses the device's fonts (it may not load outside files); the layout check injects Pretendard SemiBold.

## Components

"Art" = ordered in bundle 5; "code" = drawn by the game. Sizes are in u, 2 points of art each (see "point" under Scale). Text is always drawn by the game. Every size in this file is the size of the frame art as drawn; outlines named below are inside it unless the row says otherwise.

Frames are nine-slice: 24 × 24 u, corners 8 u, edges and centre stretched, with one exception. **The top edge of `panel` and `panel-low` is a row of tiles, one every 8 u, and is repeated, not stretched.** A width of 8 × n + 4 u (52, 68, 84, 244, 300) ends on a whole tile; at any other width the last tile before the corner is cut to what is left. `panel-low` has no ivy to hide a cut tile, so its width is always 8 × n + 4 u.

| Component | Shape and size | States | Sits on | Art or code |
|---|---|---|---|---|
| Panel (`panel`) | Plaster wall: 4 u of tiles and 1 u of shade along the top, 1 u of shade on the right, 2 u of shade and a 1 u end line at the bottom; ivy with a flower at the top right corner, ivy at the bottom left. The game draws a 1 u `LINE` around it, outside the panel's size, leaving out its four 1 u corners. Smallest 20 × 30 u. Padding depends on the use (table below) | One | Board (any ground), `SCRIM` | Art: 1 frame. Outer line: code |
| Low panel (`panel-low`) | The same wall for panels under 30 u tall, and for the portrait of the spectate guide: 2 u of tiles, 1 u of shade on the right, a 1 u end line at the bottom, no ivy. Same outer line. Smallest 20 × 22 u. Score strip, my rank and score in spectate, why I am watching, notices, countdown controls line, and the portrait of the spectate guide (52 × 44 u). Width of a one-line panel: `ceil((text + 12) / 8) × 8 + 4` u, its content centred | One | Board | Art: 1 frame. Outer line: code |
| Primary button (`button-primary`) | Ivy green, 1 u outline with 3 u cut corners, 4 u of light at the top, 4 u of shade at the bottom. 52 u tall with 24 u text (in the tight cards 46 u on home, 44 u in the lobby). The middle of its text is at `(height − 3) / 2` | Normal, pressed (2 u of shade at the top and 1 u of light at the bottom instead, content 3 u lower), disabled (shared) | `PAPER` | Art: 2 frames |
| Button (`button`) | `BUTTON` fill, same build with 1 u of light at the top. 44 u tall, 10 u side padding. Also the 28 u tools (5 u side padding; the icon is 5 u from the top) and the two 44 × 44 u switch buttons of spectate (the middle of the sign is 21 u down; pressed, 3 u lower) | Normal, pressed, disabled (shared), focused | `PAPER`, board (tools, switch buttons) | Art: 2 frames |
| AI switch (lobby card) | `button` frame as tall as the row and as wide as its content with 10 u side padding: a 16 u box, `FIELD` with a 1 u `INK` line, then "AI 넣기" in 12 u. On, the box holds `icon-check`. Off each time the lobby appears and whenever the host changes | Off, on, pressed, focused | `PAPER` | Button frame + 1 icon. Box: code |
| Disabled button (`button-disabled`) | `SPENT` fill, `SPENT_DARK` outline, no light and no shade. Content 1 u lower, in `ON_SPENT` | One | `PAPER` | Art: 1 frame |
| Field (`field`) | `FIELD` fill, 1 u outline, 2 u of shade inside the top. 44 u tall, text starts 10 u from the edge, in the middle of the height | Empty (placeholder in `MUTED`), filled, focused. Disabled: drawn with the `button-disabled` frame instead, placeholder in `ON_SPENT` | `PAPER` | Art: 1 frame |
| Shown code and link (lobby card) | Not the `field` frame: a flat `FIELD` rectangle with a 1 u `PAPER_SHADE` line inside its size, so it does not read as something to type in. Code: 36 u tall, 24 u text, letters 4 u apart, centred. Link: 44 u tall, 6 u side padding, one line, cut with "…" | — | `PAPER` | Code |
| Jump button | Round, 64 × 64 u, not stretched: outline, a raised rim, an inner line, the fill. The jump icon is part of the art, its top 8 u down. The game draws "담 넘기" with its middle 34 u down. From 44 u down it stays empty | Ready, pressed (everything inside 3 u lower), and refilling: the spent picture, with the ready picture over it showing only its lowest `floor(64 × elapsed / cooldown)` u, so it fills from the bottom up in whole u. Just used, nothing is filled; full, it is ready again. The label follows the picture under it: `ON_SPENT` on the spent part, `ON_ACTION` on the filled part. No number. The cooldown and what a press does meanwhile are rules of the game design doc | Board | Art: 3 pictures (ready, pressed, spent). Label and filling: code |
| Chip | Flat `ACTION` rectangle 18 u tall with 5 u side padding, text in `ON_ACTION`, and a 1 u `ACTION_DARK` line outside that size, leaving out its four 1 u corners | Gain, countdown | Board | Code |
| Notice | `panel-low`, `MAP` × 22 u: portrait of who went out, crash icon, then the owner's portrait or a cause icon (tree, rock, village thing, map wall, faded wall) or the exit icon (left the room) | One; removed after `NOTICE_SECONDS` | Board | Frame art + icons |
| Map square | `MAP_GROUND` square over a hole in the panel, so the board shows through. Others: 4 u squares. Me (or the one I follow): 7 u, drawn above the others. Each is the owner's colour alone, with no line and no ring, so size is what tells mine from the rest. No walls or obstacles | — | Panel | Code |
| Alive count | Alive icon + "10/10" (alive in `VALUE`, then how many started the round). The lobby's head count is the same icon before "10/10명" | — | Map panel, lobby card | Icon art + text |
| Streak mark | No ground of its own: the board shows through. 16 u tall and `14 + 10 × digits` u wide. `icon-streak-small` 3 u from the left and top, without an outline; the number in 12 u `ON_ACTION` text with a 1 u `NIGHT` outline outside the letters, so their strokes stay as thick as elsewhere, each digit in the middle of a 10 u cell, the cells in the middle of what the flame leaves. Humans only, 0 included; an AI never has one, not even when it wins. Always drawn above everything on the board | — | Board | Code + `icon-streak-small` |
| Tool: sound | 28 u button, 16 u icon | On, off (icon changes), pressed, focused | Board | Button frame + 2 icons |
| Tool: solo | 28 u button, in a solo round only; "혼자 하는 중" + icon, icon only below 560 u and beside a raised result panel (see Result) | Normal, pressed, focused, armed. Armed lasts `EXIT_ARM_SECONDS` = 3 s after one press: the game redraws the frame's outer line in `WARN` and "한 번 더" in `WARN`, no icon, in every tier. Where rooms do not exist it is disabled on play, spectate and result alike: the `button-disabled` frame, never armed | Board | Button frame + 1 icon |
| List row | See Result | Normal, mine | Panel | Code + portraits and icons |
| Time bar | 6 u tall, `ACTION` on `BAR_TRACK`, shrinks in whole u | — | Panel | Code |
| Reconnecting | `SCRIM` + panel: "다시 연결하고 있어요…" in 24 u, "연결되면 다음 판부터 함께 달려요" (over home or the lobby: "연결되면 방으로 돌아가요") | — | Everything | Panel art |
| Focus ring | 2 u `INK` line, 2 u outside the control | Keyboard focus only | Any | Code |
| My ring, start arrow | From the board art (bundles 1 and 2), board scale | — | Board | Art (not bundle 5) |
| Logo | 192 × 72 u: Korean title "담쟁이 골목" with ivy and a tiled wall. Transparent ground; has to read on `SCRIM` | — | `SCRIM` | Art: 1 |
| Cover | 640 × 360 u, a PNG of 1280 × 720 points used as it is: two characters with one gap between two walls of different colours, and the logo. Until it arrives the game ships a screenshot of play | — | Forkomos listing | Art: 1 |

Icons (art, 16 × 16 u, one colour family in three steps each, light from the top left, no outline, no text, no frame; sound and alive in the `INK` family, streak, crown and crash in their own colours): sound on, sound off, streak, crown (winner), alive, exit (in notices only), solo, copy, check, crash, warning, previous, next, and five causes (tree, rock, village thing, map wall, faded wall). Plus `icon-streak-small`, 8 × 10 u. File names are the `icon-…` names in the order sheet ("묶음 5의 요소"). Portraits (art, 16 × 16 u): the head of each of the ten characters.

Padding, from the edge of the panel (its frame counted in, its outer line not):

| Use | Top / bottom | Left and right |
|---|---|---|
| Text panels: waiting for the board, reconnecting | 9 u / 8 u (7 u / 7 u in the short tier) | 11 u |
| Result panel | 9 u / 8 u in regular, 7 u / 7 u in tight, 7 u / 6 u in line | 11 u |
| Home card and lobby card | 11 u (tight: 7 u) | 11 u (tight: 7 u on home, 9 u in the lobby) |
| One-line panels: score strip, my rank and score in spectate, why I am watching, countdown controls line | 24 u tall, content in the middle | 6 u or more, from the width formula of `panel-low` |
| Notice | 22 u tall, content 3 u from the top | Content in the middle |
| Map panel | The map square is 6 u from the edge | The same |

The player's own streak appears only above their head (and in the result panel); the score strip shows the score alone, so the streak is not shown twice during play.

## Input

| Topic | Rule |
|---|---|
| Touch target | 44 × 44 u or more (44 CSS px or more at every supported size). Primary actions are 52 u tall (44–46 u in the short and tight variants). The jump target is 72–80 u |
| Spacing | Targets never overlap. Tools are 16 u apart so their 44 u targets touch without overlapping; buttons in a card are 4–6 u apart |
| Thumb reach | Jump is at the bottom right in both orientations, above the site's corner. Tools are at the top, away from the thumbs |
| Swipes | A swipe that starts anywhere on the board turns, panels included. One that starts on the jump button turns too: a press there that moves `SWIPE_PX` within `JUMP_PRESS_SECONDS` is a turn, otherwise a jump (game design doc, "조작"). A touch that starts on a tool or on any other button belongs to that button and never turns. The switch buttons of spectate act as the finger goes down, so they also work while another finger rests on the screen; sliding on after that does nothing more. The buttons of home and the lobby act on the browser's `click`, and nothing calls `preventDefault` on its touch: it can be the first press in the game, an iPhone draws only 30 frames a second until the game is pressed, and a `click` on a button is the one input seen to lift that |
| Solo → home | Press the solo tool, then press it again while it is armed (`EXIT_ARM_SECONDS`). One press never goes home |
| Code field | 24 u text, which is 24 CSS px or more, so mobile browsers do not zoom on focus; upper case. Spaces and "-" are taken out and what is left is cut to 6 characters, so a pasted code works however it was written; while the keyboard is composing a letter nothing is taken out and Enter does not submit. The keyboard's enter key submits; empty, it does nothing. While it has focus, every key goes to the code only. Pressing outside it leaves it. It is not in a `<form>`: Forkomos opens the game in a sandbox where a form cannot submit |
| Keyboard in play (countdown and running) | Arrow keys or WASD turn. Space always jumps, also while a tool has focus. M turns sound on and off. Tab reaches the tools; a focused tool is pressed with Enter only. A tool pressed with the mouse or a finger does not keep focus |
| Keyboard on the other screens | Tab moves through the buttons in reading order; Enter and Space both press the focused one. With nothing focused, Enter presses the start button on home and "시작" for the host in the lobby (nothing happens while the host cannot start); holding it down counts once. Spectate: Left and Right (A, D) change who I follow (the one before and the one after, in the order of the game design doc), also while a switch button has focus; one press changes one, however long it is held. M turns sound on and off |
| Keyboard, solo → home | Enter with nothing focused counts as one press of the solo tool, so going home takes two presses of Enter |
| Mouse | Every button works with a click; hover changes nothing |
| Hint text | The controls line names swipe + button on touch devices and arrow keys + Space where a fine pointer and hover exist |
| Browser gestures | No text selection, callout, pull-to-refresh or pinch zoom on the game surface; the code field stays selectable |
| Full screen | The game adds no full-screen button (Forkomos has one) |

## Motion

Pixel art moves in steps, never on smooth curves. One step is `STEP_MS` = 50 ms.

| What | Motion | Length |
|---|---|---|
| Button press | Content drops 3 u and the frame changes to its pressed picture | Immediate |
| Chip appears (gain, each countdown number) | 2 u up, then back | 2 steps |
| Notice enters / leaves | Slides in from the left edge in 8 u steps / disappears | 3 steps / immediate |
| Jump button turns spent | Swap to the spent picture | Immediate |
| Jump button fills up again | The ready picture rises from the bottom in whole u; at the top it is ready, with no other sign | The cooldown (game design doc) |
| Solo tool armed | Outline and text change at once, the icon goes and the tool becomes 49 u wide; it reverts by itself | `EXIT_ARM_SECONDS` |
| Countdown controls line changes side | Never while it is visible; the side is chosen when the countdown starts | — |
| Spectate target changes, by me or because the one I follow went out, or the result shows someone I did not follow | Board covered with `NIGHT`, then shown again (game design doc) | 3 steps each way |
| Spectate's lower limit moves (the guide appears, "why I am watching" leaves), the lead ends because I went out, or the result shows the one I already followed (from the centre to its strip) | The board moves to its new place the way the camera's lead does, in whole device px, never in one jump | About `VIEW_LEAD_SECONDS` |
| I crash and go out | The board alone shakes once, along the way I was running: twice there and back from `SHAKE_CELLS` = 0.3, dying away, in whole device px. The overlays stay still. It also passes the map's edge limits | `SHAKE_SECONDS` = 0.25 s |
| Spectate guide appears | Once a round, the first time it shows: the pictures of the two switch buttons go 5 u outwards and back, three times. The places to press stay. Changing who I follow does not start it again | 0.5 s each time, in 4 steps |
| Result appears | Once the crash effect of the last elimination has played (0.4 s; at once when there is none). What the elimination changes does not wait: alive count, notice, gain, sounds, and, when it is me, my ring, jump button and score strip (my rank and score). What the result changes comes in the same frame as the panel: the winner's jump button, ring, pose and first-place points, the camera, the overlays that leave. Meanwhile the spectate guide does not appear and no notice runs out. Someone who was not in the round waits the same way, a tick or two more, until the result reaches them. The panel appears at once; the time bar shrinks in whole u | What is left of `RESULT_SECONDS` |
| Home: the alley appears | It comes out of `NIGHT` in 3 steps, down to the `SCRIM` | 3 steps |
| Home: the start button fills | The green moves right in whole u as the art arrives, with no motion of its own | As long as it takes |
| Home: joining. Lobby: waiting for the host or a friend | The "…" cycles | 1 dot per 6 steps |
| Reconnecting | Scrim and panel appear at once; the "…" cycles | 1 dot per 6 steps |

With "reduce motion" on: no slides, no bounce, no shake, the alley of home appears at once (its button still fills), the switch buttons of spectate stay still, and the winner stands still in the last picture, both arms up, and someone eliminated in the air sits on the ground at once; things appear and disappear in place. The spectate cover stays (it exists to prevent a fast pan), and so do the crash, take-off and landing effects: they play in place, and the crash is what makes an elimination readable.

## Do and don't

| Do | Don't |
|---|---|
| Size and place everything in u | Use CSS px or percentages for UI art |
| Keep the bottom centre of the play screen empty | Put a panel, toast or tutorial over the clear zone |
| Use `panel` for information and buttons for actions | Make an information panel look pressable |
| Show the longest string and the largest number when checking a layout | Check with short placeholder text |
| Cut long names with "…" | Shrink text below 12 u or wrap a name |
| Use 12 u or 24 u text only | Scale the font to fit |
| Use `ON_ACTION` on `ACTION` | Put `PAPER` or `INK` text on `ACTION` |
| Let the result close by itself | Add a confirm button or a dialog |
| Ask twice before going home from a solo round, on the tool itself | Go home on a single press, or ask with a dialog or a prompt line |
| Pick the tier from the layout space | Branch on "mobile" or "desktop" |
