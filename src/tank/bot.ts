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
// - 敵のドローンが群れで来たら下がり、近いものは撃ち落とす。持ち主が見えれば本体を狙う。
// - 人のくせ：集めている間に自動で回す人、倒したあと回って喜ぶ人、撃ってきた相手を根に持つ人、
//   弱った相手を横取りする人がいる。
//
// 戦い方の型（Style）
// - 達人（名前の決まった常連）：巨砲使い・ドローン使い・読みの達人
// - タックラー：矢印の向きを頼りに1位をどこからでも追う
// - 低レベルの突進者：体当たりに振り、レベルの高い戦車へ捨て身で突っこむ

import { DUEL } from "./matchup";
import { makeName, type NameOrigin } from "./names";
import {
	allied,
	betray,
	camperOf,
	matesOf,
	type Role,
	roleOf,
	squadOf,
	traitorOf,
} from "./squad";
import { FRICTION, UNIT, VEL } from "./stats";

export type { NameOrigin };

import { type Barrel, TANK, TIER_LEVEL, upgradesFor } from "./tanks";
import {
	BULLET_LIFE,
	bulletDist,
	CELL,
	GUARD,
	HALF,
	MAZE_HALF,
	NEST,
	Shape,
	Shot,
	type Tank,
	type World,
} from "./world";

/**
 * 戦い方の型。
 * - cannon：巨砲使い。装填のすんだ一発を温存し、よけきれない間合いまで詰めてから撃つ。装填中は下がる
 * - overlord：ドローン使い。群れの位置から先読みして通り抜けるように当て、はさみうちにし、近い相手には盾にする
 * - seer：読みの達人。見えなくなった相手の位置を、動きと飛んでくる弾からさかのぼって読み、画面の外へ撃ちこむ
 * - tackler：1位を狙う。矢印の向きを頼りにどこからでも向かい、体当たりする
 * - rammer：低レベルの突進者。体当たりに振り、自分よりずっと高いレベルの戦車へ逃げずに突っこむ
 */
export type Style =
	| "normal"
	| "cannon"
	| "overlord"
	| "seer"
	| "tackler"
	| "rammer";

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
	// 達人（MASTERS）はサーバーの強さより2段上。3：ふつうのサーバー、4：つよいサーバー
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
	{
		react: 4,
		notice: 10,
		aimK: 0.24,
		aimD: 0.72,
		turn: 0.36,
		wobble: 0.007,
		lead: [0.98, 1.02],
		vel: 0.95,
		dodge: 0.98,
		look: 60,
		tap: 3,
		retreat: [0.3, 0.42],
		aggro: [0.8, 1],
		strafe: 1,
		lapse: 0.001,
		spray: 0,
		grow: 10,
	},
	// レジェンド（MASTERS の legend）。サーバーに関係なくこの腕前
	{
		react: 3,
		notice: 7,
		aimK: 0.28,
		aimD: 0.75,
		turn: 0.42,
		wobble: 0.004,
		lead: [0.99, 1.01],
		vel: 1,
		dodge: 1,
		look: 70,
		tap: 2,
		retreat: [0.28, 0.4],
		aggro: [0.85, 1],
		strafe: 1,
		lapse: 0.0005,
		spray: 0,
		grow: 7,
	},
	// チーター（MASTERS の cheat）。エイムボットで狙いはずれず、自動でよけ、気も抜けない
	{
		react: 2,
		notice: 1,
		aimK: 1,
		aimD: 1,
		turn: Math.PI,
		wobble: 0,
		lead: [1, 1],
		vel: 1,
		dodge: 1,
		look: 90,
		tap: 1,
		retreat: [0.25, 0.35],
		aggro: [0.9, 1],
		strafe: 1,
		lapse: 0,
		spray: 0,
		grow: 1,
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
	/** 図形を集める間、自動で回す */
	spin: boolean;
	/** 倒したあと回って喜ぶ */
	party: boolean;
	/** 弱った相手を横取りしにいく */
	vulture: boolean;
	/** 撃ってきた相手を根に持つ強さ（0〜1） */
	grudge: number;
}

