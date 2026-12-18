// いざないの闘技場（ライバルズのドラフト。MTG のリミテッドのように、その場でえらんだカードで戦う）
//
// - 参加費 300G。3つの職業から1つえらぶ。
// - 扉を6つ通り、1つの扉で5回、3枚から1枚をえらぶ（30枚のデッキになる）。
//   最初の「旅立ちの扉」と最後の「決意の扉」はえらべない。あいだの4つは3つの扉から1つえらぶ。
// - 持っていないカードも使える。同じカードを何枚入れてもいい。
// - 10勝か3敗でおわり。とちゅうでやめても、おわる（リタイア）まで記録はのこる。
// - 勝った数で、パックの無料チケットとゴールドがもらえる（ライバルズのメダルは星札にないので、1枚6Gとしてゴールドに足した）。
// - ライバルズでは相手もほかの闘技場の人だった。星札はCPUが同じやり方でデッキを作る。
// - 1回に出る3枚はいつも同じレアリティ（録画の95回がすべてそうだった。勇気の扉は1枚ずつ）。
// - 選ぶときと3枚が出るときの演出は、ライバルズの闘技場の録画をコマごとに見て、順番と長さを写した（RESEARCH.md）。

import { artImg, leaderUrl } from "./art";
import { CARDS, KIN, LEADERS, leaderOf } from "./cards";
import { type CardDef, type Cls, card, type Rarity } from "./engine";
import * as fx from "./fx";
import { gi } from "./icons";
import {
	alchemyOk,
	collectible,
	type Profile,
	rewardGifts,
	sendGifts,
} from "./save";
import { se } from "./sound";
import { bigCardHtml, esc } from "./view";
import { openCardInfo } from "./wiki";

export const ARENA_PRICE = 300;
export const ARENA_WINS = 10;
export const ARENA_LOSSES = 3;
const DOORS = 6;
const PER_DOOR = 5;
export const ARENA_SIZE = DOORS * PER_DOOR;

/** 勝った数ごとの報酬（パックの無料チケット・ゴールド）。ライバルズの表から作った */
export const ARENA_REWARD: { packs: number; gold: number }[] = [
	{ packs: 1, gold: 10 },
	{ packs: 1, gold: 20 },
	{ packs: 1, gold: 40 },
	{ packs: 1, gold: 80 },
	{ packs: 1, gold: 130 },
	{ packs: 1, gold: 170 },
	{ packs: 1, gold: 260 },
	{ packs: 1, gold: 300 },
	{ packs: 1, gold: 370 },
	{ packs: 1, gold: 660 },
	{ packs: 2, gold: 890 },
];

export type DoorKind =
	| "start"
	| "travel"
	| "small"
	| "big"
	| "mp1"
	| "mp2"
	| "mp3"
	| "cls"
	| "weapon"
	| "kin"
	| "joy"
	| "happy"
	| "brave"
	| "moshas"
	| "end";

export interface Door {
	kind: DoorKind;
	/** 系統の扉の系統 */
	kin?: string;
}

export interface ArenaRun {
	clsOpts: Cls[];
	cls: Cls | null;
	picks: string[];
	/** いまの扉（null なら扉をえらぶところ） */
	door: Door | null;
	doorOpts: Door[] | null;
	/** いま出ている3枚 */
	offer: string[] | null;
	wins: number;
	losses: number;
	/** 対戦のとちゅう（ページを閉じたら負けにする） */
	playing?: boolean;
}

export const DOOR_INFO: Record<DoorKind, { name: string; desc: string }> = {
	start: { name: "旅立ちの扉", desc: "なんでも出る" },
	travel: { name: "旅の扉", desc: "なんでも出る" },
	small: { name: "小さな扉", desc: "コスト4以下のカード" },
	big: { name: "大きな扉", desc: "コスト5以上のカード" },
	mp1: { name: "MP1の扉", desc: "コスト1のカード" },
	mp2: { name: "MP2の扉", desc: "コスト2のカード" },
	mp3: { name: "MP3の扉", desc: "コスト3のカード" },
	cls: { name: "職業の扉", desc: "自分の職業のカード" },
	weapon: { name: "武器と特技の扉", desc: "武器と特技" },
	kin: { name: "系統の扉", desc: "1つの系統のユニット" },
	joy: { name: "よろこびの扉", desc: "5回目はスーパーレア" },
	happy: { name: "しあわせの扉", desc: "5回目はレジェンドレア" },
	brave: { name: "勇気の扉", desc: "カードは伏せてある。スーパーレア以上" },
	moshas: { name: "モシャスの扉", desc: "もうえらんだカードのコピー" },
	end: { name: "決意の扉", desc: "なんでも出る" },
};

const doorName = (d: Door): string =>
	d.kind === "kin" && d.kin
		? `${KIN[d.kin]?.name ?? ""}の扉`
		: DOOR_INFO[d.kind].name;

/** 1枚ごとのレアリティ（闘技場はパックより少し高い） */
const RARITY_W: [NonNullable<CardDef["rarity"]>, number][] = [
	["N", 0.55],
	["R", 0.3],
	["SR", 0.11],
	["LR", 0.04],
];

const pickOne = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

/** 職業 cls で使えるカード */
const poolOf = (cls: Cls): CardDef[] =>
	collectible().filter(
		(d) => alchemyOk(d) && (d.cls === cls || d.cls === "neutral"),
	);

const fits = (d: CardDef, door: Door, cls: Cls): boolean => {
	switch (door.kind) {
		case "small":
			return d.cost <= 4;
		case "big":
			return d.cost >= 5;
		case "mp1":
			return d.cost === 1;
		case "mp2":
			return d.cost === 2;
		case "mp3":
			return d.cost === 3;
		case "cls":
			return d.cls === cls;
		case "weapon":
			return d.type === "weapon" || d.type === "spell";
		case "kin":
			return d.type === "unit" && d.kin === door.kin;
		default:
			return true;
	}
};

