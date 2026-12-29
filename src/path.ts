// 판의 길. 방의 알림으로 판 머리를 쓰고 받고, 열을 세워 굳은 판을 열고 민다. 내 입력과 합을 방에 싣고 앞선 판을 만든다.
// 도는 판에 온 사람과 그 판의 기록을 주고받는다(멀티플레이 설계 2.7).
import { aheadOf } from "./ahead.ts";
import { ScreenClock } from "./clock.ts";
import { aiNamesOf, COUNTDOWN_TICKS, FirmRound, goneBy, looksOf, type States } from "./firm.ts";
import { Inputs } from "./inputs.ts";
import type { Move, Round, Runner } from "./round.ts";
import {
  ASK_AGAIN_TICKS, CELLS_PER_SECOND, CHECK_EVERY_STEPS, HOLDER_GRACE_TICKS, KEEP_OPEN_TICKS, PING_MAX_MS, PING_MIN_MS, REOPEN_WAIT_TICKS,
  ROUND_MAX_STEPS, RUNNERS, TICKS_PER_SECOND, WRITE_STAGGER_TICKS,
} from "./tuning.ts";
import {
  HEADER_KEY, isPrivateRoom, readEvent, readHeader, readRecord, readRoom, readState, RESULT_TICKS, ROOM_KEY, ROUND_NUMBERS, roundByteOf, shorten, STATE_KEY, unwrap,
  writeAsk, writeHeader, writeKeepOpen, writeParts, writeRecord, writeRoom, writeState, type RoundHeader, type RoundRecord,
} from "./values.ts";

const ROUND_MAX_TICKS = COUNTDOWN_TICKS + Math.ceil((ROUND_MAX_STEPS * TICKS_PER_SECOND) / CELLS_PER_SECOND);
// 방에 온 뒤 알림을 빠짐없이 받는 첫 박자까지(멀티플레이 설계 2.6의 "열")
const STANDS_AFTER_TICKS = 2;

type Sent = { sent: true } | { sent: false; reason: string };
export interface Player { readonly seat: number; readonly login: string | null; readonly away: boolean }
// 방에서 쓰는 것만 적는다.
export interface RoomLike {
  readonly me: number;
  // 붙어 있는 사람이 없으면 null
  readonly host: number | null;
  readonly syncTick: number;
  readonly players: readonly Player[];
  readonly states: States;
  readonly shared: Record<number, unknown>;
  readonly limits: { readonly eventBytes: number };
  set(key: number, value: Uint8Array): Sent;
  setShared(key: number, value: Uint8Array): Sent;
  send(value: Uint8Array): Sent;
  on(name: "tick", heard: (tick: number) => void): void;
  on(name: "shared", heard: (key: number, value: unknown) => void): void;
  on(name: "event", heard: (value: unknown, sender: number) => void): void;
  on(name: "join", heard: (player: Player) => void): void;
  on(name: "leave" | "away" | "back", heard: (seat: number) => void): void;
  on(name: "resync", heard: () => void): void;
  on(name: "close", heard: (reason: string) => void): void;
}

// 끝난 판의 결과. 줄은 등수의 차례다.
export interface Result {
  number: number;
  // 다음 판이 열리는 박자
  opensAt: number;
  // 이름을 모르면 빈 글이고, AI의 연승은 null이다. 생김새는 번호다.
  lines: { rank: number; name: string; score: number; streak: number | null; look: number; mine: boolean }[];
}

// 한 판의 것. 판이 열릴 때마다 새로 만든다.
export class Play {
  readonly number: number;
  readonly friendsOnly: boolean;
  readonly firm: FirmRound;
  // 열에 선 사람
  readonly row: Player[];
  readonly opensAt: number;
  readonly inputs = new Inputs();
  // 판이 끝나면 콘솔에 적는 것
  readonly tally = { pressed: 0, onTime: 0, frames: 0, leadSumMs: 0, leadMaxMs: 0, longestTickMs: 0 };
  // 판이 열린 뒤 나갔거나 자리를 비운 사람의 자리 번호
  gone: number[] = [];
  // 누가 나에게 이 판의 기록을 청했다.
  asked = false;
  // 아직 보내지 못한 기록의 조각
  unsent: Uint8Array[] = [];
  // 화면이 그리는 앞선 판과 그 걸음
  ahead: Round;
  aheadSteps = 0;
  // 앞선 판을 만든 뒤에 박자가 닿았거나 내 입력이 바뀌었다.
  stale = true;
  // look이 앞에 돌려준 걸음
  shown = 0;
  checked = 0;
  checksum = 0;
  // 이 판이 끝난 박자와 그때 셈한 다음 판 머리
  endedAt = 0;
  next: RoundHeader | null = null;
  private readonly seat: number | null;
  // 열에 있는 사람 가운데 나간 사람과 탈락으로 치는 걸음
  private readonly lost: RoundRecord["gone"] = [];

