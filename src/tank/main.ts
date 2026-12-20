// Maru Tank：図形を撃ってレベルを上げ、戦車を進化させてCPUと戦う。画面の文字は英語。
// 戦場は world.ts、CPUは bot.ts、描画は draw.ts、画面の部品は hud.ts。

import "./style.css";
import { startLoop } from "../shared/loop";
import { ACHS, Achievements } from "./achieve";
import {
	botColor,
	botName,
	botThink,
	brainOf,
	fakes,
	isPro,
	masterTank,
	type NameOrigin,
	presetStyle,
	presetTank,
	quirkOf,
	RECORDS,
	type Skill,
	type Style,
	styleOf,
} from "./bot";
import { Control } from "./control";
import { type Camera, drawMinimap, drawWorld } from "./draw";
import { Duel } from "./duel";
import { fmt, Hud, tankIcon } from "./hud";
import { record } from "./record";
import { bindSquad, squadPick } from "./squad";
import { respawnLevel, STATS, scoreFor, UNIT } from "./stats";
import { TANK, TANKS, TIER_LEVEL, upgradesFor } from "./tanks";
import {
	MODES,
	type Mode,
	Tank,
	TEAM_COLORS,
	TEAM_NAMES,
	World,
	type WorldEvents,
} from "./world";

const ME_COLOR = "#4fd8b8";
const SAVE_KEY = "games:tank:save";
/**
 * サーバー（地域）。地域ごとにCPUの数と腕前の割合（Casual・Skilled・Expert）、
 * どこの人が多いか（names）が違う。近い地域の人ほど多い。画面には地域の名前と人数（自分を入れた数）を出し、腕前は見せない。
 * bots は夕方ごろの人数。じっさいの人数はその地域の時刻（tz）で増えたり減ったりする（crowd）
 */
const SERVERS: {
	name: string;
	tz: string;
	bots: number;
	skill: [number, number, number];
	names: Partial<Record<NameOrigin, number>>;
}[] = [
	{
		name: "Singapore",
		tz: "Asia/Singapore",
		bots: 60,
		skill: [0.15, 0.45, 0.4],
		names: { any: 3, jp: 3, asia: 3, au: 0.5, us: 0.3 },
	},
	{
		name: "Atlanta",
		tz: "America/New_York",
		bots: 80,
		skill: [0.4, 0.4, 0.2],
		names: { any: 4, us: 5, br: 0.8, eu: 0.5, jp: 0.2 },
	},
	{
		name: "Frankfurt",
		tz: "Europe/Berlin",
		bots: 35,
		skill: [0.05, 0.3, 0.65],
		names: { any: 4, eu: 5, us: 0.5, br: 0.2 },
	},
	{
		name: "São Paulo",
		tz: "America/Sao_Paulo",
		bots: 45,
		skill: [0.7, 0.25, 0.05],
		names: { any: 3, br: 6, us: 0.6, eu: 0.2 },
	},
	{
		name: "Sydney",
		tz: "Australia/Sydney",
		bots: 20,
		skill: [0.8, 0.2, 0],
		names: { any: 4, au: 5, asia: 1, jp: 0.5 },
	},
];
const serverOf = () =>
	SERVERS.find((v) => v.name === save.server) ?? SERVERS[0];
/** CPUごとの腕前 */
const skills = new WeakMap<Tank, Skill>();
const rollSkill = (): Skill => {
	const w = serverOf().skill;
	let r = Math.random();
	for (let i = 0; i < 2; i++) {
		if (r < w[i]) return i as Skill;
		r -= w[i];
	}
	return 2;
};

interface Save {
	name: string;
	mode: Mode;
	server: string;
	best: number;
	bestTank: string;
}

const load = (): Save => {
	const d: Save = {
		name: "",
		mode: "ffa",
		server: "Singapore",
		best: 0,
		bestTank: "basic",
	};
	try {
		const s = { ...d, ...JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}") };
		if (!MODES.some((m) => m.id === s.mode)) s.mode = "ffa";
		if (!SERVERS.some((v) => v.name === s.server)) s.server = "Singapore";
		return s;
	} catch {
		return d;
	}
};
const save = load();
const store = () => {
	try {
		localStorage.setItem(SAVE_KEY, JSON.stringify(save));
	} catch {
		// 保存できなくても遊べる
	}
};

const $ = <T extends HTMLElement>(sel: string) =>
	document.querySelector(sel) as T;
const view = $<HTMLCanvasElement>("#view");
const ctx = view.getContext("2d") as CanvasRenderingContext2D;
const mini = $<HTMLCanvasElement>("#mini");
const mctx = mini.getContext("2d") as CanvasRenderingContext2D;
const ctl = new Control(view);
const hud = new Hud();
const ach = new Achievements();
ach.onUnlock = (a) => {
	hud.notice(`Achievement: ${a.name}`, "lv");
	renderAch();
};
addEventListener("pagehide", () => ach.store());
/** 自分を倒した戦車（やられたあと、その戦車を映す） */
let killer: Tank | null = null;
/** 体当たりした相手と、そのフレーム（続けて当たっているのは1回と数える） */
const rams = new WeakMap<object, number>();
/** こま数が低い時間 */
let slowT = 0;

/**
 * 訓練場（?duel=名前）：レジェンドと Lv45 で1対1をくり返し、記録を残す（duel.ts）。
 * 名前を省くと αηιmαl（Overlord）。自分の戦車は &me=penta のように選べる（省くと Overlord）。
 * 強化は &build=02077771 のように8けたで決められる。省くと M で振る順を最初から入れておく。
 * 相手の戦車は &op=hybrid のように変えられる（省くとその名前のいつもの戦車）
 */