const persona = (L: Level, master = false): Persona => {
	const v = (x: number, k = 0.25) => x * (1 - k + Math.random() * 2 * k);
	const pick = ([a, b]: Range2) => a + Math.random() * (b - a);
	return {
		react: Math.max(3, Math.round(v(L.react))),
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
		spin: Math.random() < (master ? 0.05 : 0.2),
		party: Math.random() < 0.35,
		vulture: Math.random() < (master ? 0.5 : 0.25),
		grudge: 0.3 + Math.random() * 0.7,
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
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [3, 5, 4, 6, 7, 1, 0, 2],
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
		// 装填で子分の弾の数と子分の出る速さが上がる（原作wiki）。
		// 移動は削らない（人と戦わせると、移動3は5よりはっきり負けた。台本では差が出ない）
		build: [0, 0, 0, 7, 7, 7, 7, 5],
		order: [6, 3, 5, 4, 7, 1, 0, 2],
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

/**
 * 人ごとの個性。戦い方（Style）や腕前とは別に、どこで何をしたがるかのくせ
 * - camper：芋。チーム戦は自陣のそば、ほかは隅から離れない
 * - passive：消極的。撃ってきた相手としか戦わない
 * - coward：臆病。すぐ逃げる
 * - berserker：突っこみ屋。強い相手にも挑み、なかなか逃げない
 * - bully：弱い者いじめ。レベルの低い相手ばかり狙う
 * - farmer：図形集め一筋。よほど近くないと戦わない
 * - nester：巣（真ん中の五角形）に住みつく
 * - longshot：遠くから撃つ
 * - rusher：近くまで詰める
 * - spammer：ずっと撃ちっぱなし
 * - afk：ときどき手を離して止まる
 * - explorer：図形より歩き回るのが好き
 * - friendly：FFAで近くの人についていき、撃たれるまで撃たない
 * - escort：チーム戦で強い味方にくっつく
 * - vulture：弱った相手を横取りしにいく
 * - grudger：撃ってきた相手をいつまでも追う
 */
export type Quirk =
	| "none"
	| "camper"
	| "passive"
	| "coward"
	| "berserker"
	| "bully"
	| "farmer"
	| "nester"
	| "longshot"
	| "rusher"
	| "spammer"
	| "afk"
	| "explorer"
	| "friendly"
	| "escort"
	| "vulture"
	| "grudger";
const QUIRKS: [Quirk, number][] = [
	["none", 10],
	["camper", 3],
	["passive", 3],
	["coward", 2],
	["berserker", 2],
	["bully", 2],
	["farmer", 3],
	["nester", 1],
	["longshot", 2],
	["rusher", 2],
	["spammer", 2],
	["afk", 1.5],
	["explorer", 1.5],
	["friendly", 1.5],
	["escort", 1.5],
	["vulture", 1.5],
	["grudger", 1.5],
];
const rollQuirk = (): Quirk => {
	let r = Math.random() * QUIRKS.reduce((a, [, w]) => a + w, 0);
	for (const [q, w] of QUIRKS) {
		r -= w;
		if (r <= 0) return q;
	}
	return "none";
};
/** 個性に合わせて、くせの数字を寄せる */
const tweak = (p: Persona, q: Quirk): void => {
	if (q === "coward") p.retreat = Math.min(0.7, p.retreat + 0.18);
	if (q === "berserker") {
		p.retreat = Math.max(0.06, p.retreat - 0.15);
		p.aggro = 1;
	}
	if (q === "farmer" || q === "camper") p.aggro *= 0.35;
	if (q === "bully") p.aggro = Math.min(1, p.aggro + 0.3);
	if (q === "rusher") {
		p.dist *= 0.65;
		p.aggro = Math.min(1, p.aggro + 0.3);
	}
	if (q === "longshot") p.dist *= 1.4;
	if (q === "spammer") p.spray = true;
	if (q === "vulture") p.vulture = true;
	if (q === "grudger") p.grudge = 1;
};
/** 逃げだす強さの倍率（小さいほどすぐ逃げる） */
const FEAR: Partial<Record<Quirk, number>> = { coward: 0.6, berserker: 2.5 };
/** 挑む相手の強さの倍率 */
const BRAVE: Partial<Record<Quirk, number>> = {
	coward: 0.6,
	berserker: 1.8,
	farmer: 0.8,
	camper: 0.8,
};

/**
 * レジェンドの立ち回りの数字。scripts/tank-train.ts（pnpm tank-train tune）でCPU同士を戦わせて選ぶ
 */
export const TUNE = {
	/** 弾よけの重み（回りこみより優先する強さ） */
	dodgeK: 2.5,
	/** ドローン使い：敵のドローンの群れがこの距離まで来たら逃げる */
	kite: 380,
	/** ドローン使い：敵がドローン使いのときの間合い */
	vsDrone: 560,
	/**
	 * ドローン使い：弾を撃つ敵への間合い。遠くから送るとドローンが着く前に撃ち落とされ、
	 * 本体も流れ弾で少しずつ削られて、長い試合で負ける
	 */
	vsGun: 500,
	/** Overlord：敵が Factory のときの間合いと、子分から逃げはじめる距離 */
	prefMinion: 1000,
	kiteMinion: 800,
	/** Factory：敵がドローン使いのときの間合いと、逃げはじめる距離 */
	facPref: 1400,
	facKite: 700,
	/** 逃げるときに壁から中央へ戻りはじめる近さ（端を1）と、戻る強さ */
	wallNear: 0.6,
	wallPush: 8,
	/** そろえたドローンで突っこみ続けるフレーム数 */
	dive: 300,
	/**
	 * 弾の戦車：敵のドローンがこの距離に入ったら、本体より先に撃ち落とす（0で撃たない）。
	 * 遠くのドローンまで撃つと本体へ撃つ間がなくなる（子分はすぐ補われる）
	 */
	gunR: 250,
	/** 入り乱れる戦場：逃げだす相手の強さ（自分との比）。scripts/tank-ffa.ts で選ぶ */
	fear: 1.0,
	/**
	 * 入り乱れる戦場：Lv40 以上の、体力が半分より多い相手から逃げだす強さ（自分との比）。
	 * 育ちきった相手は一度に体力の半分以上を削ってくるので、弱るまで自分からは挑まない。
	 * 原作の記録も、1m に4〜5時間かけて生き残るもの（LEGEND.md）
	 */
	fearTop: 0.6,
	/** 入り乱れる戦場：用意ができていて相手が1人なら、育ちきった元気な相手にも挑む（0で挑まない） */
	gate: 1,
	/** 入り乱れる戦場：戦いをやめて回復を待つ体力 */
	rest: 0.7,
	/** 入り乱れる戦場：この強さ（自分との比）より上の敵が2人いたら離れる */
	pair: 0.6,
	/** 入り乱れる戦場：相手より体力の割合がこれだけ少なくなったら引く */
	trade: 0.15,
	/** 入り乱れる戦場：体力の多い相手で、この強さ（自分との比）より上には自分から挑まない */
	even: 0.5,
	/**
	 * 入り乱れる戦場：体力がこの割合以上なら、体力の多い互角の相手にも自分から挑む（0で挑まない）。
	 * 人の記録では、体力8割以上ならLv45にも寄っていき、それ未満では大物から離れて小物を狩る
	 */
	bold: 0,
	/** 入り乱れる戦場：この体力を切ったら、図形も集めずに隠れて回復を待つ */
	hide: 0.5,
	/**
	 * 入り乱れる戦場：ドローン使いの、弾を撃つ敵への間合い。1対1（vsGun）より遠くに置く。
	 * 撃ち合いの流れ弾や横からの弾で本体が削られる
	 */
	crowdGun: 950,
	/**
	 * 入り乱れる戦場：Lv45 で体力があり、Lv38 以上の敵が見えないときは、図形より敵を探して地図の中ほどを回る。
	 * 拾う図形はこの距離まで（0で回らない）。人の 4 Teams の記録では、敵の見えない時間が
	 * レジェンドの半分ほどで、陣地からも巣からも離れた中ほどの輪を回っていた（LEGEND.md）
	 */
	hunt: 350,
	/** 入り乱れる戦場：巣のふちからこの距離より内へは、外へ押し返されるように動く（0で押さない） */
	ringIn: 1300,
	/** 弾よけ：行きたい向きから外れる損（大きいほど、よけるより行きたい向きを選ぶ） */
	weaveOff: 0.6,
	/**
	 * 入り乱れる戦場：追ってくる1人に撃ち返す、相手の体力の割合の余裕（相手が自分＋これ未満なら）。0で撃ち返さない
	 */
	turn: 0.3,
	/** 入り乱れる戦場：戦っていない危ない相手から取る間合いの倍率（0で取らない） */
	stand: 1,
	/** ドローン使い：この距離より内へ寄ってくる戦車は、ドローンを戻して先に止める（0で止めない） */
	guard: 520,
	/** ドローン使い：群れを相手の横へ回りこませるときの、相手からの距離（0で回りこまない） */
	flank: 0,
	/** ドローン使い：回りこむ角度（相手から見て、自分のいる向きからどれだけ横へ） */
	flankA: 1.25,
	/** 入り乱れる戦場：ドローン使いが、敵のドローンの群れをこの距離から自分のドローンで受ける（0で受けない） */
	shield: 900,
	/** 入り乱れる戦場：敵のドローンの群れに気づく距離 */
	swarmSee: 850,
	/** 入り乱れる戦場：ドローン使いの、大砲への間合い */
	crowdCannon: 820,
	/** 入り乱れる戦場：弾の戦車が、この距離より内へ突っこんでくる戦車を先に撃つ（0で撃たない） */
	rush: 650,
	/** 突っこんでくると見なす、近づく速さ（1フレームあたり） */
	rushV: 3,
	/** 入り乱れる戦場：弾の戦車の、ドローン使いへの間合い（弾が届く範囲で。0でいつもの間合い） */
	farSwarm: 0,
	/** 入り乱れる戦場：弾の戦車が、ドローン使いと Skimmer を手ごわく見る倍率 */
	swarmFear: 1,
	/** 弾の戦車：この時間（フレーム）のうちに当たる敵のドローンを撃ち落とす（0で撃たない） */
	/** ドローン使い：戦っているあいだも、追ってくる突撃三角へドローンを戻すか（0 = 戻さない） */
	crashFight: 0,
	/** ドローン使い：相手が弱っていれば、そろうのを待たずにこの数から突っこむ（0 = 待つ） */
	weakDive: 0,
	/** 狙いを画面の中までに切るか（0 = 切らない。画面の外の相手にもドローンを届かせる） */
	cursor: 0,
	/** ドローン使い：狙いを手の遅れ・ゆれなしで置くか（1 = 置く） */
	droneAim: 0,
	/** レジェンドが見える広さ（人の画面の何倍か） */
	view: 1.6,
	/** ドローン使い：逃げながらドローンを追ってくる相手へ送る（手元のドローンがこの数以上のとき。0で盾にする） */
	fleeStrike: 6,
	/** 逃げ道の試算で、弾に当たる損の重み（体力の割合にかける） */
	fleeShot: 100,
	/** 格上の相手から離れはじめる距離 */
	shy: 1000,
	/** 逃げるとき、撃ってくる相手から見て横へ切り返す強さ（0で切り返さない）と、左右を入れかえる間隔 */
	juke: 0,
	jukeT: 40,
	/** 逃げ道を決めたあとにも、8方向の弾よけ（weave）をかける（0でかけない） */
	fleeWeave: 1,
	/** 逃げながら撃ち落とすドローンの近さ（0 で撃ち落とさない） */
	fleeGun: 0,
	/** overlord・skimmer・battleship の手ごわさに掛ける数 */
	dread: 1,
	/** 逃げながら、撃ってきた相手の動く先をねらって撃ち返す（0 で相手のいまの位置へ撃つ） */
	fleeAim: 0,
	intercept: 0,
	/** ドローンを撃ち落とす間、群れの来る向きから下がる強さ */
	interceptBack: 2,
	/** 入り乱れる戦場：1対1の実測（matchup.ts）で、獲物には自分から挑み、危ない相手は避ける（0で使わない） */
	duel: 1,
};
export type Tune = typeof TUNE;
/** CPUごとに数字を変えるとき（tank-train） */
export const presetTune = new WeakMap<Tank, Tune>();

class Brain {
	plan: Plan;
	tune: Tune = TUNE;
	/** 個性 */
	quirk: Quirk = "none";
	/** いたい場所と、そこから離れてよい距離（芋・巣・ついていく相手） */
	anchor: { x: number; y: number } | null = null;
	leash = 0;
	/** 放置して止まっている残りフレーム */
	afkT = 0;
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
	/** いたい場所へ戻っている途中 */
	homing = false;
	/** レジェンド：敵を探して地図を回っている */
	hunting = false;
	nav = { gx: 0, gy: 0, x: 0, y: 0, t: 0 };
	clawT = 0;
	/** レジェンド */
	legend = false;
	/** 飛ばす中間の戦車（MASTERS の hold） */
	hold: string[] = [];
	/** この段（0：初期、1・2：中間）の戦車のまま進化しない。-1 は最後まで進化する */
	stay = -1;
	/** チーター（エイムボット・ズームハック・自動回避） */
	cheat = false;
	/**
	 * レジェンドの立ち回り（ドローンのよけ方・攻め方・間合い）を使う。レジェンドと達人と、
	 * いちばん上の腕前（skill 2）のCPU。見える広さとカーソルの制限はレジェンドだけ
	 */
	sharp = false;
	/** 群れで突っこんでいる残りフレーム */
	diveT = 0;
	/** 群れを回りこませる側（0はまだ決めていない） */
	flankSide = 0;
	/** 見えている敵の数 */
	enemies = 0;
	/** 近くの敵のドローンの群れ（中心・数・持ち主） */
	swarm: { x: number; y: number; n: number; owner: Tank } | null = null;
	/** 撃ち落とす敵のドローン */
	guard: Shot | null = null;
	/** 根に持っている相手と、忘れる時刻 */
	grudge = new Map<Tank, number>();
	kills = 0;
	/** 倒したあと喜んで回る残りフレーム */
	partyT = 0;
	/** 休戦している相手と、終わる時刻。fake は近づいたら不意打ちするつもり */
	peace = new Map<Tank, { until: number; fake: boolean }>();
	/** 自分から合図した相手と時刻 */
	asked = new Map<Tank, number>();
	/** 砲身を振る・回す相手を見つけた（しはじめに1回だけ合図とみなす） */
	spinSeen = new Set<Tank>();
	/** 相手ごとに、最後に回し返した時刻 */
	answered = new Map<Tank, number>();
	/** 自分の合図が終わった時刻 */
	waveEnd = -9999;
	/** 回し返すまでの残りフレーム */
	replyT = 0;
	/** 撃たずに砲身を振るか回す残りフレーム（合図とその返事） */
	waveT = 0;
	/** 合図のしかた：振る（wag）ときの真ん中の向き。null は回す */
	waveBase: number | null = null;
	waveOn = false;
	/** 仲よくなった味方についていく。離れる時刻 */
	pal: Tank | null = null;
	palUntil = 0;
	palAnchor = false;
	saidAt = -9999;
	/** 組の仲間に、会ったときの合図をした */
	greeted = new Set<Tank>();
	/** いたい場所は組の仲間のそば */
	squadAnchor = false;
	constructor(
		readonly p: Persona,
		public style: Style,
		readonly master: boolean,
		path?: string[],
		build?: number[],
		sharp = false,
		plan?: Plan,
	) {
		// 型によって育て方を決める（達人は決まった戦車）
		const key = path?.join();
		const fit = (plan ? [plan] : PLANS).filter((q) =>
			key
				? q.path.join() === key
				: style === "tackler"
					? q.path.includes("booster") || q.path.includes("fighter")
					: style === "rammer"
						? q.path[0] === "smasher"
						: true,
		);
		const pool = fit.length ? fit : PLANS;
		const sum = pool.reduce((a, q) => a + q.weight, 0);
		let r = Math.random() * sum;
		this.plan = pool[0];
		for (const q of pool) {
			r -= q.weight;
			if (r <= 0) {
				this.plan = q;
				break;
			}
		}
		if (build) this.plan = { ...this.plan, build };
		// うまいCPUは、ドローン使いと巨砲を達人と同じ立ち回りで使う
		const last = this.plan.path.at(-1) ?? "";
		if (sharp && style === "normal" && !master) {
			if (last === "overlord" || last === "factory") this.style = "overlord";
			if (last === "annihilator" || last === "hybrid") this.style = "cannon";
		}
		// 先に上げる順に、1段ずつ順番に積む
		this.seq = [];
		for (let lv = 1; lv <= 10; lv++)
			for (const i of this.plan.order)
				if (this.plan.build[i] >= lv) this.seq.push(i);
	}
}

const brains = new WeakMap<Tank, Brain>();

/** 確かめ用：そのCPUの戦い方を、はじめて考える前に決めておく */
export const presetStyle = new WeakMap<Tank, Style>();
/** 確かめ用：そのCPUの戦い方 */
export const styleOf = (t: Tank): Style | null => brains.get(t)?.style ?? null;
/** CPU のいまの動き（集める・戦う・逃げる）。人なら null */
export const modeOf = (t: Tank): string | null => {
	const br = brains.get(t);
	if (!br) return null;
	return br.mode === "farm" && br.hunting ? "hunt" : br.mode;
};
export const brainOf = (t: Tank) => brains.get(t);
/** 確かめ用：そのCPUの強化を、はじめて考える前に決めておく */
export const presetBuild = new WeakMap<Tank, number[]>();
/** 確かめ用：そのCPUの個性を、はじめて考える前に決めておく */
export const presetQuirk = new WeakMap<Tank, Quirk>();
/** 確かめ用：そのCPUの個性 */
export const quirkOf = (t: Tank): Quirk | null => brains.get(t)?.quirk ?? null;

/**
 * 頭一つ抜けて強い常連（達人）。名前ごとに決まった戦車と戦い方があり、サーバーの強さより2段上の腕前で動く。
 * legend はさらに上のレジェンド。どのサーバーでもいちばん上の腕前で、めったに来ない
 */
/**
 * ドローン使いのレジェンドの数字。人の 4 Teams の Overlord は、体力が多ければ Lv45 にも
 * 600〜800 の間合いで向かっていき、出会った Lv45 の7割を倒していた（LEGEND.md）。
 * 体力6割以上なら互角の相手にも挑み、少し格上（相性こみで1.6倍まで）からも逃げず、
 * 弾の戦車にもドローンが届きやすい500まで寄る。弾の戦車のレジェンドで同じにすると点が下がった
 */
const BOLD_DRONE: Partial<Tune> = {
	bold: 0.6,
	fear: 1.6,
	even: 9,
	crowdGun: 500,
};
/**
 * 弾の戦車のレジェンド：体力8割以上なら、育ちきった元気な相手にも自分から挑み、少し格上からも逃げない。
 * 1対1なら Lv45 のCPUの5〜8割を40秒で倒し、落ちるのは数％（scripts/tank-lab.ts）。
 * 逃げても足は同じで背中を撃たれるだけなので、挑まないほうがよく落ちていた（LEGEND.md）
 */
const BOLD_GUN: Partial<Tune> = {
	bold: 0.8,
	fear: 1.6,
	fearTop: 1.6,
	even: 9,
};
interface Master {
	style: Style;
	path: string[];
	legend?: boolean;
	/**
	 * チーター。ごくまれに来る。狙いが一瞬で相手に吸いつき（エイムボット）、
	 * 人の画面の倍より広く見え（ズームハック）、弾はぜんぶよける。動きが機械的なので見ればわかる
	 */
	cheat?: boolean;
	/** 訓練場（1対1）での強化。入り乱れる戦場では、逃げ足と体力を残したいつもの強化にする */
	build?: number[];
	/**
	 * 入り乱れる戦場での強化（省くといつもの強化）。ドローン使いは本体に体力と体当たりを振る。
	 * 体力0だと、遠くからの流れ弾や近づいた敵のドローンで本体がすぐ落ちる（tank-ffa で比べた）
	 */
	crowdBuild?: number[];
	/** この人だけ変える数字（TUNE に上書き） */
	tune?: Partial<Tune>;
	/**
	 * 飛ばす中間の戦車。次の段を選べるレベルまで前の戦車のまま育ち、そこで続けて進化する。
	 * 人の記録では、Overseer（ドローン4機）を使わず Sniper のまま Lv45 まで戦車を倒して育ち、
	 * Overseer・Overlord と一気に進化していた（LEGEND.md）
	 */
	hold?: string[];
	/** この段の戦車のまま進化しない（初期・中間の戦車の記録を持つレジェンド） */
	stay?: number;
	/** 育て方（省くと path に合う PLANS から選ぶ） */
	plan?: Plan;
	/** 戦うときに保つ距離（省くと育て方のもの） */
	dist?: number;
}
const MASTERS: Record<string, Master> = {
	"★彡Raiden彡★": {
		style: "cannon",
		path: ["machine", "destroyer", "annihilator"],
	},
	"[RT] Vortex": { style: "cannon", path: ["machine", "destroyer", "hybrid"] },
	ωσlf: { style: "overlord", path: ["sniper", "overseer", "overlord"] },
	Ҝiro: { style: "overlord", path: ["sniper", "overseer", "overlord"] },
	"ΣΧ Zephyr": { style: "seer", path: ["sniper", "assassin", "ranger"] },
	ʀᴇᴀᴘᴇʀ: { style: "seer", path: ["sniper", "hunter", "predator"] },
	Mirage: { style: "seer", path: ["sniper", "assassin", "stalker"] },
	// チーター。弾がまっすぐ飛ぶ戦車ほどエイムボットが効く
	"AIMBOT v3": {
		style: "normal",
		path: ["twin", "triple", "penta"],
		cheat: true,
	},
	ʜᴀᴄᴋᴇʀ: {
		style: "seer",
		path: ["sniper", "assassin", "ranger"],
		cheat: true,
	},
	"zoom hack lol": {
		style: "cannon",
		path: ["machine", "destroyer", "annihilator"],
		cheat: true,
	},
	"Diep.io Bot": {
		style: "normal",
		path: ["flank", "quad", "octo"],
		cheat: true,
	},
};
/**
 * 原作の FFA の記録（戦車・持ち主・点）。WRA の記録表の写し
 * （Road6943/Diep-World-Records-Racing-Bar-Chart の record_histories.json。2021年4月まで）。
 * レジェンドは、その戦車の記録を持つ人の名前で入ってきて、その戦車を使う。
 * 同じ人がいくつも記録を持っていれば、入るたびにそのどれかを使う
 */
export const RECORDS: [tank: string, name: string, score: number][] = [
	["annihilator", "JASON", 2623133],
	["assassin", "Hades", 1155333],
	["auto3", "Knockout", 1055908],
	["auto5", "Unknown User☯", 2257544],
	["autogunner", "[BP]𝒯ribulations", 3150258],
	["autosmasher", "Bumper Car", 1276086],
	["autotrapper", "JB Colombia", 1069107],
	["basic", "JB Colombia", 1081113],
	["battleship", "⚡Baller⚡", 1226641],
	["booster", "exo", 3396346],
	["destroyer", "Wadjet", 1446382],
	["factory", "Selfkiller", 3257309],
	["fighter", "😲SurpriseYT", 3911096],
	["flank", "Deimos", 1523036],
	["gunner", "FOFFY", 1391211],
	["gunnertrapper", "Oblivion", 2163031],
	["hunter", "Mipha", 1000369],
	["hybrid", "lagbreaker", 3084274],
	["landmine", "Relentless", 1300171],
	["machine", "JB Colombia", 2119560],
	["manager", "JB Colombia", 2255780],
	["megatrapper", "Stradpult", 504894],
	["necro", "JB Colombia", 1778102],
	["octo", "FɅllɆn", 2620550],
	["overlord", "αηιmαl", 4302151],
	["overseer", "Taco", 1839114],
	["overtrapper", "ShOrT GiRaFfE", 515908],
	["penta", "Potatoboi", 2909169],
	["predator", "unnamedsniper", 2248698],
	["quad", "Alberich", 1241530],
	["ranger", "JB Colombia", 1477346],
	["rocketeer", "♫Playful♫", 1829195],
	["skimmer", "An unnamed tank", 1350000],
	["smasher", "ElephantGiggle", 1112998],
	["sniper", "Akrasia", 1988233],
	["spiker", "BlazeKnight", 1500182],
	["sprayer", "exo", 3943911],
	["spread", "[MG]PRØ✔", 3455448],
	["stalker", "JB Colombia", 1033212],
	["stream", "nimdac", 1474080],
	["trapper", "agreengoldfish aka RYS", 440806],
	["triangle", "agreengoldfish aka RYS", 2149054],
	["tritrapper", "EMERS❂N", 1101225],
	["triple", "agreengoldfish aka RYS", 1386145],
	["tripletwin", "exo", 1929601],
	["triplet", "Unknown User☯", 2678930],
	["twin", "☢", 1974352],
	["twinflank", "Arsalan", 1224300],
];
/**
 * レジェンドの戦い方。戦車ごとに決める（強化・間合い・進化の順は戦車で違う）。
 * ここにない戦車は、戦車の種類から決めたふつうの形で動く
 */
const LEGEND_PLAY: Record<string, Partial<Master>> = {
	overlord: {
		style: "overlord",
		crowdBuild: [0, 2, 3, 7, 7, 7, 0, 7],
		tune: BOLD_DRONE,
		hold: ["overseer"],
	},
	factory: {
		style: "overlord",
		crowdBuild: [0, 2, 3, 7, 7, 7, 0, 7],
		tune: BOLD_DRONE,
		hold: ["overseer"],
	},
	// Overlord と同じ形で動かすと、落ちるまでが Manager は7分から110分、Overseer は8分から11分にのびた
	manager: {
		style: "overlord",
		crowdBuild: [0, 2, 3, 7, 7, 7, 0, 7],
		tune: BOLD_DRONE,
	},
	overseer: {
		style: "overlord",
		crowdBuild: [0, 2, 3, 7, 7, 7, 0, 7],
		tune: BOLD_DRONE,
	},
	// 挑む設定（BOLD_GUN）で、FFA の平均が2割以上のびた戦車（LEGEND.md）
	triplet: { tune: BOLD_GUN },
	sprayer: { tune: BOLD_GUN },
	twin: { tune: BOLD_GUN },
	// Skimmer だけは体力に振ったほうが落ちにくい（ほかの弾の戦車は弾の速さと足を削ると点が下がった）
	skimmer: { tune: BOLD_GUN, build: [0, 5, 0, 7, 7, 7, 7, 0] },
	penta: { tune: BOLD_GUN },
	auto5: { tune: BOLD_GUN },
	tripletwin: { tune: BOLD_GUN },
	gunnertrapper: { tune: BOLD_GUN },
	twinflank: { tune: BOLD_GUN },
	stream: { tune: BOLD_GUN },
	autogunner: { tune: BOLD_GUN },
	stalker: { tune: BOLD_GUN },
	machine: { tune: BOLD_GUN },
	quad: { tune: BOLD_GUN },
	battleship: { tune: BOLD_GUN },
	basic: { tune: BOLD_GUN },
	sniper: { tune: BOLD_GUN },
	// 読み撃ち（seer）や大砲の型（cannon）より、ふつうの撃ち合いのほうが点も生き残る長さも上だった
	// 推進砲の3戦車は、体当たりより弾に振って撃ち合うほうが点が3倍速い（LEGEND.md）
	triangle: {
		dist: 600,
		build: [0, 2, 3, 7, 7, 7, 7, 0],
		crowdBuild: [0, 2, 3, 7, 7, 7, 7, 0],
		tune: BOLD_GUN,
	},
	booster: {
		dist: 600,
		build: [0, 2, 3, 7, 7, 7, 7, 0],
		crowdBuild: [0, 2, 3, 7, 7, 7, 7, 0],
		tune: BOLD_GUN,
	},
	fighter: {
		dist: 600,
		build: [0, 2, 3, 7, 7, 7, 7, 0],
		crowdBuild: [0, 2, 3, 7, 7, 7, 7, 0],
		tune: BOLD_GUN,
	},
	assassin: { style: "normal" },
	// 大砲とレンジャーは、格上から離れはじめる距離を広げると落ちにくい（LEGEND.md）
	// Destroyer と Spread Shot は間合いを広げると落ちにくい（LEGEND.md）
	destroyer: { style: "normal", dist: 800, tune: { shy: 1400 } },
	spread: { dist: 650 },
	// Auto 3 は体力を捨てて移動に振りきると落ちにくい（LEGEND.md）
	auto3: {
		build: [0, 0, 0, 7, 7, 7, 5, 7],
		crowdBuild: [0, 0, 0, 7, 7, 7, 5, 7],
	},
	// Rocketeer は体力を捨てて弾と移動に振ると、点が1.5倍速い（LEGEND.md）
	rocketeer: {
		style: "normal",
		build: [0, 0, 0, 7, 7, 7, 7, 5],
		crowdBuild: [0, 0, 0, 7, 7, 7, 7, 5],
		tune: { shy: 1400 },
	},
	ranger: { tune: { shy: 1400 } },
	// 大砲のレジェンドは体当たりの強さと弾の速さに振る。ドローンが当たっても早く消せて、
	// 遠くの相手にも弾が届くまでの間によけられにくい（tank-train で比べて選んだ）
	hybrid: {
		style: "normal",
		dist: 600,
		build: [0, 0, 7, 7, 7, 5, 7, 0],
		tune: BOLD_GUN,
	},
	annihilator: {
		style: "normal",
		build: [0, 2, 5, 7, 7, 5, 7, 0],
		tune: { shy: 1400 },
	},
};
const LEGEND_STYLE: Partial<Record<Kind, Style>> = {
	cannon: "cannon",
	sniper: "seer",
};
/**
 * その戦車までの育て方。育ちきる戦車は PLANS のものをそのまま使う。
 * 初期・中間の戦車は、そこを通る育て方を途中で止める（強化と間合いはその戦車の系統のもの）
 */
const planFor = (id: string): Plan => {
	const full = PLANS.find((q) => q.path.at(-1) === id);
	if (full) return full;
	const via = PLANS.find((q) => q.path.includes(id)) ?? PLANS[0];
	return { ...via, path: via.path.slice(0, via.path.indexOf(id) + 1) };
};
/** その戦車を使うレジェンドの設定 */
const legendPlay = (id: string): Master => {
	const o = { ...LEGEND_PLAY[id], ...playTest };
	const base = planFor(id);
	const plan = o.dist !== undefined ? { ...base, dist: o.dist } : base;
	const tier = TANK[id].tier;
	return {
		style: LEGEND_STYLE[KIND[id] ?? "basic"] ?? "normal",
		path: plan.path,
		plan,
		legend: true,
		stay: tier < 3 ? tier : undefined,
		...o,
	};
};
/** 確かめ用：レジェンドの戦い方を上書きする（scripts/tank-ffa.ts の STYLE・DIST） */
export const playTest: Partial<Master> = {};
/** 確かめ用：そのレジェンドの戦車を、はじめて考える前に決めておく */
export const presetTank = new WeakMap<Tank, string>();
const picked = new WeakMap<Tank, Master>();
/**
 * なりすまし。順位表の上にいる人の名前と戦車をまねて入ってくる（main.ts の addFake）。
 * 腕前はまねた相手と関係なく、なりすます人のもの。ふつうの人が多いが、達人（pro）や
 * チーター（cheat）がなりすますこともある。
 * id はまねる戦車、stay はその戦車のまま進化しないか
 */
export const fakes = new WeakMap<
	Tank,
	{ id: string; stay: boolean; as?: "pro" | "cheat" }
>();
/** 達人・チーターがなりすましたときの戦い方（育ちきったときの戦車で決まる） */
const FAKE_STYLE: Record<string, Style> = {
	overlord: "overlord",
	factory: "overlord",
	annihilator: "cannon",
	hybrid: "cannon",
	ranger: "seer",
	predator: "seer",
	stalker: "seer",
};
/** そのCPUが達人なら、その設定 */
const masterOf = (t: Tank): Master | undefined => {
	if (fakes.has(t)) return undefined;
	const m = MASTERS[t.name];
	if (m) return m;
	let v = picked.get(t);
	if (v) return v;
	const ids = RECORDS.filter((r) => r[1] === t.name).map((r) => r[0]);
	const id = presetTank.get(t) ?? ids[Math.floor(Math.random() * ids.length)];
	if (!id || (!ids.length && !presetTank.has(t))) return undefined;
	v = legendPlay(id);
	picked.set(t, v);
	return v;
};
/** レジェンドの名前か */
export const isLegend = (name: string): boolean =>
	RECORDS.some((r) => r[1] === name);
const STRONG = Object.keys(MASTERS).filter(
	(n) => !MASTERS[n].legend && !MASTERS[n].cheat,
);
const CHEATS = Object.keys(MASTERS).filter((n) => MASTERS[n].cheat);
const LEGENDS = [...new Set(RECORDS.map((r) => r[1]))];
/** 初期・中間の戦車のまま進化しない人の割合と、止まる段（初期はまれ） */
const STAY_RATE = 0.05;
const STAY_TIERS = [0, 1, 1, 2, 2, 2];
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

/**
 * CPUの名前。mix はサーバーごとの「どこの人が多いか」の割合で、
 * 近い地域の名前ほど出やすい（書いていない地域は出ない。any はどこにでもいる名前）
 */
export const botName = (
	used: Set<string>,
	mix: Partial<Record<NameOrigin, number>>,
): string => {
	if (Math.random() < UNNAMED) return "";
	// チーターは同時に1人まで、レジェンドよりもまれ
	if (!CHEATS.some((n) => used.has(n)) && Math.random() < 0.006)
		return CHEATS[Math.floor(Math.random() * CHEATS.length)];
	// レジェンドは同時に1人まで、たまにしか来ない
	if (!LEGENDS.some((n) => used.has(n)) && Math.random() < 0.015)
		return RECORDS[Math.floor(Math.random() * RECORDS.length)][1];
	// 強い常連は同時に2人まで、ときどき入ってくる
	const pros = STRONG.filter((n) => !used.has(n));
	if (STRONG.length - pros.length < 2 && pros.length && Math.random() < 0.08)
		return pros[Math.floor(Math.random() * pros.length)];
	return makeName(pickOrigin(mix), used);
};
const pickOrigin = (mix: Partial<Record<NameOrigin, number>>): NameOrigin => {
	const all = Object.entries(mix) as [NameOrigin, number][];
	let r = Math.random() * all.reduce((a, [, w]) => a + w, 0);
	for (const [k, w] of all) {
		if (r < w) return k;
		r -= w;
	}
	return "any";
};
/** 達人の得意な戦車（達人でなければ null） */
export const masterTank = (name: string): string | null =>
	MASTERS[name]?.path.at(-1) ?? RECORDS.find((r) => r[1] === name)?.[0] ?? null;
const tunes = new Map<string, Tune>();
/** その人の数字（TUNE に MASTERS の tune を上書きしたもの） */
export const masterTune = (name: string, tank?: string): Tune => {
	const id = tank ?? RECORDS.find((r) => r[1] === name)?.[0];
	const o = MASTERS[name]?.tune ?? (id ? LEGEND_PLAY[id]?.tune : undefined);
	if (!o) return TUNE;
	const key = `${name}/${id}`;
	let v = tunes.get(key);
	if (!v) {
		v = { ...TUNE, ...o };
		tunes.set(key, v);
	}
	return v;
};
/** 強い常連か */
export const isPro = (name: string): boolean =>
	name in MASTERS || isLegend(name);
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

/** 体当たりで戦う戦車（見た目と、体当たりに振った強化で分かる） */
const rammy = (t: Tank): boolean =>
	t.def.id.includes("smasher") || !!t.def.noGun || t.stats[2] >= 6;

/** 撃ち合ったときの怖さ（体力が減っていても、撃つ力はそのまま残る） */
const bite = (t: Tank): number =>
	(t.level + 8) * (0.6 + (0.4 * t.hp) / t.maxHp) * (1 + t.def.tier * 0.18);

/**
 * 戦い方の型。相性を見るためのもの（LEGEND.md「相性」）
 * - drone：ドローン使い　factory：子分を出す　spread：弾をばらまく　cannon：大砲
 * - focus：まとまった弾　sniper：狙撃　trap：罠　ram：体当たり　basic：そのほか
 */
type Kind =
	| "drone"
	| "factory"
	| "spread"
	| "cannon"
	| "focus"
	| "sniper"
	| "trap"
	| "ram"
	| "basic";
const KIND: Record<string, Kind> = {
	overseer: "drone",
	overlord: "drone",
	necro: "drone",
	manager: "drone",
	overtrapper: "drone",
	battleship: "drone",
	factory: "factory",
	triple: "spread",
	penta: "spread",
	spread: "spread",
	octo: "spread",
	quad: "spread",
	twinflank: "spread",
	tripletwin: "spread",
	auto3: "spread",
	auto5: "spread",
	destroyer: "cannon",
	annihilator: "cannon",
	hybrid: "cannon",
	skimmer: "cannon",
	rocketeer: "cannon",
	twin: "focus",
	machine: "focus",
	gunner: "focus",
	triplet: "focus",
	stream: "focus",
	sprayer: "focus",
	autogunner: "focus",
	dualbarrel: "focus",
	shotgun: "focus",
	pelletshot: "focus",
	sniper: "sniper",
	assassin: "sniper",
	hunter: "sniper",
	ranger: "sniper",
	stalker: "sniper",
	predator: "sniper",
	trapper: "trap",
	tritrapper: "trap",
	gunnertrapper: "trap",
	megatrapper: "trap",
	autotrapper: "trap",
};
const kindOf = (t: Tank): Kind => {
	const k = KIND[t.def.id];
	if (k === "drone" || k === "factory" || k === "cannon") return k;
	return rammy(t) ? "ram" : (k ?? "basic");
};
/**
 * 相性：自分の型（外）から見た、相手の型（内）の手ごわさ。1がふつうで、大きいほど苦手。
 * 原作wiki の各戦車の得意・苦手をもとに、人の記録と食い違うところは人の記録に合わせた
 * （人の Overlord は Ranger・Mega Trapper・Triple・Stalker にはほぼ必ず寄り、Destroyer からは離れた）
 */
const MATCH: Partial<Record<Kind, Partial<Record<Kind, number>>>> = {
	drone: {
		// ドローン使いどうしは、群れが本体に届いたほうが一度に半分以上削られる。
		// シミュレーションで、レジェンドの Overlord の落ち方の半分近くがドローン使い（Overlord・Battleship）だった
		drone: 1.3,
		spread: 1.05,
		cannon: 1.2,
		ram: 1.2,
		factory: 1.15,
		sniper: 0.75,
		trap: 0.75,
		focus: 0.85,
		basic: 0.8,
	},
	factory: { spread: 0.85, drone: 0.9, ram: 1.2, cannon: 1.1 },
	spread: {
		focus: 1.3,
		sniper: 1.2,
		cannon: 1.2,
		factory: 1.25,
		drone: 0.8,
		ram: 0.9,
		basic: 0.9,
	},
	cannon: {
		focus: 1.25,
		drone: 1.25,
		sniper: 1.2,
		spread: 0.85,
		trap: 0.8,
		ram: 0.8,
		basic: 0.85,
	},
	focus: { spread: 0.8, drone: 1.15, cannon: 1.2 },
	sniper: { spread: 0.85, cannon: 0.85, drone: 1.25, ram: 1.2 },
	trap: { ram: 0.8, cannon: 1.2, sniper: 1.2, focus: 1.15 },
	ram: { cannon: 1.25, focus: 1.2, trap: 1.25, sniper: 0.85 },
};
/**
 * 戦車ごとに上乗せする手ごわさ。Skimmer の回る弾はドローンの群れをまとめて削り、
 * 逃げても遠くまで届く（シミュレーションで、出会う Lv45 の6%なのにレジェンドの死因の2割だった）
 */
const MATCH_DEF: Partial<Record<Kind, Record<string, number>>> = {
	drone: { skimmer: 1.2 },
	factory: { skimmer: 1.2 },
};
/** レジェンドがいちばん落とされる相手（落ちた376回のうち145回）。`dread` で手ごわさを上乗せする */
const DREAD = new Set(["overlord", "skimmer", "battleship"]);
/** 相手 e が自分 t にとってどれだけ手ごわいか */
const match = (t: Tank, e: Tank): number => {
	const k = KIND[t.def.id] ?? "basic";
	const dread = DREAD.has(e.def.id) ? (brains.get(t)?.tune.dread ?? 1) : 1;
	return (MATCH[k]?.[kindOf(e)] ?? 1) * (MATCH_DEF[k]?.[e.def.id] ?? 1) * dread;
};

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
	// 初期・中間の戦車のまま戦う人は、決めた段より先へ進化しない
	if (!ups.length || (br.stay >= 0 && t.def.tier >= br.stay)) {
		br.evolveAt = -1;
		return;
	}
	if (!now && br.evolveAt < 0) {
		br.evolveAt = br.clock + 40 + Math.random() * 160;
		return;
	}
	if (now || br.clock >= br.evolveAt) {
		const want = ups.find((u) => br.plan.path.includes(u.id));
		// 弱い中間の戦車は飛ばす：次の段を選べるレベルまで、いまの戦車のまま育つ
		if (
			want &&
			br.hold.includes(want.id) &&
			t.level < (TIER_LEVEL[TANK[want.id].tier + 1] ?? 0)
		) {
			br.evolveAt = -1;
			return;
		}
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
			x.kind === "rocket" ||
			x.kind === "glider" ||
			x.kind === "firework",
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

/** 主砲の弾が d 先へ届くまでのフレーム（撃った直後は速く、だんだん遅くなるのを計算する） */
const flight = (t: Tank, d: number): number => {
	const b = mainBarrel(t);
	const acc = t.n.bulletAcc * (b?.spd ?? 1);
	const life = BULLET_LIFE * (b?.life ?? 1);
	const d0 = Math.max(0, d - t.r * (b?.len ?? 1.9));
	if (bulletDist(acc, life) < d0) return life;
	let lo = 0;
	let hi = life;
	for (let i = 0; i < 14; i++) {
		const m = (lo + hi) / 2;
		if (bulletDist(acc, m) < d0) lo = m;
		else hi = m;
	}
	return hi;
};

/** 相手のいまの位置の見積もり（見えない間も、最後に見た動きを2.5秒ぶんまで延ばす） */
const whereNow = (br: Brain): { x: number; y: number } => {
	const age = Math.min(150, br.clock - br.seen.f);
	return {
		x: clamp(br.seen.x + br.vx * age, -HALF, HALF),
		y: clamp(br.seen.y + br.vy * age, -HALF, HALF),
	};
};

/** 達人の読み：弾が飛ぶ時間をきっちり計って、相手の動く先を狙う */
const predict = (t: Tank, br: Brain): { x: number; y: number } => {
	const p = whereNow(br);
	let x = p.x;
	let y = p.y;
	for (let k = 0; k < 3; k++) {
		const T = flight(t, Math.hypot(x - t.x, y - t.y)) * br.p.lead;
		x = p.x + br.vx * T;
		y = p.y + br.vy * T;
	}
	return { x, y };
};

/** 巨砲（装填の長い大きな一発）なら、その砲 */
const bigGun = (t: Tank): Barrel | null => {
	const b = mainBarrel(t);
	return b && !b.kind && (b.reload ?? 1) >= 2.5 ? b : null;
};

/**
 * 巨砲の一発がよけきれない距離か。相手が撃たれたのを見てからよけ始め（0.2秒）、
 * 止まった状態から横へ全力で動いても、弾の幅から出られなければ当たる
 */
const sureShot = (
	t: Tank,
	e: Tank,
	b: Barrel,
	d: number,
	slack = 1,
): boolean => {
	const run = Math.max(0, flight(t, d) - 12);
	const side =
		e.n.speed * (run - (FRICTION * (1 - FRICTION ** run)) / (1 - FRICTION));
	const hit = e.r + b.w * t.r * 0.5 * (b.size ?? 1);
	return side < hit * slack;
};

/**
 * レジェンドの巨砲は、よけきれない距離の2.5倍の遠さから撃つ。
 * 弾の戦車は600〜900の間合いを保つので、よけきれない距離まで待つと一発も撃てずに削られる
 */
const LEGEND_SLACK = 2.5;

/** 巨砲がよけきれない、いちばん遠い距離 */
const sureDist = (t: Tank, e: Tank, b: Barrel, slack = 1): number => {
	let d = t.r + e.r + 60;
	while (d < 1400 && sureShot(t, e, b, d + 20, slack)) d += 20;
	return d;
};

/** 矢印で向きが分かる1位（自分か味方なら null） */
const leaderOf = (t: Tank, w: World): Tank | null => {
	let best: Tank | null = null;
	for (const o of w.tanks)
		if (!o.dead && (!best || o.score > best.score)) best = o;
	return best && best !== t && best.team !== t.team ? best : null;
};

/**
 * 見えない相手の位置を、見えている弾からさかのぼって読む（弾の向きと飛んだ距離から、撃った場所が分かる）。
 * 返り値は撃った場所と、そのときの時刻
 */
const readShots = (
	t: Tank,
	w: World,
	br: Brain,
	e: Tank,
	view: number,
): { x: number; y: number; f: number } | null => {
	let best: Shot | null = null;
	for (const b of w.near(t.x, t.y, view)) {
		if (!(b instanceof Shot) || b.owner !== e || b.dead || b.droneLike)
			continue;
		if (b.speed <= 0) continue;
		if (!best || b.age < best.age) best = b;
	}
	if (!best) return null;
	const back = bulletDist(best.speed / VEL, best.age);
	return {
		x: best.x - Math.cos(best.dir) * back,
		y: best.y - Math.sin(best.dir) * back,
		f: br.clock - best.age,
	};
};

/** マウスを (x,y) へ動かす。返り値は狙いたい向きとのずれ（ラジアン） */
const aim = (t: Tank, br: Brain, x: number, y: number): number => {
	const P = br.p;
	const wob =
		P.wobble *
		(Math.sin(br.clock * 0.031 + br.ph[0]) * 0.65 +
			Math.sin(br.clock * 0.083 + br.ph[1]) * 0.35);
	const exact = br.legend && !!t.def.drones && br.tune.droneAim > 0;
	const want = Math.atan2(y - t.y, x - t.x) + (exact ? 0 : wob);
	if (br.cheat || exact) {
		// エイムボット：砲身が一瞬で相手に向く
		br.aimV = 0;
		br.aimA = want;
	} else if (br.lapseT > 0) br.aimV *= 0.8;
	else {
		br.aimV += wrap(want - br.aimA) * P.aimK - br.aimV * P.aimD;
		br.aimV = clamp(br.aimV, -P.turn, P.turn);
	}
	br.aimA = wrap(br.aimA + br.aimV);
	br.aimR += (Math.hypot(x - t.x, y - t.y) - br.aimR) * (exact ? 1 : 0.2);
	t.aimX = t.x + Math.cos(br.aimA) * br.aimR;
	t.aimY = t.y + Math.sin(br.aimA) * br.aimR;
	// カーソルを画面の中までに切ると、遠い相手へ送ったドローンが手前で止まる（LEGEND.md）
	if (br.legend && br.tune.cursor > 0) {
		const [hw, hh] = screenHalf(t);
		t.aimX = t.x + clamp(t.aimX - t.x, -hw, hw);
		t.aimY = t.y + clamp(t.aimY - t.y, -hh, hh);
	}
	return Math.abs(wrap(want - br.aimA));
};

/** 味方（同じチームか組）の弾 */
const friendly = (t: Tank, b: Shot): boolean =>
	b.team === t.team || (!b.orphan && allied(t, b.owner));

/** いちばん近い敵のドローン（r より遠ければ null） */
const nearDrone = (t: Tank, w: World, r: number): Shot | null => {
	let best: Shot | null = null;
	let bd = r;
	for (const b of w.near(t.x, t.y, r)) {
		if (!(b instanceof Shot) || b.dead || !b.droneLike || friendly(t, b))
			continue;
		const d = Math.hypot(b.x - t.x, b.y - t.y);
		if (d < bd) {
			bd = d;
			best = b;
		}
	}
	return best;
};

/**
 * 人の画面に映る広さの半分（横, 縦）。16:9 の画面で、main.ts のカメラの式
 * （ズーム = 0.55 / 視野 × 画面の大きさ / UNIT）から出す
 */
const screenHalf = (t: Tank): [number, number] => {
	const k = (UNIT / 0.55) * t.fov();
	return [960 * k, 540 * k];
};
/** チーター（ズームハック）が見える広さ（ふつうのCPUの何倍か） */
const CHEAT_VIEW = 2.2;
export const onScreen = (t: Tank, x: number, y: number): boolean => {
	const [hw, hh] = screenHalf(t);
	const v = brains.get(t)?.tune.view ?? TUNE.view;
	return Math.abs(x - t.x) <= hw * v && Math.abs(y - t.y) <= hh * v;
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
	} else {
		// 巣の向こうへ行くときは、巣のふちを回りこむ（突撃三角と五角形にぶつからないように）
		const R = NEST + 220;
		const dc = Math.hypot(t.x, t.y);
		const sx = gx - t.x;
		const sy = gy - t.y;
		const k = clamp(-(t.x * sx + t.y * sy) / (sx * sx + sy * sy || 1), 0, 1);
		if (
			dc > NEST + 80 &&
			Math.hypot(gx, gy) > NEST + 120 &&
			Math.hypot(t.x + sx * k, t.y + sy * k) < R
		) {
			const side = t.x * sy - t.y * sx > 0 ? 1 : -1;
			const a =
				Math.atan2(t.y, t.x) + side * (Math.acos(Math.min(1, R / dc)) + 0.25);
			x = Math.cos(a) * R * 1.1;
			y = Math.sin(a) * R * 1.1;
		}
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
		const m = masterOf(t);
		// なりすましは、まねる戦車を通る育て方から選ぶ
		const fake = fakes.get(t);
		const copies = fake ? PLANS.filter((q) => q.path.includes(fake.id)) : [];
		const copy = copies[Math.floor(Math.random() * copies.length)];
		// 入ってきたときのレベルが低い人の一部は突進者、ほかの一部はタックラー
		const roll = (): Style =>
			copy
				? (fake?.as && FAKE_STYLE[copy.path.at(-1) ?? ""]) || "normal"
				: t.level <= 12 && Math.random() < 0.12
					? "rammer"
					: Math.random() < 0.08
						? "tackler"
						: "normal";
		// 組の人は、役目で戦車と戦い方が決まる
		const sq = squadOf(t);
		const role = sq?.m.role;
		const style: Style = m
			? m.style
			: role === "drone"
				? "overlord"
				: role === "cannon"
					? "cannon"
					: role && role !== "mob"
						? "normal"
						: (presetStyle.get(t) ?? roll());
		const L =
			LEVELS[
				m
					? m.cheat
						? 6
						: m.legend
							? 5
							: Math.min(4, skill + 2)
					: fake?.as === "cheat"
						? 6
						: fake?.as === "pro"
							? Math.min(4, skill + 2)
							: skill
			];
		/** 達人の腕前で動く（達人と、達人・チーターのなりすまし） */
		const pro = !!m || !!fake?.as;
		const q: Quirk = m
			? "none"
			: sq?.m.camper
				? "camper"
				: role && role !== "mob"
					? "none"
					: (presetQuirk.get(t) ?? rollQuirk());
		const p = persona(L, pro);
		tweak(p, q);
		const build = presetBuild.get(t) ?? (w.duel ? m?.build : m?.crowdBuild);
		br = new Brain(
			p,
			style,
			pro,
			m?.path ?? sq?.m.path ?? undefined,
			build,
			pro || skill === 2,
			m?.plan ?? copy,
		);
		br.quirk = q;
		br.legend = !!m?.legend;
		br.hold = m?.hold ?? [];
		if (m?.stay !== undefined) br.stay = m.stay;
		if (fake && copy && fake.stay) br.stay = TANK[fake.id].tier;
		// 初期・中間の戦車のままハイスコアを目指す人（縛りプレイや、砲が少ないぶん一発が重い戦車を
		// あえて選ぶ人）。達人と組の人は決まった戦車を使う
		if (!m && !sq && !fake && style === "normal" && Math.random() < STAY_RATE)
			br.stay = STAY_TIERS[Math.floor(Math.random() * STAY_TIERS.length)];
		br.cheat = !!m?.cheat || fake?.as === "cheat";
		// スクリプトで動かすので、キーボードの8方向でなくなめらかに動く
		if (br.cheat) p.keys = false;
		br.sharp = pro || skill === 2;
		br.tune =
			presetTune.get(t) ??
			(fake ? TUNE : masterTune(t.name, m?.legend ? m.path.at(-1) : undefined));
		brains.set(t, br);
		grow(t, br, true);
		br.aimA = t.angle;
		br.lastHp = t.hp;
		br.kills = t.kills;
	}
	const P = br.p;
	br.clock++;
	// 放置：ときどき手を離して、しばらく何もしない
	if (br.quirk === "afk") {
		if (br.afkT > 0) {
			br.afkT--;
			t.moveX = 0;
			t.moveY = 0;
			t.firing = false;
			t.autoSpin = false;
			t.autoFire = false;
			return;
		}
		if (Math.random() < 1 / (60 * 50)) br.afkT = 600 + Math.random() * 1800;
	}
	grow(t, br, false);
	if (t.kills > br.kills) {
		br.kills = t.kills;
		if (P.party) br.partyT = 50 + Math.random() * 70;
	}
	if (br.partyT > 0) br.partyT--;
	if (br.replyT > 0 && --br.replyT === 0 && br.mode !== "fight")
		br.waveT = 50 + Math.random() * 40;
	if (br.waveT > 0) br.waveT--;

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
	const gun = mainBarrel(t);
	/** 弾を撃ちあう戦車（体当たり・ドローン・罠でない） */
	const shooter = !ram && !t.def.drones && !!gun && gun.kind !== "trap";
	const big = br.style === "cannon" ? bigGun(t) : null;
	const bigI = big ? t.def.barrels.indexOf(big) : -1;
	const ready = big ? t.cd[bigI] <= 1 : true;
	// 敵のドローンを撃ち落としたあと、狙いをもとに戻せるように
	const aim0 = [br.aimA, br.aimV, br.aimR];

	if (br.mode === "fight" && e && !e.dead) {
		if (br.lost > 0) {
			const p = whereNow(br);
			const dd = Math.hypot(p.x - t.x, p.y - t.y);
			if (br.style === "seer" && shooter) {
				// 読みの達人：見えない相手の読んだ位置へ、弾の届くところから撃ちこむ
				const q = predict(t, br);
				const R = range(t);
				const ux = (p.x - t.x) / (dd || 1);
				const uy = (p.y - t.y) / (dd || 1);
				const radial = clamp((dd - R * 0.75) / 200, -1, 1);
				mx = ux * radial - uy * br.strafe * 0.4;
				my = uy * radial + ux * br.strafe * 0.4;
				const err = aim(t, br, q.x, q.y);
				fire = dd < R && err < 0.06;
			} else if (br.style === "overlord" && t.def.drones) {
				// ドローンだけ読んだ位置へ送り、本体は離れて待つ
				fire = droneMaster(t, e, br, w);
				mx = (-(p.x - t.x) / (dd || 1)) * clamp((700 - dd) / 200, -1, 1);
				my = (-(p.y - t.y) / (dd || 1)) * clamp((700 - dd) / 200, -1, 1);
			} else {
				// 見失った：最後に見た場所（タックラーは1位の向きの少し先）へ行ってみる
				[mx, my] = toward(t, w, br, p.x, p.y);
				aim(t, br, p.x, p.y);
				fire = (P.spray || thrust) && !t.def.noGun && !big;
			}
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
				if (big) {
					// 巨砲：撃てるときは、よけきれない間合いまで詰める。装填中は下がって待つ
					const sd = sureDist(t, e, big, br.sharp ? LEGEND_SLACK : 1);
					pref = ready
						? Math.max(t.r + e.r + 110, sd * 0.9)
						: Math.max(pref, sd + 280);
				}
				// ドローン使いの達人は本体を遠くに置く。ドローンが半分を切ったら下がって補う
				if (br.style === "overlord" && t.def.drones)
					pref =
						t.drones < t.maxDrones() * 0.5
							? 950
							: e.def.drones
								? br.sharp
									? br.tune.vsDrone
									: 560
								: br.sharp
									? w.duel || !br.legend
										? br.tune.vsGun
										: br.tune.crowdGun
									: 700;
				// レジェンドのドローン使い：大砲には、よけられる遠さからドローンだけ送る
				if (
					br.legend &&
					!w.duel &&
					br.style === "overlord" &&
					t.def.drones &&
					kindOf(e) === "cannon" &&
					t.drones >= t.maxDrones() * 0.5
				)
					pref = Math.max(pref, br.tune.crowdCannon);
				// レジェンド：子分（Factory）は近くで撃たれると一気に削られるので、遠くに置く
				const minions =
					br.sharp && e.def.barrels.some((b) => b.kind === "minion");
				if (minions && br.style === "overlord" && t.def.drones)
					pref = br.tune.prefMinion;
				// レジェンドのFactory：子分は遅いので、本体は遠くに置いて子分だけで攻め、
				// 相手のドローンが来たら早めに逃げる（本体を直接ねらわれると弱い）
				const factory =
					br.sharp &&
					!!e.def.drones &&
					t.def.barrels.some((b) => b.kind === "minion");
				if (factory && br.style === "overlord") pref = br.tune.facPref;
				// レジェンドの弾の戦車：ドローン使いと Skimmer には寄らず、弾の届くぎりぎりから撃つ
				// （いつもの間合いまで寄ると、群れや回る弾を一度に浴びて半分以上削られる）
				if (
					br.legend &&
					!w.duel &&
					br.tune.farSwarm > 0 &&
					!t.def.drones &&
					!big &&
					(kindOf(e) === "drone" ||
						kindOf(e) === "factory" ||
						e.def.id === "skimmer")
				)
					pref = Math.max(pref, Math.min(br.tune.farSwarm, range(t) * 0.92));
				const radial = clamp((d - pref) / 160, -1, 1);
				mx = ux * radial - uy * br.strafe * P.strafe;
				my = uy * radial + ux * br.strafe * P.strafe;
				// レジェンド：壁や角に追いつめられないよう、相手のまわりを中央寄りの向きへ回る
				if (br.sharp && t.def.drones && !e.def.drones) {
					const S = w.size;
					const near = Math.max(Math.abs(t.x), Math.abs(t.y)) / S;
					// 中央へ向かう側へ回る
					const side = -uy * -t.x + ux * -t.y >= 0 ? 1 : -1;
					const k = near > 0.55 ? 1 : 0.7;
					mx = ux * radial * 0.8 - uy * side * k;
					my = uy * radial * 0.8 + ux * side * k;
					if (near > 0.75) {
						const c = Math.hypot(t.x, t.y) || 1;
						mx -= (t.x / c) * (near - 0.75) * 4;
						my -= (t.y / c) * (near - 0.75) * 4;
					}
				}
				// ドローン使いの達人：敵のドローンが本体に迫ったら、群れから横へ逃げて当たる数を減らす
				const sw = br.swarm;
				if (br.style === "overlord" && t.def.drones && sw) {
					const sd = Math.hypot(sw.x - t.x, sw.y - t.y) || 1;
					const kr = minions
						? br.tune.kiteMinion
						: factory
							? br.tune.facKite
							: br.sharp
								? br.tune.kite
								: 380;
					// レジェンドのFactory：迫る群れから真後ろへは逃げず、群れの進む線から真横へ外れる。
					// ドローンは本体より速く、離す（右クリック）で向きを直しながら追ってくるので、
					// 同じ向きへ逃げると追いつかれる（訓練場の人に削られていた形）
					let vx = 0;
					let vy = 0;
					let vn = 0;
					if (factory)
						for (const b of w.near(t.x, t.y, 700))
							if (
								b instanceof Shot &&
								!b.dead &&
								b.droneLike &&
								b.team !== t.team
							) {
								vx += b.vx;
								vy += b.vy;
								vn++;
							}
					const vl = Math.hypot(vx, vy);
					if (vn && vl / vn > 1.5 && sd < 700) {
						const nx = vx / vl;
						const ny = vy / vl;
						// 群れの進む線のどちら側にいるか
						const side = nx * (t.y - sw.y) - ny * (t.x - sw.x) >= 0 ? 1 : -1;
						mx = -ny * side;
						my = nx * side;
					} else if (sd < kr) {
						const ax = (t.x - sw.x) / sd;
						const ay = (t.y - sw.y) / sd;
						mx = ax * 0.75 - ay * br.strafe * 0.65;
						my = ay * 0.75 + ax * br.strafe * 0.65;
						// レジェンド：逃げるうちに壁へ追いつめられないよう、中央寄りの横へ逃げ、壁が近ければ中央へ戻る
						if (br.sharp) {
							const side = ay * t.x - ax * t.y >= 0 ? 1 : -1;
							mx = ax * 0.75 - ay * side;
							my = ay * 0.75 + ax * side;
							const near = Math.max(Math.abs(t.x), Math.abs(t.y)) / w.size;
							const { wallNear: wn, wallPush: wp } = br.tune;
							if (near > wn) {
								const c = Math.hypot(t.x, t.y) || 1;
								mx -= (t.x / c) * (near - wn) * wp;
								my -= (t.y / c) * (near - wn) * wp;
							}
						}
					}
				}
				// レジェンド：向かってくるドローンの線から、ぎりぎりで横へ外れる（ドローンは曲がるのが遅い）
				if (br.sharp) {
					const [dx, dy] = droneDodge(t, w, br);
					if (dx || dy) {
						mx = dx;
						my = dy;
					}
					// Factory：よけるときも相手の本体へは寄らない（足の速い相手に詰められて、ドローンに削られる）
					const dot = mx * ux + my * uy;
					if (
						dot > 0 &&
						d < 900 &&
						t.def.barrels.some((b) => b.kind === "minion")
					) {
						mx -= ux * dot * 1.5;
						my -= uy * dot * 1.5;
					}
				}
				if (t.def.drones) {
					fire =
						br.style === "overlord"
							? droneMaster(t, e, br, w)
							: droneAttack(t, e, br, w);
					// レジェンド：敵のドローンの群れが迫ったら、自分のドローンを間に入れて受ける
					// （ドローンどうしは相打ちになる。本体に届くと一度に半分以上削られる）
					const sd = sw ? Math.hypot(sw.x - t.x, sw.y - t.y) || 1 : 0;
					if (
						sw &&
						br.legend &&
						!w.duel &&
						sd < br.tune.shield &&
						!t.def.barrels.some((b) => b.kind === "minion")
					) {
						[br.aimA, br.aimV, br.aimR] = aim0;
						const k = Math.min(sd * 0.6, 240);
						aim(
							t,
							br,
							t.x + ((sw.x - t.x) / sd) * k,
							t.y + ((sw.y - t.y) / sd) * k,
						);
						t.repel = false;
						fire = true;
					}
				} else {
					const p = br.master ? predict(t, br) : guess(t, br, mainSpeed(t));
					// レジェンド：ドローン使いには、近づいたドローンを先に撃ち落とす。
					// 巨砲は一発を本体に使う（ドローンは2機ほどしか落とせず、すぐ補われる）
					// 本体に弾が届くうちは、すぐそばのドローンだけ落として本体を撃ちつづける
					const dr =
						br.sharp && e.def.drones && br.tune.gunR > 0 && !big
							? nearDrone(
									t,
									w,
									d < range(t) ? Math.min(br.tune.gunR, 130) : br.tune.gunR,
								)
							: null;
					if (dr) {
						const T = Math.hypot(dr.x - t.x, dr.y - t.y) / mainSpeed(t);
						const err = aim(t, br, dr.x + dr.vx * T, dr.y + dr.vy * T);
						fire = err < 0.15;
					} else if (big && ready) {
						// 温存した一発は、よけきれないとき・詰められたとき・弱った相手にだけ撃つ。
						// それまでは狙いを少しずらしておき（フェイント）、撃つ直前に向ける
						const slack =
							(e.hp / e.maxHp < 0.4 ? 1.5 : 1) * (br.sharp ? LEGEND_SLACK : 1);
						// レジェンド：ドローン使いには、狙いが合えばすぐ本体へ撃つ。待つ間もドローンに削られ続けるうえ、
						// 本体は弾をよけないことが多く、2発ほどで倒せる
						const go =
							d < t.r + e.r + 150 ||
							sureShot(t, e, big, d, slack) ||
							(br.sharp && !!e.def.drones);
						const a =
							Math.atan2(p.y - t.y, p.x - t.x) + (go ? 0 : 0.45 * br.strafe);
						const err = aim(
							t,
							br,
							t.x + Math.cos(a) * d,
							t.y + Math.sin(a) * d,
						);
						fire = go && err < 0.05;
					} else {
						const err = aim(t, br, p.x, p.y);
						fire =
							P.spray ||
							(d < range(t) * 1.05 && err < (br.master ? 0.12 : 0.35));
					}
				}
			}
		}
	} else if (br.mode === "flee" && (br.threats.length || br.swarm)) {
		// 脅威の重みつき平均から遠ざかる（敵のドローンの群れも数える）。チーム戦は陣地へ戻る
		let ax = 0;
		let ay = 0;
		for (const o of br.threats) {
			const d = Math.hypot(o.x - t.x, o.y - t.y) || 1;
			const k = power(o) / (d * d);
			ax += ((t.x - o.x) / d) * k;
			ay += ((t.y - o.y) / d) * k;
		}
		const sw = br.swarm;
		if (sw) {
			const d = Math.hypot(sw.x - t.x, sw.y - t.y) || 1;
			const k = swarmPower(sw) / (d * d);
			ax += ((t.x - sw.x) / d) * k;
			ay += ((t.y - sw.y) / d) * k;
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
		} else if (br.legend && !w.walls) {
			// レジェンド：端へ追いこまれると逃げ場がなくなるので、端が近ければ中央寄りの横へ逃げる
			const S = w.size;
			const ex = Math.abs(t.x) / S;
			const ey = Math.abs(t.y) / S;
			if (ex > 0.65 && Math.sign(ax) === Math.sign(t.x)) {
				ax *= Math.max(0, (0.9 - ex) / 0.25);
				ay += Math.sign(ay || -t.y || 1) * (ex - 0.65) * 3;
			}
			if (ey > 0.65 && Math.sign(ay) === Math.sign(t.y)) {
				ay *= Math.max(0, (0.9 - ey) / 0.25);
				ax += Math.sign(ax || -t.x || 1) * (ey - 0.65) * 3;
			}
		}
		// 組：元気な仲間のほうへ逃げる（仲間が追ってくる相手を撃つ）
		const ok = matesOf(t).filter((m) => brains.get(m)?.mode !== "flee");
		if (ok.length) {
			const c = centerOf(ok);
			const cl = Math.hypot(c.x - t.x, c.y - t.y) || 1;
			if (cl > 150) {
				ax += ((c.x - t.x) / cl) * 0.8;
				ay += ((c.y - t.y) / cl) * 0.8;
			}
		}
		// レジェンド：逃げ道を先まで試算して選ぶ（チーム戦は陣地へ戻る向きも少し足す）
		const planned = br.legend && !w.duel && !w.walls;
		if (planned) {
			const [ex, ey] = fleeDir(t, w, br);
			if (home) {
				const hx = (home.x0 + home.x1) / 2 - t.x;
				const hy = (home.y0 + home.y1) / 2 - t.y;
				const hl = Math.hypot(hx, hy) || 1;
				ax = ex + (hx / hl) * 0.5;
				ay = ey + (hy / hl) * 0.5;
			} else {
				ax = ex;
				ay = ey;
			}
			mx = ax;
			my = ay;
		} else [mx, my] = toward(t, w, br, t.x + ax * 500, t.y + ay * 500);
		// レジェンドのドローン使い：危ない相手が遠ければ、逃げながら近くの弱い相手をドローンで倒す
		// （弱い相手の弾でも、当たるたびに30秒の回復待ちが最初からになる）
		let prey: Tank | null = null;
		if (planned && t.def.drones) {
			let near = Number.POSITIVE_INFINITY;
			let pd = 650;
			for (const q of w.tanks) {
				if (q === t || q.dead || allied(t, q) || q.shield > 0) continue;
				const d = Math.hypot(q.x - t.x, q.y - t.y);
				if (menace(t, q) >= MENACE_MIN) near = Math.min(near, d);
				else if (d < pd && onScreen(t, q.x, q.y)) {
					pd = d;
					prey = q;
				}
			}
			if (near < 800 || sw) prey = null;
		}
		const o =
			prey ??
			(planned && sw ? { x: sw.x, y: sw.y } : null) ??
			(planned
				? (br.threats.find((q) => menace(t, q) >= MENACE_MIN) ?? null)
				: br.threats[0]) ??
			(sw ? { x: sw.x, y: sw.y } : null);
		if (thrust) {
			// 推進砲は相手に背を向けて撃つと、後ろの砲の反動で速く逃げられる
			aim(t, br, t.x + mx * 200, t.y + my * 200);
			fire = true;
		} else if (!o) {
			aim(t, br, t.x + mx * 300, t.y + my * 300);
		} else if (prey) {
			aim(t, br, prey.x + prey.vx * 10, prey.y + prey.vy * 10);
			fire = true;
		} else if (
			planned &&
			t.def.drones &&
			br.tune.fleeStrike > 0 &&
			t.drones >= br.tune.fleeStrike &&
			!sw &&
			"level" in o &&
			!rammy(o) &&
			Math.hypot(o.x - t.x, o.y - t.y) < 1500
		) {
			// 体は逃げながら、ドローンは追ってくる相手へ送る（体とカーソルは別べつに動かせる）
			const q =
				t.lastBy &&
				!t.lastBy.dead &&
				!rammy(t.lastBy) &&
				Math.hypot(t.lastBy.x - t.x, t.lastBy.y - t.y) < 1500
					? t.lastBy
					: o;
			aim(t, br, q.x + q.vx * 10, q.y + q.vy * 10);
			fire = true;
		} else if (t.def.drones) {
			// ドローンを自分と相手の間に集めて盾にする
			const d = Math.hypot(o.x - t.x, o.y - t.y) || 1;
			aim(t, br, t.x + ((o.x - t.x) / d) * 140, t.y + ((o.y - t.y) / d) * 140);
			fire = true;
		} else {
			// レジェンドの弾の戦車：逃げながら、追ってくるドローンをいちばん近いものから撃ち落とす
			const dr =
				planned && !t.def.noGun && br.tune.fleeGun > 0
					? nearDrone(t, w, br.tune.fleeGun)
					: null;
			if (dr) {
				const T = Math.hypot(dr.x - t.x, dr.y - t.y) / mainSpeed(t);
				aim(t, br, dr.x + dr.vx * T, dr.y + dr.vy * T);
				fire = true;
			} else if (planned && br.tune.fleeAim > 0 && "level" in o) {
				// レジェンド：逃げながらも、撃ってきた相手の動く先をねらって撃ち返す
				const q =
					t.lastBy &&
					!t.lastBy.dead &&
					Math.hypot(t.lastBy.x - t.x, t.lastBy.y - t.y) < range(t) * 1.1
						? t.lastBy
						: o;
				const T = Math.hypot(q.x - t.x, q.y - t.y) / mainSpeed(t);
				const err = aim(t, br, q.x + q.vx * T, q.y + q.vy * T);
				fire = !t.def.noGun && err < 0.3;
			} else {
				const err = aim(t, br, o.x, o.y);
				fire = !t.def.noGun && err < 0.5;
			}
		}
	} else {
		// 図形を集める。いたい場所から離れすぎたら戻る
		const s = br.shape;
		const A = br.anchor;
		const far = A ? Math.hypot(A.x - t.x, A.y - t.y) : 0;
		// 戻りはじめたら、少し内側まで戻ってから歩き回る（境目で行き来して砲身が振れないように）
		if (A && far > br.leash) {
			if (!br.homing) br.wander.t = 0;
			br.homing = true;
		} else if (!A || far < br.leash * 0.7) br.homing = false;
		if (A && br.homing) {
			[mx, my] = toward(t, w, br, A.x, A.y);
			if (s && !s.dead) aim(t, br, s.x, s.y);
			else aim(t, br, t.x + mx * 300, t.y + my * 300);
			fire = P.spray && !t.def.noGun;
		} else if (A && br.quirk === "friendly") {
			// ついていく相手のそばでうろうろして、ときどき回ってみせる
			mx = ((-br.strafe * (A.y - t.y)) / (far || 1)) * 0.4;
			my = ((br.strafe * (A.x - t.x)) / (far || 1)) * 0.4;
			aim(t, br, A.x, A.y);
			if (br.partyT <= 0 && Math.random() < 0.004) br.partyT = 60;
		} else if (s && !s.dead && !br.hunting) {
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
					w.clear(t.x, t.y, s.x, s.y) &&
					// 巨砲使いは、敵が見えている間は一発を温存する
					!(big && br.enemies > 0);
		} else {
			// 何もなければ歩き回る
			if (
				--br.wander.t <= 0 ||
				Math.hypot(br.wander.x - t.x, br.wander.y - t.y) < 150
			) {
				br.wander.t = 400;
				// いたい場所があれば、その範囲の中から選ぶ（地図全体から探すと、
				// 隅の陣地のまわりでは見つからずに真ん中へ向かってしまう）
				// 敵を探すレジェンドは、巣と陣地から離れた中ほどの輪を回る
				const p = A
					? spotNear(t, w, A, br.leash * 0.8)
					: br.hunting
						? ringSpot(t, w)
						: w.openSpot(
								60,
								(x, y) =>
									(Math.hypot(x, y) > NEST + (br.legend ? 900 : 300) ||
										(t.level >= 30 && !br.legend)) &&
									(!w.teams || Math.hypot(x, y) < w.size * 0.85),
							);
				br.wander.x = p.x;
				br.wander.y = p.y;
				// 回るときは、着くまで行き先を変えない
				if (br.hunting) br.wander.t = 1200;
			}
			[mx, my] = toward(t, w, br, br.wander.x, br.wander.y);
			// 敵を探して回るレジェンドは、止まらずに進みながら、通り道の図形を撃つ・ドローンで取る
			if (br.hunting && s && !s.dead) {
				const err = aim(t, br, s.x, s.y);
				fire = !!t.def.drones || (!t.def.noGun && err < 0.3 && !big);
			} else {
				// 進む方を見る
				aim(t, br, t.x + mx * 300, t.y + my * 300);
				fire = P.spray && !t.def.noGun;
			}
		}
	}

	// 組：役目ごとの立ち位置
	const mates = matesOf(t);
	const role = roleOf(t);
	if (mates.length && br.mode !== "flee")
		[mx, my] = formation(t, w, br, mates, role, mx, my);

	// 敵のドローンが迫ったら撃ち落とす（戦っている相手が近いときは、すぐそばのものだけ）
	const g = br.guard;
	const gd = g ? Math.hypot(g.x - t.x, g.y - t.y) : 0;
	// 巨砲は一発がもったいないので、ぶつかる寸前のものだけ
	if (g && !g.dead && shooter && (!big || gd < 120)) {
		const busy =
			br.mode === "fight" &&
			e &&
			br.lost === 0 &&
			Math.hypot(e.x - t.x, e.y - t.y) < range(t) * 1.05;
		// 本体に弾が届くなら本体を撃つ。ドローンはすぐ補われるので、ぶつかる寸前のものだけ落とす
		if (!busy || gd < 120) {
			[br.aimA, br.aimV, br.aimR] = aim0;
			const T = gd / mainSpeed(t);
			const err = aim(t, br, g.x + g.vx * T, g.y + g.vy * T);
			fire = err < 0.3;
		}
	}
	// 組の弾幕：Overlord の仲間に迫る敵のドローンを撃ち落とす
	if (role === "front" && shooter && !(g && !g.dead && gd < 300)) {
		const dm = mates.find((m) => roleOf(m) === "drone");
		const dr = dm ? nearDrone(dm, w, 320) : null;
		if (dr) {
			const dd = Math.hypot(dr.x - t.x, dr.y - t.y);
			if (dd < range(t) * 0.8) {
				[br.aimA, br.aimV, br.aimR] = aim0;
				const T = dd / mainSpeed(t);
				fire = aim(t, br, dr.x + dr.vx * T, dr.y + dr.vy * T) < 0.3;
			}
		}
	}
	// レジェンド：追ってくる突撃三角は、ぶつかる前に撃ち落とす（ドローンはカーソルの先へ向かう）。
	// 巣から出てどこまでも追ってくるので、放っておくと何度も体当たりされる
	if (br.legend && !ram) {
		let c: Shape | null = null;
		let cd = br.mode === "fight" ? 260 : 480;
		for (const b of w.near(t.x, t.y, cd))
			if (b instanceof Shape && b.crasher && !b.dead && b.chase === t) {
				const d = Math.hypot(b.x - t.x, b.y - t.y);
				if (d < cd) {
					cd = d;
					c = b;
				}
			}
		if (
			c &&
			t.def.drones &&
			br.tune.crashFight === 0 &&
			br.mode === "fight" &&
			!w.duel
		)
			c = null;
		if (c && (t.def.drones || (shooter && (!big || cd < 140)))) {
			[br.aimA, br.aimV, br.aimR] = aim0;
			const T = t.def.drones ? 0 : cd / mainSpeed(t);
			const err = aim(t, br, c.x + c.vx * T, c.y + c.vy * T);
			fire = !!t.def.drones || err < 0.3;
		}
	}
	// レジェンドの弾の戦車：突っこんでくる戦車は、逃げている途中でも先に撃って止める。
	// 低いレベルでも体当たりに振った戦車は足が倍ほど速く、当たれば1秒で落とされる
	if (
		br.legend &&
		!w.duel &&
		br.tune.rush > 0 &&
		!ram &&
		!t.def.drones &&
		!t.def.noGun
	) {
		let rush: Tank | null = null;
		let rd = br.tune.rush;
		for (const o of w.tanks) {
			if (o === t || o.dead || allied(t, o) || o.shield > 0 || o.npc) continue;
			const d = Math.hypot(o.x - t.x, o.y - t.y) || 1;
			if (d >= rd || !onScreen(t, o.x, o.y)) continue;
			const closing =
				((o.vx - t.vx) * (t.x - o.x) + (o.vy - t.vy) * (t.y - o.y)) / d;
			if (d > 260 && closing < br.tune.rushV) continue;
			rd = d;
			rush = o;
		}
		if (rush && !(br.mode === "fight" && rush === e)) {
			[br.aimA, br.aimV, br.aimR] = aim0;
			const T = rd / mainSpeed(t);
			const err = aim(t, br, rush.x + rush.vx * T, rush.y + rush.vy * T);
			fire = err < 0.4;
		}
	}
	// レジェンドの弾の戦車：自分へ向かってくる敵のドローンを、当たる順に撃ち落とす。
	// 弾は1発でドローン1体を消せるが、体当たりに振っていない戦車はドローン2体で落ちる。
	// どれがいつ当たるかは速さと向きから毎フレーム計算できる（人の目では追いきれない）
	if (
		br.legend &&
		!w.duel &&
		br.tune.intercept > 0 &&
		!ram &&
		!t.def.drones &&
		!t.def.noGun
	) {
		let tgt: Shot | null = null;
		let bt = br.tune.intercept;
		let td = 0;
		let tc = 0;
		let sx = 0;
		let sy = 0;
		for (const b of w.near(t.x, t.y, 950)) {
			if (!(b instanceof Shot) || b.dead || !b.droneLike || friendly(t, b))
				continue;
			const dx = b.x - t.x;
			const dy = b.y - t.y;
			const d = Math.hypot(dx, dy) || 1;
			const cl = -((b.vx - t.vx) * dx + (b.vy - t.vy) * dy) / d;
			if (cl <= 0.5) continue;
			const tt = Math.max(0, d - t.r - b.r) / cl;
			if (tt >= br.tune.intercept) continue;
			sx += dx / d;
			sy += dy / d;
			if (tt < bt) {
				bt = tt;
				tgt = b;
				td = d;
				tc = cl;
			}
		}
		if (tgt) {
			[br.aimA, br.aimV, br.aimR] = aim0;
			// 弾とドローンが向かい合って縮まる時間のぶん、ドローンの進む先を狙う
			const T = td / (mainSpeed(t) + tc);
			const err = aim(
				t,
				br,
				tgt.x + (tgt.vx - t.vx) * T,
				tgt.y + (tgt.vy - t.vy) * T,
			);
			fire = err < 0.3;
			// 群れの来る向きから下がって、撃ち落とす間をかせぐ
			const sl = Math.hypot(sx, sy) || 1;
			mx -= (sx / sl) * br.tune.interceptBack;
			my -= (sy / sl) * br.tune.interceptBack;
		}
	}
	// 図形集めの間は、敵のドローンの群れから離れる
	if (br.mode === "farm" && br.swarm) {
		const sw = br.swarm;
		const d = Math.hypot(sw.x - t.x, sw.y - t.y) || 1;
		mx -= ((sw.x - t.x) / d) * 0.8;
		my -= ((sw.y - t.y) / d) * 0.8;
		// レジェンドのドローン使い：自分のドローンを間に入れて受ける
		if (
			br.legend &&
			!w.duel &&
			t.def.drones &&
			d < br.tune.shield &&
			!t.def.barrels.some((b) => b.kind === "minion")
		) {
			const k = Math.min(d * 0.6, 240);
			aim(t, br, t.x + ((sw.x - t.x) / d) * k, t.y + ((sw.y - t.y) / d) * k);
			fire = true;
		}
	}
	// レジェンドのドローン使い：どのレベルの戦車でも、密着されそうならドローンを戻して先に止める。
	// 低いレベルでも体当たりに振った戦車は一度に半分以上削ってくる。Lv45 は足が遅く、振りきれない
	if (
		br.legend &&
		!w.duel &&
		t.def.drones &&
		br.tune.guard > 0 &&
		!t.def.barrels.some((b) => b.kind === "minion")
	) {
		let rush: Tank | null = null;
		let rd = br.tune.guard;
		for (const o of w.tanks) {
			if (o === t || o.dead || allied(t, o) || o.shield > 0 || o.npc) continue;
			const d = Math.hypot(o.x - t.x, o.y - t.y) || 1;
			if (d >= rd) continue;
			const closing =
				((o.vx - t.vx) * (t.x - o.x) + (o.vy - t.vy) * (t.y - o.y)) / d;
			if (d > 300 && closing < 1) continue;
			rd = d;
			rush = o;
		}
		if (rush) {
			const ux = (rush.x - t.x) / rd;
			const uy = (rush.y - t.y) / rd;
			// 相手の来る先に群れを置く（近ければ自分との間、遠ければ相手そのもの）
			const k = Math.min(rd * 0.7, 200);
			[br.aimA, br.aimV, br.aimR] = aim0;
			aim(t, br, t.x + ux * k, t.y + uy * k);
			t.repel = false;
			fire = true;
			mx -= ux * 2;
			my -= uy * 2;
		}
	}

	// 弾をよける（見直したときに気づいた弾だけ）
	// レジェンドは回りこみより弾よけを優先する（遠くからの流れ弾で少しずつ削られないように）
	// レジェンドが逃げるときは、試算した逃げ道をそのまま進む（押し引きを足し合わせると、
	// 打ち消しあって足が止まる）。弾よけは下の weave にまかせる
	const fleePlan =
		br.legend &&
		br.mode === "flee" &&
		!w.duel &&
		!w.walls &&
		(br.threats.length > 0 || !!br.swarm);
	const dk = fleePlan ? 0 : br.sharp ? br.tune.dodgeK : 1.1;
	mx += br.dodgeX * dk;
	my += br.dodgeY * dk;
	// レジェンド：敵の戦車には体がぶつかる距離まで寄らせない（体当たりの戦車ほど広く）。（下がりながら撃つ・ドローンで止める）
	if (br.legend && !ram && !fleePlan)
		for (const o of w.tanks) {
			if (o.dead || o.team === t.team || o.npc) continue;
			const d = Math.hypot(o.x - t.x, o.y - t.y) || 1;
			const gap = rammy(o) ? 260 : 140;
			const R = t.r + o.r + gap;
			if (d > R) continue;
			const k = ((R - d) / gap) * 2.5;
			mx -= ((o.x - t.x) / d) * k;
			my -= ((o.y - t.y) / d) * k;
		}

	// レジェンド：戦っている相手のほかの危ない相手にも、その型の間合いより近づかない。
	// 寄ってくる相手ほど早めに離れる（ほかの相手を追ううちに、横から来た大砲に一発で半分削られていた）
	if (br.legend && !ram && br.tune.stand > 0 && !w.duel && br.mode !== "flee")
		for (const o of w.tanks) {
			if (o === t || o.dead || allied(t, o) || o.shield > 0) continue;
			if (o === e && br.mode === "fight") continue;
			const d = Math.hypot(o.x - t.x, o.y - t.y) || 1;
			if (d > 1300 || !onScreen(t, o.x, o.y)) continue;
			const k = menace(t, o);
			if (k < 0.6) continue;
			const closing =
				((o.vx - t.vx) * (t.x - o.x) + (o.vy - t.vy) * (t.y - o.y)) / d;
			const R =
				(STAND[kindOf(o)] ?? 500) * br.tune.stand + Math.max(0, closing) * 45;
			if (d > R) continue;
			const push = ((R - d) / R) * 3 * Math.min(1.5, k);
			mx -= ((o.x - t.x) / d) * push;
			my -= ((o.y - t.y) / d) * push;
		}

	// 壁ぎわを避ける
	const edge = 260;
	const S = w.size;
	if (t.x > S - edge) mx -= (t.x - (S - edge)) / edge;
	if (t.x < -S + edge) mx += (-S + edge - t.x) / edge;
	if (t.y > S - edge) my -= (t.y - (S - edge)) / edge;
	if (t.y < -S + edge) my += (-S + edge - t.y) / edge;
	if (w.walls) {
		const [wx, wy] = wallAvoid(t, w);
		mx += wx;
		my += wy;
	}

	// 敵の陣地には近づかない
	for (const b of w.bases) {
		if (b.side === t.side) continue;
		// 陣地のドローンが追ってくる範囲の外にいる
		const m = GUARD.reach + 80;
		if (t.x > b.x0 - m && t.x < b.x1 + m && t.y > b.y0 - m && t.y < b.y1 + m) {
			const d = Math.hypot(t.x, t.y) || 1;
			mx -= (t.x / d) * 1.2;
			my -= (t.y / d) * 1.2;
		}
	}

	// 弱いうちは巣（突撃三角）に近づかない
	const dc = Math.hypot(t.x, t.y);
	// レジェンドは巣に寄らない（突撃三角に見つかると、どこまでも追われて削られる）
	if (
		w.rules.nest &&
		(t.level < 28 || br.legend) &&
		!fleePlan &&
		dc < NEST + (br.legend ? 700 : 320)
	) {
		const k = (NEST + 320 - dc) / 200;
		mx += (t.x / (dc || 1)) * k;
		my += (t.y / (dc || 1)) * k;
	}
	// 突撃三角からは離れる（体当たり車以外）
	if (!ram && (dc < NEST + 400 || br.legend))
		for (const b of w.near(t.x, t.y, br.legend ? 260 : 200))
			if (b instanceof Shape && b.crasher && !b.dead) {
				const d = Math.hypot(b.x - t.x, b.y - t.y) || 1;
				mx -= ((b.x - t.x) / d) * 0.6;
				my -= ((b.y - t.y) / d) * 0.6;
			}
	// 図形にぶつからない（逃げる途中で図形に当たって倒れないように）。体当たりで集めるときは除く
	if (!ram || br.mode === "flee") {
		const [ax, ay] = shapeAvoid(t, w, br, mx, my);
		mx += ax;
		my += ay;
	}

	// レジェンド：真ん中（巣のまわり）へ引きこまれない。人は中ほどの輪で戦い、真ん中には
	// あまりいなかった（真ん中は人が集まり、何人にも横から撃たれる）
	if (
		br.legend &&
		br.tune.ringIn > 0 &&
		br.mode !== "flee" &&
		w.rules.nest &&
		w.mode !== "maze"
	) {
		const r = Math.hypot(t.x, t.y) || 1;
		const R = NEST + br.tune.ringIn;
		if (r < R) {
			const k = ((R - r) / R) * 2;
			mx += (t.x / r) * k;
			my += (t.y / r) * k;
		}
	}
	// レジェンド：飛んでくる弾を読み、8方向のどれに動けばいちばん当たらないかを先まで試して選ぶ
	if (
		br.legend &&
		!ram &&
		br.lapseT <= 0 &&
		(!fleePlan || br.tune.fleeWeave > 0)
	)
		[mx, my] = weave(t, w, mx, my, br.tune.weaveOff);
	// FFA・迷路の組：仲間とぶつかると体当たりのダメージを受け合うので、近づきすぎたら強く離れる
	if (!w.teams)
		for (const m of mates) {
			const d = Math.hypot(m.x - t.x, m.y - t.y) || 1;
			const R = t.r + m.r + 90;
			if (d > R) continue;
			const k = ((R - d) / 90) * 3;
			mx -= ((m.x - t.x) / d) * k;
			my -= ((m.y - t.y) / d) * k;
		}
	// FFA・迷路の組：仲間が射線にいたら撃たず、横へずれる
	if (fire && !w.teams && mates.length && !t.def.drones) {
		const far =
			br.mode === "fight" && e && !e.dead
				? Math.hypot(e.x - t.x, e.y - t.y)
				: 1000;
		const m = lineBlocked(t, br, mates, far);
		if (m) {
			fire = false;
			const d = Math.hypot(m.x - t.x, m.y - t.y) || 1;
			const side = br.strafe;
			mx += (-(m.y - t.y) / d) * side * 0.8;
			my += ((m.x - t.x) / d) * side * 0.8;
		}
	}
	[t.moveX, t.moveY] = press(br, mx, my);
	t.firing = fire;
	t.autoFire = false;
	// 人のくせ：敵がいなければ自動で回して集める人と、倒したあと回って喜ぶ人
	const calm = !br.threats.length && !br.swarm;
	t.autoSpin =
		shooter &&
		!big &&
		calm &&
		((br.partyT > 0 && br.mode !== "fight") ||
			(P.spin && br.mode === "farm" && !br.enemies));
	t.autoFire = t.autoSpin;
	// おんJ軍の守護神：自分の陣地の中で、敵がいなければオートスピンとオート射撃で守る
	if (
		camperOf(t) &&
		!t.def.noGun &&
		br.mode === "farm" &&
		calm &&
		w.baseAt(t.x, t.y) === t.side
	) {
		t.autoSpin = true;
		t.autoFire = true;
	}
	// 組の仲間に会ったら、砲身を回してあいさつする
	if (br.waveT <= 0 && br.mode === "farm" && calm)
		for (const m of mates)
			if (!br.greeted.has(m) && Math.hypot(m.x - t.x, m.y - t.y) < 450) {
				br.greeted.add(m);
				br.waveT = 40 + Math.random() * 30;
				break;
			}
	// 合図：撃たずに砲身を左右に振るか、くるくる回してみせる（戦いになったらやめる）
	if (br.waveT > 0) {
		const foe = br.swarm || br.threats.some((e) => !br.peace.has(e));
		if (br.mode === "fight" || foe) br.waveT = 0;
		else {
			if (!br.waveOn) {
				br.waveOn = true;
				br.waveBase = Math.random() < 0.5 ? t.angle : null;
			}
			t.autoSpin = false;
			t.autoFire = false;
			t.firing = false;
			const a =
				br.waveBase === null
					? t.angle + 0.22
					: br.waveBase + 0.7 * Math.sin(br.waveT * 0.35);
			t.aimX = t.x + Math.cos(a) * 150;
			t.aimY = t.y + Math.sin(a) * 150;
		}
	}
	if (br.waveT <= 0 && br.waveOn) {
		br.waveOn = false;
		br.waveEnd = br.clock;
	}
};

/** 敵のドローンの群れの強さ（数が多いほど持ち主の強さに近い） */
const swarmPower = (sw: { n: number; owner: Tank }): number =>
	power(sw.owner) * Math.min(1, sw.n / 6);

/**
 * 進む先の図形をよける向き。集めている図形は数えない。
 * 逃げているときと体力が少ないときは強くよける（当たると体力が減り、押されて足も止まる）
 */
const shapeAvoid = (
	t: Tank,
	w: World,
	br: Brain,
	mx: number,
	my: number,
): [number, number] => {
	const ml = Math.hypot(mx, my);
	const sp = t.n.speed * (t.def.speed ?? 1);
	// これから進む向き（押したい向きと、いまの速さを合わせる）
	let dx = ml > 0.1 ? (mx / ml) * sp : 0;
	let dy = ml > 0.1 ? (my / ml) * sp : 0;
	dx = dx * 0.6 + t.vx * 0.4;
	dy = dy * 0.6 + t.vy * 0.4;
	const hpk = t.hp / (t.maxHp || 1);
	const k0 =
		br.mode === "flee" ? 1.6 : hpk < 0.5 ? 1.3 : br.mode === "fight" ? 1 : 0.7;
	const look = 40;
	let ox = 0;
	let oy = 0;
	for (const b of w.near(t.x, t.y, 260)) {
		if (!(b instanceof Shape) || b.dead || b.crasher) continue;
		if (br.mode === "farm" && b === br.shape) continue;
		const px = b.x - t.x;
		const py = b.y - t.y;
		const safe = t.r + b.r + 18;
		// いちばん近づく時間と距離
		const vx = dx - b.vx;
		const vy = dy - b.vy;
		const vv = vx * vx + vy * vy;
		const tc = vv > 0.01 ? clamp((px * vx + py * vy) / vv, 0, look) : 0;
		const cx = px - vx * tc;
		const cy = py - vy * tc;
		const cd = Math.hypot(cx, cy);
		if (cd > safe) continue;
		// 近づく線から外れる向き（真正面なら決めた側へ）
		let nx = -cx;
		let ny = -cy;
		let nl = cd;
		if (nl < 1) {
			const vl = Math.sqrt(vv) || 1;
			nx = (-vy / vl) * br.strafe;
			ny = (vx / vl) * br.strafe;
			nl = 1;
		}
		// 当たったときの痛さ（大きい五角形ほど強くよける）
		const hurt = Math.min(2, 0.5 + b.dmg / 8 + b.r / 80);
		const k = ((safe - cd) / safe + 0.5) * (1 - (tc / look) * 0.6) * hurt * k0;
		ox += (nx / nl) * k;
		oy += (ny / nl) * k;
		// すぐそばなら、少しブレーキをかける
		const d = Math.hypot(px, py);
		if (d < safe) {
			ox -= (px / (d || 1)) * 0.6 * k0;
			oy -= (py / (d || 1)) * 0.6 * k0;
		}
	}
	return [ox, oy];
};

/** 相手 e が自分 t にとってどれだけ危ないか（撃ち合いの強さの比に相性をかけたもの。1で互角） */
const menace = (t: Tank, e: Tank): number =>
	e.npc ? 2 : (bite(e) * match(t, e)) / bite(t);

/** 戦っていない危ない相手から取る間合い（型ごと） */
const STAND: Partial<Record<Kind, number>> = {
	cannon: 800,
	factory: 1000,
	drone: 950,
	spread: 650,
	focus: 600,
	ram: 600,
	basic: 500,
	trap: 450,
	sniper: 300,
};

/** 危ない相手として数える下限（これより弱い相手からは逃げない） */
const MENACE_MIN = 0.45;

/**
 * レジェンドの逃げ道。16方向について、その向きへ全速で進んだ先（0.75・1.5・2.5秒後）で、
 * 危ない相手・敵のドローンの群れ・壁・巣にどれだけ近いかを試算し、いちばん安全な向きを選ぶ。
 * 相手は追ってくるものとして見積もる。弱い相手は数えない（弱い相手までよけると、
 * 行ったり来たりして足が止まり、追ってくる相手に削りきられる）
 */
const fleeDir = (t: Tank, w: World, br: Brain): [number, number] => {
	const sp = t.n.speed * (t.def.speed ?? 1);
	const S = w.size - t.r;
	const foes: {
		x: number;
		y: number;
		vx: number;
		vy: number;
		k: number;
		sp: number;
	}[] = [];
	const low = t.hp / t.maxHp < 0.5;
	for (const o of w.tanks) {
		if (o === t || o.dead || allied(t, o) || o.shield > 0) continue;
		if (Math.hypot(o.x - t.x, o.y - t.y) > 2200) continue;
		if (!onScreen(t, o.x, o.y) && !br.known.has(o) && o !== t.lastBy) continue;
		const k = menace(t, o);
		// 体力が半分を切ったら、弱い相手にも近づかない（密着されて体当たりを受ける・
		// 弱い弾でも当たるたびに回復待ちが最初からになる）
		if (k < MENACE_MIN && !(rammy(o) && o.level >= 30) && !low) continue;
		foes.push({
			x: o.x,
			y: o.y,
			vx: o.vx,
			vy: o.vy,
			k: Math.max(k, k < MENACE_MIN ? 0.35 : 0.6),
			sp: o.n.speed * (o.def.speed ?? 1),
		});
	}
	const sw = br.swarm;
	if (sw)
		foes.push({
			x: sw.x,
			y: sw.y,
			vx: 0,
			vy: 0,
			k: 1.2 * Math.min(1, sw.n / 5),
			sp: 5,
		});
	const vl = Math.hypot(t.vx, t.vy) || 1;
	// 飛んでくる弾も同じ試算に入れる（弾よけを別にすると、弾の中で行ったり来たりして逃げられない）
	const shots: Shot[] = [];
	for (const b of w.near(t.x, t.y, 950))
		if (b instanceof Shot && !b.dead && b.team !== t.team && b.dmg > 0)
			shots.push(b);
	// 撃ってくる相手からまっすぐ逃げると、先読みの弾が背中に当たりつづける。
	// 相手から見て横へ、短い間隔で左右を入れかえながら逃げる
	let jx = 0;
	let jy = 0;
	const by = t.lastBy;
	if (br.tune.juke > 0 && by && !by.dead && !rammy(by) && !by.def.drones) {
		const d = Math.hypot(t.x - by.x, t.y - by.y) || 1;
		if (d > 350 && d < 1800 && br.clock - br.hitAt < 240) {
			const side = Math.floor(br.clock / br.tune.jukeT) % 2 ? 1 : -1;
			jx = (-(t.y - by.y) / d) * side * br.tune.juke;
			jy = ((t.x - by.x) / d) * side * br.tune.juke;
		}
	}
	let best: [number, number] = [0, 0];
	let bc = Number.POSITIVE_INFINITY;
	for (let i = 0; i < 16; i++) {
		const a = (i * Math.PI) / 8;
		const dx = Math.cos(a);
		const dy = Math.sin(a);
		let c = shots.length
			? (shotCost(t, shots, dx, dy, 66, S) / t.maxHp) * br.tune.fleeShot
			: 0;
		for (const T of [45, 90, 150]) {
			const x = clamp(t.x + dx * sp * T, -S, S);
			const y = clamp(t.y + dy * sp * T, -S, S);
			for (const f of foes) {
				// 相手はいまの動きを少し続けてから、こちらへ追ってくる
				const lead = Math.min(T, 30);
				const d =
					Math.hypot(x - (f.x + f.vx * lead), y - (f.y + f.vy * lead)) -
					f.sp * T * 0.7;
				c += (f.k * f.k) / (Math.max(d, 80) / 500) ** 2;
			}
			// 壁ぎわ・隅は逃げ場がなくなる
			const ex = S - Math.abs(x);
			const ey = S - Math.abs(y);
			if (ex < 700) c += ((700 - ex) / 700) ** 2 * 3;
			if (ey < 700) c += ((700 - ey) / 700) ** 2 * 3;
			// 巣のまわりは突撃三角と人が多い
			const r = Math.hypot(x, y);
			if (w.rules.nest && r < NEST + 700) c += ((NEST + 700 - r) / 700) * 2.5;
			// 敵の陣地
			for (const b of w.bases)
				if (
					b.side !== t.side &&
					x > b.x0 - 400 &&
					x < b.x1 + 400 &&
					y > b.y0 - 400 &&
					y < b.y1 + 400
				)
					c += 6;
		}
		// いまの進む向きを続けやすくする（向きを変えるたびに足が止まる）
		c -= ((dx * t.vx + dy * t.vy) / vl) * 0.25 * Math.min(1, vl / (sp * 0.5));
		c -= dx * jx + dy * jy;
		if (c < bc) {
			bc = c;
			best = [dx, dy];
		}
	}
	return best;
};

/** (dx,dy) へキーを押しつづけたとき、T フレーム先までに弾からどれだけ受けるか（早く当たるものほど重い） */
const shotCost = (
	t: Tank,
	shots: Shot[],
	dx: number,
	dy: number,
	T: number,
	S: number,
): number => {
	const acc = t.n.speed * (t.def.speed ?? 1) * (1 - FRICTION);
	let x = t.x;
	let y = t.y;
	let vx = t.vx;
	let vy = t.vy;
	let c = 0;
	const hit = new Set<Shot>();
	for (let k = 1; k <= T; k++) {
		vx = vx * FRICTION + dx * acc;
		vy = vy * FRICTION + dy * acc;
		x = clamp(x + vx, -S, S);
		y = clamp(y + vy, -S, S);
		if (k % WEAVE_STEP) continue;
		for (const b of shots) {
			if (hit.has(b)) continue;
			const bx = b.x + b.vx * k;
			const by = b.y + b.vy * k;
			const R = t.r + b.r + 4;
			if ((bx - x) ** 2 + (by - y) ** 2 < R * R) {
				hit.add(b);
				// 早く当たるものほど重い（先のものは、あとで向きを変えればよけられる）
				c += b.dmg * (1.3 - k / T);
			}
		}
	}
	return c;
};

/** 弾よけで先まで試すフレーム数と、試す間隔 */
const WEAVE_T = 36;
const WEAVE_STEP = 3;
const DIRS = [...Array(8)].map((_, i) => [
	Math.cos((i * Math.PI) / 4),
	Math.sin((i * Math.PI) / 4),
]);

/**
 * 8方向と止まる、の9通りについて、その向きへキーを押しつづけたら弾にどれだけ当たるかを試算し、
 * 当たりがいちばん少なく、行きたい向き（mx,my）に近いものを選ぶ。弾がなければ行きたい向きのまま
 */
const weave = (
	t: Tank,
	w: World,
	mx: number,
	my: number,
	offK: number,
): [number, number] => {
	const shots: Shot[] = [];
	const WT = WEAVE_T;
	for (const b of w.near(t.x, t.y, 650))
		if (b instanceof Shot && !b.dead && b.team !== t.team && b.dmg > 0)
			shots.push(b);
	if (!shots.length) return [mx, my];
	const S = w.size - t.r;
	const ml = Math.hypot(mx, my);
	const cost = (dx: number, dy: number) => shotCost(t, shots, dx, dy, WT, S);
	const base = cost(ml > 0.01 ? mx / ml : 0, ml > 0.01 ? my / ml : 0);
	if (base <= 0) return [mx, my];
	let best: [number, number] = [mx, my];
	let bc = base;
	for (const [dx, dy] of [...DIRS, [0, 0]]) {
		// 行きたい向きから外れるほど、少しだけ損とする
		const off = ml > 0.01 ? (1 - (dx * mx + dy * my) / ml) * offK : 0;
		const c = cost(dx, dy) + off;
		if (c < bc) {
			bc = c;
			best = [dx, dy];
		}
	}
	return best;
};

/** 近くの迷路の壁から離れる向き */
const wallAvoid = (t: Tank, w: World): [number, number] => {
	let ox = 0;
	let oy = 0;
	const R = t.r + 45;
	const c0 = (v: number) => Math.floor((v - R + MAZE_HALF) / CELL);
	const c1 = (v: number) => Math.floor((v + R + MAZE_HALF) / CELL);
	for (let cx = c0(t.x); cx <= c1(t.x); cx++)
		for (let cy = c0(t.y); cy <= c1(t.y); cy++) {
			if (!w.wallCell(cx, cy)) continue;
			const bx = cx * CELL - MAZE_HALF;
			const by = cy * CELL - MAZE_HALF;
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
	// レジェンドの、入り乱れる戦場での立ち回り（訓練場の1対1では使わない）
	const brawl = br.legend && !w.duel;
	let help = 0;
	for (const e of w.tanks) {
		if (e === t || e.dead) continue;
		const d = Math.hypot(e.x - t.x, e.y - t.y);
		if (allied(t, e)) {
			if (d < 600) help += power(e);
			continue;
		}
		// レジェンドは人と同じ画面の中だけ見える（ほかのCPUは丸く見る）
		const out = br.legend
			? !onScreen(t, e.x, e.y)
			: d > view * (br.cheat ? CHEAT_VIEW : 1);
		if (out || !w.clear(t.x, t.y, e.x, e.y)) continue;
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
	br.enemies = vis.length;
	place(t, w, br, vis);
	const Q = br.quirk;
	const A = br.anchor;
	/** いたい場所から遠すぎる相手（芋・巣の人は追わない） */
	const outside = (e: Tank) =>
		!!A &&
		(Q === "camper" || Q === "nester") &&
		Math.hypot(e.x - A.x, e.y - A.y) > br.leash + 350;
	/** 撃たれた相手としか戦わない */
	const meek = Q === "passive" || Q === "friendly";

	// 敵のドローン（Overlord など）。持ち主が見えなくても、群れが近いと危ない
	let dn = 0;
	let sx = 0;
	let sy = 0;
	let owner: Tank | null = null;
	let guard: Shot | null = null;
	let gd = 300;
	// レジェンドは遠くの群れにも気づく（群れは本体より速く、近づいてからでは一度に半分以上削られる）
	for (const b of w.near(t.x, t.y, br.legend ? br.tune.swarmSee : 560)) {
		if (!(b instanceof Shot) || b.dead || !b.droneLike || friendly(t, b))
			continue;
		dn++;
		sx += b.x;
		sy += b.y;
		owner = b.owner;
		const d = Math.hypot(b.x - t.x, b.y - t.y);
		if (d < gd) {
			gd = d;
			guard = b;
		}
	}
	const sw = owner && dn >= 2 ? { x: sx / dn, y: sy / dn, n: dn, owner } : null;
	br.swarm = sw;
	br.guard = guard;

	br.threats = vis.filter((e) => dist(e) < 750);
	let near = br.threats.reduce((a, e) => a + power(e), 0);
	if (sw) near += swarmPower(sw) * (br.threats.includes(sw.owner) ? 0.5 : 1);
	const by = t.lastBy;
	const shooter =
		br.clock - br.hitAt < 90 && by && !by.dead && by.team !== t.team
			? by
			: null;
	if (shooter && !br.known.has(shooter))
		br.known.set(shooter, { first: br.clock - P.notice, last: br.clock });
	// 撃ってきた相手は、しばらく根に持つ
	if (shooter) br.grudge.set(shooter, br.clock + 300 + P.grudge * 1500);
	for (const [e, f] of br.grudge)
		if (e.dead || f < br.clock) br.grudge.delete(e);
	chat(t, w, br, vis, shooter);

	// 裏切り（FFA・迷路）：弱った仲間がそばにいたら、横取りして倒す
	const tr = traitorOf(t);
	if (tr && t.side < 0 && hpk > 0.5) {
		const v = tr.live.find(
			(o) => o !== t && o.shield <= 0 && dist(o) < 450 && o.hp / o.maxHp < 0.3,
		);
		if (v) {
			betray(t);
			br.grudge.set(v, br.clock + 3000);
			for (const o of tr.live) {
				const ob = brains.get(o);
				if (ob && o !== t) ob.grudge.set(t, ob.clock + 3600);
			}
			engage(br, v);
			return;
		}
	}

	// 低レベルの突進者：自分よりずっと高いレベルの戦車へ、逃げずに突っこむ
	if (br.style === "rammer") {
		let big: Tank | null = null;
		for (const e of vis)
			if (
				e.shield <= 0 &&
				e.level >= t.level + 10 &&
				(!big || e.level > big.level)
			)
				big = e;
		if (big) {
			engage(br, big);
			return;
		}
	}

	// 逃げる：体力が少ない、または近くの敵がまとめて強い（味方がいれば心強い）。
	// 突進者は逃げない。タックラーは強い相手を承知で突っこむので、体力が減るまで逃げない
	const ram = br.plan.dist === 0;
	// 組の仲間は、少し離れていても助けに来る
	const mates = matesOf(t);
	for (const m of mates) {
		const d = dist(m);
		if (d >= 600 && d < 1000) help += power(m) * 0.7;
	}
	const side = me + help * (mates.length ? 0.85 : 0.6);
	const danger = br.style !== "rammer" && (br.threats.length > 0 || !!sw);
	const scared =
		danger &&
		(hpk < P.retreat ||
			(br.style !== "tackler" &&
				(near > side * (ram ? 1.2 : 1.45) * (FEAR[Q] ?? 1) ||
					(t.level < 12 && near > side * 1.1 * (FEAR[Q] ?? 1)))));
	const still = danger && br.mode === "flee" && hpk < P.retreat + 0.2;
	// レジェンド：ずっと格上の相手からは、1対1でも早めに離れる（育つまでやられないのが記録の第一歩）。
	// 何人も入り乱れているところにも長くいない（横から撃たれて削られる）
	// 画面に映っているうちは離れつづける（脅威の範囲の境目で、逃げると集めるを行き来しない）
	// 撃ち合いの強さは、自分も相手も同じ見積もり（bite）でくらべる。power とくらべると、
	// 同じ Lv45 でも少し削られただけで格上に見えて逃げてしまう。相手の型との相性もかける
	const fear = br.tune.fear;
	/** その相手から逃げだす強さ（育ちきって元気な相手には低い） */
	// ただし、こちらの用意ができていて相手が1人のときは挑む：体力があり、ドローンがそろい、
	// ほかに育ちきった相手が近くにいないとき。1対1でドローンがそろっていれば、Lv45 の7割を
	// 体力をほとんど減らさずに倒せる（scripts/tank-lab.ts）。足りないのは横やりと、そろう前の戦い
	const tops = vis.filter((e) => e.level >= 40 && e.shield <= 0);
	const cur1 = br.mode === "fight" ? br.target : null;
	const set = (e: Tank): boolean => {
		if (br.tune.gate <= 0) return false;
		// ドローン使いには自分からは挑まない（群れどうしの戦いは、勝っても大きく削られる）
		if (t.def.drones && (kindOf(e) === "drone" || kindOf(e) === "factory"))
			return false;
		const on = e === cur1;
		if (hpk < (on ? 0.45 : br.tune.bold || 0.6)) return false;
		if (t.def.drones && t.drones < t.maxDrones() * (on ? 0.4 : 0.85))
			return false;
		const R = on ? 900 : 1500;
		return !tops.some((o) => o !== e && dist(o) < R);
	};
	// 1対1の実測：育ちきった相手のうち、ほぼ無傷で倒せる型は獲物、落とされやすい型は避ける
	const du = brawl && br.tune.duel > 0 ? DUEL[t.def.id] : undefined;
	const duelOf = (e: Tank): number => {
		if (!du || e.level < 40) return 0;
		const k = e.def.id === "skimmer" ? "skimmer" : kindOf(e);
		const r = du[k];
		if (!r) return 0;
		if (r[1] >= 0.08 || r[2] >= 0.25) return -1;
		return r[1] <= 0.02 && r[2] <= 0.1 && r[0] >= 0.4 ? 1 : 0;
	};
	const fearOf = (e: Tank): number => {
		const dv = duelOf(e);
		if (dv > 0) return Math.max(fear, 1.6);
		if (dv < 0 && e.hp / e.maxHp > 0.5) return Math.min(fear, 0.6);
		return e.level >= 40 && e.hp / e.maxHp > 0.5 && !set(e)
			? Math.min(fear, br.tune.fearTop)
			: fear;
	};
	const meB = bite(t);
	// 弾の戦車のレジェンドは、ドローン使いと Skimmer を手ごわく見る（1対1でも1〜2割落とされる相手）
	const gun = brawl && !t.def.drones && br.plan.dist !== 0;
	const foe = (e: Tank) =>
		bite(e) *
		(brawl ? match(t, e) : 1) *
		(gun &&
		(kindOf(e) === "drone" || kindOf(e) === "factory" || e.def.id === "skimmer")
			? br.tune.swarmFear
			: 1);
	const outclassed =
		brawl &&
		vis.some(
			(e) =>
				e.shield <= 0 &&
				foe(e) > meB * fearOf(e) &&
				(dist(e) < br.tune.shy ||
					(br.mode === "flee" && dist(e) < br.tune.shy + 400)),
		);
	if (outclassed && !br.threats.length)
		br.threats = vis.filter((e) => foe(e) > meB * fearOf(e));
	const mob =
		brawl &&
		br.threats.filter((e) => e.shield <= 0 && foe(e) > meB * br.tune.pair)
			.length >= 2;
	// レジェンドは1対1なら逃げない（子分やドローンの数におびえて引くと、攻めが止まって削られる）
	// ただし体力が減ったら逃げる（逃げも戦いもせずに集めつづけて、撃たれっぱなしにならないように）
	const duel =
		br.sharp &&
		br.threats.length <= 1 &&
		!outclassed &&
		(!brawl || hpk >= P.retreat);
	// レジェンド：体力が減ったら、画面に映る敵から離れて回復を待つ（削られたまま次の戦いに入らない）
	const rest =
		brawl &&
		hpk < br.tune.rest &&
		vis.some((e) => e.shield <= 0 && foe(e) > meB * 0.7);
	if (rest && !br.threats.length) br.threats = vis.slice(0, 4);
	// レジェンド：深手なら、映っている敵がどれだけ遠くても離れる。30秒撃たれなければ一気に治るので、
	// 図形も集めずに静かな所で待つ
	const hide = brawl && hpk < br.tune.hide;
	if (hide && vis.length && !br.threats.length) br.threats = vis.slice(0, 4);
	// レジェンド：撃ち合いで負けている（自分のほうが体力の減りが速い）なら、深手になる前に引く
	const cur0 = br.mode === "fight" ? br.target : null;
	const losing =
		brawl &&
		!!cur0 &&
		!cur0.dead &&
		hpk < 0.8 &&
		hpk < cur0.hp / cur0.maxHp - br.tune.trade &&
		foe(cur0) > meB * 0.6;
	// レジェンド：追ってくるのが1人だけで、撃ってきているなら、背を向けずに撃ち返す
	// （逃げても足は同じで、背中を撃たれつづける。1対1なら弾よけで勝てる）
	const foe1 = br.threats[0];
	// ドローン使い：格上でも、逃げて引きはなせない（こちらへ詰めてくる）なら、背中を撃たれるより
	// 向き直ってドローンで戦う（弾の戦車で同じにすると点が下がった）
	const gaining =
		!!foe1 &&
		!!t.def.drones &&
		kindOf(t) !== "cannon" &&
		((foe1.vx - t.vx) * (t.x - foe1.x) + (foe1.vy - t.vy) * (t.y - foe1.y)) /
			(dist(foe1) || 1) >
			0.3;
	const chased =
		brawl &&
		br.tune.turn > 0 &&
		br.threats.length === 1 &&
		!sw &&
		(!outclassed || gaining) &&
		!mob &&
		foe1 === shooter &&
		foe1.hp / foe1.maxHp < hpk + br.tune.turn;
	if (
		!chased &&
		(((scared || still) && !duel) ||
			outclassed ||
			mob ||
			rest ||
			losing ||
			(hide && vis.length > 0))
	) {
		br.mode = "flee";
		br.target = null;
		return;
	}

	// タックラー：矢印の向きを頼りに1位を、どこからでも追う（見えている相手に撃たれたらそちらが先）
	if (br.style === "tackler" && t.level >= 20 && hpk > P.retreat + 0.15) {
		const L = leaderOf(t, w);
		const busy = shooter && shooter !== L && vis.includes(shooter);
		if (L && L.shield <= 0 && !busy) {
			if (vis.includes(L)) engage(br, L);
			else {
				// 分かるのは矢印の向きだけ。その向きへ少し先まで進んでみる
				const a =
					Math.atan2(L.y - t.y, L.x - t.x) + noise(br.clock, t.id) * 0.15;
				const x = t.x + Math.cos(a) * 600;
				const y = t.y + Math.sin(a) * 600;
				br.mode = "fight";
				br.target = L;
				br.lost = 1;
				br.seen = { x, y, f: br.clock };
			}
			return;
		}
	}

	// 今の相手
	let cur = br.mode === "fight" ? br.target : null;
	if (cur?.dead) cur = null;
	// 芋・巣の人は、いたい場所から離れた相手を追わない（撃たれている間は別）
	if (cur && outside(cur) && cur !== shooter) cur = null;
	if (cur && !vis.includes(cur)) {
		const seer = br.style === "seer";
		// 読みの達人：見えない相手の位置を、飛んでくる弾からさかのぼって読み直す
		const r = seer ? readShots(t, w, br, cur, view) : null;
		if (r) br.seen = r;
		br.lost += seer ? (r ? 1 : P.react * 0.5) : P.react;
		if (outside(cur)) br.lost = 9999;
		if (
			br.lost > 150 + P.aggro * 150 ||
			(!seer && Math.hypot(br.seen.x - t.x, br.seen.y - t.y) < 100)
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
		const ratio = (power(e) / me) * (brawl ? match(t, e) : 1);
		const mad = (br.grudge.get(e) ?? 0) > br.clock;
		if (meek && !mad && e !== shooter) continue;
		// 休戦中の相手は撃たない。だますつもりなら、近づくか弱ったところを襲う
		const pc = br.peace.get(e);
		if (pc && e !== shooter) {
			if (!pc.fake || (d > 380 && e.hp / e.maxHp > 0.4)) continue;
			br.peace.delete(e);
		}
		if (outside(e) && e !== shooter) continue;
		// ドローン使いの達人は強い相手にも挑む。根に持っている相手には少し無理をする
		// レジェンドは、弱っていても撃ち負けるほど格上の相手には挑まない
		if (brawl && e !== shooter && foe(e) > meB * fearOf(e)) continue;
		// 体力の多い互角の相手には、自分からは挑まない（弱った相手・ほかと戦っている相手を選ぶ）
		if (
			brawl &&
			!(br.tune.bold > 0 && hpk >= br.tune.bold && duelOf(e) >= 0) &&
			!(duelOf(e) > 0 && hpk >= 0.8) &&
			e !== shooter &&
			e !== cur &&
			e.hp / e.maxHp > 0.7 &&
			foe(e) > meB * br.tune.even &&
			brains.get(e)?.target !== t &&
			!(brains.get(e)?.mode === "fight" && brains.get(e)?.target)
		)
			continue;
		const brave = brawl
			? fearOf(e) * 0.9
			: (br.style === "overlord" ? 2.4 : mad ? 1.6 + 0.6 * P.grudge : 1.6) *
				(BRAVE[Q] ?? 1);
		if (ratio > brave && e !== shooter && e !== cur) continue;
		// ずっとレベルの低い相手は、倒しても得るものが少ないので、すぐそばにいるときだけ
		if (Q !== "bully" && e.level < t.level - 20 && d > 300 && e !== shooter)
			continue;
		// 横取りする人は、弱った相手なら囲まれていても狙う
		const steal = P.vulture && e.hp / e.maxHp < 0.35;
		let s =
			d / 500 +
			e.hp / e.maxHp +
			ratio * 1.4 -
			Math.log10(1 + e.score) * 0.25 +
			(steal ? -1 : crowd(w, t, e) * 0.9) +
			noise(t.id, e.id) * 0.8;
		if (e === shooter) s -= 1.2;
		// 裏切り者（チーム戦）：もとの組を狙う
		if (tr && t.side >= 0 && tr.live.includes(e)) s -= 1.5;
		// 弱い者いじめは、レベルの低い相手ほど選ぶ
		if (Q === "bully") s += (Math.min(2, ratio) - 0.7) * 2.5;
		if (e === cur) s -= 1;
		if (mad) s -= 0.8 + P.grudge;
		// ドローンを向けてくる相手は、本体を狙う
		if (sw && e === sw.owner) s -= 0.9;
		// 読みの達人は、ほかと撃ちあっていてこちらを見ていない相手を選ぶ
		if (br.style === "seer") {
			const eb = brains.get(e);
			if (eb ? eb.mode === "fight" && eb.target !== t : e.firing) s -= 0.6;
		}
		if (s < bs) {
			bs = s;
			best = e;
		}
	}
	// レジェンド：近づいてくる体当たりの戦車は、ほかを置いて先に相手をする（横からぶつけられないように）
	if (brawl && !ram) {
		const r = vis.find(
			(e) =>
				rammy(e) && e.shield <= 0 && dist(e) < 650 && foe(e) <= meB * fearOf(e),
		);
		if (r) best = r;
	}
	// レジェンドのドローン使いは、体力が減っていても、ずっと弱い相手ならドローンで離れて倒す
	const safeHit = brawl && !!t.def.drones && !!best && foe(best) < meB * 0.7;
	if (chased) {
		engage(br, foe1);
		return;
	}
	// 組：仲間を撃っている相手・仲間が戦っている相手に、みんなで向かう（撃たれているときはその相手が先）
	if (
		mates.length &&
		hpk > Math.max(0.5, P.retreat + 0.1) &&
		!(shooter && vis.includes(shooter))
	) {
		const call = squadCall(t, br, mates, me);
		// 見えている相手か、すぐそばの相手だけ。低いレベルの人は自分の近くの相手だけ（スレ：Lv30までは戦うな、戦うならLv15以上の仲間と）
		const cd = call ? dist(call) : 0;
		if (call && (t.level >= 15 ? vis.includes(call) || cd < 700 : cd < 450)) {
			focus(br, call, vis);
			return;
		}
	}
	if (best && (hpk > P.retreat + 0.1 || safeHit)) {
		// 図形集めの途中なら、近いか撃たれたとき・根に持っている相手だけ相手をする
		// レジェンドは見えた相手にすぐ向かう
		const eager =
			br.legend ||
			best === cur ||
			best === shooter ||
			br.mode === "fight" ||
			(br.grudge.get(best) ?? 0) > br.clock ||
			best === sw?.owner ||
			dist(best) < 300 + 500 * P.aggro;
		if (eager) {
			engage(br, best);
			return;
		}
	}
	// 読みの達人：見えない所から撃たれたら、弾をさかのぼって撃ち返す
	if (
		br.style === "seer" &&
		shooter &&
		!vis.includes(shooter) &&
		hpk > P.retreat + 0.1
	) {
		const r = readShots(t, w, br, shooter, view);
		if (r) {
			if (br.target !== shooter) {
				br.vx = 0;
				br.vy = 0;
			}
			br.mode = "fight";
			br.target = shooter;
			br.seen = r;
			br.lost = Math.max(br.lost, 1);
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
	const hunting =
		brawl &&
		br.tune.hunt > 0 &&
		t.level >= 45 &&
		hpk >= 0.6 &&
		!vis.some((e) => e.level >= 38);
	if (hunting && !br.hunting) br.wander.t = 0;
	br.hunting = hunting;
	if (hide) {
		br.shape = null;
		return;
	}
	if (!br.shape || br.shape.dead || Math.random() < 0.3)
		br.shape = pickShape(
			t,
			w,
			view,
			A ? { ...A, r: br.leash } : null,
			br.legend,
		);
	// 敵を探して回っているレジェンドは、通り道の図形だけ拾う
	if (
		hunting &&
		br.shape &&
		Math.hypot(br.shape.x - t.x, br.shape.y - t.y) > br.tune.hunt
	)
		br.shape = null;
	// 歩き回るのが好きな人は、近くの図形しか拾わない
	if (
		Q === "explorer" &&
		br.shape &&
		Math.hypot(br.shape.x - t.x, br.shape.y - t.y) > 320
	)
		br.shape = null;
};

/** 合図に乗る強さ（敵どうしで休戦するか） */
const TRUST: Partial<Record<Quirk, number>> = {
	friendly: 0.85,
	passive: 0.7,
	coward: 0.6,
	farmer: 0.5,
	explorer: 0.5,
	afk: 0.4,
	camper: 0.35,
	escort: 0.3,
	grudger: 0.25,
	nester: 0.2,
	longshot: 0.2,
	spammer: 0.15,
	vulture: 0.1,
	rusher: 0.1,
	berserker: 0.05,
	bully: 0.05,
};
/** 合図に乗ったふりをして、あとで不意打ちする強さ */
const LIAR: Partial<Record<Quirk, number>> = {
	friendly: 0,
	passive: 0.02,
	coward: 0.05,
	bully: 0.5,
	vulture: 0.5,
	rusher: 0.25,
	berserker: 0.2,
	grudger: 0.15,
};

/**
 * 合図のやりとり。合図は撃たずに砲身を振ったり回したりすること（人もCPUも同じ。オートスピンは合図にならない）。
 * 戦っている最中・撃たれた直後・ほかの敵がそばにいるときはかまわない
 * （合図で動きが止まって弱くならないように）。味方には返しやすく、敵とは性格しだいで
 * 回し返して休戦する。だますつもりの人もいる。休戦中に撃たれたら強く根に持つ
 */
const chat = (
	t: Tank,
	w: World,
	br: Brain,
	vis: Tank[],
	shooter: Tank | null,
): void => {
	const P = br.p;
	const Q = br.quirk;
	if (shooter && br.peace.has(shooter)) {
		br.peace.delete(shooter);
		br.grudge.set(shooter, br.clock + 1200 + P.grudge * 1800);
		br.waveT = 0;
		br.replyT = 0;
	}
	for (const [e, p] of br.peace)
		if (e.dead || p.until < br.clock) br.peace.delete(e);
	for (const [e, f] of br.asked)
		if (e.dead || br.clock - f > 600) br.asked.delete(e);
	for (const e of br.spinSeen) if (e.dead || !e.waving) br.spinSeen.delete(e);
	for (const e of br.answered.keys()) if (e.dead) br.answered.delete(e);

	const busy =
		br.mode === "fight" ||
		br.mode === "flee" ||
		br.clock - br.hitAt < 300 ||
		br.afkT > 0;
	const near = (e: Tank) => Math.hypot(e.x - t.x, e.y - t.y);
	for (const e of w.tanks) {
		if (e === t || e.dead || e.npc || near(e) > 600) continue;
		if (!e.waving || br.spinSeen.has(e)) continue;
		br.spinSeen.add(e);
		// 自分の合図に回し返してくれた
		if (br.asked.has(e)) {
			br.asked.delete(e);
			if (e.team !== t.team && !busy)
				br.peace.set(e, {
					until: br.clock + 1800 + Math.random() * 1800,
					fake: false,
				});
			continue;
		}
		// 自分が回しているあいだは、ほかの回しに乗らない（回し合いが広がらないように）
		// 合図し終えてすぐと、同じ相手にもう返したときは乗らない。
		// 返事の動きもほかの人からは合図に見えるので、これがないと味方どうしで回し合いが終わらない
		if (busy || br.waveT > 0 || br.replyT > 0) continue;
		if (br.clock - br.waveEnd < 900) continue;
		if (br.clock - (br.answered.get(e) ?? -9999) < 2400) continue;
		const mate = e.team === t.team;
		if (mate) {
			const p =
				Q === "friendly" || Q === "escort" ? 0.9 : Q === "afk" ? 0.3 : 0.65;
			if (Math.random() < p) {
				waveBack(br, e);
				if (Math.random() < (Q === "escort" || Q === "friendly" ? 0.8 : 0.35)) {
					br.pal = e;
					br.palUntil = br.clock + 600 + Math.random() * 1200;
				}
			}
			continue;
		}
		// 達人と、根に持っている相手には乗らない
		if (br.master || (br.grudge.get(e) ?? 0) > br.clock) continue;
		// ほかの敵がそばにいたら、それどころではない
		if (vis.some((o) => o !== e && !br.peace.has(o) && near(o) < 700)) continue;
		const ok = TRUST[Q] ?? 0.25;
		const liar = LIAR[Q] ?? 0.1;
		const r = Math.random();
		const until = br.clock + 1800 + Math.random() * 1800;
		if (r < ok) {
			waveBack(br, e);
			br.peace.set(e, { until, fake: false });
		} else if (r < ok + (1 - ok) * liar) {
			waveBack(br, e);
			br.peace.set(e, { until, fake: true });
		}
	}

	// 自分から合図する：ひまなとき、近くの気になる相手に
	if (busy || br.mode !== "farm" || br.master || br.clock - br.saidAt < 1800)
		return;
	if (br.waveT > 0 || br.replyT > 0) return;
	const k =
		Q === "friendly" ? 0.04 : Q === "passive" || Q === "escort" ? 0.015 : 0.003;
	if (Math.random() > k * (P.react / 10)) return;
	let pick: Tank | null = null;
	for (const e of w.tanks) {
		if (e === t || e.dead || e.npc || e.shield > 0 || near(e) > 500) continue;
		if (br.grudge.has(e) || br.peace.has(e)) continue;
		if (e.team !== t.team && vis.some((o) => o !== e && near(o) < 700))
			continue;
		pick = e;
		break;
	}
	if (!pick) return;
	br.saidAt = br.clock;
	br.asked.set(pick, br.clock);
	br.waveT = 70 + Math.random() * 40;
};
/** 少し間をおいて回し返す */
const waveBack = (br: Brain, e: Tank): void => {
	if (br.replyT > 0 || br.waveT > 0) return;
	br.answered.set(e, br.clock);
	br.replyT = Math.round(15 + Math.random() * 30);
};

/** (A) から r の中で、壁と敵の陣地を避けた場所。なければ A そのもの */
const spotNear = (
	t: Tank,
	w: World,
	A: { x: number; y: number },
	r: number,
): { x: number; y: number } => {
	const S = w.size - 120;
	for (let i = 0; i < 20; i++) {
		const a = Math.random() * Math.PI * 2;
		const d = Math.sqrt(Math.random()) * r;
		const x = clamp(A.x + Math.cos(a) * d, -S, S);
		const y = clamp(A.y + Math.sin(a) * d, -S, S);
		const b = w.baseAt(x, y);
		if (w.hitsWall(x, y, 60) || (b >= 0 && b !== t.side)) continue;
		return { x, y };
	}
	return { x: A.x, y: A.y };
};

/** 個性に合わせて、いたい場所を決める */
const place = (t: Tank, w: World, br: Brain, vis: Tank[]): void => {
	const Q = br.quirk;
	if (Q === "camper") {
		const b = w.bases.find((b) => b.side === t.side);
		if (b) {
			br.anchor = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
			br.leash = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2 + 450;
		} else if (!br.anchor) {
			// 隅のどれか
			const S = w.size * 0.78;
			br.anchor = {
				x: Math.random() < 0.5 ? S : -S,
				y: Math.random() < 0.5 ? S : -S,
			};
			br.leash = 650;
		}
	} else if (Q === "nester") {
		const ok = w.rules.nest && t.level >= 28;
		br.anchor = ok ? { x: 0, y: 0 } : null;
		br.leash = NEST + 450;
	} else if (Q === "escort" && w.teams) {
		let best: Tank | null = null;
		for (const o of w.tanks)
			if (
				o !== t &&
				!o.dead &&
				o.team === t.team &&
				(!best || o.score > best.score)
			)
				best = o;
		br.anchor = best && best.score > t.score ? { x: best.x, y: best.y } : null;
		br.leash = 380;
	} else if (Q === "friendly" && !w.teams) {
		const f = vis.find((e) => !br.grudge.has(e) && e.shield <= 0);
		br.anchor = f ? { x: f.x, y: f.y } : null;
		br.leash = 300;
	}
	// 合図で仲よくなった味方には、しばらくついていく
	const pal = br.pal;
	if (pal && (pal.dead || br.palUntil < br.clock)) {
		br.pal = null;
		if (br.palAnchor) br.anchor = null;
		br.palAnchor = false;
	} else if (pal && (!br.anchor || br.palAnchor || Q === "escort")) {
		br.anchor = { x: pal.x, y: pal.y };
		br.leash = 340;
		br.palAnchor = true;
	}
	// 組：先頭の人（いちばん先に入った人）についていく。おんJ軍はみんなの真ん中に集まる
	const mates = matesOf(t);
	const sq = squadOf(t);
	if (mates.length && sq && Q !== "camper") {
		const lead = sq.squad.live.find((o) => o.side === t.side);
		if (sq.m.role === "mob") {
			// 離れすぎたら集まる（「一回集まろうや」）。集まったら近くでばらけて図形を集める
			const c = centerOf(mates);
			const far = Math.hypot(c.x - t.x, c.y - t.y);
			if (far > 1300 || (br.anchor && br.squadAnchor && far > 500)) {
				br.anchor = c;
				br.leash = 450;
			} else br.anchor = null;
		} else if (lead && lead !== t) {
			br.anchor = { x: lead.x, y: lead.y };
			br.leash = sq.m.role === "drone" ? 300 : 380;
		} else br.anchor = null;
		br.palAnchor = false;
		br.squadAnchor = true;
	} else if (br.squadAnchor) {
		br.squadAnchor = false;
		br.anchor = null;
	}
};

/**
 * 敵を探して回るレジェンドの次の行き先：巣と陣地から離れた中ほどの輪を、いまの場所から
 * 40〜70度先へ（いつも同じ向きに回る。真ん中を横切ると巣のまわりに長くいてしまう）
 */
const ringSpot = (t: Tank, w: World): { x: number; y: number } => {
	const S = w.size;
	const dir = t.id % 2 ? 1 : -1;
	const a0 = Math.atan2(t.y, t.x);
	for (let i = 0; i < 30; i++) {
		const a = a0 + dir * (0.7 + Math.random() * 0.5);
		const r = NEST + 1500 + Math.random() * (S * 0.72 - NEST - 1500);
		const x = Math.cos(a) * r;
		const y = Math.sin(a) * r;
		if (!w.hitsWall(x, y, 60) && w.baseAt(x, y) < 0) return { x, y };
	}
	return w.openSpot(60, (x, y) => Math.hypot(x, y) > NEST + 1500);
};

/** 集める図形：点数が高く近いもの */
const pickShape = (
	t: Tank,
	w: World,
	view: number,
	area: { x: number; y: number; r: number } | null,
	/** 巣の図形は集めない（レジェンド） */
	noNest = false,
): Shape | null => {
	let best: Shape | null = null;
	let bs = 0;
	const lowHp = t.hp / t.maxHp < 0.5;
	for (const b of w.near(t.x, t.y, view * 0.8)) {
		if (!(b instanceof Shape) || b.dead || b.crasher) continue;
		if (b.nest && (t.level < 28 || lowHp || noNest)) continue;
		if (area && Math.hypot(b.x - area.x, b.y - area.y) > area.r) continue;
		if (b.type === "alpha" && (t.level < 38 || t.def.noGun)) continue;
		// 低いレベルでは五角形・六角形は硬すぎて、ぶつかると死ぬ
		if (t.level < 15 && (b.type === "pentagon" || b.type === "hexagon"))
			continue;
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

/**
 * ドローン使いの達人（WR級のOverlordの立ち回り）。
 * - 群れの位置から相手までの時間で先読みし、少し奥を狙って通り抜けるように当て続ける
 * - 群れが相手に集まったら、離して（右クリック）まわりへ散らし、一斉に戻してはさむ
 * - 相手の正面（弾の出る向き）へはまっすぐ入らず、横へ回りこませてから当てる
 * - 相手が近いとき・体当たり車のとき・ドローンが半分を切ったとき（相手が弱っていなければ）は、
 *   群れを自分の前に置いて盾にする
 */
const droneMaster = (t: Tank, e: Tank, br: Brain, w: World): boolean => {
	let n = 0;
	let cx = 0;
	let cy = 0;
	let sp = 0;
	let close = 0;
	for (const s of w.shots) {
		if (s.owner !== t || !s.droneLike || !s.ctl || s.dead) continue;
		n++;
		cx += s.x;
		cy += s.y;
		sp += s.speed;
		if (br.lost === 0 && Math.hypot(s.x - e.x, s.y - e.y) < e.r + 90) close++;
	}
	// 見えないときは読んだ位置
	const at = br.lost > 0 ? whereNow(br) : { x: e.x, y: e.y };
	if (!n) {
		aim(t, br, at.x, at.y);
		return true;
	}
	cx /= n;
	cy /= n;
	sp /= n;
	const de = Math.hypot(at.x - t.x, at.y - t.y) || 1;
	const ux = (at.x - t.x) / de;
	const uy = (at.y - t.y) / de;
	const rammer = rammy(e) || brains.get(e)?.plan.dist === 0;
	const weak = e.hp / e.maxHp < 0.3;
	const few = n < t.maxDrones() * 0.5;

	if ((rammer && de < 520) || de < 300 || (few && !weak && de < 650)) {
		// 盾：自分と相手の間、相手寄りに群れを置く（体当たり車に間へ入られないように）
		const k = Math.min(de * 0.55, 170);
		aim(t, br, t.x + ux * k, t.y + uy * k);
		return true;
	}
	// 先読みは短めにする（ドローンは飛びながら向きを直せるので、読みすぎると遠回りになる）
	const now = whereNow(br);
	const T =
		Math.min(25, Math.hypot(now.x - cx, now.y - cy) / Math.max(0.5, sp)) *
		br.p.lead;
	const p = { x: now.x + br.vx * T, y: now.y + br.vy * T };
	// レジェンド：弾を撃つ相手には、群れをそろえてから一気に当てる
	if (br.sharp && br.lost === 0) {
		const g = mainBarrel(e);
		if (!e.def.drones && g && g.kind !== "trap")
			return strike(t, e, br, n, cx, cy, at, ux, uy);
	}
	br.clawT--;
	if (br.clawT < -70 && close >= Math.max(3, n * 0.6) && Math.random() < 0.08)
		br.clawT = 9;
	if (br.clawT > 0) {
		aim(t, br, p.x, p.y);
		t.repel = true;
		return false;
	}
	// 正面の弾幕へまっすぐ飛びこまず、相手の横へ回りこませてから当てる。
	// ドローン使いや罠の相手には正面がないので、まっすぐ本体へ当てにいく（回りこむと先に削られる）
	const gap = Math.hypot(cx - at.x, cy - at.y);
	const gun = mainBarrel(e);
	const bullets = !e.def.drones && !!gun && gun.kind !== "trap";
	if (br.lost === 0 && bullets && gap > e.r + 110) {
		const off = wrap(Math.atan2(cy - at.y, cx - at.x) - e.angle);
		if (Math.abs(off) < 1.1) {
			const a = e.angle + (off >= 0 ? 1.8 : -1.8);
			aim(
				t,
				br,
				at.x + Math.cos(a) * (e.r + 120),
				at.y + Math.sin(a) * (e.r + 120),
			);
			return true;
		}
	}
	// レジェンド：子分（Factory）が本体の前で守っていたら、子分のいない横から回りこんで当てる
	if (
		br.sharp &&
		br.lost === 0 &&
		gap > e.r + 110 &&
		e.def.barrels.some((b) => b.kind === "minion")
	) {
		let m = 0;
		let mx = 0;
		let my = 0;
		for (const s of w.shots)
			if (s.owner === e && s.droneLike && !s.dead) {
				m++;
				mx += s.x;
				my += s.y;
			}
		if (m && Math.hypot(mx / m - at.x, my / m - at.y) < 400) {
			const ma = Math.atan2(my / m - at.y, mx / m - at.x);
			const off = wrap(Math.atan2(cy - at.y, cx - at.x) - ma);
			if (Math.abs(off) < 1.3) {
				const a = ma + (off >= 0 ? 2.2 : -2.2);
				aim(
					t,
					br,
					at.x + Math.cos(a) * (e.r + 150),
					at.y + Math.sin(a) * (e.r + 150),
				);
				return true;
			}
		}
	}
	const dx = p.x - cx;
	const dy = p.y - cy;
	const l = Math.hypot(dx, dy) || 1;
	// 子分（Factory）は狙いのまわりを回りながら撃つので、相手のすこし向こうを狙って体当たりさせる
	// （原作wiki：相手より先をクリックすると、子分は回らずに突っこむ）。よける人に当たりやすい
	const OV = t.def.barrels.some((b) => b.kind === "minion") ? 300 : 60;
	aim(t, br, p.x + (dx / l) * OV, p.y + (dy / l) * OV);
	return true;
};

/**
 * 向かってくる敵のドローンの線から外れる向き（なければ 0, 0）。
 * ドローンは向きを変えるのに時間がかかるので、近づいてからまっすぐ横へ逃げると行き過ぎる
 */
const droneDodge = (t: Tank, w: World, br: Brain): [number, number] => {
	let ox = 0;
	let oy = 0;
	for (const b of w.near(t.x, t.y, 340)) {
		if (!(b instanceof Shot) || b.dead || !b.droneLike || b.team === t.team)
			continue;
		const px = t.x - b.x;
		const py = t.y - b.y;
		const vx = b.vx - t.vx;
		const vy = b.vy - t.vy;
		const vv = vx * vx + vy * vy;
		if (vv < 1) continue;
		const tc = (px * vx + py * vy) / vv;
		if (tc < 0 || tc > 45) continue;
		const cx = px - vx * tc;
		const cy = py - vy * tc;
		const cd = Math.hypot(cx, cy);
		const safe = t.r + b.r + 30;
		if (cd > safe) continue;
		let nx = cx;
		let ny = cy;
		let nl = cd;
		if (nl < 1) {
			const v = Math.sqrt(vv);
			nx = (-vy / v) * br.strafe;
			ny = (vx / v) * br.strafe;
			nl = 1;
		}
		const k = ((safe - cd) / safe + 0.3) * (1 - tc / 55);
		ox += (nx / nl) * k;
		oy += (ny / nl) * k;
	}
	const l = Math.hypot(ox, oy);
	return l > 0.05 ? [ox / l, oy / l] : [0, 0];
};

/**
 * 弾を撃つ相手への攻め方（droneMaster から）。弾幕は少しずつ送ったドローンを落としきるので、
 * 群れがそろうまで本体の後ろに隠し、そろったら全部でまっすぐ突っこみ、引き返さずに当てきる
 */
const strike = (
	t: Tank,
	e: Tank,
	br: Brain,
	n: number,
	cx: number,
	cy: number,
	at: { x: number; y: number },
	ux: number,
	uy: number,
): boolean => {
	if (br.diveT > 0 && n > 0) {
		br.diveT--;
		const gap = Math.hypot(at.x - cx, at.y - cy) || 1;
		// レジェンド：相手の砲がこちらを向いているあいだは、弾の通り道（自分と相手を結ぶ線）を
		// 外して横から回りこませ、近づいてから一斉に当てる。人の記録では、狙いを相手の横へ
		// 300〜400 ずらして群れを送り、Lv45 を1秒ほどで倒していた（LEGEND.md）
		// 回りこみは1回の突っこみに1度だけ：横の点（flankSide ±1）へ着いたら、そのまま本体へ（±2）
		if (br.legend && br.tune.flank > 0 && Math.abs(br.flankSide) < 2) {
			const back = Math.atan2(t.y - at.y, t.x - at.x);
			const off = wrap(e.angle - back);
			if (!br.flankSide)
				br.flankSide =
					Math.abs(off) < 0.9 && gap > br.tune.flank ? (off >= 0 ? -1 : 1) : 2;
			if (Math.abs(br.flankSide) === 1) {
				const a = back + br.flankSide * br.tune.flankA;
				const wx = at.x + Math.cos(a) * br.tune.flank;
				const wy = at.y + Math.sin(a) * br.tune.flank;
				const turned = Math.abs(wrap(Math.atan2(cy - at.y, cx - at.x) - back));
				if (
					Math.hypot(wx - cx, wy - cy) < 140 ||
					turned > br.tune.flankA * 0.75 ||
					gap < br.tune.flank * 0.6
				)
					br.flankSide *= 2;
				else {
					aim(t, br, wx, wy);
					return true;
				}
			}
		}
		// 少し奥を狙って通り抜けさせる
		aim(
			t,
			br,
			at.x + ((at.x - cx) / gap) * 80,
			at.y + ((at.y - cy) / gap) * 80,
		);
		return true;
	}
	br.flankSide = 0;
	if (
		n >= t.maxDrones() - 1 ||
		(br.tune.weakDive > 0 && n >= br.tune.weakDive && e.hp / e.maxHp < 0.3)
	) {
		br.diveT = br.tune.dive;
		aim(t, br, at.x, at.y);
		return true;
	}
	br.diveT = 0;
	// そろうまでは手元に置く。レジェンドは相手との間に置いて盾にする（人は前に200ほど）
	if (br.legend && br.tune.flank > 0)
		aim(t, br, t.x + ux * 170, t.y + uy * 170);
	else aim(t, br, t.x - ux * 130, t.y - uy * 130);
	return true;
};

/** その相手と戦うことにする（見えている相手） */
/**
 * 組でねらう相手。仲間を撃っている相手（Overlord と弱った仲間を守るのが先）、なければ仲間が戦っている相手。
 * 遠すぎる相手と、組でかかっても勝てない相手は選ばない
 */
const squadCall = (
	t: Tank,
	br: Brain,
	mates: Tank[],
	me: number,
): Tank | null => {
	let best: Tank | null = null;
	let bs = Number.POSITIVE_INFINITY;
	let all = me;
	for (const m of mates)
		if (Math.hypot(m.x - t.x, m.y - t.y) < 1200) all += power(m);
	const mob = roleOf(t) === "mob";
	const ffa = t.side < 0 && !mob;
	for (const m of mates) {
		const mb = brains.get(m);
		if (!mb || Math.hypot(m.x - t.x, m.y - t.y) > 1400) continue;
		const by = mb.clock - mb.hitAt < 120 ? m.lastBy : null;
		// FFA・迷路はまわりがみな敵なので、仲間を撃ってきた相手にだけ向かう（攻めに乗ると横から撃たれる）
		const cands: [Tank | null, number][] = [
			[by, 0],
			[mb.mode === "fight" && !ffa ? mb.target : null, 0.6],
		];
		for (const [e, k] of cands) {
			if (!e || e.dead || e.shield > 0 || allied(t, e)) continue;
			const d = Math.hypot(e.x - t.x, e.y - t.y);
			if (d > 950) continue;
			if (power(e) > all * (mob ? 1.4 : 1.1)) continue;
			let s = d / 600 + k + (e.hp / e.maxHp) * 0.5;
			if (k === 0 && roleOf(m) === "drone") s -= 0.8;
			if (k === 0 && m.hp / m.maxHp < 0.5) s -= 0.4;
			if (e === br.target) s -= 0.3;
			if (s < bs) {
				bs = s;
				best = e;
			}
		}
	}
	return best;
};

/** 組の相手に向かう。見えていなくても、仲間から聞いた場所へ行く */
const focus = (br: Brain, e: Tank, vis: Tank[]): void => {
	if (vis.includes(e)) {
		engage(br, e);
		return;
	}
	if (br.target !== e) {
		br.vx = 0;
		br.vy = 0;
	}
	br.mode = "fight";
	br.target = e;
	br.lost = Math.max(br.lost, 1);
	br.seen = { x: e.x, y: e.y, f: br.clock };
};

/** 組の真ん中（仲間だけ） */
const centerOf = (mates: Tank[]): { x: number; y: number } => {
	let x = 0;
	let y = 0;
	for (const m of mates) {
		x += m.x;
		y += m.y;
	}
	return { x: x / mates.length, y: y / mates.length };
};

/**
 * 組の立ち位置。役目ごとに、戦っている相手に対してどこにいるか。
 * - drone：前の仲間の後ろ。front：ドローン使いと相手の間
 * - ram：前の仲間が引きつけている相手の背中。cut：相手の逃げ道（チーム戦は相手の陣地の側）
 * - みんな：近すぎる仲間からは離れ（同じ弾に当たらない・射線をふさがない）、離れすぎたら寄る
 */
const formation = (
	t: Tank,
	w: World,
	br: Brain,
	mates: Tank[],
	role: Role | null,
	mx: number,
	my: number,
): [number, number] => {
	const near = (o: { x: number; y: number }) =>
		Math.hypot(o.x - t.x, o.y - t.y);
	const pull = (gx: number, gy: number, k: number): void => {
		const d = Math.hypot(gx - t.x, gy - t.y);
		if (d < 40) return;
		const [ux, uy] = toward(t, w, br, gx, gy);
		const f = Math.min(1, d / 300) * k;
		mx += ux * f;
		my += uy * f;
	};
	for (const m of mates) {
		const d = near(m) || 1;
		const R = t.r + m.r + 110;
		if (d < R) {
			const k = ((R - d) / 110) * 0.9;
			mx -= ((m.x - t.x) / d) * k;
			my -= ((m.y - t.y) / d) * k;
		}
	}
	const e = br.mode === "fight" ? br.target : null;
	if (!e || e.dead) return [mx, my];
	const c = centerOf(mates);
	if (near(c) > 750) pull(c.x, c.y, 0.6);
	const front = mates.find((m) => {
		const r = roleOf(m);
		return (r === "front" || r === "ram") && near(m) < 1500;
	});
	const drone = mates.find((m) => roleOf(m) === "drone" && near(m) < 1500);
	const unit = (a: { x: number; y: number }, b: { x: number; y: number }) => {
		const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
		return [(b.x - a.x) / l, (b.y - a.y) / l];
	};
	if (role === "drone" && front) {
		const [ux, uy] = unit(front, e);
		// FFA・迷路では寄せない。まわりがみな敵なので、自分の間合いを守るほうが長く生きる（tank-squad で比べた）
		if (w.teams) pull(front.x - ux * 260, front.y - uy * 260, 0.5);
	} else if (role === "front" && drone) {
		const [ux, uy] = unit(drone, e);
		// 相手が自分の射程より遠いときは、相手へ寄るのを優先する
		if (Math.hypot(e.x - drone.x, e.y - drone.y) > 360)
			pull(drone.x + ux * 320, drone.y + uy * 320, 0.5);
	} else if ((role === "ram" || role === "cut") && near(e) > 200) {
		// 相手の向こう側。チーム戦の Booster は相手の陣地の側（逃げ道をふさぐ）
		const home = w.bases.find((b) => b.side === e.side);
		const [ux, uy] =
			role === "cut" && home
				? unit(e, { x: (home.x0 + home.x1) / 2, y: (home.y0 + home.y1) / 2 })
				: unit(c, e);
		const gx = e.x + ux * (role === "cut" ? 230 : 110);
		const gy = e.y + uy * (role === "cut" ? 230 : 110);
		const [vx, vy] = toward(t, w, br, gx, gy);
		mx = mx * 0.35 + vx * 0.8;
		my = my * 0.35 + vy * 0.8;
	} else if (role === "cannon" && front) {
		// 前の仲間とは別の向きから撃つ（相手が両方を見られないように）
		const [ux, uy] = unit(e, front);
		const side = ux * (t.y - e.y) - uy * (t.x - e.x) >= 0 ? 1 : -1;
		const d = near(e);
		pull(
			e.x + (ux * 0.3 - uy * side) * d,
			e.y + (uy * 0.3 + ux * side) * d,
			0.5,
		);
	}
	return [mx, my];
};

/**
 * FFA・迷路：前向きの砲身の先、相手より手前に組の仲間がいたら撃たない（仲間にも弾が当たる）。
 * 横や後ろの砲（Penta・Octo）まで気にすると、並んだ仲間がほとんど撃てなくなる（tank-squad で比べた）
 */
const lineBlocked = (
	t: Tank,
	br: Brain,
	mates: Tank[],
	far: number,
): Tank | null => {
	for (const m of mates) {
		const d = Math.hypot(m.x - t.x, m.y - t.y);
		if (d > Math.min(far, 1000)) continue;
		const a = Math.atan2(m.y - t.y, m.x - t.x);
		const half = Math.atan((m.r + 30) / d) + 0.08;
		for (const b of t.def.barrels) {
			if ((b.kind && b.kind !== "bullet") || Math.abs(b.a) > 0.35) continue;
			if (Math.abs(wrap(a - br.aimA - b.a)) < half) return m;
		}
	}
	return null;
};

const engage = (br: Brain, e: Tank): void => {
	if (e !== br.target) {
		br.vx = e.vx * 0.5;
		br.vy = e.vy * 0.5;
	}
	br.mode = "fight";
	br.target = e;
	br.lost = 0;
	br.seen = { x: e.x, y: e.y, f: br.clock };
	br.vx += (e.vx - br.vx) * br.p.vel;
	br.vy += (e.vy - br.vy) * br.p.vel;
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
		// レジェンド：止まった罠には寄らない（罠の群れに入ると一気に削られる）
		if (br.legend && b.kind === "trap") {
			const d = Math.hypot(px, py) || 1;
			const R = t.r + b.r + 70;
			if (d < R) {
				const k = ((R - d) / 70) * (b.dmg / 10 + 0.6);
				ox += (px / d) * k;
				oy += (py / d) * k;
			}
			if (vv < 0.5) continue;
		}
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
