# Ivy Alley — DESIGN.md

How every screen of the game "담쟁이 골목" (`ivy-alley`) looks and where things sit. What must be on each screen and what it means is in the game design doc (`2026-12-26-ivy-alley-design.md`, section "화면"); this file only decides place, shape, size and state. The mock that follows these rules is `2026-12-26-ivy-alley-screens/index.html`. The art that the rules ask for is ordered in `2026-12-26-ivy-alley-resource-order.md` (bundle 5).

All on-screen text is Korean. Strings quoted here are the longest ones the layout was checked with.

## Overview

| Topic | Decision |
|---|---|
| Look | Pixel art from the chosen art style (style B, "ivy village alley"): wood-framed paper panels over the board, one orange action colour |
| One point size | A UI point is the same size as a board point wherever the window allows it (see Scale). Nothing on screen mixes two point sizes except in the small windows listed there |
| What comes first | The board. In play, things that stay on screen sit only in the left column, the right column and the top band; the bottom centre stays empty |
| Round shape vs. square shape | Round = something to press during a run (jump). Square wood frame = information. Square button = menu action |
| Colour is never the only signal | Owner = colour + hat shape, streak = number, pressed = shape shift, spent = grey + empty pips |
| No confirm dialogs | The result closes by itself. The only two-step action is leaving a room |

## Screens

Five screens, as in the game design doc. Rows are the states the mock can open (`?screen=…&state=…`).

| Screen | States | Orientation |
|---|---|---|
| Home (`home`) | idle, loading art, joining a room, came by invite link, reason + solo, no room feature, typing a code | landscape and portrait |
| Private room lobby (`lobby`) | host, guest, link copied, reconnecting | landscape and portrait |
| Play (`play`) | countdown, running, notices + gain, jumps spent, solo, exit pressed once, reconnecting | landscape and portrait |
| Spectate (`watch`) | just eliminated, following, joined mid-round, waiting for the board, reconnecting | landscape and portrait |
| Result (`result`) | eliminated with a winner, I won, no winner, did not play, no board data, solo | landscape and portrait |

The game never locks orientation and never asks the player to rotate.

### Supported window range

The layout is defined for a layout space of **320 × 180 u or larger** in either orientation (u is defined in Scale). Below that the game still runs but nothing here is promised.

Checked sizes (CSS px, DPR): 667×375 (2), 844×390 (3), 915×412 (2.625), 375×667 (2), 390×844 (3), 1024×768 (2), 1280×720 (1), 1280×800 (1), 1920×1080 (1).

Forkomos opens the game in a frame before full screen. What each frame gives:

| Frame | Typical size | Layout space | What changes |
|---|---|---|---|
| 16:9 on a phone held upright | 360–430 × 203–242 CSS px | 360–390 × 203–219 u, cell 12–16 u | Short tier (see Layout). Everything fits and stays pressable |
| 4:3 on a desktop page | about 640×480 to 1024×768 CSS px | 400–640 × 300–480 u | Regular tier; narrow ones use the tight home and tight result |
| 9:16 | 320–430 CSS px wide | portrait tier | Same as a phone held upright in full screen |

Known limits inside the supported range (c = one cell in u):

| Where | What is not kept | Windows it touches |
|---|---|---|
| A UI point is two board points (c = 12 u) | The top band can cover my own streak mark while I run in the top row of the map | DPR 2 windows whose short side is under 270 CSS px (the 16:9 frame on 375 and 414 px wide phones) |
| Hu < 7c + 72 | The top band can reach into the outer cells of the clear zone | DPR 1 windows shorter than 240 px |
| Hu < 7c + 100 | The countdown controls line can cover up to half a cell at the far edge of the clear zone | The 16:9 frame on 360 px wide DPR 3 phones (203 u tall, c = 16 u) |
| Tight result (see Layout) | No map, no notices, no streak column in the list | Short or small windows |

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

Over every window from 320×180 to 3840×2160 CSS px at DPR 1, 1.25, 1.5, 2, 2.25, 2.625, 3 whose layout space is in range (1,948,653 cases): a UI point is never under 1 CSS px, and a cell is 12, 16, 24 or 48 u.

## Layout

### Tiers

Tiers are chosen from the layout space, never from the device type.

