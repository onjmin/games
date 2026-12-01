// CPUの戦車。人がマウスとキーボードで動かしているように見せる。
//
// - 見てから動くまでに間がある。相手の動きは、見たときの速さで少し先まで延ばして考える。
// - 狙いはマウスのように「ばね」で動く。大きく振ると行き過ぎて戻り、手ぶれもある。
// - 先読みは人によってばらつき、相手の速さはゆっくりしか読み直さない。急に向きを変えられると外す。
// - 移動はキーボードの8方向で、少しの間押しっぱなしにする。距離をきっちりは保てない。
// - 新しい敵に気づくまで時間がかかる。図形集めの途中なら、近くに来るか撃たれるまで戦わない。
// - ほかのCPUがもう狙っている相手は避けがち（みんなで1人を囲まない）。
// - 弾は気づいたものだけよける。ときどき気が抜ける（狙いが止まる・よけない）。
// - 強化ポイントは少しずつ振り、進化も少し迷ってから選ぶ。
// - 迷路では見通せる相手だけを狙い、壁を回りこんで進む。チーム戦では味方を数に入れ、危ないと陣地へ戻る。

import { type Barrel, TANK, TIER_LEVEL, upgradesFor } from "./tanks";
import {
	BULLET_LIFE,
	bulletDist,
	CELL,
	HALF,
	NEST,
	Shape,
	Shot,
	type Tank,
	type World,
} from "./world";

/** 0：ふつう、1：うまい、2：とてもうまい */
export type Skill = 0 | 1 | 2;

type Range2 = [number, number];

interface Level {
	/** 周りを見直す間隔（フレーム） */
	react: number;
	/** 新しい敵に気づくまで */
	notice: number;
	/** 狙いのばねの強さと止まりやすさ */
	aimK: number;
	aimD: number;
	/** 1フレームに回せる角度 */
	turn: number;
	/** 手ぶれ（ラジアン） */
	wobble: number;
	/** 先読みの量（1でぴったり） */
	lead: Range2;
	/** 見直したときに、相手の速さの見積もりをどれだけ新しくするか */
	vel: number;
	/** 弾に気づく割合 */
	dodge: number;
	/** 弾を何フレーム先まで読むか */
	look: number;
	/** キーを押しっぱなしにするフレーム */
	tap: number;
	retreat: Range2;
	/** 戦いたがり */
	aggro: Range2;
	strafe: number;
	/** 1秒あたりに気が抜ける割合 */
	lapse: number;
	/** 何もなくても撃ちっぱなしにする人の割合 */
	spray: number;
	/** 強化ポイントを振る間隔 */
	grow: number;
}

const LEVELS: Level[] = [
	{
		react: 20,
		notice: 80,
		aimK: 0.05,
		aimD: 0.32,
		turn: 0.1,
		wobble: 0.09,
		lead: [0.1, 0.8],
		vel: 0.35,
		dodge: 0.2,
		look: 18,
		tap: 11,
		retreat: [0.12, 0.32],
		aggro: [0.15, 0.7],
		strafe: 0.35,
		lapse: 0.05,
		spray: 0.35,
		grow: 90,
	},
	{
		react: 13,
		notice: 45,
		aimK: 0.09,
		aimD: 0.42,
		turn: 0.15,
		wobble: 0.05,
		lead: [0.6, 1],
		vel: 0.55,
		dodge: 0.5,
		look: 28,
		tap: 8,
		retreat: [0.22, 0.4],
		aggro: [0.35, 0.9],
		strafe: 0.7,
		lapse: 0.02,
		spray: 0.15,
		grow: 50,
	},
	{
		react: 8,
		notice: 24,
		aimK: 0.15,
		aimD: 0.6,
		turn: 0.22,
		wobble: 0.025,
		lead: [0.88, 1.05],
		vel: 0.8,
		dodge: 0.8,
		look: 40,
		tap: 5,
		retreat: [0.3, 0.45],
		aggro: [0.5, 1],
		strafe: 0.95,
		lapse: 0.008,
		spray: 0.05,
		grow: 25,
	},
	// 強い常連（STRONG）が「つよい」サーバーにいるとき
	{
		react: 5,
		notice: 14,
		aimK: 0.2,
		aimD: 0.68,
		turn: 0.3,
		wobble: 0.012,
		lead: [0.95, 1.03],
		vel: 0.9,
		dodge: 0.95,
		look: 52,
		tap: 4,
		retreat: [0.32, 0.45],
		aggro: [0.75, 1],
		strafe: 1,
		lapse: 0.003,
		spray: 0.02,
		grow: 15,
	},
];

/** 1台ごとのくせ */
interface Persona {
	react: number;
	notice: number;
	aimK: number;
	aimD: number;
	turn: number;
	wobble: number;
	lead: number;
	vel: number;
	dodge: number;
	look: number;
	tap: number;
	retreat: number;
	aggro: number;
	strafe: number;
	lapse: number;
	spray: boolean;
	/** キーボード（8方向）で動かす */
	keys: boolean;
	grow: number;
	/** 戦うときの距離の好み */
	dist: number;
}