  // seat는 이 판에 선 내 자리 번호다. 지켜보는 판이면 열에 내 자리가 있어도 null이다.
  constructor(header: RoundHeader, row: Player[], roomSeed: number, opensAt: number, seat: number | null) {
    this.number = header.number;
    this.friendsOnly = header.friendsOnly === true;
    this.firm = new FirmRound(header, row.map((p) => p.seat), roomSeed);
    this.row = row;
    this.opensAt = opensAt;
    this.seat = seat;
    const first = header.lines.find(({ rank }) => rank === 1);
    if (first && row.some((p) => p.seat === first.who && shorten(p.login) === header.winner)) {
      const heir = this.firm.round.runners.find((r) => r.seat === first.who)!;
      heir.carried = first.score;
      heir.streak = header.streak;
    }
    this.ahead = this.firm.round.copy();
  }

  // 지켜보는 판이면 null
  get me() {
    return this.seat === null ? null : this.firm.round.runners.find((r) => r.seat === this.seat)!;
  }

  // 나갔거나 자리를 비웠다.
  leave(seat: number) {
    this.gone.push(seat);
    if (this.row.some((p) => p.seat === seat) && !this.lost.some((each) => each.seat === seat)) this.lost.push({ seat, step: this.firm.steps + 1 });
  }

  // 이 박자까지의 기록
  record(now: number): RoundRecord {
    const { round, taken } = this.firm;
    const people = round.runners.filter((r) => r.seat !== null);
    const heir = people.find((r) => r.carried > 0 || r.streak > 0);
    return {
      openedAt: this.opensAt,
      cutAt: now,
      heir: heir ? { seat: heir.seat!, carried: heir.carried, streak: heir.streak } : null,
      row: people.map(({ seat }) => ({ seat: seat!, ...taken[seat!]! })),
      gone: this.lost,
      friendsOnly: this.friendsOnly,
    };
  }

  // 끝난 굳은 판에서만 셈해, 어느 창이 써도 바이트까지 같다. 줄의 차례는 기획서의 규칙 13이다.
  end(now: number) {
    const { runners } = this.firm.round;
    const loginOf = (seat: number | null) => this.row.find((p) => p.seat === seat)!.login;
    const winner = runners.find((r) => r.rank === 1 && r.seat !== null);
    this.endedAt = now;
    this.next = {
      number: (this.number + 1) % ROUND_NUMBERS,
      opensAt: now + RESULT_TICKS,
      streak: winner ? winner.streak + 1 : 0,
      winner: winner ? shorten(loginOf(winner.seat)) : 0,
      lines: [...runners].sort((a, b) => a.rank! - b.rank! || b.score - a.score || a.id - b.id).map((r) => ({
        who: r.seat ?? RUNNERS + r.id - this.row.length,
        rank: r.rank!,
        score: r.score,
        name: r.seat === null ? 0 : shorten(loginOf(r.seat)) & 65535,
      })),
      friendsOnly: this.friendsOnly,
    };
  }
}

// 내가 선 판
export type MyPlay = Play & { readonly me: Runner };

const emptyHeader = (number: number, opensAt: number, friendsOnly = false): RoundHeader => ({ number, opensAt, streak: 0, winner: 0, lines: [], friendsOnly });
const same = (a: RoundHeader, b: RoundHeader) => String(writeHeader(a)) === String(writeHeader(b));