| Tier | Condition | Effect |
|---|---|---|
| Small | `Hu < 270` or `Wu < 360` | `EDGE` 6 u, `MAP` 68 u, `JUMP_PAD` 4 u |
| Regular | otherwise | `EDGE` 8 u, `MAP` 84 u, `JUMP_PAD` 8 u |
| Short | `Hu < 270` | Short variants of lobby, spectate and notices (below) |
| Portrait | `Hu > Wu` | Menus stack; two notices instead of three |
| Stack | `Wu < 480` | Bottom band panels stack |
| No labels | `Wu < 560` | Exit and solo tools show the icon only |
| Tight home | `Hu < 270`, or `Wu < 480` and `Hu < 400` | Home uses the tight variant |
| Result side / tall / tight | side: `Wu ≥ 480` and `Hu ≥ 270`. tall: `Wu < 480` and `Hu ≥ 416`. tight: the rest | See Result |

`EDGE` is the margin from every window edge, added to the safe-area inset of that edge. The tool corner always uses 8 u so its touch targets stay inside the window.

### Clear zone (play)

| Name | Value |
|---|---|
| `CLEAR_AHEAD_CELLS`, `CLEAR_SIDE_CELLS` | 3 |
| `CLEAR_BEHIND_CELLS` | 1 |

Nothing in the UI covers my character, my streak mark, or the cells of the clear zone that lie inside the map and its one-cell wall. This holds because:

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
| Tools | Top right, 8 u from both edges | 28 u tall, 16 u apart: sound (28 u square), then exit or solo to its left |
| Exit prompt | Under the tools, right edge at `EDGE`, top at 46 u | One line, 32 u tall |
| Jump | Bottom right, `EDGE + JUMP_PAD` from both edges | Art 64 u; touch target `64 + 2 × JUMP_PAD` (80 u, 72 u in small) |
| Countdown controls line | Bottom band: centred between the left edge and the right column, bottom at `EDGE`. When my character's centre is lower than `Hu / 2 + 20`: top zone, centred between the map panel and the right edge, top at 46 u | One line (24 u); wraps to two when the zone is narrower than the text |
| Reconnecting | Scrim over everything, panel in the centre | Panel by content |
| Streak mark | Centred above each human's head, 1 u above the sprite | 13 u tall, `14 + 8 × digits` u wide |

Keyboard devices keep the jump button (it shows the jumps left and takes mouse clicks).

### Spectate

Map panel with the alive count, notices, tools and streak marks as in play. No score strip, no jump, no ring.

| Thing | Place | Size |
|---|---|---|
| My result | Bottom band, left | Two lines: rank, score, streak / what I hit. "탈락" in 30 u above them for the first `SPECTATE_AFTER_SECONDS`. Short tier: one line, the cause as icons |
| Spectate guide | Bottom band, right. Stack tier: under my result, left aligned | Two lines: why I am watching + "다음 판부터 뛴다" / who I follow and how to switch. Short tier: one line |
| Notices (short tier) | In the top band, right of the map panel, side by side | `MAP` wide each |
| Waiting for the board | Centred panel instead of the board | Up to 340 u wide |

### Result

The board stays visible and centres the winner in the area the panels leave free (side and tall). There is no button; the list shows the time left.

| Thing | Side | Tall | Tight |
|---|---|---|---|
| Map panel (no alive count) | Top left | Top left | Not shown |
| Winner panel | Right of the map, up to 8 u before the list. "1등" in 30 u, name, score + streak | Right of the map, up to the tools | Top left up to the tools, two lines in 15 u |
| Notices | Under the map | Under the map | Not shown |
| List of ten | Bottom right, top below the tools. Width `clamp(240, 0.45 × Wu, 300)` u | Bottom, full width | Bottom, full width, two columns of five |
| List row | Rank, portrait, name, streak (humans only), score. 17–22 u tall, as tall as the window allows | Same | Rank, portrait, name, score |
| My result | Bottom left, two lines | Above the list, 6 u gap | In the list's last line: cause as icons, "내 최고 999999점" |
| Time to next round | Last line of the list: "다음 판까지 3" and a bar | Same | Same line as my result |

- Names are cut with "…" at the end; the full name is never wrapped. In the tight result at the floor width a name keeps about two Korean characters.
- My row has the `MINE` background and a 3 u `ACTION` bar on its left.
- With no winner the winner panel says "1등 없음", surviving AIs show "생존" in the rank column, and the board centres the surviving AI with the highest score. Only AIs can survive such a round.
- People who did not play see no highlighted row and no "my result". With no board data the list is replaced by "다음 판을 기다리는 중" and the time.

### Home