const rollRarity = (door: Door, n: number) => {
	if (door.kind === "joy" && n === PER_DOOR - 1) return "SR";
	if (door.kind === "happy" && n === PER_DOOR - 1) return "LR";
	if (door.kind === "brave") return Math.random() < 0.25 ? "LR" : "SR";
	let r = Math.random();
	for (const [k, w] of RARITY_W) {
		r -= w;
		if (r < 0) return k;
	}
	return "N";
};

/** 扉 door の n 回目（0〜4）に出る3枚 */
const makeOffer = (
	cls: Cls,
	door: Door,
	n: number,
	picks: string[],
): string[] => {
	if (door.kind === "moshas" && picks.length) {
		const have = [...new Set(picks)];
		const out: string[] = [];
		while (out.length < 3)
			out.push(
				have.length >= 3
					? pickOne(have.filter((id) => !out.includes(id)))
					: pickOne(have),
			);
		return out;
	}
	const pool = poolOf(cls);
	const out: string[] = [];
	const same = rollRarity(door, n);
	for (let k = 0; k < 3; k++) {
		const r = door.kind === "brave" ? rollRarity(door, n) : same;
		const ok = (d: CardDef) => !out.includes(d.id) && fits(d, door, cls);
		const cands =
			[
				pool.filter((d) => ok(d) && d.rarity === r),
				pool.filter(ok),
				pool.filter((d) => !out.includes(d.id) && d.rarity === r),
				pool,
			].find((a) => a.length) ?? pool;
		out.push(pickOne(cands).id);
	}
	return out;
};

/** 系統の扉に出せる系統（その職業で6枚以上あるもの） */
const kinsOf = (cls: Cls): string[] => {
	const n = new Map<string, number>();
	for (const d of poolOf(cls))
		if (d.type === "unit" && d.kin && d.kin !== "none")
			n.set(d.kin, (n.get(d.kin) ?? 0) + 1);
	return [...n].filter(([, c]) => c >= 6).map(([k]) => k);
};

/** あいだの扉のえらびかた（3つ） */
const doorChoices = (cls: Cls, picks: string[]): Door[] => {
	const common: DoorKind[] = [
		"travel",
		"small",
		"big",
		"mp1",
		"mp2",
		"mp3",
		"cls",
		"weapon",
	];
	const rare: DoorKind[] = ["joy", "happy", "brave"];
	if (picks.length >= PER_DOOR) rare.push("moshas");
	const kins = kinsOf(cls);
	if (kins.length) common.push("kin");
	const out: Door[] = [];
	while (out.length < 3) {
		const kind = Math.random() < 0.22 ? pickOne(rare) : pickOne(common);
		if (out.some((d) => d.kind === kind)) continue;
		out.push(kind === "kin" ? { kind, kin: pickOne(kins) } : { kind });
	}
	return out;
};

/** 扉を決めて最初の3枚を出す */
const enterDoor = (run: ArenaRun, door: Door) => {
	run.door = door;
	run.doorOpts = null;
	run.offer = makeOffer(run.cls as Cls, door, 0, run.picks);
};

/** つぎの扉の間へ（最初と最後は扉が1つだけ） */
const nextDoor = (run: ArenaRun) => {
	const k = run.picks.length / PER_DOOR;
	run.door = null;
	run.offer = null;
	if (run.picks.length >= ARENA_SIZE) return;
	if (k === 0) run.doorOpts = [{ kind: "start" }];
	else if (k === DOORS - 1) run.doorOpts = [{ kind: "end" }];
	else run.doorOpts = doorChoices(run.cls as Cls, run.picks);
};

export const newRun = (): ArenaRun => {
	const all = LEADERS.map((l) => l.cls).sort(() => Math.random() - 0.5);
	return {
		clsOpts: all.slice(0, 3),
		cls: null,
		picks: [],
		door: null,
		doorOpts: null,
		offer: null,
		wins: 0,
		losses: 0,
	};
};

/**
 * 消えたカードが闘技場の記録に残っていたら直す（カードを消したあとの古いセーブ）。
 * 選んだカードは、同じ職業で出るカードにとりかえる。出ている3枚に消えたカードがあれば出しなおす
 */
const repairRun = (run: ArenaRun): boolean => {
	if (!run.cls) return false;
	const cls = run.cls;
	const ok = (id: string) => !!CARDS[id];
	let fixed = false;
	run.picks = run.picks.map((id) => {
		if (ok(id)) return id;
		fixed = true;
		return makeOffer(cls, { kind: "start" }, 0, run.picks)[0];
	});
	if (run.offer?.some((id) => !ok(id)) && run.door) {
		run.offer = makeOffer(
			cls,
			run.door,
			run.picks.length % PER_DOOR,
			run.picks,
		);
		fixed = true;
	}
	return fixed;
};

const chooseCls = (run: ArenaRun, cls: Cls) => {
	run.cls = cls;
	nextDoor(run);
};

const choosePick = (run: ArenaRun, id: string) => {
	if (!run.door) return;
	run.picks.push(id);
	const n = run.picks.length % PER_DOOR;
	if (n === 0) nextDoor(run);
	else run.offer = makeOffer(run.cls as Cls, run.door, n, run.picks);
};