export class RoundPath {
  // 서 있거나 방금 끝낸 판. 서지 못했으면 null
  play: MyPlay | null = null;
  // 기록을 받아 지켜보는 판. 서 있는 판과 함께 있지 않다.
  watching: Play | null = null;
  // 끝난 판의 결과. 다음 판이 열리면 null
  result: Result | null = null;
  // 끊겼다 돌아온 사람이다. 아니면 새로 들어온 사람이다.
  cameBack = false;
  private readonly room: RoomLike;
  private readonly time: () => number;
  private clock = new ScreenClock();
  private now: number;
  // 그 박자가 닿은 때
  private tickedAt = 0;
  // 자리마다 들어오거나 돌아온 때(박자)
  private readonly joinedAt = new Map<number, number>();
  private roomSeed: number | null = null;
  // 방의 값이 오기 전에는 만들 때 받은 것이다.
  private isPrivate: boolean;
  // 따르는 판 머리와 그 판이 열렸는가
  private header: RoundHeader | null = null;
  private opened = false;
  // 열린 판을 가진 사람이 있다고 본 마지막 박자
  private heldAt = 0;
  // AI 없는 비밀방이 다시 대기하기 시작한 박자. 아니면 null
  private waitingSince: number | null = null;
  // 가진 사람이 있는 판이 없을 때 쓸 판 머리와, 없다고 본 박자
  private reopen: { next: RoundHeader; since: number } | null = null;
  private wroteRoom = false;
  // 다음 판 머리를 썼다.
  private wroteHeader = false;
  private returned: number | undefined;
  private pingAt = 0;
  private sent = 0;
  private readonly passed: (watching: Play) => void;
  // 도는 판이 내 화면에 없는 동안 박자마다 모은 것
  private kept: { tick: number; states: States; gone: number[] }[] = [];
  // 앞 박자 뒤로 나간 사람
  private goneSince: number[] = [];
  // 기록을 청한 자리, 청하거나 그의 조각을 받은 마지막 박자, 모으는 조각, 다 모은 조각
  private request: { seat: number; at: number; parts: Uint8Array[]; whole: Uint8Array[] | null } | null = null;
  // 처음 청한 박자와 다시 청한 수
  private firstAskedAt = 0;
  private askedAgain = 0;
  // 합이 달라 더 청하지 않는 판의 번호
  private refused: number | null = null;

  // passed는 받은 판을 만든 때(걸음 0)와 그 판의 걸음마다 부른다. 버린 뒤에는 부르지 않는다.
  // isPrivate는 매칭이 아닌 길로 온 방인가다.
  constructor(room: RoomLike, time = () => performance.now(), passed: (watching: Play) => void = () => {}, isPrivate = false) {
    this.room = room;
    this.time = time;
    this.passed = passed;
    this.isPrivate = isPrivate;
    this.now = room.syncTick;
    // 나감 없이 죽은 앞 페이지의 값이다.
    if (room.states[room.me]) {
      this.cameBack = true;
      this.release("앞 페이지의 값이 남아 있다");
    }
    this.enter();
    room.on("join", ({ seat }) => this.joinedAt.set(seat, this.now));
    room.on("back", (seat) => this.joinedAt.set(seat, this.now));
    for (const name of ["leave", "away"] as const) {
      room.on(name, (seat) => {
        const play = this.play ?? this.watching;
        if (play) play.leave(seat);
        else this.goneSince.push(seat);
      });
    }
    room.on("event", (value, sender) => this.hear(value, sender));
    room.on("resync", () => {
      this.cameBack = true;
      this.release("다시 붙었다");
      this.enter();
    });
    room.on("close", (reason) => {
      console.warn(`방이 닫혔다: ${reason}`);
      this.play = null;
      this.watching = null;
      this.result = null;
    });
    room.on("shared", (key, value) => {
      if (key === ROOM_KEY) this.learnRoom(value);
      if (key === HEADER_KEY) this.follow(readHeader(value, this.now));
    });
    room.on("tick", (tick) => {
      const from = time();
      this.tick(tick, from);
      const tally = this.play?.tally;
      if (tally) tally.longestTickMs = Math.max(tally.longestTickMs, time() - from);
    });
  }

  // 화면에 보일 판. 서 있는 판이나 지켜보는 판이고, 없으면 null이다.
  get seen() {
    return this.play ?? this.watching;
  }

  // 결과가 보이는 동안 다음 판까지 남은 초
  get secondsToOpen() {
    return this.result && Math.ceil(this.ticksToOpen(this.tickedAt) / TICKS_PER_SECOND);
  }