const duelOpp = (() => {
	const q = new URLSearchParams(location.search);
	if (!q.has("duel")) return null;
	const n = q.get("duel") || "αηιmαl";
	return masterTank(n) ? n : "αηιmαl";
})();
const duelMe = (() => {
	const id = new URLSearchParams(location.search).get("me") ?? "";
	return id in TANK ? id : "overlord";
})();
const duelOpTank = (() => {
	const id = new URLSearchParams(location.search).get("op") ?? "";
	return id in TANK ? id : null;
})();
/** 自分の強化（8けた。なければ null） */
const duelBuild = (() => {
	const b = new URLSearchParams(location.search).get("build") ?? "";
	return /^\d{8}$/.test(b) ? [...b].map(Number) : null;
})();
const duel = duelOpp
	? new Duel(duelOpp, duelOpTank ?? masterTank(duelOpp) ?? "overlord", duelMe)
	: null;
// ?reset を付けて開くと勝敗の数を0にもどす（記録は残す）
if (duel && new URLSearchParams(location.search).has("reset")) {
	duel.resetCount();
	const u = new URL(location.href);
	u.searchParams.delete("reset");
	history.replaceState(null, "", u);
}
let duelOp: Tank | null = null;
let duelEndAt = -1;
const curMode = (): Mode => (duel ? "sandbox" : save.mode);

let world = new World(curMode());
const roomKey = () => `${save.mode}/${serverOf().name}`;
/** いまの戦場の部屋（モードとサーバー） */
let room = roomKey();
/**
 * さっきまでいた部屋のCPUの名前。その人たちはまだ向こうで遊んでいるので、
 * しばらくは別の部屋に同じ名前を出さない
 */
const away = new Map<string, { room: string; until: number }>();
const AWAY_MS = 10 * 60 * 1000;
let state: "title" | "play" | "dead" = "title";
let me: Tank | null = null;
let respawnAt: number[] = [];
/** アリーナが閉じきってからのフレーム */
let closedT = 0;
/** やられたら、次はだいたい半分のレベルから始まる */
let respawnLv = 1;
/** M+数字：押した順に上限まで自動で振る。U+数字：1回ぶん予約 */
let autoStats: number[] = [];
let queued: number[] = [];
/** M・Uを押しているあいだに数字を押したか（押さずに離したら取り消し） */
const held = { KeyM: false, KeyU: false };
const used = { KeyM: false, KeyU: false };
const cam: Camera = {
	x: 0,
	y: 0,
	zoom: 0.6,
	w: innerWidth,
	h: innerHeight,
	dpr: 1,
};
/** タッチのときの狙う向き（指を離しても向きは残す） */
let aimDir = { x: 1, y: 0 };
/** 確かめ用に入力を止める */
let inputOn = true;

// ───────── 準備 ─────────

const resize = () => {
	cam.dpr = Math.min(2, devicePixelRatio || 1);
	cam.w = innerWidth;
	cam.h = innerHeight;
	view.width = Math.round(cam.w * cam.dpr);
	view.height = Math.round(cam.h * cam.dpr);
	const ms = mini.getBoundingClientRect().width || 150;
	mini.width = mini.height = Math.round(ms * cam.dpr);
};
addEventListener("resize", resize);
resize();

/**
 * 現地の時刻ごとの人の多さ（夕方の人数を1とする）。0時から1時間ずつ。
 * 夜がいちばん多く、明け方はほとんどいない。朝から昼は学校や仕事で少なめ
 */
const CROWD = [
	0.85, 0.65, 0.45, 0.3, 0.22, 0.2, 0.25, 0.35, 0.45, 0.5, 0.55, 0.6, 0.7, 0.7,
	0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.3, 1.2, 1.05,
];
/** 現地の時刻（0〜24の小数）と、休みの日か */
const localTime = (tz: string, now = new Date()) => {
	const p = Object.fromEntries(
		new Intl.DateTimeFormat("en-US", {
			timeZone: tz,
			hour: "numeric",
			minute: "numeric",
			weekday: "short",
			hourCycle: "h23",
		})
			.formatToParts(now)
			.map((v) => [v.type, v.value]),
	);
	return {
		h: (Number(p.hour) % 24) + Number(p.minute) / 60,
		off: p.weekday === "Sat" || p.weekday === "Sun",
	};
};
/** その地域のいまの人の多さ。休みの日は昼も多い */
const crowd = (tz: string) => {
	const { h, off } = localTime(tz);
	const i = Math.floor(h);
	const c = CROWD[i] + (CROWD[(i + 1) % 24] - CROWD[i]) * (h - i);
	return off && h >= 9 && h < 18 ? c * 1.35 : c;
};
/** その地域のいまの人数のめやす */
const popAim = (v: (typeof SERVERS)[number]) =>
	Math.max(2, Math.round(v.bots * crowd(v.tz)));

/**
 * 地域ごとのいまのCPUの数。めやす（popAim）を中心に、8割から1.2倍のあいだをゆっくり上下する。
 * 減るときは、遠くにいるCPUが抜けていく
 */
const pops = new Map(
	SERVERS.map((v) => [
		v.name,
		Math.max(1, Math.round(popAim(v) * (0.9 + Math.random() * 0.2))),
	]),
);
const driftPops = () => {
	for (const v of SERVERS) {
		const aim = popAim(v);
		const p = pops.get(v.name) ?? aim;
		const lo = Math.max(1, Math.round(aim * 0.8));
		const hi = Math.max(lo + 1, Math.round(aim * 1.2));
		// めやすから離れるほど、戻る向きに動きやすい
		const up = 0.5 + ((aim - p) / aim) * 0.6;
		const n = p + (Math.random() < up ? 1 : -1);
		// 時刻が進んでめやすが大きく動いたときは、1つずつ寄せていく
		pops.set(v.name, n < lo ? p + 1 : n > hi ? p - 1 : n);
	}
	renderServers?.();
};
/**
 * Sandbox は自分だけ（原作wiki：ほかの人はリンクで入る）。
 * 隠しコマンド（↑↑↓↓←→←→BA）を入れると、レジェンドが1人ずつ入ってくる
 */
const botCount = () =>
	curMode() === "sandbox"
		? rush
			? RUSH_MAX
			: 0
		: (pops.get(serverOf().name) ?? serverOf().bots);