const persona = (L: Level): Persona => {
	const v = (x: number, k = 0.25) => x * (1 - k + Math.random() * 2 * k);
	const pick = ([a, b]: Range2) => a + Math.random() * (b - a);
	return {
		react: Math.max(4, Math.round(v(L.react))),
		notice: v(L.notice, 0.4),
		aimK: v(L.aimK, 0.2),
		aimD: v(L.aimD, 0.1),
		turn: v(L.turn, 0.2),
		wobble: v(L.wobble, 0.4),
		lead: pick(L.lead),
		vel: Math.min(1, v(L.vel, 0.2)),
		dodge: Math.min(1, v(L.dodge, 0.3)),
		look: L.look,
		tap: L.tap,
		retreat: pick(L.retreat),
		aggro: pick(L.aggro),
		strafe: v(L.strafe, 0.3),
		lapse: L.lapse,
		spray: Math.random() < L.spray,
		keys: Math.random() < 0.85,
		grow: L.grow,
		dist: 0.85 + Math.random() * 0.35,
	};
};

interface Plan {
	path: string[];
	/** 強化の目標（体力回復・最大体力・体当たり・弾の速さ・貫通・威力・装填・移動） */
	build: number[];
	/** 先に上げる順 */
	order: number[];
	/** 戦うときに保つ距離（0は体当たり） */
	dist: number;
	weight: number;
}

