// タンクのレジェンドを、ブラウザなしで1対1で何度も戦わせて強さを調べる。
//   pnpm tank-train check [試合数]       台本との勝ち率を出す
//   pnpm tank-train tune [回数] [試合数]  CPU同士と台本で戦わせて、レジェンドの数字（bot.ts の TUNE）を選ぶ
// 訓練場（?duel）と同じ条件（Lv45・広さ1400・左右600から・球を出しきって始める）で戦う。
// 相手役は、人の動きをまねた簡単な台本（scripted）か、別のレジェンド。

import {
	botThink,
	masterTank,
	presetTune,
	TUNE,
	type Tune,
} from "../src/tank/bot";
import { scoreFor, UNIT } from "../src/tank/stats";
import { Shot, Tank, World } from "../src/tank/world";

/** 見えている相手の位置と速さ（画面の外へ出たら、最後に見えたまま） */
export interface Seen {
	x: number;
	y: number;
	vx: number;
	vy: number;
}
/** 台本：毎フレーム、自分の戦車の操作を決める。相手の位置は seen（人と同じく画面に映る間だけ分かる） */
export type Script = (w: World, me: Tank, op: Tank, seen: Seen) => void;

export interface Side {
	/** レジェンドの名前（bot のとき）か、表示用の名前 */
	name: string;
	/** 戦車（省くと名前のいつもの戦車） */
	tank?: string;
	/** 強化 8けた（台本のとき） */
	build?: string;
	/** 台本（なければレジェンドのCPU） */
	script?: Script;
	/** CPUの数字（省くといまの TUNE） */
	tune?: Tune;
}