/** Sandbox にレジェンドを呼んでいるか */
let rush = false;
/** 呼べるレジェンドの数 */
const RUSH_MAX = 16;
const RUSH_KEYS = [
	"ArrowUp",
	"ArrowUp",
	"ArrowDown",
	"ArrowDown",
	"ArrowLeft",
	"ArrowRight",
	"ArrowLeft",
	"ArrowRight",
	"KeyB",
	"KeyA",
];
/** 隠しコマンドの、いま何文字目まで合っているか */
let rushAt = 0;
const rushKey = (h: string) => {
	if (h.startsWith("kc")) return;
	// ↑を3回以上押しても、最後の2回から数える
	rushAt =
		h === RUSH_KEYS[rushAt]
			? rushAt + 1
			: h === "ArrowUp"
				? Math.min(rushAt, 2) === 2
					? 2
					: 1
				: 0;
	if (rushAt < RUSH_KEYS.length) return;
	rushAt = 0;
	rush = !rush;
	hud.notice(
		rush ? "The legends are coming..." : "The legends will leave",
		"lv",
	);
};
/**
 * まだ来ていないレジェンドを1人入れる。Sandbox の K でいきなり Lv45 にして、
 * いちばん点の高い記録の戦車へ進化し、Sandbox の振り方（bot.ts の build）で振る
 */
const addLegend = () => {
	const here = new Set(world.tanks.filter((t) => !t.dead).map((t) => t.name));
	const c = [...new Set(RECORDS.map((r) => r[1]))].filter((n) => !here.has(n));
	if (!c.length) return;
	const name = c[Math.floor(Math.random() * c.length)];
	const best = RECORDS.filter((r) => r[1] === name).sort(
		(a, b) => b[2] - a[2],
	)[0];
	const t = addBot(false, name, 45);
	// 人と同じく、入ってから1段ずつ進化してその戦車になる
	presetTank.set(t, best[0]);
	skills.set(t, 2);
	t.cheat = true;
	hud.notice(`${t.name} has joined`, "kill");
};

let renderServers: (() => void) | null = null;

/** CPUが1体ぬける（自分からいちばん遠いもの） */
const leaveBot = () => {
	const cx = me && !me.dead ? me.x : cam.x;
	const cy = me && !me.dead ? me.y : cam.y;
	const t = world.tanks
		.filter((o) => o.bot && !o.dead)
		.sort(
			(a, b) => Math.hypot(b.x - cx, b.y - cy) - Math.hypot(a.x - cx, a.y - cy),
		)[0];
	if (!t) return;
	for (const s of world.shots) if (s.owner === t) world.kill(s, null);
	t.dead = true;
	t.deadT = 999;
};

/** チーム戦で、いちばん人の少ないチーム */
const smallestSide = (): number => {
	const n = new Array(world.teams).fill(0);
	for (const t of world.tanks)
		if ((!t.dead || t === me) && t.side >= 0) n[t.side]++;
	const min = Math.min(...n);
	const c = n.flatMap((v, i) => (v === min ? [i] : []));
	return c[Math.floor(Math.random() * c.length)];
};

const joinTeam = (t: Tank) => {
	if (!world.teams) return;
	const s = smallestSide();
	t.setSide(s);
	t.color = TEAM_COLORS[s];
};

const addBot = (start: boolean, name?: string, level?: number): Tank => {
	const used = new Set(world.tanks.filter((t) => !t.dead).map((t) => t.name));
	const now = Date.now();
	for (const [n, a] of away)
		if (a.until < now) away.delete(n);
		else if (a.room !== room) used.add(n);
	// 組で入ってくる人（チーミング）。やられた組の人は同じ名前で戻ってくる
	const sq =
		name === undefined
			? squadPick(world, used, (serverOf().names.jp ?? 0) >= 1)
			: null;
	const t = new Tank(
		sq ? sq.name : (name ?? botName(used, serverOf().names)),
		botColor(),
		true,
	);
	skills.set(t, sq ? sq.skill : rollSkill());
	joinTeam(t);
	if (sq) {
		if (sq.side !== null && world.teams) {
			t.setSide(sq.side);
			t.color = TEAM_COLORS[sq.side];
		}
		bindSquad(t, sq);
		if (sq.level !== null && level === undefined) level = sq.level;
	}
	// はじめは長く続いているサーバーのように、Lv45 で止まったCPUが順位表を埋めている。
	// 達人は育つのが速いので、得意の戦車に近いレベルで入ってくる
	const lv =
		level ??
		(start && Math.random() < (isPro(t.name) ? 0.7 : 0.4)
			? 45
			: isPro(t.name)
				? 20 + Math.floor(26 * Math.random() ** 0.7)
				: start
					? 1 + Math.floor(44 * Math.random() ** 1.2)
					: 1 + Math.floor(16 * Math.random() ** 2));
	t.addScore(scoreFor(lv));
	t.hp = t.maxHp;
	world.spawnTank(t);
	return t;
};

/** 途中から入るCPUのうち、なりすましの割合 */
const FAKE_RATE = 0.04;
/** この点より上の人が、なりすましにまねられる */
const FAKE_SCORE = 50000;
/**
 * なりすましを1人入れる。順位表の上位3人（自分もCPUも）から、点の高い人ほど選ばれやすく、
 * その名前と戦車をまねて低いレベルで入ってくる。同じ名前のなりすましは1人まで。
 * まねる相手がいなければ null。
 * なりすます人はふつうの人が多いが、強い人・達人・チーターのこともある（as で決められる）
 */
