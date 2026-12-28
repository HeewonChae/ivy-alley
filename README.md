# Ivy Alley (담쟁이 골목)

A browser game for up to ten players. You never stop running, and an ivy-covered wall rises on every cell you leave behind. Crash into a wall and you are out. The last one still running wins the round.

It is made for the multiplayer rooms of Forkomos, a site for browser games. It is a work in progress. All text in the game is Korean.

## Rules

- Ten runners share a 72×72-cell alley. AI runners fill the places that people leave empty.
- Everyone runs at the same speed and turns at right angles. You are out when you run into any wall (your own too), a tree, a rock, anything else that blocks the way or the edge of the map.
- The walls of a runner who is out wither but stay, so the alley keeps getting tighter.
- A jump carries you straight over three cells, and no wall rises on them. You land on the cell after them, or on the cell to the side if you press a turn in the air. That cell has to be free. You can jump again 10 seconds after you took off. The edge of the map cannot be jumped.
- You get 1 point for every second you last, 10 when someone runs into your wall while you are still running, and 20 for winning. A winner takes their score and winning streak into the next round. Everyone else starts again from 0.
- When you are out, you watch the others until the round ends. The next round starts 5 seconds later. If you join in the middle of a round, or lose the connection and come back, you watch that round and play from the next one.

## Controls

| Action | Keyboard and mouse | Touch |
|---|---|---|
| Enter an open room, on the opening screen | Enter, or click "게임 참여" (join) | Tap "게임 참여" (join) |
| Make a private room | Click "비밀방 만들기" (make a private room) | Tap "비밀방 만들기" (make a private room) |
| Enter a friend's private room | Open the invite link and press Enter or click "게임 참여", or type the six-character code and press Enter | Open the invite link and tap "게임 참여", or type the six-character code and tap "들어가기" (enter) |
| In a private room, start the first round (host only) | Enter, or click "시작" (start) | Tap "시작" (start) |
| Turn (before the start: choose which way to run) | Arrow keys or WASD, or drag | Swipe anywhere |
| Jump | Space, or click the jump button | Tap the jump button |
| While watching, follow another runner | Left / right arrow or A / D, or drag, or click the buttons beside the portrait | Swipe left or right, or tap the buttons beside the portrait |
| Turn sound on or off | M, or click the sound button | Tap the sound button |
| In a solo round, go back to the opening screen | Within three seconds, press Enter twice or click "혼자 하는 중" (playing solo) twice | Tap "혼자 하는 중" (playing solo) twice within three seconds |

## Run and check

You need Node.js 22.18 or later. Run `npm install` once.

| What | Command |
|---|---|
| Build `src/` into `game/dist/` | `npm run build` |
| Type check | `npm run typecheck` |
| Tests | `npm test` |
| Check that the committed `game/dist/` matches `src/` | `npm run check:build` |
| Serve the game at `http://localhost:4741` | `python3 -m http.server 4741 --directory game` |

**Outside Forkomos you play solo.** The game enters a room through two Forkomos scripts, `sdk/v1.js` and `sdk/v1-rooms.js`. They are not covered by this repository's license and are not included, so in a copy you serve yourself the start button opens a solo round against nine AI runners, private rooms are not offered, and there is no way back to the opening screen.

Forkomos publishes the `game/` folder as it is and does not build it. Commit `game/dist/` together with every change to `src/`.

## Folders

| Folder | What is in it |
|---|---|
| `src/` | The game in TypeScript. The numbers that set how it feels are in `src/tuning.ts` |
| `test/` | Tests for the rules, the netcode and the layout |
| `game/` | What gets published: `index.html`, the built code, art, sound and font |
| `docs/` | Design documents and notes, mostly in Korean |
| `media/`, `RECIPE.md` | The cover image, the preview video and the recipe for the game page on Forkomos |

## License

| What | License |
|---|---|
| Code, game art, sound effects, the cover and the preview video in `media/`, and everything not listed below | [MIT](LICENSE) |
| The background music, `game/sounds/music.m4a`. It is AI-generated: made with the music model [ACE-Step 1.5](https://github.com/ACE-Music/ACE-Step-1.5), then edited in code | [MIT](LICENSE) |
| The font in `game/fonts/`: Pretendard SemiBold 1.3.9 by Kil Hyung-jin, from [orioncactus/pretendard](https://github.com/orioncactus/pretendard/releases/tag/v1.3.9) | [SIL Open Font License 1.1](game/fonts/Pretendard-LICENSE.txt) |
| `docs/` | All rights reserved. You may read it, but not copy, change or reuse it. See [docs/README.md](docs/README.md) |