  // 결과가 보이는 동안 다음 판까지 남은 박자(실수)
  ticksToOpen(now: number) {
    return this.result ? this.ticksTo(this.result.opensAt, now) : 0;
  }

  // 보이는 판의 출발까지 남은 초. 출발할 때까지 1이다.
  secondsToStart(now: number) {
    return Math.max(Math.ceil(this.ticksTo(this.seen!.opensAt + COUNTDOWN_TICKS, now) / TICKS_PER_SECOND), 1);
  }

  // 그 박자까지 남은 박자(실수). 박자와 박자 사이에도 준다. 방의 syncTick은 붙을 때만 바뀌어 쓰지 않는다.
  private ticksTo(tick: number, now: number) {
    const since = Math.min(Math.max(((now - this.tickedAt) * TICKS_PER_SECOND) / 1000, 0), 1);
    return Math.max(tick - this.now - since, 0);
  }

  // 내 연결이 끊겨 방의 스크립트가 다시 붙는 중이다.
  get away() {
    return this.room.players.some(({ seat, away }) => seat === this.room.me && away);
  }

  // 서지 못한 판이 돌고 있다. AI 없는 비밀방은 대기로 갈 수도 있어, 판을 가진 사람이 보일 때만이다.
  get late() {
    return this.opened && !this.play && (!this.header!.friendsOnly || this.held);
  }

  // 대기하는 비밀방에서 내가 방장인가. 그런 방이 아니면 null
  get lobby() {
    if (!this.isPrivate || this.roomSeed === null || (this.header && this.waitingSince === null)) return null;
    return this.room.host === this.room.me ? "host" : "guest";
  }

  // 붙어 있는 사람이 나 말고도 있다. AI 없이 시작할 수 있다.
  get accompanied() {
    return this.room.players.some(({ seat, away }) => seat !== this.room.me && !away);
  }

  // 결과 뒤에 다음 판이 열리지 않고 대기로 간다.
  get returnsToLobby() {
    return this.header?.friendsOnly === true && !this.accompanied;
  }

  // 대기하는 비밀방의 판을 연다. 방장만 할 수 있고, 다음 박자부터 방이 받을 때까지 쓴다.
  start(friendsOnly = false) {
    if (this.lobby !== "host" || (friendsOnly && !this.accompanied)) return;
    this.reopen = { next: emptyHeader(this.header ? (this.header.number + 1) % ROUND_NUMBERS : 1, this.now, friendsOnly), since: this.now };
  }

  get roundTripMs() {
    return this.clock.roundTripMs;
  }

  ask(move: Move) {
    const { play } = this;
    if (!play || this.away || !play.inputs.ask(move, play.ahead.runners[play.me.id]!, play.aheadSteps)) return false;
    play.stale = true;
    this.send(play);
    return true;
  }

  // 보이는 판이 있을 때, 그리는 프레임마다 부른다. 화면이 그릴 걸음(실수)을 돌려준다. away면 한동안 그리지 못했다.
  look(now: number, seconds: number, away: boolean) {
    const play = this.seen!;
    const { tally } = play;
    if (away) this.clock.jump();
    const running = this.stepAt(play, now) > 0;
    this.clock.moveLead(seconds, running);
    if (play.me?.rank === null) {
      if (now >= this.pingAt) this.send(play);
      if (running) {
        tally.frames++;
        tally.leadSumMs += this.clock.leadMs;
        tally.leadMaxMs = Math.max(tally.leadMaxMs, this.clock.leadMs);
      }
    }
    play.shown = Math.max(this.stepAt(play, now), away ? 0 : play.shown);
    return play.shown;
  }

  // 앞선 판을 다시 만든다. passed는 굳은 판 뒤의 걸음마다 그 걸음을 간 판을 받는다.
  foresee(upToStep: number, passed: (round: Round) => void) {
    const play = this.seen!;
    const { me } = this.room;
    const { start, kept } = play.inputs;
    const inputs = { ...play.firm.waiting(this.room.states), [me]: [...kept] };
    play.ahead = aheadOf(play.firm, upToStep, { starts: start === null ? {} : { [me]: start }, inputs }, passed);
    play.aheadSteps = Math.max(upToStep, play.firm.steps);
    play.inputs.waiting = inputs[me]!;
    play.stale = false;
  }