const addFake = (as?: "normal" | "strong" | "pro" | "cheat"): Tank | null => {
	const live = world.tanks.filter((t) => !t.dead);
	const top = live
		.filter(
			(t) =>
				t.name &&
				!t.boss &&
				!t.closer &&
				!fakes.has(t) &&
				t.score >= FAKE_SCORE,
		)
		.sort((a, b) => b.score - a.score)
		.slice(0, 3)
		.filter((t) => !live.some((o) => fakes.has(o) && o.name === t.name));
	let r = Math.random() * top.reduce((a, t) => a + t.score, 0);
	const src = top.find((t) => {
		r -= t.score;
		return r <= 0;
	});
	if (!src) return null;
	const r2 = Math.random();
	const who =
		as ??
		(r2 < 0.6 ? "normal" : r2 < 0.8 ? "strong" : r2 < 0.94 ? "pro" : "cheat");
	const top2 = who === "pro" || who === "cheat";
	// 達人とチーターは育つのが速いので、ほかの達人と同じく高めのレベルで入ってくる
	const t = addBot(
		false,
		src.name,
		top2
			? 20 + Math.floor(26 * Math.random() ** 0.7)
			: 1 + Math.floor(16 * Math.random() ** 2),
	);
	if (who === "strong") skills.set(t, 2);
	fakes.set(t, {
		id: src.defId,
		// 相手が初期・中間の戦車のまま育ちきっていれば、同じ戦車で止まる
		stay: src.def.tier < 3 && src.level >= 45,
		as: top2 ? who : undefined,
	});
	return t;
};

const setBodyClass = () => {
	document.body.classList.toggle("title", state === "title");
	document.body.classList.toggle("dead", state === "dead");
	document.body.classList.toggle("touch", ctl.touch);
	document.body.classList.toggle("drone", !!me?.def.drones);
};

// ───────── 出来事 ─────────

const events: WorldEvents = {
	tankDied: (t, by) => {
		if (t === me) {
			killer = by && by !== me ? by : null;
			state = "dead";
			ctl.active = false;
			// 迷路でアリーナを閉じる戦車に倒されたら Lv1 から（原作wiki）
			respawnLv = by?.closer && world.walls ? 1 : respawnLevel(t.level);
			$("#again").textContent =
				respawnLv > 1 ? `Play again (Lv ${respawnLv})` : "Play again";
			if (t.score > save.best) {
				save.best = Math.floor(t.score);
				save.bestTank = t.defId;
				store();
			}
			const alive = world.frame - t.bornAt;
			setTimeout(() => {
				if (state === "dead" && me === t) hud.showDeath(t, alive);
			}, 1000);
			setBodyClass();
		} else if (by && by === me) {
			// 原作：FFA と迷路では20レベル以上下の相手を倒しても知らせない
			const quiet = !world.teams && me.level - t.level >= 20;
			if (!quiet)
				hud.notice(`You killed ${t.name || "an unnamed tank"}`, "kill");
		}
	},
	levelUp: (t, lv) => {
		if (t !== me) return;
		if (TIER_LEVEL.includes(lv) && upgradesFor(t.defId, lv).length)
			hud.notice(`Level ${lv}! Upgrade ready`, "lv");
	},
	notice: (text) => hud.notice(text, "lv"),
	killed: (by, target, gain) => {
		if (by !== me) return;
		ach.add("things", 1, [
			[1, "thing1"],
			[500, "thing500"],
			[10000, "thing10000"],
		]);
		if (gain >= 20000) ach.get("jackpot");
		if (target instanceof Tank) {
			if (target.boss)
				ach.add("bosses", 1, [
					[1, "boss1"],
					[10, "boss10"],
				]);
			else
				ach.add("tanks", 1, [
					[1, "tank1"],
					[10, "tank10"],
					[100, "tank100"],
					[1000, "tank1000"],
				]);
			if (target.defId === "overlord" && by.defId === "necro")
				ach.add("necro", 1, [[50, "necro50"]]);
		} else if ("type" in target) {
			const s = target as { type: string; green?: boolean };
			if (s.type === "square")
				ach.add("squares", 1, [
					[10, "sq10"],
					[500, "sq500"],
					[10000, "sq10000"],
				]);
			if (s.green) ach.get("shiny");
		}
	},
	rammed: (t, target) => {
		if (t !== me) return;
		const last = rams.get(target);
		rams.set(target, world.frame);
		if (last !== undefined && world.frame - last < 60) return;
		ach.add("rams", 1, [
			[1, "ram1"],
			[100, "ram100"],
			[3000, "ram3000"],
		]);
	},
	shotDown: (by, s) => {
		if (by === me && s.kind === "minion")
			ach.add("minions", 1, [[100, "minion100"]]);
	},
};

const thinkBots = () => {
	for (const t of world.tanks)
		if (t.bot && !t.dead) botThink(t, world, skills.get(t) ?? 1);
};

/** やられたCPUのかわりに、少ししてから新しいCPUを入れる */
const refill = (alive: number) => {
	if (!world.closing && alive + respawnAt.length < botCount())
		respawnAt.push(
			world.mode === "sandbox"
				? // 呼んだレジェンドは、1人ずつ間をあけて入ってくる
					Math.max(world.frame, ...respawnAt) + 60 + Math.random() * 90
				: world.frame + 200 + Math.random() * 300,
		);
	respawnAt = respawnAt.filter((f) => {
		if (world.frame < f) return true;
		if (world.mode === "sandbox") addLegend();
		else if (Math.random() >= FAKE_RATE || !addFake()) addBot(false);
		return false;
	});
};

/**
 * 戦いがしばらく進んだところから入れるよう、CPUだけで先に進めておく。
 * チーム戦が閉じる（1チームが60秒占める）より短くする
 */
const WARM = 20 * 60;

/**
 * 作っている途中の戦場。まとめて進めると画面が止まるので、
 * いまの戦場を動かしたまま、毎フレーム少しずつCPUだけで進める
 */
let building: {
	world: World;
	respawnAt: number[];
	left: number;
	keepLv: boolean;
	after: (() => void)[];
} | null = null;

/** 作りかけの戦場を、いまの戦場のかわりにして f を呼ぶ */
const inBuilding = (f: () => void) => {
	const b = building;
	if (!b) return;
	const w0 = world;
	const r0 = respawnAt;
	world = b.world;
	respawnAt = b.respawnAt;
	try {
		f();
	} finally {
		b.respawnAt = respawnAt;
		world = w0;
		respawnAt = r0;
	}
};

const setLoading = (on: boolean) => {
	document.body.classList.toggle("loading", on);
	$("#start").textContent = on ? "Connecting" : "Play";
};

const finishBuild = () => {
	const b = building;
	if (!b) return;
	building = null;
	world = b.world;
	respawnAt = b.respawnAt;
	world.ev = events;
	if (!b.keepLv) respawnLv = 1;
	setLoading(false);
	for (const f of b.after) f();
};