/** CPU のデッキ：同じ扉をくぐって、コストのつりあいとレアリティで3枚から1枚をえらぶ */
export const arenaCpu = (
	run: ArenaRun,
): { cls: Cls; deck: string[]; level: 1 | 2 } => {
	const cls = pickOne(LEADERS.map((l) => l.cls));
	const r: ArenaRun = { ...newRun(), cls, clsOpts: [cls] };
	nextDoor(r);
	const W = { N: 1, R: 1.5, SR: 2.2, LR: 3 };
	const want = (c: number) => (c <= 1 ? 4 : c <= 3 ? 7 : c <= 5 ? 5 : 3);
	while (r.picks.length < ARENA_SIZE) {
		if (r.doorOpts) enterDoor(r, pickOne(r.doorOpts));
		const offer = r.offer as string[];
		let best = offer[0];
		let bv = -Infinity;
		for (const id of offer) {
			const d = card(id);
			const c = Math.min(d.cost, 7);
			const have = r.picks.filter(
				(x) => Math.min(card(x).cost, 7) === c,
			).length;
			const v =
				W[d.rarity ?? "N"] +
				(d.type === "unit" ? 0.3 : 0) -
				Math.max(0, have - want(c)) * 0.6 +
				Math.random() * 0.3;
			if (v > bv) [best, bv] = [id, v];
		}
		choosePick(r, best);
	}
	return { cls, deck: r.picks, level: run.wins >= 3 ? 2 : 1 };
};

/** 対戦の結果を記録する。おわったら報酬をわたして run を消し、報酬を返す */
export const recordArena = (
	p: Profile,
	win: boolean,
): { packs: number; gold: number; wins: number; losses: number } | null => {
	const run = p.arena;
	if (!run) return null;
	if (win) run.wins++;
	else run.losses++;
	if (run.wins < ARENA_WINS && run.losses < ARENA_LOSSES) return null;
	return finishArena(p);
};

/** 対戦のとちゅうでページを閉じていたら負けにする */
export const staleArena = (
	p: Profile,
): ReturnType<typeof finishArena> | undefined => {
	if (!p.arena?.playing) return undefined;
	p.arena.playing = false;
	return recordArena(p, false) ?? undefined;
};

/** 闘技場をおえて報酬をわたす */
export const finishArena = (
	p: Profile,
): { packs: number; gold: number; wins: number; losses: number } | null => {
	const run = p.arena;
	if (!run) return null;
	const rw = ARENA_REWARD[Math.min(run.wins, ARENA_WINS)];
	sendGifts(
		p,
		`闘技場 ${run.wins}勝${run.losses}敗`,
		rewardGifts(rw.gold, { base: rw.packs }),
	);
	p.arena = null;
	p.arenaBest = Math.max(p.arenaBest ?? 0, run.wins);
	return { ...rw, wins: run.wins, losses: run.losses };
};

const COST_MAX = 7;
const curveHtml = (ids: string[]): string => {
	const n = Array.from({ length: COST_MAX + 1 }, () => 0);
	for (const id of ids) n[Math.min(card(id).cost, COST_MAX)]++;
	const top = Math.max(1, ...n);
	return `<div class="ar-curve">${n
		.map(
			(c, i) =>
				`<span><i style="height:${(c / top) * 100}%"></i><b>${c || ""}</b><small>${i === COST_MAX ? `${i}+` : i}</small></span>`,
		)
		.join("")}</div>`;
};

// ───── 演出 ─────
// ライバルズの録画（30コマ/秒）で見た流れ：
// 選ぶ：押した札が白く光る（〜0.25秒）→ほかの2枚が消える（0.13秒）→押した札が黄色くなって黄緑の光の粒にくずれる
//   →背景だけ（〜0.6秒）→つぎの3枚。押してから1.2秒ほどで出る。
// 3枚が出る：ノーマルは0.1秒でうすく出るだけ。レアより上は、光の粒が札の形に集まってから札が光って出る。
//   レアは黄色い光（〜0.4秒）、スーパーレアは白い強い光（〜0.47秒）、
//   レジェンドレアは虹色の粒のあと、札の中から光の筋が画面いっぱいにのび（0.1秒で最大・0.3秒まで）、
//   札が白く光ったり消えたりして1秒ほどで落ち着く。札が読めるのは光の筋がひいてから。
// 扉の切りかわり：背景だけのあと白くなって扉の間へ。扉を選ぶと白いまま少し待って、白がひいて3枚が出る。

const sleep = (t: number) => new Promise<void>((ok) => setTimeout(ok, t));
/** いちばん新しい闘技場の画面の番号（ホームへもどったら古い画面の演出を止める） */
let screen = 0;
/** 出る演出をすませた3枚（同じ3枚を描きなおしたときはくりかえさない） */
let dealt = "";
const offerKey = (run: ArenaRun) =>
	`${run.picks.length}:${run.offer?.join(",") ?? ""}`;
const RARITY_RANK: Record<Rarity, number> = { N: 0, R: 1, SR: 2, LR: 3 };
const gone = (a: Animation, el: Element) =>
	a.finished.then(
		() => el.remove(),
		() => el.remove(),
	);
const fxDiv = (cls: string, css: string): HTMLElement => {
	const d = document.createElement("div");
	d.className = cls;
	d.style.cssText = css;
	fx.fxLayer().appendChild(d);
	return d;
};

/** 札の形（縁と中）に光の粒が集まってまたたく */
const sparkleIn = (
	r: DOMRect,
	colors: string[],
	n: number,
	dur: number,
	size: [number, number] = [6, 14],
) => {
	for (let i = 0; i < n; i++) {
		let x = Math.random();
		let y = Math.random();
		if (i % 2 === 0) {
			if (Math.random() < 0.5) x = Math.round(x);
			else y = Math.round(y);
		}
		const s = size[0] + Math.random() * (size[1] - size[0]);
		const d = fxDiv(
			"ar-spark",
			`left:${r.left + x * r.width}px;top:${r.top + y * r.height}px;width:${s}px;height:${s}px;--sc:${colors[i % colors.length]}`,
		);
		gone(
			d.animate(
				[
					{ opacity: 0, transform: "translate(-50%,-50%) scale(.2)" },
					{
						opacity: 1,
						transform: "translate(-50%,-50%) scale(1.4)",
						offset: 0.3,
					},
					{
						opacity: 0,
						transform: `translate(-50%,-50%) translateY(${-6 - Math.random() * 16}px) scale(.5)`,
					},
				],
				{
					duration: dur * (0.6 + Math.random() * 0.6),
					delay: Math.random() * dur * 0.35,
					easing: "ease-out",
					fill: "backwards",
				},
			),
			d,
		);
	}
};

