// タンクのレジェンドを、ブラウザなしで1対1で何度も戦わせて強さを調べる。
//   pnpm tank-train check [試合数]
// 訓練場（?duel）と同じ条件（Lv45・広さ1400・左右600から・球を出しきって始める）で戦う。
// 相手役は、人の動きをまねた簡単な台本（scripted）か、別のレジェンド。

import { botThink, masterTank } from "../src/tank/bot";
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
}

/** 1試合。a が勝てば 1、b が勝てば 0、引き分け・時間切れは 0.5 */
export const round = (a: Side, b: Side, limit = 60 * 60): number => {
	const w = new World("sandbox");
	w.size = 1400;
	const make = (s: Side, x: number): Tank => {
		const t = new Tank(s.name, "#888", !s.script);
		t.addScore(scoreFor(45));
		t.setDef(s.tank ?? masterTank(s.name) ?? "overlord");
		if (s.build)
			for (let i = 0; i < 8; i++)
				for (let k = 0; k < +s.build[i]; k++) t.addStat(i);
		t.hp = t.maxHp;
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
export const rate = (a: Side, b: Side, n: number): [number, number] => {
	let s = 0;
	let d = 0;
	for (let i = 0; i < n; i++) {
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
	dodge: boolean,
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
	for (const b of swarmOf(w, op)) {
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
	(dist: number, dodge = false): Script =>
	(w, me, op, at) => {
		me.autoFire = true;
		me.aimX = at.x + at.vx * 15;
		me.aimY = at.y + at.vy * 15;
		move(w, me, op, at, dist, dodge);
	};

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
	overlord: "70077705",
	factory: "11277744",
	penta: "22077771",
	hybrid: "04077744",
	annihilator: "02077770",
};

/** 台本とレジェンドの組。[自分の戦車, 台本, 相手のレジェンド] */
const CHECKS: [string, string, () => Script, string][] = [
	["overlord", "chase600", () => chase(600), "endless"],
	["overlord", "chase1000", () => chase(1000), "endless"],
	["factory", "chase600+dodge", () => chase(600, true), "endless"],
	["factory", "chase900+dodge", () => chase(900, true), "endless"],
	["penta", "gunner900", () => gunner(900), "endless"],
	["penta", "gunner300", () => gunner(300, false), "endless"],
	["overlord", "chase600", () => chase(600), "Selfkiller"],
	["overlord", "chase1000", () => chase(1000), "Selfkiller"],
	["overlord", "chase600", () => chase(600), "Bela"],
	["penta", "gunner600", () => gunner(600), "Bela"],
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

const cmd = process.argv[2];
if (cmd === "check") check(Number(process.argv[3] ?? 100));