/**
 * 作りかけの戦場を8msずつ進めては、ほかの処理（描画）に順番をゆずる。
 * setTimeout は続けて呼ぶと4ms待たされるので MessageChannel でつなぐ
 */
const buildCh = new MessageChannel();
const buildStep = () => {
	if (!building) return;
	const end = performance.now() + 8;
	inBuilding(() => {
		const b = building as NonNullable<typeof building>;
		while (b.left > 0 && performance.now() < end) {
			thinkBots();
			world.step();
			refill(world.tanks.filter((t) => t.bot && !t.dead).length);
			b.left--;
		}
	});
	if (building.left <= 0) finishBuild();
	else buildCh.port2.postMessage(0);
};
buildCh.port1.onmessage = buildStep;

/**
 * モードやサーバーを変えたら戦場を作り直す。できあがったら then を呼ぶ。
 * keepLv なら、やられたあとのレベル（respawnLv）をそのまま持ちこす
 */
const newWorld = (keepLv = false, then?: () => void) => {
	const until = Date.now() + AWAY_MS;
	for (const t of world.tanks)
		if (t.bot && t.name) away.set(t.name, { room, until });
	room = roomKey();
	rush = false;
	const was = building;
	building = {
		world: new World(curMode()),
		respawnAt: [],
		left: 0,
		keepLv,
		after: [...(was?.after ?? []), ...(then ? [then] : [])],
	};
	inBuilding(() => {
		for (let i = 0; i < botCount(); i++) addBot(true);
		world.ev = {};
	});
	building.left = !botCount() ? 0 : WARM;
	if (building.left <= 0) return finishBuild();
	setLoading(true);
	if (!was) buildCh.port2.postMessage(0);
};
newWorld();

hud.onStat = (i) => {
	if (me && !me.dead) me.addStat(i);
};
/** 右クリック：その強化の予約と自動をやめる */
hud.onUnstat = (i) => {
	queued = queued.filter((x) => x !== i);
	autoStats = autoStats.filter((x) => x !== i);
	hud.auto = autoStats;
	hud.queued = queued;
};
hud.onEvolve = (id) => {
	if (!me || me.dead) return;
	me.setDef(id);
	ach.get(`up-${id}`);
	if (id === "sniper") ach.add("sniper", 1, [[100, "sniper100"]]);
	if (id === "overseer") ach.add("overseer", 1, [[100, "overseer100"]]);
	hud.notice(`Upgraded to ${TANK[id].name}`, "lv");
	setBodyClass();
};
hud.onSkip = () => {
	if (me) me.skipLv = TIER_LEVEL[me.def.tier + 2] ?? 999;
};

// ───────── 入力 ─────────

const toWorld = (sx: number, sy: number) => ({
	x: cam.x + (sx - cam.w / 2) / cam.zoom,
	y: cam.y + (sy - cam.h / 2) / cam.zoom,
});

const toggleAuto = (kind: "fire" | "spin") => {
	if (!me) return;
	if (kind === "fire") {
		me.autoFire = !me.autoFire;
		hud.notice(me.autoFire ? "Auto Fire: ON" : "Auto Fire: OFF");
	} else {
		me.autoSpin = !me.autoSpin;
		hud.notice(me.autoSpin ? "Auto Spin: ON" : "Auto Spin: OFF");
	}
	$("#b-auto").classList.toggle("on", me.autoFire);
};

/**
 * Sandbox のずる（原作wiki）：\ で戦車を変える、O でやられる、; で無敵。
 * 原作どおりキーコードで見る（日本語キーボードでは ¥| と :* のキー）
 */
const cheat = (h: string) => {
	if (!me || me.dead) return;
	if (h === "kc220") {
		const list = TANKS;
		const i = list.findIndex((d) => d.id === me?.defId);
		const next = list[(i + 1) % list.length];
		me.setDef(next.id);
		me.cheat = true;
		hud.notice(`Switched to ${next.name}`, "lv");
		setBodyClass();
	} else if (h === "kc79") {
		world.kill(me, me);
	} else if (h === "kc186") {
		me.god = !me.god;
		me.cheat = true;
		hud.notice(me.god ? "God mode: ON" : "God mode: OFF", "lv");
	}
};

const input = () => {
	const hits = ctl.takeHits();
	for (const h of hits) {
		// すばやく押して離すと、次に見るときにはもう離れているので、押したことをここで覚える
		if (h === "KeyM" || h === "KeyU") {
			used[h] = false;
			held[h] = true;
		}
		if (state !== "play" || !me) continue;
		if (h === "KeyE") toggleAuto("fire");
		if (h === "KeyC") toggleAuto("spin");
		if (world.mode === "sandbox") {
			cheat(h);
			rushKey(h);
		}
		const m = /^(?:Digit|Numpad)([1-8])$/.exec(h);
		if (!m) continue;
		const i = Number(m[1]) - 1;
		if (ctl.down("KeyM")) {
			used.KeyM = true;
			// もう一度押すとやめる
			autoStats = autoStats.includes(i)
				? autoStats.filter((x) => x !== i)
				: [...autoStats, i];
		} else if (ctl.down("KeyU")) {
			used.KeyU = true;
			queued.push(i);
		} else hud.onStat(i);
	}
	for (const k of ["KeyM", "KeyU"] as const) {
		const now = ctl.down(k);
		// 原作：U だけ押すと予約を消す。M だけでは消さない
		if (held[k] && !now && !used[k] && k === "KeyU") queued = [];
		held[k] = now;
	}
	// Sandbox：K を押している間レベルが上がる
	if (
		world.mode === "sandbox" &&
		state === "play" &&
		me &&
		!me.dead &&
		ctl.down("kc75") &&
		world.frame % 4 === 0 &&
		me.level < 45
	) {
		me.addScore(scoreFor(me.level + 1) - me.score);
		me.cheat = true;
		events.levelUp?.(me, me.level);
	}
	hud.showTree(ctl.down("KeyY") && state !== "title" ? me : null);
	showInfo(ctl.down("KeyL"));
	if (state !== "play" || !me || me.dead || !inputOn) return;
	const [mx, my] = ctl.moveVec();
	me.moveX = mx;
	me.moveY = my;
	if (ctl.touch) {
		const a = ctl.aimVec();
		const reach =
			120 + ((a?.k ?? 0.6) * Math.min(cam.w, cam.h) * 0.5) / cam.zoom;
		if (a) aimDir = { x: a.x, y: a.y };
		me.aimX = me.x + aimDir.x * reach;
		me.aimY = me.y + aimDir.y * reach;
	} else {
		const p = toWorld(ctl.mx, ctl.my);
		me.aimX = p.x;
		me.aimY = p.y;
	}
	me.firing = ctl.firing();
	me.repel = ctl.repel();
};