| Thing | Regular | Tight |
|---|---|---|
| Board behind | Empty alley under a `SCRIM` | Same |
| Logo | Art, 192 × 72 u, left (top in portrait) | The title in 30 u text instead of the art |
| Controls line | Under the logo | Right of the title; hidden while a status line shows |
| Card | 248 u wide, right of the logo (under it in portrait) | `min(100%, 420)` u wide, under the title |
| Status line (progress or reason) | First line of the card | Same |
| Join | 52 u tall, 30 u text, full card width. "혼자 하기" sits right of it when shown | 46 u tall |
| Private room / code | "비밀방 만들기" full width, then the code field (30 u text) + "들어가기" | One row: "비밀방 만들기", "코드로 들어가기" (opens the code field) |
| Typing a code | Only the code row stays, pinned to the top (`min(100%, 320)` u wide); the on-screen keyboard owns the rest | Same |

While art loads or a room is being joined, buttons are disabled and the status line says which. An invite-link visitor sees only the status line. Where rooms do not exist the private-room and code controls are absent.

### Private room lobby

| Thing | Regular | Short |
|---|---|---|
| Card | Centred, 300 u wide: label + head count ("10/10명"), code in 30 u, link + copy button, start (52 u, primary) or "방장이 시작하기를 기다리는 중…" | `min(100%, 420)` u wide, two columns: label and code left, link and copy right, start or waiting across the bottom |
| Controls line | Under the card | Top left, above the card |
| Exit | Tool corner, as in play | Same |
| Copy feedback | The copy button turns into "복사됨" + check for `COPIED_SECONDS` = 2 s | Same |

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
| `WARN` | `#8c1f38` | Reason line, armed exit | 8.1 on `PAPER` |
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
| Shipping | The game bundles the WOFF2 and keeps the OFL notice file next to it in the game repo. The font stays under OFL 1.1; it does not become MIT with the rest of the repo. A subset is allowed (no reserved name) but not needed at this size |
| Sizes | 15 u (everything) and 30 u (join button, "1등", room code, code field, "탈락", titles). Nothing else: other sizes blur a bitmap font |
| Line | 18 u for 15 u text, 34 u for 30 u text |
| Rendering | No smoothing; glyphs snap to device px |
| Digits | Tabular figures (`tnum`): every digit is 10 u wide at 15 u, so changing numbers do not shift |
| Widths (15 u) | Hangul 15 u; digit 10 u; Latin lower case about 9 u; a 39-character login name about 335 u |

The mock uses the device's fonts (it may not load outside files); the layout check injects Galmuri14.

## Components

"Art" = ordered in bundle 5; "code" = drawn by the game. Frames are nine-slice: 24×24 points, corners 8 points, edges and centre stretched. Text is always drawn by the game.