/** レジェンドレア：札の中から画面いっぱいにのびる光の筋（筋の向き・太さ・色は毎回ちがう） */
const RAY_COLORS = ["#ffffff", "#fff6c0", "#d8ffe4", "#d0f2ff", "#ffe0f4"];
const rays = (c: fx.Pt, delay: number) => {
	const stops: string[] = [];
	let a = Math.random() * 10;
	while (a < 360) {
		const w = 1.5 + Math.random() * 5;
		const col = RAY_COLORS[Math.floor(Math.random() * RAY_COLORS.length)];
		stops.push(
			`transparent ${a}deg`,
			`${col} ${a + w * 0.4}deg`,
			`${col} ${a + w * 0.6}deg`,
			`transparent ${a + w}deg`,
		);
		a += w + 6 + Math.random() * 16;
	}
	const size = Math.max(innerWidth, innerHeight) * 1.5;
	const d = fxDiv(
		"ar-rays",
		`left:${c.x}px;top:${c.y}px;width:${size}px;height:${size}px;background:radial-gradient(circle,#fff 0 4%,#fffbe0aa 9%,transparent 24%),conic-gradient(${stops.join(",")})`,
	);
	gone(
		d.animate(
			[
				{ opacity: 0, transform: "translate(-50%,-50%) scale(.15) rotate(0)" },
				{
					opacity: 1,
					transform: "translate(-50%,-50%) scale(.85) rotate(4deg)",
					offset: 0.18,
				},
				{
					opacity: 0.9,
					transform: "translate(-50%,-50%) scale(1) rotate(9deg)",
					offset: 0.5,
				},
				{
					opacity: 0,
					transform: "translate(-50%,-50%) scale(1.1) rotate(14deg)",
				},
			],
			{ duration: 560, delay, easing: "ease-out", fill: "backwards" },
		),
		d,
	);
};