const PLANS: Plan[] = [
	{
		path: ["twin", "triple", "penta"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 470,
		weight: 3,
	},
	{
		path: ["twin", "triple", "spread"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 450,
		weight: 1,
	},
	{
		path: ["twin", "triple", "triplet"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 450,
		weight: 2,
	},
	{
		path: ["flank", "quad", "octo"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 430,
		weight: 1,
	},
	{
		path: ["flank", "auto3", "auto5"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 420,
		weight: 1,
	},
	{
		path: ["twin", "twinflank", "tripletwin"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 440,
		weight: 1,
	},
	{
		path: ["twin", "twinflank", "battleship"],
		build: [0, 2, 0, 7, 7, 7, 5, 5],
		order: [3, 5, 4, 7, 6, 1, 0, 2],
		dist: 520,
		weight: 1,
	},
	{
		path: ["sniper", "assassin", "ranger"],
		build: [0, 0, 0, 7, 7, 7, 7, 5],
		order: [5, 6, 3, 4, 7, 1, 0, 2],
		dist: 820,
		weight: 2,
	},
	{
		path: ["sniper", "assassin", "stalker"],
		build: [0, 0, 0, 7, 7, 7, 7, 5],
		order: [5, 6, 3, 4, 7, 1, 0, 2],
		dist: 780,
		weight: 1,
	},
	{
		path: ["sniper", "hunter", "stream"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 620,
		weight: 1,
	},
	{
		path: ["sniper", "hunter", "predator"],
		build: [0, 0, 0, 7, 7, 7, 7, 5],
		order: [5, 6, 3, 4, 7, 1, 0, 2],
		dist: 680,
		weight: 1,
	},
	{
		path: ["sniper", "overseer", "overlord"],
		build: [0, 2, 0, 7, 7, 7, 5, 5],
		order: [3, 5, 4, 7, 6, 1, 0, 2],
		dist: 520,
		weight: 2,
	},
	{
		path: ["sniper", "overseer", "necro"],
		build: [0, 2, 0, 7, 7, 7, 5, 5],
		order: [3, 5, 4, 7, 6, 1, 0, 2],
		dist: 520,
		weight: 1,
	},
	{
		path: ["sniper", "overseer", "manager"],
		build: [0, 2, 0, 7, 7, 7, 5, 5],
		order: [3, 5, 4, 7, 6, 1, 0, 2],
		dist: 500,
		weight: 1,
	},
	{
		path: ["sniper", "overseer", "factory"],
		build: [0, 2, 0, 7, 7, 7, 5, 5],
		order: [3, 5, 4, 7, 6, 1, 0, 2],
		dist: 520,
		weight: 1,
	},
	{
		path: ["sniper", "trapper", "tritrapper"],
		build: [2, 5, 0, 3, 7, 7, 7, 2],
		order: [4, 5, 6, 1, 3, 0, 7, 2],
		dist: 330,
		weight: 1,
	},
	{
		path: ["sniper", "trapper", "megatrapper"],
		build: [2, 5, 0, 3, 7, 7, 7, 2],
		order: [4, 5, 6, 1, 3, 0, 7, 2],
		dist: 330,
		weight: 1,
	},
	{
		path: ["sniper", "trapper", "overtrapper"],
		build: [2, 5, 0, 3, 7, 7, 7, 2],
		order: [4, 5, 6, 1, 3, 0, 7, 2],
		dist: 330,
		weight: 1,
	},
	{
		path: ["sniper", "trapper", "autotrapper"],
		build: [2, 5, 0, 3, 7, 7, 7, 2],
		order: [4, 5, 6, 1, 3, 0, 7, 2],
		dist: 330,
		weight: 1,
	},
	{
		path: ["machine", "gunner", "gunnertrapper"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 400,
		weight: 1,
	},
	{
		path: ["machine", "gunner", "autogunner"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 420,
		weight: 1,
	},
	{
		path: ["machine", "sprayer"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 400,
		weight: 1,
	},
	{
		path: ["machine", "destroyer", "annihilator"],
		build: [2, 3, 0, 5, 7, 7, 7, 2],
		order: [5, 4, 6, 3, 1, 7, 0, 2],
		dist: 380,
		weight: 2,
	},
	{
		path: ["machine", "destroyer", "hybrid"],
		build: [2, 3, 0, 5, 7, 7, 7, 2],
		order: [5, 4, 6, 3, 1, 7, 0, 2],
		dist: 380,
		weight: 1,
	},
	{
		path: ["machine", "destroyer", "skimmer"],
		build: [2, 3, 0, 5, 7, 7, 7, 2],
		order: [5, 4, 6, 3, 1, 7, 0, 2],
		dist: 420,
		weight: 1,
	},
	{
		path: ["machine", "destroyer", "rocketeer"],
		build: [2, 3, 0, 5, 7, 7, 7, 2],
		order: [5, 4, 6, 3, 1, 7, 0, 2],
		dist: 420,
		weight: 1,
	},
	{
		path: ["smasher", "spiker"],
		build: [5, 10, 10, 0, 0, 0, 0, 8],
		order: [2, 1, 7, 0, 3, 4, 5, 6],
		dist: 0,
		weight: 1,
	},
	{
		path: ["smasher", "landmine"],
		build: [5, 10, 10, 0, 0, 0, 0, 8],
		order: [2, 1, 7, 0, 3, 4, 5, 6],
		dist: 0,
		weight: 1,
	},
	{
		path: ["smasher", "autosmasher"],
		build: [5, 10, 10, 0, 0, 0, 0, 8],
		order: [2, 1, 7, 0, 3, 4, 5, 6],
		dist: 0,
		weight: 1,
	},
	{
		path: ["flank", "triangle", "booster"],
		build: [6, 7, 7, 0, 3, 0, 3, 7],
		order: [7, 2, 1, 0, 6, 4, 3, 5],
		dist: 0,
		weight: 1,
	},
	{
		path: ["flank", "triangle", "fighter"],
		build: [6, 7, 7, 0, 3, 0, 3, 7],
		order: [7, 2, 1, 0, 6, 4, 3, 5],
		dist: 0,
		weight: 1,
	},
];

class Brain {
	plan: Plan;
	seq: number[];
	clock = 0;
	// 狙い（マウスの向きと距離）
	aimA = 0;
	aimV = 0;
	aimR = 300;
	ph = [Math.random() * 7, Math.random() * 7];
	// 見たもの
	mode: "farm" | "fight" | "flee" = "farm";
	target: Tank | null = null;
	shape: Shape | null = null;
	threats: Tank[] = [];
	/** 気づいた敵：はじめて見た時刻と、最後に見た時刻 */
	known = new Map<Tank, { first: number; last: number }>();
	/** あきらめた相手と、また狙うまでの時刻 */
	ignore = new Map<Tank, number>();
	/** 最後に見た相手の位置と時刻 */
	seen = { x: 0, y: 0, f: 0 };
	/** 相手の速さの見積もり */
	vx = 0;
	vy = 0;
	/** 相手を見失ってからのフレーム */
	lost = 0;
	hitAt = -999;
	lastHp = 0;
	// 手の動き
	keyX = 0;
	keyY = 0;
	keyT = 0;
	dodgeX = 0;
	dodgeY = 0;
	strafe = Math.random() < 0.5 ? 1 : -1;
	strafeT = 0;
	lapseT = 0;
	growT = 0;
	evolveAt = -1;
	wander = { x: 0, y: 0, t: 0 };
	nav = { gx: 0, gy: 0, x: 0, y: 0, t: 0 };
	clawT = 0;
	constructor(readonly p: Persona) {
		const sum = PLANS.reduce((a, q) => a + q.weight, 0);
		let r = Math.random() * sum;
		this.plan = PLANS[0];
		for (const q of PLANS) {
			r -= q.weight;
			if (r <= 0) {
				this.plan = q;
				break;
			}
		}
		// 先に上げる順に、1段ずつ順番に積む
		this.seq = [];
		for (let lv = 1; lv <= 10; lv++)
			for (const i of this.plan.order)
				if (this.plan.build[i] >= lv) this.seq.push(i);
	}
}

const brains = new WeakMap<Tank, Brain>();

/** よくいるプレイヤーの名前（名前なしも多い） */
const NAMES = [
	"potato",
	"mochi",
	"tofu",
	"ramen",
	"kiwi",
	"Mango",
	"sushi",
	"xX_Shadow_Xx",
	"NoobMaster69",
	"ProSniper",
	"lagggg",
	"square farmer",
	"no team pls",
	"team?",
	"friend?",
	"dont shoot",
	"1v1 me",
	"free xp",
	"gg ez",
	"ok",
	"?",
	"a",
	"AAAAAA",
	"imnew",
	"bruh",
	"lol",
	"hi",
	"afk",
	"Guest4821",
	"player",
	"Tank",
	"Kevin",
	"bob",
	"my dad",
	"no u",
	"Dragon",
	"Phoenix",
	"Ninja",
	"NightWolf",
	"Reaper",
	"Viper",
	"Ghost",
	"Blaze",
	"Frost",
	"Storm",
	"Zero",
	"Kai",
	"Leo",
	"Alex",
	"Turtle",
	"たろう",
	"ゆうき",
	"けんた",
	"jp",
	"日本人",
	"初心者です",
	"にゃーん",
	"たこやき",
	"おにぎり",
	"ナナシ",
	"通りすがり",
	"あ",
	"ああああ",
	"草",
	"ｗｗｗ",
	"エンジョイ勢",
	"AIM神",
	"初見",
	"みかん",
	"らいむ",
	"[JP] Sora",
	"【JP】たける",
	"♡yuki♡",
	"ʟᴜɴᴀ",
	"★Nova★",
	"ツ",
	"Rex",
	"Echo",
];
/** 頭一つ抜けて強い常連の名前。ほかより1段上の腕前で動く */
const STRONG = [
	"ΣΧ Zephyr",
	"[RT] Vortex",
	"ωσlf",
	"ʀᴇᴀᴘᴇʀ",
	"★彡Raiden彡★",
	"Mirage",
	"Ҝiro",
];
/** 名前を入れずに入ってくる人の割合 */
const UNNAMED = 0.2;
const COLORS = [
	"#ff6b6b",
	"#ff9f5a",
	"#f472b6",
	"#c084fc",
	"#facc15",
	"#fb7185",
];

export const botName = (used: Set<string>): string => {
	if (Math.random() < UNNAMED) return "";
	// 強い常連は同時に2人まで、ときどき入ってくる
	const pros = STRONG.filter((n) => used.has(n)).length;
	const pool = pros < 2 && Math.random() < 0.08 ? STRONG : NAMES;
	const free = pool.filter((n) => !used.has(n));
	const list = free.length ? free : NAMES;
	return list[Math.floor(Math.random() * list.length)];
};
/** 強い常連か */
export const isPro = (name: string): boolean => STRONG.includes(name);
export const botColor = (): string =>
	COLORS[Math.floor(Math.random() * COLORS.length)];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** 2つの数から決まる -0.5〜0.5（同じ組なら毎回同じ） */
const noise = (a: number, b: number) => {
	const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
	return v - Math.floor(v) - 0.5;
};

/** 強さの目安 */
const power = (t: Tank): number =>
	(t.level + 8) * (0.35 + (0.65 * t.hp) / t.maxHp) * (1 + t.def.tier * 0.18);

/** 強化を1つ振る */
const spendOne = (t: Tank, br: Brain): boolean => {
	const tally = [0, 0, 0, 0, 0, 0, 0, 0];
	for (const i of br.seq) {
		tally[i]++;
		if (t.stats[i] < tally[i] && t.addStat(i)) return true;
	}
	// 目標を使いきったら残りを順に
	for (const i of br.plan.order) if (t.addStat(i)) return true;
	return false;
};

/** 強化と進化（now：出てきたときは一度に済ませる） */
const grow = (t: Tank, br: Brain, now: boolean): void => {
	if (now) {
		for (let k = 0; k < 40 && t.points > 0; k++) if (!spendOne(t, br)) break;
	} else if (t.points > 0 && --br.growT <= 0) {
		br.growT = br.p.grow * (0.4 + Math.random() * 1.2);
		spendOne(t, br);
	}
	const ups = upgradesFor(t.defId, t.level);
	if (!ups.length) {
		br.evolveAt = -1;
		return;
	}
	if (!now && br.evolveAt < 0) {
		br.evolveAt = br.clock + 40 + Math.random() * 160;
		return;
	}
	if (now || br.clock >= br.evolveAt) {
		const want = ups.find((u) => br.plan.path.includes(u.id));
		// 目当ての戦車がもっと上のレベルで選べるなら、それまで進化を待つ（Smasher・Sprayer など）
		const next = br.plan.path.find((id) => TANK[id]?.from.includes(t.defId));
		if (!want && next && t.level < TIER_LEVEL[TANK[next].tier]) {
			br.evolveAt = -1;
			return;
		}
		t.setDef((want ?? ups[Math.floor(Math.random() * ups.length)]).id);
		br.evolveAt = -1;
	}
};

/** 主砲（弾・罠・回転弾・ロケットを撃つ砲） */
const mainBarrel = (t: Tank): Barrel | undefined =>
	t.def.barrels.find(
		(x) =>
			!x.kind ||
			x.kind === "bullet" ||
			x.kind === "skimmer" ||
			x.kind === "rocket",
	) ?? t.def.barrels.find((x) => x.kind === "trap");

/** 主砲の弾のだいたいの速さ（撃った直後は速く、だんだん遅くなる。1秒ぶんの平均） */
const mainSpeed = (t: Tank): number => {
	const b = mainBarrel(t);
	return bulletDist(t.n.bulletAcc * (b?.spd ?? 1), 60) / 60;
};

/** 弾の届く距離 */
const range = (t: Tank): number => {
	if (t.def.drones) return 900 * t.fov();
	const b = mainBarrel(t);
	// 砲台だけの戦車は砲台の届く距離
	if (!b) return 850;
	// 罠は置いて待つので、近づいてきたら撒く
	if (b.kind === "trap") return 560;
	const life = BULLET_LIFE * (b.life ?? 1);
	return bulletDist(t.n.bulletAcc * (b.spd ?? 1), life) * 0.9;
};

/** 相手がいまどこにいて、弾がどこで当たるか（見たときの位置と速さの見積もりから） */
const guess = (t: Tank, br: Brain, speed: number): { x: number; y: number } => {
	const age = br.clock - br.seen.f;
	const x = br.seen.x + br.vx * age;
	const y = br.seen.y + br.vy * age;
	const time = Math.min(120, Math.hypot(x - t.x, y - t.y) / speed) * br.p.lead;
	return { x: x + br.vx * time, y: y + br.vy * time };
};

/** マウスを (x,y) へ動かす。返り値は狙いたい向きとのずれ（ラジアン） */
const aim = (t: Tank, br: Brain, x: number, y: number): number => {
	const P = br.p;
	const wob =
		P.wobble *
		(Math.sin(br.clock * 0.031 + br.ph[0]) * 0.65 +
			Math.sin(br.clock * 0.083 + br.ph[1]) * 0.35);
	const want = Math.atan2(y - t.y, x - t.x) + wob;
	if (br.lapseT > 0) br.aimV *= 0.8;
	else {
		br.aimV += wrap(want - br.aimA) * P.aimK - br.aimV * P.aimD;
		br.aimV = clamp(br.aimV, -P.turn, P.turn);
	}
	br.aimA = wrap(br.aimA + br.aimV);
	br.aimR += (Math.hypot(x - t.x, y - t.y) - br.aimR) * 0.2;
	t.aimX = t.x + Math.cos(br.aimA) * br.aimR;
	t.aimY = t.y + Math.sin(br.aimA) * br.aimR;
	return Math.abs(wrap(want - br.aimA));
};

/** (gx,gy) へ向かう向き。迷路では壁を回りこむ */
const toward = (
	t: Tank,
	w: World,
	br: Brain,
	gx: number,
	gy: number,
): [number, number] => {
	let x = gx;
	let y = gy;
	if (w.walls) {
		const n = br.nav;
		if (--n.t <= 0 || Math.hypot(n.gx - gx, n.gy - gy) > 120) {
			const p = w.route(t.x, t.y, gx, gy, t.r + 10);
			n.gx = gx;
			n.gy = gy;
			n.x = p.x;
			n.y = p.y;
			n.t = 8;
		}
		x = n.x;
		y = n.y;
	}
	const dx = x - t.x;
	const dy = y - t.y;
	const l = Math.hypot(dx, dy) || 1;
	return [dx / l, dy / l];
};

/** キーを押す。キーボードの人は8方向で、少しの間押しっぱなしにする */
const press = (br: Brain, mx: number, my: number): [number, number] => {
	const l = Math.hypot(mx, my);
	if (!br.p.keys) return l > 1 ? [mx / l, my / l] : [mx, my];
	const same = br.keyX * mx + br.keyY * my;
	if (--br.keyT > 0 && same > 0.2 * l && l > 0) return [br.keyX, br.keyY];
	if (l < 0.3) {
		br.keyX = 0;
		br.keyY = 0;
	} else {
		const a = Math.round(Math.atan2(my, mx) / (Math.PI / 4)) * (Math.PI / 4);
		br.keyX = Math.cos(a);
		br.keyY = Math.sin(a);
	}
	br.keyT = br.p.tap * (0.5 + Math.random());
	return [br.keyX, br.keyY];
};

export const botThink = (t: Tank, w: World, skill: Skill): void => {
	let br = brains.get(t);
	if (!br) {
		br = new Brain(persona(LEVELS[isPro(t.name) ? skill + 1 : skill]));
		brains.set(t, br);
		grow(t, br, true);
		br.aimA = t.angle;
		br.lastHp = t.hp;
	}
	const P = br.p;
	br.clock++;
	grow(t, br, false);

	if (t.hp < br.lastHp - 0.5) {
		br.hitAt = br.clock;
		if (Math.random() < 0.15) br.strafe *= -1;
	}
	br.lastHp = t.hp;
	if (--br.strafeT <= 0) {
		br.strafeT = 50 + Math.random() * 150;
		if (Math.random() < 0.5) br.strafe *= -1;
	}
	if (br.lapseT > 0) br.lapseT--;

	const view = 900 * t.fov();
	if ((br.clock + t.id) % P.react === 0) perceive(t, w, br, view);

	let mx = 0;
	let my = 0;
	let fire = false;
	t.repel = false;
	const hpk = t.hp / t.maxHp;
	const ram = br.plan.dist === 0 || !!t.def.noGun;
	const thrust =
		t.def.id === "triangle" || t.def.id === "booster" || t.def.id === "fighter";
	const e = br.target;

	if (br.mode === "fight" && e && !e.dead) {
		if (br.lost > 0) {
			// 見失った：最後に見た場所へ行ってみる
			[mx, my] = toward(t, w, br, br.seen.x, br.seen.y);
			aim(t, br, br.seen.x, br.seen.y);
			fire = P.spray && !t.def.noGun;
		} else {
			const d = Math.hypot(e.x - t.x, e.y - t.y);
			const ux = (e.x - t.x) / (d || 1);
			const uy = (e.y - t.y) / (d || 1);
			if (ram) {
				// 相手の動く先へ突っこむ
				const p = guess(t, br, t.n.speed * 1.1);
				[mx, my] = toward(t, w, br, p.x, p.y);
				// 近づくまでは少し横に揺れて弾をかわす
				if (d > 260) {
					mx += -uy * br.strafe * 0.35 * P.strafe;
					my += ux * br.strafe * 0.35 * P.strafe;
				}
				aim(t, br, p.x, p.y);
				fire = thrust || (!t.def.noGun && d < range(t));
			} else {
				let pref = br.plan.dist * P.dist;
				if (e.def.noGun) pref = Math.max(pref, 560);
				if (e.def.fov && e.def.fov > 1.25 && !t.def.fov)
					pref = Math.min(pref, 380);
				pref *= 0.85 + 0.3 * (1 - hpk);
				const radial = clamp((d - pref) / 160, -1, 1);
				mx = ux * radial - uy * br.strafe * P.strafe;
				my = uy * radial + ux * br.strafe * P.strafe;
				if (t.def.drones) fire = droneAttack(t, e, br, w);
				else {
					const p = guess(t, br, mainSpeed(t));
					const err = aim(t, br, p.x, p.y);
					fire = P.spray || (d < range(t) * 1.05 && err < 0.35);
				}
			}
		}
	} else if (br.mode === "flee" && br.threats.length) {
		// 脅威の重みつき平均から遠ざかる。チーム戦は陣地へ戻る
		let ax = 0;
		let ay = 0;
		for (const o of br.threats) {
			const d = Math.hypot(o.x - t.x, o.y - t.y) || 1;
			const k = power(o) / (d * d);
			ax += ((t.x - o.x) / d) * k;
			ay += ((t.y - o.y) / d) * k;
		}
		const al = Math.hypot(ax, ay) || 1;
		ax /= al;
		ay /= al;
		const home = w.bases.find((b) => b.side === t.side);
		if (home) {
			const hx = (home.x0 + home.x1) / 2 - t.x;
			const hy = (home.y0 + home.y1) / 2 - t.y;
			const hl = Math.hypot(hx, hy) || 1;
			ax += (hx / hl) * 0.9;
			ay += (hy / hl) * 0.9;
		}
		[mx, my] = toward(t, w, br, t.x + ax * 500, t.y + ay * 500);
		const o = br.threats[0];
		if (thrust) {
			// 推進砲は相手に背を向けて撃つと、後ろの砲の反動で速く逃げられる
			aim(t, br, t.x + mx * 200, t.y + my * 200);
			fire = true;
		} else if (t.def.drones) {
			// ドローンを自分と相手の間に集めて盾にする
			const d = Math.hypot(o.x - t.x, o.y - t.y) || 1;
			aim(t, br, t.x + ((o.x - t.x) / d) * 140, t.y + ((o.y - t.y) / d) * 140);
			fire = true;
		} else {
			const err = aim(t, br, o.x, o.y);
			fire = !t.def.noGun && err < 0.5;
		}
	} else {
		// 図形を集める
		const s = br.shape;
		if (s && !s.dead) {
			const d = Math.hypot(s.x - t.x, s.y - t.y);
			const ux = (s.x - t.x) / (d || 1);
			const uy = (s.y - t.y) / (d || 1);
			if (ram) [mx, my] = toward(t, w, br, s.x, s.y);
			else {
				const pref = t.def.drones ? 260 : 200 + s.r;
				const radial = clamp((d - pref) / 120, -1, 1);
				mx = ux * radial - uy * 0.2 * br.strafe;
				my = uy * radial + ux * 0.2 * br.strafe;
			}
			const err = aim(t, br, s.x, s.y);
			if (t.def.drones) fire = true;
			else
				fire =
					!t.def.noGun &&
					(P.spray || (d < range(t) * 0.8 && err < 0.3)) &&
					w.clear(t.x, t.y, s.x, s.y);
		} else {
			// 何もなければ歩き回る
			if (
				--br.wander.t <= 0 ||
				Math.hypot(br.wander.x - t.x, br.wander.y - t.y) < 150
			) {
				br.wander.t = 400;
				const p = w.openSpot(
					60,
					(x, y) =>
						(Math.hypot(x, y) > NEST + 300 || t.level >= 30) &&
						(!w.teams || Math.hypot(x, y) < HALF * 0.85),
				);
				br.wander.x = p.x;
				br.wander.y = p.y;
			}
			[mx, my] = toward(t, w, br, br.wander.x, br.wander.y);
			// 進む方を見る
			aim(t, br, t.x + mx * 300, t.y + my * 300);
			fire = P.spray && !t.def.noGun;
		}
	}

	// 弾をよける（見直したときに気づいた弾だけ）
	mx += br.dodgeX * 1.1;
	my += br.dodgeY * 1.1;

	// 壁ぎわを避ける
	const edge = 260;
	if (t.x > HALF - edge) mx -= (t.x - (HALF - edge)) / edge;
	if (t.x < -HALF + edge) mx += (-HALF + edge - t.x) / edge;
	if (t.y > HALF - edge) my -= (t.y - (HALF - edge)) / edge;
	if (t.y < -HALF + edge) my += (-HALF + edge - t.y) / edge;
	if (w.walls) {
		const [wx, wy] = wallAvoid(t, w);
		mx += wx;
		my += wy;
	}

	// 敵の陣地には近づかない
	for (const b of w.bases) {
		if (b.side === t.side) continue;
		const m = 220;
		if (t.x > b.x0 - m && t.x < b.x1 + m && t.y > b.y0 - m && t.y < b.y1 + m) {
			const d = Math.hypot(t.x, t.y) || 1;
			mx -= (t.x / d) * 1.2;
			my -= (t.y / d) * 1.2;
		}
	}

	// 弱いうちは巣（突撃三角）に近づかない
	const dc = Math.hypot(t.x, t.y);
	if (t.level < 28 && dc < NEST + 320) {
		const k = (NEST + 320 - dc) / 200;
		mx += (t.x / (dc || 1)) * k;
		my += (t.y / (dc || 1)) * k;
	}
	// 突撃三角からは離れる（体当たり車以外）
	if (!ram && dc < NEST + 400)
		for (const b of w.near(t.x, t.y, 200))
			if (b instanceof Shape && b.crasher && !b.dead) {
				const d = Math.hypot(b.x - t.x, b.y - t.y) || 1;
				mx -= ((b.x - t.x) / d) * 0.6;
				my -= ((b.y - t.y) / d) * 0.6;
			}

	[t.moveX, t.moveY] = press(br, mx, my);
	t.firing = fire;
	t.autoFire = false;
};

/** 近くの迷路の壁から離れる向き */
const wallAvoid = (t: Tank, w: World): [number, number] => {
	let ox = 0;
	let oy = 0;
	const R = t.r + 45;
	const c0 = (v: number) => Math.floor((v - R + HALF) / CELL);
	const c1 = (v: number) => Math.floor((v + R + HALF) / CELL);
	for (let cx = c0(t.x); cx <= c1(t.x); cx++)
		for (let cy = c0(t.y); cy <= c1(t.y); cy++) {
			if (!w.wallCell(cx, cy)) continue;
			const bx = cx * CELL - HALF;
			const by = cy * CELL - HALF;
			const px = clamp(t.x, bx, bx + CELL);
			const py = clamp(t.y, by, by + CELL);
			const d = Math.hypot(t.x - px, t.y - py);
			if (d >= R || d < 1e-3) continue;
			const k = ((R - d) / R) * 0.8;
			ox += ((t.x - px) / d) * k;
			oy += ((t.y - py) / d) * k;
		}
	return [ox, oy];
};

/** その相手を戦って狙っている、ほかのCPUの数 */
const crowd = (w: World, t: Tank, e: Tank): number => {
	let n = 0;
	for (const o of w.tanks) {
		if (o === t || !o.bot || o.dead) continue;
		const b = brains.get(o);
		if (b && b.mode === "fight" && b.target === e) n++;
	}
	return n;
};

/** 周りを見て、戦う・逃げる・集めるを決める */
const perceive = (t: Tank, w: World, br: Brain, view: number): void => {
	const P = br.p;
	const me = power(t);
	const hpk = t.hp / t.maxHp;
	const vis: Tank[] = [];
	let help = 0;
	for (const e of w.tanks) {
		if (e === t || e.dead) continue;
		const d = Math.hypot(e.x - t.x, e.y - t.y);
		if (e.team === t.team) {
			if (d < 600) help += power(e);
			continue;
		}
		if (d > view || !w.clear(t.x, t.y, e.x, e.y)) continue;
		// 透明になった戦車は、ぶつかるほど近くないと見えない
		if (!e.seen && d > t.r + e.r + 60) continue;
		const k = br.known.get(e);
		if (k) k.last = br.clock;
		else br.known.set(e, { first: br.clock, last: br.clock });
		vis.push(e);
	}
	for (const [e, k] of br.known)
		if (e.dead || br.clock - k.last > 180) br.known.delete(e);
	const dist = (e: Tank) => Math.hypot(e.x - t.x, e.y - t.y);
	vis.sort((a, b) => dist(a) - dist(b));

	// 気が抜ける・弾に気づく
	if (br.lapseT <= 0 && Math.random() < (P.lapse * P.react) / 60)
		br.lapseT = 25 + Math.random() * 60;
	if (br.lapseT > 0) {
		br.dodgeX = 0;
		br.dodgeY = 0;
	} else [br.dodgeX, br.dodgeY] = dodge(t, w, br);

	br.threats = vis.filter((e) => dist(e) < 750);
	const near = br.threats.reduce((a, e) => a + power(e), 0);
	const by = t.lastBy;
	const shooter =
		br.clock - br.hitAt < 90 && by && !by.dead && by.team !== t.team
			? by
			: null;
	if (shooter && !br.known.has(shooter))
		br.known.set(shooter, { first: br.clock - P.notice, last: br.clock });

	// 逃げる：体力が少ない、または近くの敵がまとめて強い（味方がいれば心強い）
	const ram = br.plan.dist === 0;
	const side = me + help * 0.6;
	const scared =
		br.threats.length > 0 &&
		(hpk < P.retreat ||
			near > side * (ram ? 1.2 : 1.45) ||
			(t.level < 12 && near > side * 1.1));
	const still =
		br.mode === "flee" && br.threats.length > 0 && hpk < P.retreat + 0.2;
	if (scared || still) {
		br.mode = "flee";
		br.target = null;
		return;
	}

	// 今の相手
	let cur = br.mode === "fight" ? br.target : null;
	if (cur?.dead) cur = null;
	if (cur && !vis.includes(cur)) {
		br.lost += P.react;
		if (
			br.lost > 150 + P.aggro * 150 ||
			Math.hypot(br.seen.x - t.x, br.seen.y - t.y) < 100
		) {
			br.ignore.set(cur, br.clock + 400);
			cur = null;
		}
	}

	// 戦う相手：近くて、弱っていて、勝てそうで、ほかのCPUがまだ狙っていない相手
	let best: Tank | null = null;
	let bs = Number.POSITIVE_INFINITY;
	for (const e of vis) {
		if (e.shield > 0) continue;
		if ((br.ignore.get(e) ?? 0) > br.clock && e !== shooter) continue;
		const d = dist(e);
		const k = br.known.get(e);
		const noticed =
			e === shooter ||
			e === cur ||
			d < 280 ||
			(k !== undefined && br.clock - k.first >= P.notice);
		if (!noticed) continue;
		const ratio = power(e) / me;
		if (ratio > 1.6 && e !== shooter && e !== cur) continue;
		// レベルの低い相手は、倒しても得るものが少ないので近くにいるときだけ
		if (t.level >= 25 && e.level < 12 && d > 420 && e !== shooter) continue;
		let s =
			d / 500 +
			e.hp / e.maxHp +
			ratio * 1.4 -
			Math.log10(1 + e.score) * 0.25 +
			crowd(w, t, e) * 0.9 +
			noise(t.id, e.id) * 0.8;
		if (e === shooter) s -= 1.2;
		if (e === cur) s -= 1;
		if (s < bs) {
			bs = s;
			best = e;
		}
	}
	if (best && hpk > P.retreat + 0.1) {
		// 図形集めの途中なら、近いか撃たれたときだけ相手をする
		const eager =
			best === cur ||
			best === shooter ||
			br.mode === "fight" ||
			dist(best) < 300 + 500 * P.aggro;
		if (eager) {
			if (best !== br.target) {
				br.vx = best.vx * 0.5;
				br.vy = best.vy * 0.5;
			}
			br.mode = "fight";
			br.target = best;
			br.lost = 0;
			br.seen = { x: best.x, y: best.y, f: br.clock };
			br.vx += (best.vx - br.vx) * P.vel;
			br.vy += (best.vy - br.vy) * P.vel;
			return;
		}
	}
	if (cur) {
		// 見失った相手を追い続ける
		br.mode = "fight";
		br.target = cur;
		return;
	}

	br.mode = "farm";
	br.target = null;
	if (!br.shape || br.shape.dead || Math.random() < 0.3)
		br.shape = pickShape(t, w, view);
};

/** 集める図形：点数が高く近いもの */
const pickShape = (t: Tank, w: World, view: number): Shape | null => {
	let best: Shape | null = null;
	let bs = 0;
	const lowHp = t.hp / t.maxHp < 0.5;
	for (const b of w.near(t.x, t.y, view * 0.8)) {
		if (!(b instanceof Shape) || b.dead || b.crasher) continue;
		if (b.nest && (t.level < 28 || lowHp)) continue;
		if (b.type === "alpha" && (t.level < 38 || t.def.noGun)) continue;
		const d = Math.hypot(b.x - t.x, b.y - t.y);
		const v = (b.type === "alpha" ? 600 : b.xp) / (d + 150) ** 1.15;
		if (v > bs && w.clear(t.x, t.y, b.x, b.y)) {
			bs = v;
			best = b;
		}
	}
	return best;
};

/**
 * ドローンで攻める。
 * ふだんは相手の少し先を狙う（ドローンはカーソルで止まるので、先を狙うと当たり続ける）。
 * ときどき相手の位置から散らして（離す）、まわりから一斉に戻す（はさみうち）。
 */
const droneAttack = (t: Tank, e: Tank, br: Brain, w: World): boolean => {
	const p = guess(t, br, 4.5);
	const ahead = 40;
	const v = Math.hypot(br.vx, br.vy);
	const ax = p.x + (v > 0.3 ? (br.vx / v) * ahead : 0);
	const ay = p.y + (v > 0.3 ? (br.vy / v) * ahead : 0);

	br.clawT--;
	let close = 0;
	for (const s of w.shots)
		if (
			s.owner === t &&
			s.droneLike &&
			s.ctl &&
			!s.dead &&
			Math.hypot(s.x - e.x, s.y - e.y) < 160
		)
			close++;
	if (
		br.clawT < -200 &&
		close >= Math.max(3, t.drones * 0.6) &&
		Math.random() < 0.03
	)
		br.clawT = 12;
	if (br.clawT > 0) {
		aim(t, br, e.x, e.y);
		t.repel = true;
		return false;
	}
	aim(t, br, ax, ay);
	return true;
};

/** 飛んでくる弾とドローンをよける向き。気づかなかった弾は数えない */
const dodge = (t: Tank, w: World, br: Brain): [number, number] => {
	const P = br.p;
	let ox = 0;
	let oy = 0;
	for (const b of w.near(t.x, t.y, 520)) {
		if (!(b instanceof Shot) || b.dead || b.team === t.team) continue;
		if (noise(b.id, t.id) + 0.5 > P.dodge) continue;
		const px = t.x - b.x;
		const py = t.y - b.y;
		const vx = b.vx - t.vx * 0.5;
		const vy = b.vy - t.vy * 0.5;
		const vv = vx * vx + vy * vy;
		if (vv < 0.5) continue;
		// いちばん近づく時間と距離
		const tc = (px * vx + py * vy) / vv;
		if (tc < 0 || tc > P.look) continue;
		const cx = px - vx * tc;
		const cy = py - vy * tc;
		const cd = Math.hypot(cx, cy);
		const safe = t.r + b.r + 14;
		if (cd > safe) continue;
		// 弾の進む線から離れる向き（真正面なら決めた側へ）
		let nx = cx;
		let ny = cy;
		let nl = cd;
		if (nl < 1) {
			const vl = Math.sqrt(vv);
			nx = (-vy / vl) * br.strafe;
			ny = (vx / vl) * br.strafe;
			nl = 1;
		}
		const k =
			((safe - cd) / safe + 0.4) *
			(b.dmg / 10 + 0.6) *
			(1 - tc / (P.look + 10));
		ox += (nx / nl) * k;
		oy += (ny / nl) * k;
	}
	return [ox, oy];
};