  // 화면의 걸음. 출발 앞에서는 0보다 작다.
  stepAt({ opensAt }: Play, now: number) {
    return ((this.clock.tickAt(now) - opensAt - COUNTDOWN_TICKS) * CELLS_PER_SECOND) / TICKS_PER_SECOND;
  }

  // 방이 든 값에서 시작한다. 방에 왔을 때와 다시 붙었을 때가 같다(멀티플레이 설계 2.6).
  private enter() {
    const { room } = this;
    this.now = unwrap(room.syncTick, this.now);
    this.tickedAt = this.time();
    this.clock = new ScreenClock();
    this.joinedAt.clear();
    for (const { seat } of room.players) this.joinedAt.set(seat, this.now);
    this.roomSeed = null;
    this.learnRoom(room.shared[ROOM_KEY]);
    this.header = readHeader(room.shared[HEADER_KEY], this.now);
    this.opened = this.header !== null && this.header.opensAt <= this.now;
    this.result = this.header && !this.opened ? this.resultOf(this.header) : null;
    this.heldAt = this.now;
    this.waitingSince = null;
    this.reopen = null;
    this.wroteRoom = false;
    this.wroteHeader = false;
    this.forget();
  }

  private learnRoom(value: unknown) {
    const seed = readRoom(value);
    if (seed === null) return;
    this.roomSeed = seed;
    this.isPrivate = isPrivateRoom(value);
  }

  // 받던 기록과 모으던 박자를 버린다.
  private forget() {
    this.kept = [];
    this.goneSince = [];
    this.request = null;
  }

  // 판을 내놓는다. 판 번호 바이트 0을 써서 남이 나를 판을 가진 사람으로 세지 않게 한다.
  private release(why: string) {
    console.warn(`판을 내놓는다: ${why}`);
    this.play = null;
    this.watching = null;
    this.result = null;
    this.send(null);
  }

  // 받은 판 머리를 따른다(멀티플레이 설계 2.6). 옛 판의 것, 이미 따르는 것, 이미 열린 판의 것은 버린다.
  private follow(header: RoundHeader | null) {
    if (!header) return;
    if (this.header) {
      const newer = (header.number - this.header.number + ROUND_NUMBERS) % ROUND_NUMBERS;
      if (newer >= ROUND_NUMBERS / 2 || (newer === 0 && ((this.opened && this.waitingSince === null) || same(header, this.header)))) return;
    }
    this.header = header;
    this.opened = false;
    this.waitingSince = null;
    this.reopen = null;
    // 내가 셈한 것과 같으면 결과는 이미 보이고 있다.
    if (!this.play?.next || !same(header, this.play.next)) this.result = this.resultOf(header);
    if (!this.play?.next) this.play = null;
    if (!this.watching?.firm.round.ended) this.watching = null;
    this.forget();
  }

  // 결과가 실리지 않았으면 null이다. 줄인 이름이 맞는 사람만 이름을 보인다.
  private resultOf({ number, opensAt, streak, lines }: RoundHeader): Result | null {
    if (lines.length === 0 || this.roomSeed === null) return null;
    const ended = (number + ROUND_NUMBERS - 1) % ROUND_NUMBERS;
    const seated = this.play?.row ?? this.room.players;
    const people = lines.map(({ who }) => who).filter((who) => who < RUNNERS).sort((a, b) => a - b);
    const looks = looksOf(this.roomSeed, people);
    const aiNames = aiNamesOf(this.roomSeed, ended);
    return {
      number: ended,
      opensAt,
      lines: lines.map(({ who, rank, score, name }) => {
        const ai = who - RUNNERS;
        if (ai >= 0) return { rank, name: aiNames[ai]!, score, streak: null, look: looks[people.length + ai]!, mine: false };
        const person = seated.find((p) => p.seat === who && (shorten(p.login) & 65535) === name);
        return {
          rank, name: person?.login ?? "", score, streak: rank === 1 ? streak : 0, look: looks[people.indexOf(who)]!, mine: person?.seat === this.room.me,
        };
      }),
    };
  }