| Component | Shape and size | States | Sits on | Art or code |
|---|---|---|---|---|
| Panel (`panel`) | Paper with a 3 u wood frame, 1 u dark outer line. Padding 4 u top/bottom, 6 u left/right. Smallest 16 × 16 u | One | Board (any ground), `SCRIM` | Art: 1 frame |
| Primary button (`button-primary`) | Orange frame, 2 u outline, 3 u darker underside. 52 u tall with 30 u text (46 u in the tight home, 44 u in the short lobby) | Normal, pressed (underside gone, content 3 u lower), disabled (shared) | `PAPER` | Art: 2 frames |
| Button (`button`) | Paper frame, same build. 44 u tall. Also the 28 u tools | Normal, pressed, disabled (shared), focused | `PAPER`, board (tools) | Art: 2 frames |
| Disabled button (`button-disabled`) | `SPENT` fill, no underside | One | `PAPER` | Art: 1 frame |
| Field (`field`) | `FIELD` fill, 2 u outline, 3 u inner top shade. 44 u tall | Empty (placeholder in `MUTED`), filled, focused, disabled | `PAPER` | Art: 1 frame |
| Jump button | Round, 64 × 64 u, not stretched. The jump icon is part of the art (rows 8–24). The game draws "담 넘기" (rows 25–41) and three 8 u pips 3 u apart (rows 44–52) | Ready, pressed, spent (grey, all pips empty). A pip is `PAPER` when left, `ACTION_DARK` when used | Board | Art: 3 pictures. Label and pips: code |
| Chip | Flat `ACTION` rectangle, 1 u `ACTION_DARK` line, 18 u tall, 4 u side padding | Gain, countdown | Board | Code |
| Notice | Panel, `MAP` × 22 u: portrait of who went out, crash icon, then the owner's portrait or a cause icon (tree, rock, village thing, map wall, faded wall) or the exit icon (left the room) | One; removed after `NOTICE_SECONDS` | Board | Panel art + icons |
| Map square | `MAP_GROUND` square. Others: 5 u squares, owner colour inside a 1 u `INK` line. Me (or the one I follow): 7 u, with a `PAPER` ring and `INK` line. No walls or obstacles | — | Panel | Code |
| Alive count | Alive icon + "10/10" (alive in `VALUE`) | — | Map panel | Icon art + text |
| Streak mark | `NIGHT` plate, small flame, number in `PAPER`. Humans only, 0 included. Always drawn above everything on the board | — | Board | Code + `streak-small` icon |
| Tool: sound | 28 u button, 16 u icon | On, off (icon changes), pressed, focused | Board | Button frame + 2 icons |
| Tool: exit | 28 u button; "나가기" + icon, icon only below 560 u | Normal, armed (`WARN` outline and icon, prompt line below for `EXIT_ARM_SECONDS` = 3 s), pressed, focused | Board, `SCRIM` | Button frame + 2 icons |
| Tool: solo | Same place and build as exit; "혼자 하는 중" + icon | Same as exit; disabled where rooms do not exist | Board | Button frame + 1 icon |
| List row | See Result | Normal, mine | Panel | Code + portraits and icons |
| Time bar | 6 u tall, `ACTION` on `PAPER_SHADE`, shrinks in whole u | — | Panel | Code |
| Reconnecting | `SCRIM` + panel: "다시 붙는 중…" in 30 u, "붙을 때까지 조작이 먹지 않는다" | — | Everything | Panel art |
| Focus ring | 2 u `INK` line, 2 u outside the control | Keyboard focus only | Any | Code |
| My ring, start arrow | From the board art (bundles 1 and 2), board scale | — | Board | Art (not bundle 5) |
| Logo | 192 × 72 points: Korean title "담쟁이 골목" with ivy and a tiled wall. Transparent ground; has to read on `SCRIM` | — | `SCRIM` | Art: 1 |
| Cover | 1280 × 720 PNG (640 × 360 points at 2×): two characters with one gap between two walls of different colours, and the logo. Until it arrives the game ships a screenshot of play | — | Forkomos listing | Art: 1 |

Icons (art, 16 × 16 points, one colour family each, no text, no frame): sound on, sound off, streak, crown (winner), alive, exit, exit armed, solo, copy, check, crash, warning, previous, next, and five causes (tree, rock, village thing, map wall, faded wall). Plus `streak-small`, 8 × 10 points. Portraits (art, 16 × 16 points): the head of each of the ten characters.

The player's own streak appears only above their head (and in spectate and result panels); the score strip shows the score alone, so the streak is not shown twice during play.

## Input

| Topic | Rule |
|---|---|
| Touch target | 44 × 44 u or more (44 CSS px or more at every supported size). Primary actions are 52 u tall (44–46 u in the short and tight variants). The jump target is 72–80 u |
| Spacing | Targets never overlap. Tools are 16 u apart so their 44 u targets touch without overlapping; buttons in a card are 4–6 u apart |
| Thumb reach | Jump is at the bottom right in both orientations. Tools are at the top, away from the thumbs |
| Swipes | Turning is a swipe anywhere on the board. Panels in play do not take swipes away: only buttons capture touches |
| Leaving a room | Press exit, then press it again within `EXIT_ARM_SECONDS`. One press never leaves. The same for solo → home |
| Code field | 30 u text so mobile browsers do not zoom on focus; upper case, 6 characters, the keyboard's enter key submits |
| Keyboard | Arrow keys or WASD turn, Space jumps (game design doc). Tab moves through menu buttons in reading order, Enter and Space press the focused one. Leaving a room has no key of its own; the exit tool is in the Tab order |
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
| Exit armed | Outline and icon turn `WARN`, prompt appears; reverts by itself | `EXIT_ARM_SECONDS` |
| Countdown controls line changes side | Never while it is visible; the side is chosen when the countdown starts | — |
| Spectate target changes | Board covered with `NIGHT`, then shown again (game design doc) | 3 steps each way |
| Result appears | Panels appear at once; the time bar shrinks in whole u | `RESULT_SECONDS` |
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
| Ask twice before leaving a room | Leave on a single press, or ask with a dialog |
| Pick the tier from the layout space | Branch on "mobile" or "desktop" |