// ───────── 進行 ─────────

/** Predator 系が遠くを見はじめたときの向き（押している間は固定） */
let zoomAt: { x: number; y: number } | null = null;

/** 予約と自動のぶんを、ポイントがあるだけ振る */
const spendReserved = () => {
	if (!me || me.dead || state !== "play") return;
	const t = me;
	const ok = (i: number) => t.stats[i] < t.statMax(i);
	while (t.points > 0) {
		while (queued.length && !ok(queued[0])) queued.shift();
		const i = queued.length ? queued[0] : autoStats.find(ok);
		if (i === undefined || !t.addStat(i)) break;
		if (queued.length) queued.shift();
	}
	hud.auto = autoStats;
	hud.queued = queued;
};

// Lを押しているあいだ：モード・サーバー・fps
let fps = 60;
let lastDraw = 0;
const showInfo = (on: boolean) => {
	const box = $("#info");
	box.classList.toggle("show", on);
	if (!on) return;
	const txt = [
		MODES.find((m) => m.id === save.mode)?.name,
		serverOf().name,
		`${Math.round(fps)} fps`,
	].join(" · ");
	if (box.textContent !== txt) box.textContent = txt;
};

/** 毎フレーム見る実績（スコア・レベル・強化・こま数） */
const checkAch = () => {
	if (state !== "play" || !me || me.dead || world.frame % 30) return;
	const s = me.score;
	for (const [k, id] of [
		[1e3, "pts1k"],
		[1e4, "pts10k"],
		[1e5, "pts100k"],
		[1e6, "pts1m"],
	] as const)
		if (s >= k) ach.get(id);
	if (me.defId === "basic" && me.level >= 45) ach.get("basic45");
	if (me.defId === "spike" && s >= 250000) ach.get("spike250k");
	for (let i = 0; i < 8; i++)
		if (me.stats[i] > 0 && me.stats[i] >= me.statMax(i))
			ach.get(`max-${STATS[i].id}`);
	slowT = fps < 15 ? slowT + 1 : 0;
	if (slowT >= 6) ach.get("lag");
};

const step = () => {
	input();
	thinkBots();
	world.step();
	spendReserved();
	checkAch();
	record(world, me);

	if (duel) duelStep();
	// 地域の人数は10秒ごとに少し変わる
	else if (world.frame % 600 === 0) driftPops();
	// CPUがやられたら、少ししてから新しいCPUが入ってくる
	const alive = world.tanks.filter((t) => t.bot && !t.dead).length;
	if (!duel && alive > botCount() && world.frame % 120 === 0) leaveBot();
	// アリーナが閉じたらだれも入れない。全員倒されたら新しいアリーナにする
	if (world.closed && state !== "play") {
		closedT++;
		if (closedT > 180 && !building) {
			closedT = 0;
			newWorld(true, () => hud.notice("A new arena has opened", "lv"));
		}
	} else closedT = 0;
	if (!duel) refill(alive);

	// カメラ。原作の FOV（原作の1単位を画面の何倍で映すか）：
	// 生きているあいだ 0.55 × fieldFactor ÷ 1.01^((レベル-1)/2)、やられたら 0.4、タイトル 0.35
	let fx = cam.x;
	let fy = cam.y;
	let fov = 0.35;
	if (me && state !== "title") {
		fx = me.x;
		fy = me.y;
		// やられたら、倒した相手を映す（原作wiki）
		if (me.dead && killer && !killer.dead) {
			fx = killer.x;
			fy = killer.y;
		}
		fov = me.dead ? 0.4 : 0.55 / me.fov();
		// Predator 系：右クリック・Shift の間、向いている方へ 1500（原作の単位）先を見る
		// 原作wiki：見ている場所は押した時点で決まり、戦車が動いても動かない
		if (me.def.zoom && me.repel && !me.dead) {
			if (zoomAt === null)
				zoomAt = {
					x: me.x + Math.cos(me.angle) * 1500 * UNIT,
					y: me.y + Math.sin(me.angle) * 1500 * UNIT,
				};
			fx = zoomAt.x;
			fy = zoomAt.y;
		} else zoomAt = null;
	} else {
		// タイトルでは1位のCPUを映す
		const top = world.tanks
			.filter((t) => !t.dead)
			.sort((a, b) => b.score - a.score)[0];
		if (top) {
			fx = top.x;
			fy = top.y;
		}
	}
	// 原作のカメラは戦車にぴったりついていく（遅れない・揺れない）。
	// 遠くへ移るとき（ズーム・倒した相手）とタイトルだけゆっくり
	const far = Math.hypot(fx - cam.x, fy - cam.y) > 60;
	const k = state === "title" ? 0.02 : far ? 0.2 : 1;
	cam.x += (fx - cam.x) * k;
	cam.y += (fy - cam.y) * k;
	// 原作の画面の式：FOV × max(幅/1920, 高さ/1080)。この戦場の1ピクセルは原作の 1/UNIT 単位
	const want = (fov * Math.max(cam.w / 1920, cam.h / 1080)) / UNIT;
	cam.zoom += (want - cam.zoom) * 0.08;

	const top = world.tanks.reduce(
		(a, t) => (t.dead ? a : Math.max(a, t.score)),
		1,
	);
	hud.update(world, state === "play" ? me : null, top);
	const modes = $("#modes");
	const txt = duel
		? `vs ${duelOpp} · ${duel.wins}W ${duel.losses}L`
		: me && state === "play"
			? [me.autoFire && "Auto Fire", me.autoSpin && "Auto Spin"]
					.filter(Boolean)
					.join(" · ")
			: "";
	if (modes.textContent !== txt) modes.textContent = txt;
};