  private tick(tick: number, now: number) {
    this.now = unwrap(tick, this.now);
    this.tickedAt = now;
    this.clock.hear(this.now, now);
    const returned = readState(this.room.states[this.room.me]?.[STATE_KEY])?.sent;
    if (returned !== undefined && returned !== this.returned) this.clock.returned(returned, this.now);
    this.returned = returned;
    if (this.header && !this.opened && this.now >= this.header.opensAt) this.open(this.header);
    else if (this.play && !this.play.next) this.push(this.play);
    else if (this.watching && !this.watching.firm.round.ended) {
      this.compare(this.watching);
      if (this.watching) this.pushWatching(this.watching, this.room.states);
    }
    this.receive();
    this.watch();
    this.write();
    this.answer();
    // 방의 번호로 세어, 방장이 바뀌어도 같은 때에 보낸다.
    if (this.lobby === "host" && tick % KEEP_OPEN_TICKS === 0) this.warnUnsent(this.room.send(writeKeepOpen()));
  }

  // 붙어 있는 사람 가운데 열린 판을 가진 사람과 그 상태 값. 자리 번호가 작은 차례다.
  private holders() {
    const { players, states } = this.room;
    return players.flatMap(({ seat, away }) => {
      const state = away ? null : readState(states[seat]?.[STATE_KEY]);
      return state?.roundByte === roundByteOf(this.header!.number) ? [{ seat, state }] : [];
    });
  }

  // 열린 판을 가진 사람이 있다. 대기로 간 뒤에 돌아온 사람은 판을 내놓았고, 남은 것은 옛 값이다.
  private get held() {
    const { waitingSince } = this;
    return this.holders().some(({ seat }) => waitingSince === null || this.joinedAt.get(seat)! < waitingSince);
  }

  // 가진 사람이 있는 판이 없으면 다음 판 머리를 셈해 두거나 대기로 간다(멀티플레이 설계 2.6의 "판을 가진 사람이 없을 때").
  private watch() {
    const { header, now } = this;
    if (!header) {
      if (this.roomSeed !== null && !this.isPrivate) this.reopen ??= { next: emptyHeader(1, now), since: now };
    } else if (this.opened) {
      if (now - header.opensAt < ROUND_MAX_TICKS + RESULT_TICKS && this.held) {
        this.heldAt = now;
        this.waitingSince = null;
        this.reopen = null;
      } else if (now - this.heldAt < HOLDER_GRACE_TICKS) return;
      else if (!header.friendsOnly) {
        const wait = this.room.players.some(({ away }) => away) ? REOPEN_WAIT_TICKS : 0;
        this.reopen ??= { next: emptyHeader((header.number + 1) % ROUND_NUMBERS, now + wait), since: now };
      } else if (!this.play) this.wait();
    }
  }

  // AI 없는 비밀방이 대기로 돌아간다.
  private wait() {
    this.waitingSince ??= this.now;
    this.watching = null;
    this.forget();
  }

  private open(header: RoundHeader) {
    const { me, players } = this.room;
    const row = players.filter(({ seat, away }) => !away && this.joinedAt.get(seat)! + STANDS_AFTER_TICKS <= this.now);
    this.opened = true;
    this.heldAt = this.now;
    this.wroteHeader = false;
    this.result = null;
    this.play = null;
    this.watching = null;
    const stands = row.some(({ seat }) => seat === me);
    // 이미 돌고 있는 판에는 서지 않는다(멀티플레이 설계 2.6의 "열").
    if (this.roomSeed === null || this.holders().length > 0) return;
    if (header.friendsOnly) {
      // 어느 화면에서도 설 수 있는 사람. 빠르게 다시 붙은 나는 남의 열에 들어 있을 수 있다.
      const able = stands ? row : players.filter(({ seat, away }) => !away && (seat !== me || this.cameBack));
      if (able.length < 2) this.wait();
    }
    if (!stands || this.waitingSince !== null) return;
    this.play = new Play(header, row, this.roomSeed, this.now, me) as MyPlay;
    this.send(this.play);
  }

  // 굳은 판을 한 박자 민다. 합이 기준인 사람의 것과 다르면 내놓는다(멀티플레이 설계 4.3).
  private push(play: Play) {
    const wrong = this.mismatch(play);
    if (wrong) {
      this.refused = play.number;
      return this.release(wrong);
    }
    play.stale = true;
    const { firm } = play;
    const { round, steps } = firm;
    firm.tick(this.room.states, play.gone);
    if (firm.steps === steps) return;
    this.eat(play);
    if (this.sum(play)) this.send(play);
    if (!round.ended) return;
    play.end(this.now);
    this.result = this.resultOf(play.next!);
  }