/** 乱数を決まった並びにする（同じ seed なら同じ試合の流れになり、数字の差だけを比べられる） */
const realRandom = Math.random;
const seeded = (seed: number): void => {
	let a = seed >>> 0;
	Math.random = () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

/** 1試合。a が勝てば 1、b が勝てば 0、引き分け・時間切れは 0.5 */
export const round = (a: Side, b: Side, limit = 60 * 60): number => {
	const w = new World("sandbox");
	w.duel = true;
	w.rules.grow = false;
	w.size = 1400;
	const make = (s: Side, x: number): Tank => {
		const t = new Tank(s.name, "#888", !s.script);
		t.addScore(scoreFor(45));
		t.setDef(s.tank ?? masterTank(s.name) ?? "overlord");
		if (s.build)
			for (let i = 0; i < 8; i++)
				for (let k = 0; k < +s.build[i]; k++) t.addStat(i);
		t.hp = t.maxHp;
		if (s.tune) presetTune.set(t, s.tune);
		w.spawnTank(t);
		t.x = x;
		t.y = 0;
		t.shield = 0;
		return t;
	};
	const side = Math.random() < 0.5 ? 1 : -1;
	const ta = make(a, -600 * side);
	const tb = make(b, 600 * side);
	if (a.script) w.player = ta;
	else if (b.script) w.player = tb;
	// CPUは強化を振りきってから球を出す
	for (const t of [ta, tb]) {
		if (t.bot) {
			botThink(t, w, 2);
			t.hp = t.maxHp;
		}
		w.fillDrones(t);
	}
	const sa: Seen = { x: tb.x, y: tb.y, vx: 0, vy: 0 };
	const sb: Seen = { x: ta.x, y: ta.y, vx: 0, vy: 0 };
	for (let f = 0; f < limit; f++) {
		if (a.script) {
			look(ta, tb, sa);
			a.script(w, ta, tb, sa);
			onScreen(ta);
		}
		if (b.script) {
			look(tb, ta, sb);
			b.script(w, tb, ta, sb);
			onScreen(tb);
		}
		for (const t of [ta, tb]) if (t.bot && !t.dead) botThink(t, w, 2);
		w.step();
		if (ta.dead || tb.dead) return ta.dead && tb.dead ? 0.5 : tb.dead ? 1 : 0;
	}
	return 0.5;
};

/** 人の画面（16:9）の半分の広さ */
const half = (t: Tank): [number, number] => {
	const k = (UNIT / 0.55) * t.fov();
	return [960 * k, 540 * k];
};
/** 台本のカーソルも、人と同じく画面の中まで */
const onScreen = (t: Tank): void => {
	const [hw, hh] = half(t);
	t.aimX = t.x + Math.max(-hw, Math.min(hw, t.aimX - t.x));
	t.aimY = t.y + Math.max(-hh, Math.min(hh, t.aimY - t.y));
};
/** 相手が画面に映っていれば、見えている位置を新しくする */
const look = (me: Tank, op: Tank, s: Seen): void => {
	const [hw, hh] = half(me);
	if (Math.abs(op.x - me.x) > hw || Math.abs(op.y - me.y) > hh) return;
	s.x = op.x;
	s.y = op.y;
	s.vx = op.vx;
	s.vy = op.vy;
};

/** n 試合して a の [勝ち率, 引き分け・時間切れの割合] */
export const rate = (
	a: Side,
	b: Side,
	n: number,
	seed = 0,
): [number, number] => {
	let s = 0;
	let d = 0;
	for (let i = 0; i < n; i++) {
		if (seed) seeded(seed + i * 7919);
		const r = round(a, b);
		s += r;
		if (r === 0.5) d++;
	}
	return [s / n, d / n];
};

// ───────── 台本（人の動きをまねたもの） ─────────

const swarmOf = (w: World, t: Tank): Shot[] =>
	w.shots.filter(
		(s) => s instanceof Shot && s.owner === t && s.droneLike && !s.dead,
	) as Shot[];

/** 間合い dist を保ちながら横へゆれる。dodge なら、向かってくる相手のドローンから外れる */
const move = (
	w: World,
	me: Tank,
	op: Tank,
	at: Seen,
	dist: number,
	dodge: boolean | 2,
): void => {
	const d = Math.hypot(at.x - me.x, at.y - me.y) || 1;
	const ux = (at.x - me.x) / d;
	const uy = (at.y - me.y) / d;
	const k = Math.max(-1, Math.min(1, (d - dist) / 200));
	const s = Math.sin(w.frame / 80) > 0 ? 1 : -1;
	me.moveX = ux * k - uy * 0.6 * s;
	me.moveY = uy * k + ux * 0.6 * s;
	if (!dodge) return;
	let ox = 0;
	let oy = 0;
	// 2：子分などの弾もよけ、子分には近づかない（人がやっていること）
	const all = dodge === 2;
	const list = all
		? (w.shots.filter(
				(b) => b instanceof Shot && b.owner === op && !b.dead,
			) as Shot[])
		: swarmOf(w, op);
	for (const b of list) {
		if (all && b.droneLike) {
			const dd = Math.hypot(me.x - b.x, me.y - b.y);
			if (dd < 380) {
				ox += ((me.x - b.x) / (dd || 1)) * (1 - dd / 380) * 2;
				oy += ((me.y - b.y) / (dd || 1)) * (1 - dd / 380) * 2;
			}
		}
		const px = me.x - b.x;
		const py = me.y - b.y;
		const vx = b.vx - me.vx;
		const vy = b.vy - me.vy;
		const vv = vx * vx + vy * vy;
		if (vv < 1) continue;
		const tc = (px * vx + py * vy) / vv;
		if (tc < 0 || tc > 40) continue;
		const cx = px - vx * tc;
		const cy = py - vy * tc;
		const cd = Math.hypot(cx, cy);
		if (cd > 90) continue;
		ox += cx / (cd || 1);
		oy += cy / (cd || 1);
	}
	const l = Math.hypot(ox, oy);
	if (l > 0.1) {
		me.moveX = ox / l;
		me.moveY = oy / l;
	}
};

/** 相手の本体を狙い続ける（Overlord・Factory など） */
export const chase =
	(dist: number, dodge: boolean | 2 = false): Script =>
	(w, me, op, at) => {
		me.autoFire = true;
		me.aimX = at.x + at.vx * 15;
		me.aimY = at.y + at.vy * 15;
		move(w, me, op, at, dist, dodge);
	};

/**
 * 離して押しこむ人（訓練場の人の勝ち方）。間合い1300で、相手は画面の外にいることが多い。
 * 撃つ操作で自分の前にドローンを集め、そろったら離す（右クリック）。
 * 離す間は、カーソルを群れの back だけ後ろ（相手と反対側）に置き、群れを相手の方へ押し出す。
 * 群れが相手を通り過ぎたら、また集める。相手が画面の中にいれば普通に狙う。
 * 人はミニマップや読みで画面の外の相手の位置も分かっているので、相手の位置はいつも分かることにする
 */
export const pusher =
	(back: number): Script =>
	(w, me, op, at) => {
		const st = pushState.get(me) ?? { push: false, since: 0 };
		pushState.set(me, st);
		at.x = op.x;
		at.y = op.y;
		at.vx = op.vx;
		at.vy = op.vy;
		move(w, me, op, at, 1300, 2);
		const sw = swarmOf(w, me);
		let cx = me.x;
		let cy = me.y;
		if (sw.length) {
			cx = sw.reduce((a, s) => a + s.x, 0) / sw.length;
			cy = sw.reduce((a, s) => a + s.y, 0) / sw.length;
		}
		const d = Math.hypot(at.x - me.x, at.y - me.y) || 1;
		const ux = (at.x - me.x) / d;
		const uy = (at.y - me.y) / d;
		const [hw, hh] = half(me);
		const off =
			Math.abs(at.x - me.x) > hw * 0.9 || Math.abs(at.y - me.y) > hh * 0.9;
		st.since++;
		if (!st.push) {
			me.repel = false;
			me.autoFire = true;
			if (!off) {
				me.aimX = at.x + at.vx * 15;
				me.aimY = at.y + at.vy * 15;
				return;
			}
			const g = Math.min(600, d);
			me.aimX = me.x + ux * g;
			me.aimY = me.y + uy * g;
			const spread = sw.length
				? sw.reduce((a, s) => a + Math.hypot(s.x - cx, s.y - cy), 0) / sw.length
				: 999;
			if (
				st.since > 30 &&
				spread < 220 &&
				Math.hypot(cx - me.aimX, cy - me.aimY) < 250
			) {
				st.push = true;
				st.since = 0;
			}
			return;
		}
		me.repel = true;
		const ex = at.x - cx;
		const ey = at.y - cy;
		const e = Math.hypot(ex, ey) || 1;
		me.aimX = cx - (ex / e) * back;
		me.aimY = cy - (ey / e) * back;
		if (st.since > 130 || (cx - at.x) * ux + (cy - at.y) * uy > 120) {
			st.push = false;
			st.since = 0;
		}
	};
const pushState = new WeakMap<Tank, { push: boolean; since: number }>();

/** 弾の戦車：いちばん近い相手のドローンを撃ち落とし、なければ本体を撃つ（反応は少し遅れる） */
export const gunner = (dist: number, dodge = true): Script => {
	const buf: [number, number][] = [];
	let ax = 0;
	let ay = 0;
	return (w, me, op, at) => {
		let near: Shot | null = null;
		let nd = 560;
		for (const s of swarmOf(w, op)) {
			const d = Math.hypot(s.x - me.x, s.y - me.y);
			if (d < nd) {
				nd = d;
				near = s;
			}
		}
		buf.push(
			near
				? [near.x + near.vx * 6, near.y + near.vy * 6]
				: [at.x + at.vx * 10, at.y + at.vy * 10],
		);
		if (buf.length > 13) buf.shift();
		ax += (buf[0][0] - ax) * 0.12;
		ay += (buf[0][1] - ay) * 0.12;
		me.autoFire = true;
		me.aimX = ax;
		me.aimY = ay;
		move(w, me, op, at, dist, dodge);
	};
};

// ───────── 調べる ─────────

/** 人の強化（訓練場で使ったもの） */
const BUILD: Record<string, string> = {
	overlord: "02377707",
	factory: "11277744",
	penta: "22077771",
	hybrid: "04077744",
	annihilator: "02077770",
};

/** 台本とレジェンドの組。[自分の戦車, 台本, 相手のレジェンド] */
const CHECKS: [string, string, () => Script, string][] = [
	["overlord", "chase600", () => chase(600), "αηιmαl"],
	["overlord", "chase1000", () => chase(1000), "αηιmαl"],
	["factory", "chase600+dodge", () => chase(600, true), "αηιmαl"],
	["factory", "chase900+dodge", () => chase(900, true), "αηιmαl"],
	["penta", "gunner900", () => gunner(900), "αηιmαl"],
	["penta", "gunner300", () => gunner(300, false), "αηιmαl"],
	["overlord", "chase600", () => chase(600), "Selfkiller"],
	["overlord", "chase1000", () => chase(1000), "Selfkiller"],
	// 遠くから一方的にドローンを当てる人（訓練場で多かった勝ち方）
	["overlord", "chase1400+dodge", () => chase(1400, true), "αηιmαl"],
	["overlord", "chase1400+dodge", () => chase(1400, true), "Selfkiller"],
	// 子分の弾もよけて、子分には近づかない人（訓練場の人の動きにいちばん近い）
	["overlord", "chase600+よける", () => chase(600, 2), "αηιmαl"],
	["overlord", "chase600+よける", () => chase(600, 2), "Selfkiller"],
	["overlord", "chase1200+よける", () => chase(1200, 2), "Selfkiller"],
	// 足で詰めて、近くからドローンを当てる人
	["overlord", "chase300", () => chase(300), "αηιmαl"],
	["overlord", "chase300", () => chase(300), "Selfkiller"],
	// 離して画面の外の相手へ押しこむ人（訓練場の人とほぼ同じ勝ち率・与えるダメージになる）
	["overlord", "離す500", () => pusher(500), "Selfkiller"],
	["overlord", "離す800", () => pusher(800), "Selfkiller"],
	["overlord", "離す500", () => pusher(500), "αηιmαl"],
	["overlord", "chase600", () => chase(600), "Potatoboi"],
	["penta", "gunner600", () => gunner(600), "Potatoboi"],
	["hybrid", "gunner600", () => gunner(600), "lagbreaker"],
	["overlord", "chase600", () => chase(600), "lagbreaker"],
	["overlord", "chase600", () => chase(600), "JASON"],
];

const check = (n: number): void => {
	console.log(`台本の勝ち率（${n}試合ずつ）`);
	for (const [tank, label, sc, legend] of CHECKS) {
		const [r, d] = rate(
			{ name: "script", tank, build: BUILD[tank], script: sc() },
			{ name: legend },
			n,
		);
		console.log(
			`${tank.padEnd(10)} ${label.padEnd(16)} vs ${legend.padEnd(11)} ${(r * 100).toFixed(0).padStart(3)}%  （引き分け ${(d * 100).toFixed(0)}%）`,
		);
	}
};

// ───────── 数字を選ぶ（山登り） ─────────

/** 動かす数字と、1回で動かす幅・下限・上限 */
const KNOBS: Record<keyof Tune, [number, number, number]> = {
	dodgeK: [0.5, 0.5, 5],
	kite: [60, 0, 800],
	vsDrone: [80, 300, 1200],
	vsGun: [60, 300, 1300],
	prefMinion: [100, 600, 1500],
	kiteMinion: [100, 300, 1200],
	facPref: [100, 600, 1500],
	facKite: [100, 300, 1200],
	wallNear: [0.05, 0.4, 0.9],
	wallPush: [2, 0, 16],
	dive: [60, 60, 600],
	gunR: [60, 0, 800],
};

/** レジェンド同士の組（どちらの向きでも戦わせる） */
const PAIRS: [string, string][] = [
	["αηιmαl", "αηιmαl"],
	["αηιmαl", "Selfkiller"],
	["αηιmαl", "Potatoboi"],
	["αηιmαl", "lagbreaker"],
	["αηιmαl", "JASON"],
	["Selfkiller", "Potatoboi"],
	["Potatoboi", "lagbreaker"],
	["lagbreaker", "JASON"],
];

/**
 * 数字 t の強さ。台本に勝つ割合と、いまの一番（champ）に勝つ割合の平均。
 * 同じ seed で戦うので、champ 自身なら同士討ちの部分はちょうど半分になる
 */
const score = (t: Tune, champ: Tune, n: number): [number, number] => {
	let vs = 0;
	let k = 0;
	for (const [tank, , sc, legend] of CHECKS) {
		vs +=
			1 -
			rate(
				{ name: "script", tank, build: BUILD[tank], script: sc() },
				{ name: legend, tune: t },
				n,
				1000 + k * 100,
			)[0];
		k++;
	}
	vs /= CHECKS.length;
	let self = 0;
	let j = 0;
	// t と champ を入れかえて同じ seed で戦わせる。champ 自身ならちょうど半分になる
	for (const [x, y] of PAIRS) {
		const seed = 50000 + j * 100;
		self += rate({ name: x, tune: t }, { name: y, tune: champ }, n, seed)[0];
		self +=
			1 - rate({ name: x, tune: champ }, { name: y, tune: t }, n, seed)[0];
		j++;
	}
	self /= PAIRS.length * 2;
	return [vs, self];
};

const tune = (iters: number, n: number): void => {
	let champ: Tune = { ...TUNE };
	const [v0] = score(champ, champ, n);
	let best = (v0 + 0.5) / 2;
	console.log(
		`はじめ：台本 ${(v0 * 100).toFixed(1)}%  点 ${(best * 100).toFixed(1)}`,
	);
	const keys = Object.keys(KNOBS) as (keyof Tune)[];
	for (let i = 0; i < iters; i++) {
		const next = { ...champ };
		const moved: string[] = [];
		const m = Math.random() < 0.5 ? 1 : 2;
		for (let q = 0; q < m; q++) {
			const key = keys[Math.floor(realRandom() * keys.length)];
			const [step, lo, hi] = KNOBS[key];
			const v = Math.max(
				lo,
				Math.min(hi, next[key] + (realRandom() < 0.5 ? -step : step)),
			);
			next[key] = Math.round(v * 100) / 100;
			moved.push(`${key}=${next[key]}`);
		}
		const [v, self] = score(next, champ, n);
		const sc = (v + self) / 2;
		const ok = sc > best + 0.01;
		console.log(
			`${String(i + 1).padStart(3)} ${moved.join(" ").padEnd(34)} 台本 ${(v * 100).toFixed(1)}% 対一番 ${(self * 100).toFixed(1)}% 点 ${(sc * 100).toFixed(1)} ${ok ? "← 採用" : ""}`,
		);
		if (ok) {
			champ = next;
			// 一番が変わったら、新しい一番どうしで点を測りなおす
			best = (score(champ, champ, n)[0] + 0.5) / 2;
		}
	}
	console.log("いちばんの数字：");
	console.log(JSON.stringify(champ, null, "	"));
};

const cmd = process.argv[2];
if (cmd === "check") check(Number(process.argv[3] ?? 100));
if (cmd === "tune")
	tune(Number(process.argv[3] ?? 40), Number(process.argv[4] ?? 20));