/** 押した札がくずれた黄緑の光の粒（ふわっと上へ散って消える） */
const motes = (r: DOMRect) => {
	for (let i = 0; i < 26; i++) {
		const s = 6 + Math.random() * 12;
		const d = fxDiv(
			"ar-mote",
			`left:${r.left + Math.random() * r.width}px;top:${r.top + (0.15 + Math.random() * 0.8) * r.height}px;width:${s}px;height:${s}px`,
		);
		const dx = (Math.random() - 0.5) * 70;
		const dy = -30 - Math.random() * 90;
		gone(
			d.animate(
				[
					{ opacity: 0.95, transform: "translate(-50%,-50%) scale(1)" },
					{
						opacity: 0,
						transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.4)`,
					},
				],
				{
					duration: 450 + Math.random() * 400,
					delay: Math.random() * 120,
					easing: "ease-out",
					fill: "backwards",
				},
			),
			d,
		);
	}
};

/** レアリティごとの出かた（長さはミリ秒。録画のコマ数×33） */
const APPEAR: Record<
	Exclude<Rarity, "N">,
	{
		sparks: string[];
		n: number;
		spark: number;
		glow: string[];
		shine: Keyframe[];
		bright: Keyframe[];
		dur: number;
		se: () => void;
	}
> = {
	R: {
		sparks: ["#fff7a0", "#ffe14c", "#ffffff"],
		n: 12,
		spark: 300,
		glow: ["#ffe95c"],
		shine: [
			{ opacity: 0 },
			{ opacity: 0.9, offset: 0.15 },
			{ opacity: 0.8, offset: 0.4 },
			{ opacity: 0 },
		],
		bright: [
			{ filter: "brightness(1.6)" },
			{ filter: "brightness(1.5)", offset: 0.4 },
			{ filter: "brightness(1)" },
		],
		dur: 420,
		se: () => se.reveal(),
	},
	SR: {
		sparks: ["#ffffff", "#ffd0f4", "#c8ffe0", "#fff4a0", "#c0e8ff"],
		n: 18,
		spark: 380,
		// 録画では左が青みどり・まんなかが黄・右が桃色がかった白だった
		glow: ["#e6fff4", "#fff8c0", "#ffe6f6"],
		shine: [
			{ opacity: 0 },
			{ opacity: 1, offset: 0.2 },
			{ opacity: 1, offset: 0.62 },
			{ opacity: 0 },
		],
		bright: [
			{ filter: "brightness(2.2)" },
			{ filter: "brightness(2)", offset: 0.62 },
			{ filter: "brightness(1)" },
		],
		dur: 470,
		se: () => se.buff(),
	},
	LR: {
		sparks: ["#ffffff", "#ff9ad9", "#9fe8ff", "#ffe14c", "#b0ff9a", "#d0a0ff"],
		n: 22,
		spark: 420,
		glow: ["#ffffff"],
		// 光の筋がひいたあと、札ごとに白い光がついたり消えたりする
		shine: [
			{ opacity: 0 },
			{ opacity: 1, offset: 0.05 },
			{ opacity: 1, offset: 0.33 },
			{ opacity: 0.35, offset: 0.45 },
			{ opacity: 0.6, offset: 0.55 },
			{ opacity: 0.2, offset: 0.66 },
			{ opacity: 0.45, offset: 0.77 },
			{ opacity: 0.1, offset: 0.88 },
			{ opacity: 0 },
		],
		bright: [
			{ filter: "brightness(2.4)" },
			{ filter: "brightness(2.2)", offset: 0.33 },
			{ filter: "brightness(1.3)", offset: 0.5 },
			{ filter: "brightness(1)" },
		],
		dur: 1000,
		se: () => se.legend(),
	},
};

/** 1枚が出る（r：その札のレアリティ。i：左から何枚目） */
const cardIn = (el: HTMLElement, r: Rarity, i: number) => {
	el.classList.remove("ar-hide");
	if (r === "N") {
		el.animate([{ opacity: 0 }, { opacity: 1 }], {
			duration: 100,
			fill: "backwards",
		});
		return;
	}
	const a = APPEAR[r];
	const box = el.getBoundingClientRect();
	sparkleIn(box, a.sparks, a.n, a.spark);
	if (r === "LR") {
		rays({ x: box.left + box.width / 2, y: box.top + box.height * 0.42 }, 20);
		// 光の筋がひいたあとも細かい光がのこる
		setTimeout(
			() => sparkleIn(box, ["#ffffff", "#fff6c0"], 10, 600, [2, 5]),
			330,
		);
	}
	el.animate([{ opacity: 0 }, { opacity: 1 }], {
		duration: r === "LR" ? 120 : 70,
		delay: 33,
		fill: "backwards",
		easing: "ease-out",
	});
	const delay = 33 + (r === "LR" ? i * 90 : 0);
	el.animate(a.bright, { duration: a.dur, delay, fill: "backwards" });
	const sh = el.querySelector<HTMLElement>(".ar-shine");
	if (sh) {
		sh.style.setProperty("--gc", a.glow[i % a.glow.length]);
		sh.animate(a.shine, { duration: a.dur, delay, fill: "backwards" });
	}
};

/**
 * 進みぐあい（録画とおなじ：扉の切れめに渦、1枚ごとにます。えらび終わったますは灰色、のこりは水色、いまのところにしるし）
 */
const progressHtml = (run: ArenaRun): string => {
	const n = run.picks.length;
	const room = !!run.doorOpts;
	let h = "";
	for (let d = 0; d <= DOORS; d++) {
		const at = d * PER_DOOR;
		h += `<i class="pg-node${at < n ? " done" : ""}${room && at === n ? " now" : ""}"></i>`;
		if (d === DOORS) break;
		for (let k = 0; k < PER_DOOR; k++) {
			const i = at + k;
			h += `<i class="pg-cell${i < n ? " done" : ""}${!room && i === n ? " now" : ""}"></i>`;
		}
	}
	return `<div class="ar-prog">${h}</div>`;
};

/**
 * 扉ごとの見た目（録画の扉の間を見て写した）
 * - 枠：ふつうは銅。武器と特技・職業は銀。勇気・モシャス・よろこびは金。5回目に冒険者のカードが出る扉は虹色。
 * - 台座：ふつうは灰色の石。職業と決意は赤いれんが、よろこびは青、冒険者の扉は緑の草。大きな扉は台座も大きい。
 * - 渦：ふつうは水色。旅は緑、勇気とモシャスは黄、職業はだいだい、決意は赤。
 * 録画にない扉は近い扉にあわせた（小さな扉は大きな扉の小さい版、しあわせの扉は冒険者の扉）。
 */
const DOOR_LOOK: Partial<
	Record<DoorKind, { frame?: "ag" | "au" | "rb"; portal?: string }>
> = {
	travel: { portal: "#33f07a" },
	cls: { frame: "ag", portal: "#ff8a10" },
	weapon: { frame: "ag" },
	end: { portal: "#ff4a1a" },
	brave: { frame: "au", portal: "#fff020" },
	moshas: { frame: "au", portal: "#fff020" },
	joy: { frame: "au" },
	happy: { frame: "rb" },
};

/** 両わきの小さな台にのせる札の絵（強いものから2枚） */
const figs = (ids: string[], cls = ""): string =>
	ids
		.slice(0, 2)
		.map(
			(id, k) =>
				`<span class="dz-fig ${k ? "r" : "l"}${cls}"><i class="dz-pillar"></i>${artImg(id, "")}</span>`,
		)
		.join("");
const unitsOf = (cls: Cls, ok: (c: CardDef) => boolean): string[] =>
	poolOf(cls)
		.filter((c) => c.type === "unit" && ok(c))
		.sort((a, b) => b.cost - a.cost)
		.map((c) => c.id);

/**
 * 台座のかざり（録画：系統の扉は両わきの台にその系統のモンスター、武器と特技の扉は棍棒と剣、職業の扉は前に斧と槌、
 * よろこびの扉は両わきにモンスター、冒険者の扉は両わきに石像、MPの扉は渦の上にMPの数）
 */
const doorDeco = (d: Door, cls: Cls): string => {
	const ic = (side: string, name: Parameters<typeof gi>[0]) =>
		`<span class="dz-fig ${side} ic"><i class="dz-pillar"></i>${gi(name)}</span>`;
	switch (d.kind) {
		case "kin":
			return d.kin ? figs(unitsOf(cls, (c) => c.kin === d.kin)) : "";
		case "weapon":
			return ic("l", "wood-club") + ic("r", "broadsword");
		case "cls":
			return `<span class="dz-tool l">${gi("battle-axe")}</span><span class="dz-tool r">${gi("flat-hammer")}</span>`;
		case "joy":
			return figs(unitsOf(cls, (c) => c.rarity === "SR"));
		case "happy":
			return figs(
				unitsOf(cls, (c) => c.rarity === "LR"),
				" statue",
			);
		case "mp1":
		case "mp2":
		case "mp3":
			return `<span class="dz-mp">${d.kind.slice(2)}</span>`;
		default:
			return "";
	}
};

/** 扉の間の扉1つ（名前の札・石の台座と渦・説明・選択ボタン） */
const doorHtml = (d: Door, i: number, cls: Cls): string =>
	`<div class="ar-door d-${d.kind} f-${DOOR_LOOK[d.kind]?.frame ?? "cu"}" style="--pc:${DOOR_LOOK[d.kind]?.portal ?? "#2ad6f5"}">
		<b class="ar-dname">${esc(doorName(d))}</b>
		<div class="ar-dais"><i class="dz-base"></i><i class="dz-top"></i><i class="dz-stairs"></i><i class="dz-portal"><i class="dz-swirl">${gi("vortex")}</i></i>${doorDeco(d, cls)}</div>
		<p>${esc(DOOR_INFO[d.kind].desc)}</p>
		<button class="ar-sel" data-door="${i}">選択</button>
	</div>`;

/** さいごに見せた勝ち負け（そこからふえていたら、スタンプを押す） */
let stampSeen: { wins: number; losses: number } | null = null;

/** 勝ち負けのます（録画とおなじ：勝ちは10ます、負けは3ます。押したますにスタンプ） */
const recordHtml = (wins: number, losses: number): string => {
	const row = (n: number, on: number, mark: string) =>
		Array.from(
			{ length: n },
			(_, k) => `<i class="${k < on ? "on" : ""}"><b>${mark}</b></i>`,
		).join("");
	return `<div class="ar-record"><span class="ar-wins"><small>勝ち</small>${row(ARENA_WINS, wins, "★")}</span><span class="ar-loss"><small>負け</small>${row(ARENA_LOSSES, losses, "✕")}</span></div>`;
};

/** スタンプを押す（録画とおなじ：大きくうすく出て、縮みながらますに押される） */
const stamp = (el: HTMLElement | undefined, color: string) => {
	const b = el?.querySelector<HTMLElement>("b");
	if (!el || !b) return;
	el.classList.add("on");
	b.animate(
		[
			{ scale: "3.4", opacity: 0 },
			{ scale: "2.8", opacity: 0.55, offset: 0.35 },
			{ scale: "1", opacity: 1 },
		],
		{ duration: fx.ms(420), easing: "ease-in" },
	);
	setTimeout(() => {
		if (!el.isConnected) return;
		se.land();
		fx.ring(fx.center(el), color, 64, 340);
	}, fx.ms(400));
};

/** いまの職業（扉の間とカードえらびに出す） */
const clsNowHtml = (cls: Cls): string => {
	const l = leaderOf(cls);
	return `<p class="ar-clsnow" style="--lc:${l.color}"><img src="${leaderUrl(cls)}" alt=""><small>職業</small><b>${l.job}</b>${esc(l.name)}</p>`;
};

/** 闘技場の画面 */
export const renderArena = (
	app: HTMLElement,
	prof: Profile,
	save: () => void,
	back: () => void,
	fight: () => void,
	result?: { packs: number; gold: number; wins: number; losses: number },
) => {
	let sure = false;
	let reveal: string | null = null;
	if (prof.arena && repairRun(prof.arena)) save();
	const me = ++screen;
	const live = () => me === screen;
	/** 演出のあいだは押せない */
	let busy = false;
	/** つぎに3枚が出るまでの間（ミリ秒） */
	let lead = 250;
	let white: HTMLElement | null = null;
	const whiteIn = async (ms: number) => {
		white?.remove();
		const d = fxDiv("ar-white", "");
		white = d;
		await d.animate([{ opacity: 0 }, { opacity: 1 }], {
			duration: ms,
			fill: "forwards",
		}).finished;
	};
	const whiteOut = async (ms: number) => {
		const d = white;
		white = null;
		if (!d) return;
		await d.animate([{ opacity: 1 }, { opacity: 0 }], {
			duration: ms,
			fill: "forwards",
		}).finished;
		d.remove();
	};
	/** 新しい3枚を出す（札は ar-hide でかくしてある） */
	const appear = async (run: ArenaRun) => {
		const offer = run.offer as string[];
		dealt = offerKey(run);
		busy = true;
		const wait = lead;
		lead = 250;
		await sleep(wait);
		if (!live()) return;
		const els = [...app.querySelectorAll<HTMLElement>(".ar-card")];
		const brave = run.door?.kind === "brave";
		const rs = offer.map(
			(id): Rarity => (brave ? "N" : (card(id).rarity ?? "N")),
		);
		const top = rs.reduce((a, b) => (RARITY_RANK[b] > RARITY_RANK[a] ? b : a));
		if (top === "N") se.draw();
		else APPEAR[top].se();
		for (const [i, el] of els.entries()) cardIn(el, rs[i], i);
		// 札が読めるようになったら押せる
		await sleep({ N: 120, R: 300, SR: 380, LR: 600 }[top]);
		if (live()) busy = false;
	};
	/** 押した札が光ってくずれ、ほかの2枚が消える */
	const pickFx = async (el: HTMLElement) => {
		const others = [...app.querySelectorAll<HTMLElement>(".ar-card")].filter(
			(o) => o !== el,
		);
		const sh = el.querySelector<HTMLElement>(".ar-shine");
		sh?.style.setProperty("--gc", "#fffbe8");
		sh?.animate([{ opacity: 0 }, { opacity: 1 }], {
			duration: 230,
			fill: "forwards",
		});
		await el.animate(
			[
				{ filter: "brightness(1)", transform: "scale(1)" },
				{ filter: "brightness(2.3)", transform: "scale(1.03)", offset: 0.4 },
				{ filter: "brightness(2.3)", transform: "scale(1.03)" },
			],
			{ duration: 260, fill: "forwards" },
		).finished;
		for (const o of others)
			o.animate([{ opacity: 1 }, { opacity: 0 }], {
				duration: 130,
				fill: "forwards",
			});
		sh?.style.setProperty("--gc", "#f4ff5c");
		await sleep(130);
		motes(el.getBoundingClientRect());
		await el.animate(
			[
				{ opacity: 1, filter: "brightness(2.3)" },
				{ opacity: 0, filter: "brightness(2.6)" },
			],
			{ duration: 150, fill: "forwards" },
		).finished;
	};
	/** 選んだあと：同じ扉ならつぎの3枚、扉がおわったら白くなって扉の間（かデッキの完成）へ */
	const afterPick = async (r: ArenaRun, id: string) => {
		choosePick(r, id);
		save();
		if (r.offer) {
			lead = 660;
			draw();
			return;
		}
		await sleep(600);
		if (!live()) return;
		await toRoom();
	};
	/** 白くなって扉の間へ（録画：0.23秒で白くなり、白は2コマ、0.2秒で扉の間が出る） */
	const toRoom = async (go?: () => void) => {
		busy = true;
		await whiteIn(230);
		if (!live()) return;
		go?.();
		save();
		draw();
		await sleep(66);
		await whiteOut(200);
		busy = false;
	};
	/** 扉の「選択」を押す：ボタンが光り、白くなって0.75秒まち、白がひいて3枚が出る */
	const openDoor = async (btn: HTMLElement, r: ArenaRun, door: Door) => {
		busy = true;
		se.pick();
		fx.ring(fx.center(btn), "#8ff6ff", 70, 320);
		btn.classList.add("on");
		await sleep(100);
		await whiteIn(230);
		await sleep(750);
		if (!live()) return;
		enterDoor(r, door);
		save();
		lead = 370;
		draw();
		await whiteOut(200);
	};
	const draw = () => {
		const run = prof.arena;
		const fresh =
			!!run?.offer && !!run.door && !run.doorOpts && offerKey(run) !== dealt;
		let body = "";
		if (result) {
			body = `<div class="ar-done">
				<h2>闘技場おわり</h2>
				<p class="ar-big">${result.wins}勝${result.losses}敗</p>
				${recordHtml(result.wins, result.losses)}
				<p>報酬：パックの無料チケット${result.packs}枚・${result.gold}G<br><small>ホームのプレゼントに届きました</small></p>
				<button class="big-btn" id="ok">OK</button>
			</div>`;
		} else if (!run) {
			body = `<div class="ar-intro">
				<p>3つの職業から1つをえらび、扉をくぐりながら3枚から1枚ずつカードをえらんで、30枚のデッキを作る。持っていないカードも使え、同じカードを何枚入れてもいい。</p>
				<p>${ARENA_WINS}勝するか${ARENA_LOSSES}敗するまで戦える（とちゅうでホームにもどってもつづきから遊べる）。勝った数で報酬がもらえる。</p>
				<table class="ar-table"><tr><th>勝ち</th>${ARENA_REWARD.map((_, i) => `<td>${i}</td>`).join("")}</tr><tr><th>チケット</th>${ARENA_REWARD.map((r) => `<td>${r.packs}</td>`).join("")}</tr><tr><th>G</th>${ARENA_REWARD.map((r) => `<td>${r.gold}</td>`).join("")}</tr></table>
				${prof.arenaBest ? `<p class="small">いちばんの記録：${prof.arenaBest}勝</p>` : ""}
				<button class="big-btn" id="join" ${prof.gold < ARENA_PRICE ? "disabled" : ""}>参加する<small>${ARENA_PRICE}G（持っているのは${prof.gold}G）</small></button>
			</div>`;
		} else if (!run.cls) {
			body = `<h3 class="ar-step">職業をえらんでください</h3>
			<div class="ar-cls">${run.clsOpts
				.map((c) => {
					const l = leaderOf(c);
					return `<button class="ar-leader" data-cls="${c}" style="--lc:${l.color}"><img src="${leaderUrl(c)}" alt=""><b>${l.job}</b><small>${esc(l.style)}</small></button>`;
				})
				.join("")}</div>`;
		} else if (run.picks.length < ARENA_SIZE) {
			if (run.doorOpts) {
				body = `<div class="ar-room">
					<h3 class="ar-plate">扉の間</h3>
					${clsNowHtml(run.cls)}
					<p class="ar-sub">次へ進むための扉をえらんでください。</p>
					${progressHtml(run)}
					<div class="ar-doors">${run.doorOpts.map((d, i) => doorHtml(d, i, run.cls as Cls)).join("")}</div>
				</div>`;
			} else if (run.door && run.offer) {
				const brave = run.door.kind === "brave";
				const hide = fresh ? " ar-hide" : "";
				body = `<h3 class="ar-step">${esc(doorName(run.door))}　${run.picks.length + 1}/${ARENA_SIZE}枚目<small>${esc(DOOR_INFO[run.door.kind].desc)}</small></h3>
				${clsNowHtml(run.cls)}
				${progressHtml(run)}
				<div class="ar-offer">${run.offer
					.map((id, i) =>
						brave
							? `<button class="ar-card back${hide}" data-pick="${i}"><span class="ob-frame"></span><span class="ob-star">？</span><span class="ar-shine"></span></button>`
							: `<button class="ar-card${hide}" data-pick="${i}">${bigCardHtml(card(id))}<span class="ar-shine"></span></button>`,
					)
					.join("")}</div>
				${reveal ? `<p class="ar-reveal">えらんだカード：<b>${esc(card(reveal).name)}</b></p>` : ""}`;
			}
		} else {
			const rw = ARENA_REWARD[Math.min(run.wins, ARENA_WINS)];
			body = `${recordHtml(run.wins, run.losses)}
			<p class="ar-now">いまの報酬<b>チケット${rw.packs}枚・${rw.gold}G</b></p>
			<button class="big-btn" id="fight">対戦する<small>${leaderOf(run.cls).job}・${run.wins}勝${run.losses}敗</small></button>
			<button class="btn${sure ? " warn" : ""}" id="retire">${sure ? "本当にリタイアする" : "リタイア"}</button>`;
		}
		const deck =
			run?.cls && run.picks.length
				? `<div class="ar-deck"><p>デッキ ${run.picks.length}/${ARENA_SIZE}枚</p>${curveHtml(run.picks)}<div class="ar-list">${[
						...new Set(run.picks),
					]
						.sort((a, b) => card(a).cost - card(b).cost || a.localeCompare(b))
						.map((id) => {
							const n = run.picks.filter((x) => x === id).length;
							const d = card(id);
							return `<span class="ar-item r-${d.rarity ?? "N"}" data-info="${id}" role="button" tabindex="0"><i>${d.cost}</i>${esc(d.name)}${n > 1 ? `<b>×${n}</b>` : ""}</span>`;
						})
						.join("")}</div></div>`
				: "";
		app.innerHTML = `<div class="arena-page">
			<header class="shop-top">
				<button class="mini" id="back">◀ ホーム</button>
				<b class="ar-title">いざないの闘技場</b>
				<span class="money"><i class="coin-ic"></i><b>${prof.gold}</b>G</span>
			</header>
			${body}
			${deck}
		</div><div id="overlay"></div>`;
		// 前に見せたときから勝ち負けがふえていたら、そのますにスタンプを押す
		const shown =
			result ?? (run && run.picks.length >= ARENA_SIZE ? run : null);
		const rec = app.querySelector<HTMLElement>(".ar-record");
		if (shown && rec) {
			const seen = stampSeen;
			stampSeen = result ? null : { wins: shown.wins, losses: shown.losses };
			const newW = !!seen && shown.wins > seen.wins;
			const newL = !!seen && shown.losses > seen.losses;
			const cell = (row: string, k: number) =>
				rec.querySelectorAll<HTMLElement>(`${row} i`)[k];
			const w = newW ? cell(".ar-wins", shown.wins - 1) : undefined;
			const l = newL ? cell(".ar-loss", shown.losses - 1) : undefined;
			for (const el of [w, l]) el?.classList.remove("on");
			if (w || l)
				setTimeout(() => {
					if (!live()) return;
					stamp(w, "#ffd76a");
					stamp(l, "#6fa8ff");
					if (w)
						app
							.querySelector(".ar-now b")
							?.animate([{ scale: "1.5", color: "#fff" }, {}], {
								duration: fx.ms(450),
								delay: fx.ms(400),
								easing: "ease-out",
							});
				}, fx.ms(500));
		} else if (!run) stampSeen = null;
		const q = (s: string) => app.querySelector(s) as HTMLElement | null;
		const on = (s: string, f: () => void) => {
			const el = q(s);
			if (el) el.onclick = f;
		};
		on("#back", () => {
			screen++;
			white?.remove();
			back();
		});
		on("#ok", () => {
			result = undefined;
			draw();
		});
		on("#join", () => {
			if (prof.gold < ARENA_PRICE) return;
			prof.gold -= ARENA_PRICE;
			prof.arena = newRun();
			save();
			se.coin();
			draw();
		});
		app.querySelectorAll<HTMLElement>("[data-cls]").forEach((el) => {
			el.onclick = () => {
				const r = prof.arena;
				if (!r || busy) return;
				se.pick();
				void toRoom(() => chooseCls(r, el.dataset.cls as Cls));
			};
		});
		app.querySelectorAll<HTMLElement>("[data-door]").forEach((el) => {
			el.onclick = () => {
				const r = prof.arena;
				if (!r?.doorOpts || busy) return;
				void openDoor(el, r, r.doorOpts[Number(el.dataset.door)]);
			};
		});
		// 選んだカードの詳しい中身
		app.querySelectorAll<HTMLElement>("[data-info]").forEach((el) => {
			el.onclick = () => openCardInfo(el.dataset.info as string);
		});
		app.querySelectorAll<HTMLElement>("[data-pick]").forEach((el) => {
			el.onclick = async () => {
				const r = prof.arena;
				if (!r?.offer || busy) return;
				busy = true;
				const id = r.offer[Number(el.dataset.pick)];
				const brave = r.door?.kind === "brave";
				reveal = brave ? id : null;
				se.pick();
				if (brave) {
					// 勇気の扉：選んだカードだけめくって見せる
					for (const o of app.querySelectorAll<HTMLElement>("[data-pick]"))
						if (o !== el) o.classList.add("ar-dim");
					await el.animate(
						[{ transform: "rotateY(0)" }, { transform: "rotateY(90deg)" }],
						{ duration: 180, easing: "ease-in", fill: "forwards" },
					).finished;
					el.classList.remove("back");
					el.innerHTML = `${bigCardHtml(card(id))}<span class="ar-shine"></span>`;
					const lr = card(id).rarity === "LR";
					(lr ? se.legend : se.buff)();
					el.classList.add(lr ? "ar-got-lr" : "ar-got");
					await el.animate(
						[
							{ transform: "rotateY(90deg)" },
							{ transform: "rotateY(0) scale(1.08)" },
							{ transform: "scale(1)" },
						],
						{ duration: 420, easing: "ease-out", fill: "forwards" },
					).finished;
					await sleep(1100);
				}
				if (!live()) return;
				await pickFx(el);
				if (!live()) return;
				await afterPick(r, id);
			};
		});
		on("#fight", () => {
			save();
			fight();
		});
		on("#retire", () => {
			if (!sure) {
				sure = true;
				return draw();
			}
			const rw = finishArena(prof);
			save();
			if (rw) result = rw;
			sure = false;
			draw();
		});
		if (fresh && run) void appear(run);
	};
	draw();
};