  // 간 걸음의 합을 정해진 걸음마다 적어 둔다. 적었으면 참이다.
  private sum(play: Play) {
    const { round, steps } = play.firm;
    const checks = steps % CHECK_EVERY_STEPS === 0;
    if (!checks && !round.ended) return false;
    const checksum = round.checksum();
    console.log(`${round.ended ? "끝" : "합"} ${steps} ${checksum.toString(16).padStart(8, "0")}`);
    if (checks) {
      play.checked = steps;
      play.checksum = checksum;
    }
    return checks;
  }

  // 같은 걸음의 합이 기준인 사람의 것과 다르면 그 까닭이다.
  private mismatch({ checked, checksum }: Play) {
    const [first] = this.holders();
    return first && first.state.checked === checked && first.state.checksum !== checksum ? `걸음 ${checked}의 합이 자리 ${first.seat}의 것과 다르다` : null;
  }

  // 지켜보는 판의 합이 다르면 버린다.
  private compare(watching: Play) {
    const wrong = this.mismatch(watching);
    if (!wrong) return;
    console.warn(`지켜보던 판을 버린다: ${wrong}`);
    this.refused = watching.number;
    this.watching = null;
  }

  private pushWatching(watching: Play, states: States) {
    watching.stale = true;
    const { firm } = watching;
    const { steps } = firm;
    firm.tick(states, watching.gone);
    if (firm.steps > steps) this.stepped(watching);
  }

  private stepped(watching: Play) {
    if (this.sum(watching)) this.compare(watching);
    if (this.watching) this.passed(watching);
  }

  private hear(value: unknown, sender: number) {
    const event = readEvent(value);
    if (!event || !this.header || event.roundByte !== roundByteOf(this.header.number)) return;
    const { play, request, now } = this;
    if (event.kind === "ask") {
      if (play && event.seat === this.room.me) play.asked = true;
    } else if (request && sender === request.seat) {
      request.at = now;
      if (event.index === 0) request.parts = [];
      if (event.index !== request.parts.length) return;
      request.parts.push(event.bytes);
      if (request.parts.length < event.count) return;
      request.whole = request.parts;
      request.parts = [];
    }
  }

  // 도는 판이 내 화면에 없으면 박자를 모으며 기록을 청하고, 다 왔으면 따라잡는다.
  private receive() {
    const { room, header, now, request } = this;
    if (!header || !this.opened || this.play || this.watching || this.roomSeed === null || header.number === this.refused) return;
    const states = Object.fromEntries(Object.entries(room.states).map(([seat, values]) => [seat, { ...values }]));
    this.kept.push({ tick: now, states, gone: this.goneSince });
    this.goneSince = [];
    if (request?.whole) {
      const parts = request.whole;
      const record = readRecord(Uint8Array.from(parts.flatMap((part) => [...part])), now);
      request.whole = null;
      // 모으기 앞에서 잘렸으면 이을 수 없다.
      if (record && record.cutAt >= this.kept[0]!.tick) return this.catchUp(record, header.number, this.roomSeed, parts.length);
    }
    if (request && now - request.at < ASK_AGAIN_TICKS) return;
    const able = this.hostFirst(this.holders().map(({ seat }) => seat).filter((seat) => seat !== room.me));
    if (able.length === 0) return;
    const seat = able[(able.indexOf(request?.seat ?? -1) + 1) % able.length]!;
    if (!this.warnUnsent(room.send(writeAsk(roundByteOf(header.number), seat)))) return;
    if (request) this.askedAgain++;
    else {
      this.firstAskedAt = now;
      this.askedAgain = 0;
    }
    this.request = { seat, at: now, parts: [], whole: null };
  }