const drawSticks = () => {
	if (state !== "play" || !ctl.touch) return;
	ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
	for (const { s, r } of ctl.sticks()) {
		ctx.fillStyle = "#ffffff12";
		ctx.strokeStyle = "#ffffff40";
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.arc(s.ox, s.oy, r, 0, Math.PI * 2);
		ctx.fill();
		ctx.stroke();
		const dx = s.x - s.ox;
		const dy = s.y - s.oy;
		const d = Math.hypot(dx, dy);
		const kk = d > r ? r / d : 1;
		ctx.fillStyle = "#ffffff55";
		ctx.beginPath();
		ctx.arc(s.ox + dx * kk, s.oy + dy * kk, r * 0.42, 0, Math.PI * 2);
		ctx.fill();
	}
};

const draw = () => {
	const now = performance.now();
	if (lastDraw) fps += (1000 / Math.max(1, now - lastDraw) - fps) * 0.05;
	lastDraw = now;
	drawWorld(ctx, world, cam);
	drawSticks();
	drawMinimap(mctx, world, mini.width / cam.dpr, cam.dpr);
};

// ───────── 訓練場 ─────────

/** 1回ぶんを始める。毎回新しい戦場で、両方 Lv45・満タンから */
const duelRound = () => {
	if (!duel || !duelOpp) return;
	world = new World("sandbox");
	world.duel = true;
	world.ev = events;
	world.rules.grow = false;
	world.size = 1400;
	respawnAt = [];
	const name = save.name || "Player";
	me = new Tank(name, ME_COLOR, false);
	me.addScore(scoreFor(45));
	me.setDef(duelMe);
	if (duelBuild)
		for (let i = 0; i < 8; i++)
			for (let k = 0; k < duelBuild[i]; k++) me.addStat(i);
	me.hp = me.maxHp;
	world.player = me;
	world.spawnTank(me);
	const op = new Tank(duelOpp, botColor(), true);
	skills.set(op, 2);
	op.addScore(scoreFor(45));
	op.setDef(duelOpTank ?? masterTank(duelOpp) ?? "overlord");
	op.hp = op.maxHp;
	world.spawnTank(op);
	// 左右に分かれて始める
	const side = Math.random() < 0.5 ? 1 : -1;
	me.x = -600 * side;
	op.x = 600 * side;
	me.y = op.y = 0;
	// 訓練場は最初から無敵なし
	me.shield = op.shield = 0;
	duelOp = op;
	duelEndAt = -1;
	cam.x = me.x;
	cam.y = me.y;
	state = "play";
	ctl.active = true;
	hud.hideDeath();
	$("#title").classList.remove("show");
	setBodyClass();
	// 最初のドローンが出る前に強化を振りきる（出たときの速さのまま飛ぶので）
	spendReserved();
	// 相手も強化を振りきってから出す（振る前に出すと弱いドローンになる）
	botThink(op, world, 2);
	op.hp = op.maxHp;
	// ドローン・子分は出しきった状態から始める
	world.fillDrones(me);
	world.fillDrones(op);
	duel.begin(world, me, op);
};

const duelStep = () => {
	if (!duel || !me || !duelOp) return;
	if (duelEndAt < 0) {
		duel.step(world, me, duelOp);
		if (me.dead || duelOp.dead) {
			const r = duel.end(world, me, duelOp);
			hud.notice(
				`${r.win ? "You win" : r.win === false ? "You lose" : "Draw"} · ${duel.wins}W ${duel.losses}L`,
				r.win ? "kill" : "lv",
			);
			duelEndAt = world.frame + 50;
		}
	} else if (world.frame >= duelEndAt) duelRound();
};

// ───────── 画面の切りかえ ─────────

const start = () => {
	const name = ($<HTMLInputElement>("#name").value.trim() || "Player").slice(
		0,
		12,
	);
	save.name = name === "Player" ? "" : name;
	store();
	closePicks();
	// 戦場を作っているあいだは、できてから入る
	if (building) {
		const t = building.after;
		if (!t.includes(start) && !t.includes(enter)) t.push(start);
		return;
	}
	// 閉じているアリーナには入れないので、新しいアリーナへ
	if (world.closing) {
		me = null;
		newWorld(true, enter);
	} else enter();
};

/** いまの戦場に入る */
const enter = () => {
	const name = save.name || "Player";
	// 同じアリーナでやり直すときは前と同じチームに戻る
	const prevSide = me && world.tanks.includes(me) ? me.side : -1;
	if (me) world.tanks = world.tanks.filter((t) => t !== me);
	me = new Tank(name, ME_COLOR, false);
	if (world.teams && prevSide >= 0 && prevSide < world.teams) {
		me.setSide(prevSide);
		me.color = TEAM_COLORS[prevSide];
	} else joinTeam(me);
	autoStats = [];
	queued = [];
	if (respawnLv > 1) {
		me.addScore(scoreFor(respawnLv));
		me.hp = me.maxHp;
		respawnLv = 1;
	}
	world.player = me;
	world.spawnTank(me);
	cam.x = me.x;
	cam.y = me.y;
	aimDir = { x: 1, y: 0 };
	state = "play";
	ctl.active = true;
	hud.hideDeath();
	$("#title").classList.remove("show");
	$("#b-auto").classList.remove("on");
	setBodyClass();
	if (me.side >= 0) hud.notice(`You're on ${TEAM_NAMES[me.side]}`, "lv");
};

const toTitle = () => {
	if (me) world.tanks = world.tanks.filter((t) => t !== me);
	me = null;
	world.player = null;
	state = "title";
	ctl.active = false;
	hud.hideDeath();
	showTitle();
	setBodyClass();
};

