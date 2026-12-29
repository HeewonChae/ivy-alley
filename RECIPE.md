## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Enter an open room, on the opening screen | `Enter` or click "게임 참여" (join) | Tap "게임 참여" (join) |
| Make a private room | Click "비밀방 만들기" (make a private room) | Tap "비밀방 만들기" (make a private room) |
| Enter a friend's private room | Open the invite link and press `Enter` or click "게임 참여", or type the six-character code and press `Enter` | Open the invite link and tap "게임 참여", or type the six-character code and tap "들어가기" (enter) |
| In a private room, start the first round (host only) | `Enter` or click "시작" (start) | Tap "시작" (start) |
| Choose which way to run, before the start | `←` `↑` `→` `↓`, `W` `A` `S` `D` or drag | Swipe anywhere |
| Turn | `←` `↑` `→` `↓`, `W` `A` `S` `D` or drag | Swipe anywhere |
| Jump over walls | `Space` or click the jump button | Tap the jump button |
| While watching, follow another runner | `←` `→`, `A` `D`, drag sideways or click the buttons beside the portrait | Swipe left or right, or tap the buttons beside the portrait |
| Turn sound on or off | `M` or click the sound button | Tap the sound button |
| In a solo round, go back to the opening screen | `Enter` twice, or click "혼자 하는 중" (playing solo) twice, within three seconds | Tap "혼자 하는 중" (playing solo) twice within three seconds |

## Tools

Claude Code (Opus 5.6 and Fable 5.2, high effort), TypeScript, ACE-Step 1.5 (AI-generated background music)

## Prompt

Make an online survival game for the browser, seen from above, in bright pixel art of an ivy-covered village alley. It should be easy to pick up, tense, and quick to start again.

Rules:
- Ten runners share a large grid. They never stop, all run at the same speed, and turn at right angles.
- Every cell a runner leaves becomes a wall. Running into a wall, a tree, a rock or the edge of the map puts you out. Walls of runners who are out stay, in a faded colour.
- A jump carries you straight over a few cells and leaves a gap in your wall. Then it needs time to recharge.
- Points for time survived, more for each runner who hits your wall, and a bonus for coming first. The winner keeps their score and streak for the next round.
- When you are out, or join in the middle of a round, you watch the others. The next round starts by itself.

It gets harder as walls fill the map. AI runners in three strengths take the places people leave empty. The strongest claims open ground and cuts others off, the weakest walks into dead ends.

The build must:
- Play with arrow keys or WASD and with swipes, in any window shape. Zoom in on the player and move the camera smoothly.
- Run in rooms. Send only what players press. Every browser computes the same round, AI included, from a shared seed and the room's ticks, and compares checksums.
- Show the player's own turn at once, even on a slow connection.
- Keep all numbers that set the feel in one file.

## Tips

**Turns that arrive on time.** If a turn counts only when it comes back from the room, it is late. In our simulation, with motion drawn smoothly between ticks, half of the turns or more were a cell late at a 50 ms round trip, and almost all of them at 150 ms. So `Inputs.ask` in `src/inputs.ts` sends each turn with the step it is meant for, and `ScreenClock` in `src/clock.ts` draws ahead of the last tick by the measured round trip plus a margin. In the same simulation 97% or more were on time up to 300 ms.

**Two copies of the round.** `FirmRound` in `src/firm.ts` only moves when a tick arrives. Crashes, points and ranks come from it, so they never flip back. `aheadOf` in `src/ahead.ts` copies it and runs it a few steps further, only for what you see and hear at once: runners, walls, turns, jumps and landings. When another player's turn changes that guess, `Trails.correct` slides them to the right place over one step.

**What we dropped.** We compared two other ways in the same simulation. Rolling back to apply late turns brought runners who were already out back to life. Drawing only your own runner ahead showed the walls of others too late to avoid.

**Keeping browsers in step.** Use one seeded random generator in a fixed order, and no `Math.random` or clock inside `src/round.ts`. `checksum` is compared every `CHECK_EVERY_STEPS`. A browser that differs drops its round and waits for the next.

**Rounds that keep going.** Anyone in the round can start the next one, not only the host, because everyone computes the same result (`RoundPath` in `src/path.ts`). The hard cases were a page that dies without leaving and a whole room that drops at once. One rare problem remains. When the message that starts a round arrives very late, someone who joins just then can end up in a round of their own until the next one starts, and in the worst case the others drop theirs.

**Joining in the middle.** Someone who arrives during a round asks a browser that has it. That browser sends the order of the runners and every turn so far with the step it counted on, in pieces that fit the room's event size. The newcomer computes the round again from the seed, then follows the ticks like everyone else (`receive` and `catchUp` in `src/path.ts`). They keep the ticks that arrive in the meantime, so nothing is missing between the record and now.

**Balance.** Three jumps per round became one jump with a cooldown (`JUMP_COOLDOWN_SECONDS`). Two of the strongest AI runners were too hard for people, so `AI_ORDER` now has one. The camera used to swing on every turn and made us dizzy; `VIEW_LEAD_CELLS` and `VIEW_LEAD_SECONDS` keep it calm.

**What a fork could try.**
- Change `src/tuning.ts` first: `GRID_CELLS`, `VIEW_CELLS`, `AI_ORDER`. `TICKS_PER_SECOND` must match `data-rooms-tick` in `game/index.html`.
- Give private rooms options of their own, such as fewer AI runners. The host opens the first round with `start` in `src/path.ts`; what the host picks has to reach every browser in the round header (`src/values.ts`).