  // 받은 기록으로 자른 박자까지, 모아 둔 것으로 지금 박자까지 민다.
  private catchUp(record: RoundRecord, number: number, roomSeed: number, parts: number) {
    const from = this.time();
    const { kept } = this;
    const row = record.row.map(({ seat }) => ({ seat, login: null, away: false }));
    // 내가 가진 판 머리는 이 판을 연 것이 아닐 수 있다(멀티플레이 설계 2.7).
    this.header = { ...this.header!, friendsOnly: record.friendsOnly === true };
    const watching = new Play(emptyHeader(number, record.openedAt, record.friendsOnly), row, roomSeed, record.openedAt, null);
    this.forget();
    this.watching = watching;
    this.passed(watching);
    watching.firm.replay(record, () => {
      watching.gone = goneBy(record, watching.firm.steps);
      this.stepped(watching);
    });
    watching.gone = goneBy(record, Infinity);
    for (const { tick, states, gone } of kept) {
      if (tick <= record.cutAt) continue;
      for (const seat of gone) watching.leave(seat);
      this.pushWatching(watching, states);
    }
    if (!this.watching) return;
    console.log(
      `도는 판을 받음 ${((this.now - this.firstAskedAt) / TICKS_PER_SECOND).toFixed(1)}초, 조각 ${parts}, 다시 청함 ${this.askedAgain}, `
      + `다시 계산 ${(this.time() - from).toFixed(0)}ms`,
    );
  }

  // 청한 사람이 있으면 기록을 잘라, 방이 받는 만큼 보내고 나머지는 다음 박자에 잇는다.
  private answer() {
    const { play, room } = this;
    if (!play || play.next) return;
    if (play.asked && play.unsent.length === 0) {
      play.asked = false;
      play.unsent = writeParts(roundByteOf(play.number), writeRecord(play.record(this.now)), room.limits.eventBytes);
    }
    while (play.unsent.length > 0 && room.send(play.unsent[0]!).sent) play.unsent.shift();
  }

  private hostFirst(seats: number[]) {
    const { host } = this.room;
    return seats.sort((a, b) => Number(b === host) - Number(a === host));
  }

  // 방의 씨앗이나 다음 판 머리가 없으면 내 차례에 쓴다(멀티플레이 설계 2.6의 "쓰는 차례").
  private write() {
    const { room, play } = this;
    if (this.roomSeed === null) {
      if (room.host === room.me && !this.wroteRoom) this.wroteRoom = this.share(ROOM_KEY, writeRoom(Math.floor(Math.random() * 2 ** 32), this.isPrivate));
      return;
    }
    const next = play ? play.next : this.reopen?.next;
    if (!next || next.number === this.header?.number || this.wroteHeader) return;
    const since = play ? play.endedAt : this.reopen!.since;
    const able = play ? play.row.filter(({ seat }) => !play.gone.includes(seat)) : room.players.filter(({ away }) => !away);
    const writers = this.hostFirst(able.map(({ seat }) => seat));
    if (this.now - since >= writers.indexOf(room.me) * WRITE_STAGGER_TICKS) this.wroteHeader = this.share(HEADER_KEY, writeHeader(next));
  }

  // 굳은 판이 내 입력을 먹었으면 실은 걸음에 먹었는지 센다.
  private eat({ firm, inputs, tally }: Play) {
    const eaten = firm.eatenBy(this.room.me);
    if (eaten === inputs.first) return;
    const onTime = inputs.kept[0]?.step === firm.steps;
    inputs.drop(eaten);
    this.clock.ate(onTime);
    tally.pressed++;
    if (onTime) tally.onTime++;
  }

  // 판을 내놓을 때는 null이다.
  private send(play: Play | null) {
    const now = this.time();
    this.sent = (this.sent + 1) & 255;
    this.clock.sent(this.sent, now);
    // 박자와 어긋난 때에 재야 왕복이 크게 잡히지 않는다.
    this.pingAt = now + PING_MIN_MS + Math.random() * (PING_MAX_MS - PING_MIN_MS);
    this.warnUnsent(this.room.set(STATE_KEY, writeState({
      roundByte: play ? roundByteOf(play.number) : 0,
      sent: this.sent,
      checked: play?.checked ?? 0,
      checksum: play?.checksum ?? 0,
      start: play?.inputs.start ?? null,
      first: (play?.inputs.first ?? 0) & 255,
      inputs: play?.inputs.kept ?? [],
    })));
  }

  private share(key: number, value: Uint8Array) {
    return this.warnUnsent(this.room.setShared(key, value));
  }

  private warnUnsent(answer: Sent) {
    if (!answer.sent) console.warn(`방에 보내지 못했다: ${answer.reason}`);
    return answer.sent;
  }
}