// ───────── タイトル：モードと、サーバー・CPUの強さ（目立たない選択欄） ─────────

const closePicks = () => {
	for (const p of document.querySelectorAll(".pick.open"))
		p.classList.remove("open");
};

/** 地域を選ぶ欄のような、小さな選択欄 */
const picker = (
	root: HTMLElement,
	label: () => string,
	rows: () => [string, Node | string][],
	cur: () => number,
	choose: (i: number) => void,
): (() => void) => {
	const btn = root.querySelector("button") as HTMLButtonElement;
	const ul = root.querySelector("ul") as HTMLUListElement;
	const render = () => {
		btn.textContent = label();
		ul.innerHTML = "";
		rows().forEach(([a, b], i) => {
			const li = document.createElement("li");
			if (i === cur()) li.className = "on";
			const n = document.createElement("span");
			n.className = "n";
			n.append(b);
			li.append(a, n);
			li.addEventListener("click", (e) => {
				e.stopPropagation();
				closePicks();
				if (i !== cur()) choose(i);
				render();
			});
			ul.appendChild(li);
		});
	};
	btn.addEventListener("click", (e) => {
		e.stopPropagation();
		const open = !root.classList.contains("open");
		closePicks();
		root.classList.toggle("open", open);
	});
	render();
	return render;
};

renderServers = picker(
	$("#pick-server"),
	() => `Server: ${serverOf().name}`,
	() =>
		SERVERS.map((v) => [v.name, `${(pops.get(v.name) ?? v.bots) + 1} players`]),
	() => SERVERS.indexOf(serverOf()),
	(i) => {
		save.server = SERVERS[i].name;
		store();
		newWorld();
	},
);
addEventListener("click", closePicks);

/** 実績の一覧（取ったものは色つき） */
const renderAch = () => {
	$("#ach-btn").textContent = `Achievements ${ach.done.size}/${ACHS.length}`;
	const ul = $("#ach ul");
	ul.innerHTML = "";
	for (const a of ACHS) {
		const li = document.createElement("li");
		if (ach.done.has(a.id)) li.className = "on";
		const b = document.createElement("b");
		b.textContent = a.name;
		const p = document.createElement("span");
		p.textContent = a.desc;
		li.append(b, p);
		ul.appendChild(li);
	}
};
renderAch();
$("#ach-btn").addEventListener("click", (e) => {
	e.stopPropagation();
	$("#ach").classList.add("show");
});
$("#ach-close").addEventListener("click", () =>
	$("#ach").classList.remove("show"),
);

const showTitle = () => {
	$("#title").classList.add("show");
	$<HTMLInputElement>("#name").value = save.name;
	for (const b of document.querySelectorAll<HTMLButtonElement>(
		".mode-tabs button",
	))
		b.classList.toggle("on", b.dataset.m === save.mode);
	$(".best").textContent =
		save.best > 0
			? `Best: ${fmt(save.best)} (${TANK[save.bestTank]?.name ?? ""})`
			: "";
};

$(".logo canvas").replaceWith(tankIcon(TANK.twin, 64, ME_COLOR));
for (const b of document.querySelectorAll<HTMLButtonElement>(
	".mode-tabs button",
))
	b.addEventListener("click", () => {
		if (b.dataset.m === save.mode) return;
		save.mode = b.dataset.m as Mode;
		store();
		newWorld();
		showTitle();
	});
$("#start").addEventListener("click", start);
$<HTMLInputElement>("#name").addEventListener("keydown", (e) => {
	if (e.key === "Enter") start();
});
$("#again").addEventListener("click", start);
$("#to-title").addEventListener("click", toTitle);
// エンター：タイトルなら始める、リザルトならタイトルへ戻る
addEventListener("keydown", (e) => {
	if (e.key !== "Enter" || e.repeat || e.target instanceof HTMLInputElement)
		return;
	if ($("#ach").classList.contains("show")) return;
	if (state === "title" && $("#title").classList.contains("show")) {
		e.preventDefault();
		start();
	} else if (state === "dead" && $("#dead").classList.contains("show")) {
		e.preventDefault();
		toTitle();
	}
});
$("#b-auto").addEventListener("pointerdown", (e) => {
	e.stopPropagation();
	toggleAuto("fire");
});
const repelBtn = $("#b-repel");
repelBtn.addEventListener("pointerdown", (e) => {
	e.stopPropagation();
	ctl.repelButton = true;
	repelBtn.classList.add("on");
});
for (const ev of ["pointerup", "pointercancel", "pointerleave"] as const)
	repelBtn.addEventListener(ev, () => {
		ctl.repelButton = false;
		repelBtn.classList.remove("on");
	});
addEventListener("pointerdown", (e) => {
	const t = e.pointerType === "touch";
	if (t !== document.body.classList.contains("touch")) {
		ctl.touch = t;
		setBodyClass();
	}
});

if (duel) {
	// ふだん M で振る順。ドローン：体力回復・弾の速さ・貫通・威力・移動。
	// 弾を撃つ戦車：弾の速さ・貫通・威力・装填・移動
	autoStats = duelBuild
		? []
		: TANK[duelMe].drones
			? [0, 3, 4, 5, 7]
			: [3, 4, 5, 6, 7];
	duelRound();
} else showTitle();
setBodyClass();
startLoop(step, draw);
// 訓練場の記録（読むとき・消すとき）
if (duel) Object.assign(window, { duel });

// 開発中の確かめ用
if (import.meta.env.DEV)
	Object.assign(window, {
		tank: {
			get world() {
				return world;
			},
			me: () => me,
			cam,
			save,
			newWorld,
			inputOff: () => {
				inputOn = false;
			},
			/** CPUを1台入れる（style でタックラーや突進者にもできる） */
			addBot: (name?: string, lv?: number, style?: Style) => {
				const t = addBot(false, name, lv);
				if (style) presetStyle.set(t, style);
				return t;
			},
			addFake,
			fakes,
			styleOf,
			quirkOf,
			brainOf,
			/** n フレームまとめて進める */
			run: (n: number) => {
				for (let i = 0; i < n; i++) step();
			},
		},
	});
