// CPUの戦車。上手なプレイヤーの動きをまねる。
//
// - 弾の進む先を読んで撃つ（相手の速さと弾の速さから、当たる場所を計算する）。
// - 飛んでくる弾は、弾の進む向きに対して横へよける。
// - 戦うときは自分の得意な距離を保ち、横に回りこみ続ける（向きはときどき変える）。
// - 勝てそうな相手（弱っている・レベルが低い）を選ぶ。戦っている相手の横取りもする。
// - 体力が減ったり、相手が多いときは逃げる。しばらく当たらないと一気に回復するので、離れて立て直す。
// - ドローン使いは相手の少し先を狙い、ときどき散らして囲む（はさみうち）。危ないときは自分の前に集めて盾にする。
// - 体当たり車は弾をよけながら、相手の動く先へ突っこむ。

import { upgradesFor } from "./tanks";
import type { Body } from "./world";
import { HALF, NEST, Shape, Shot, type Tank, type World } from "./world";

/** 0：ふつう、1：つよい、2：最強 */
export type Skill = 0 | 1 | 2;

const SKILL = [
	{
		react: 9,
		lead: 0.6,
		jitter: 0.12,
		dodge: 0.35,
		look: 22,
		retreat: 0.28,
		strafe: 0.45,
	},
	{
		react: 3,
		lead: 0.95,
		jitter: 0.035,
		dodge: 0.95,
		look: 40,
		retreat: 0.38,
		strafe: 0.8,
	},
	{
		react: 1,
		lead: 1,
		jitter: 0.01,
		dodge: 1.25,
		look: 55,
		retreat: 0.42,
		strafe: 1,
	},
];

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
		path: ["flank", "quad", "octo"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 430,
		weight: 1,
	},
	{
		path: ["twin", "twinflank", "triplet"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 440,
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
		path: ["sniper", "hunter", "stream"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [6, 5, 4, 3, 7, 1, 0, 2],
		dist: 620,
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
		path: ["sniper", "overseer", "overlord"],
		build: [0, 2, 0, 7, 7, 7, 5, 5],
		order: [3, 5, 4, 7, 6, 1, 0, 2],
		dist: 520,
		weight: 2,
	},
	{
		path: ["sniper", "overseer", "necro"],
		build: [0, 2, 0, 7, 7, 7, 7, 3],
		order: [3, 5, 4, 6, 7, 1, 0, 2],
		dist: 520,
		weight: 1,
	},
	{
		path: ["smasher", "spiker", "crusher"],
		build: [5, 10, 10, 0, 0, 0, 0, 8],
		order: [2, 1, 7, 0, 3, 4, 5, 6],
		dist: 0,
		weight: 2,
	},
	{
		path: ["flank", "triangle", "booster"],
		build: [6, 7, 7, 0, 3, 0, 3, 7],
		order: [7, 2, 1, 0, 6, 4, 3, 5],
		dist: 0,
		weight: 1,
	},
];

class Brain {
	plan: Plan;
	seq: number[];
	strafe = Math.random() < 0.5 ? 1 : -1;
	strafeT = 0;
	target: Body | null = null;
	mode: "farm" | "fight" | "flee" = "farm";
	threats: Tank[] = [];
	shape: Shape | null = null;
	wander = { x: 0, y: 0, t: 0 };
	jitter = 0;
	clawT = 0;
	lastHp = 0;
	constructor() {
		const sum = PLANS.reduce((a, p) => a + p.weight, 0);
		let r = Math.random() * sum;
		this.plan = PLANS[0];
		for (const p of PLANS) {
			r -= p.weight;
			if (r <= 0) {
				this.plan = p;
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

const NAMES = [
	"ぽてち",
	"ミカン",
	"はやて",
	"ノラ",
	"Kuro",
	"まめ",
	"ゴン",
	"サクラ",
	"ねこまる",
	"Zed",
	"ぴよ",
	"ヤマト",
	"モチ",
	"カイ",
	"ルナ",
	"てつ",
	"コハク",
	"ひなた",
	"ソラ",
	"ぷりん",
	"ガンマ",
	"アオ",
	"Rex",
	"こてつ",
	"シズク",
	"ハル",
	"Nova",
	"とうふ",
	"ギン",
	"ユズ",
];
const COLORS = [
	"#ff6b6b",
	"#ff9f5a",
	"#f472b6",
	"#c084fc",
	"#facc15",
	"#fb7185",
];

export const botName = (used: Set<string>): string => {
	const free = NAMES.filter((n) => !used.has(n));
	const list = free.length ? free : NAMES;
	return list[Math.floor(Math.random() * list.length)];
};
export const botColor = (): string =>
	COLORS[Math.floor(Math.random() * COLORS.length)];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** 弾が当たる場所（相手がこのまま動くとして） */
export const leadPoint = (
	sx: number,
	sy: number,
	t: Body,
	speed: number,
	k = 1,
): { x: number; y: number } => {
	const dx = t.x - sx;
	const dy = t.y - sy;
	const a = t.vx * t.vx + t.vy * t.vy - speed * speed;
	const b = 2 * (dx * t.vx + dy * t.vy);
	const c = dx * dx + dy * dy;
	let time = Math.sqrt(c) / speed;
	if (Math.abs(a) > 1e-6) {
		const disc = b * b - 4 * a * c;
		if (disc >= 0) {
			const r1 = (-b - Math.sqrt(disc)) / (2 * a);
			const r2 = (-b + Math.sqrt(disc)) / (2 * a);
			const pos = [r1, r2].filter((v) => v > 0);
			if (pos.length) time = Math.min(...pos);
		}
	}
	time = Math.min(time, 120) * k;
	return { x: t.x + t.vx * time, y: t.y + t.vy * time };
};

/** 強さの目安 */
const power = (t: Tank): number =>
	(t.level + 8) * (0.35 + (0.65 * t.hp) / t.maxHp) * (1 + t.def.tier * 0.18);

/** 強化と進化 */
const grow = (t: Tank, br: Brain): void => {
	for (let guard = 0; guard < 40 && t.points > 0; guard++) {
		const tally = [0, 0, 0, 0, 0, 0, 0, 0];
		let done = false;
		for (const i of br.seq) {
			tally[i]++;
			if (t.stats[i] < tally[i] && t.addStat(i)) {
				done = true;
				break;
			}
		}
		if (!done) {
			// 目標を使いきったら残りを順に
			let any = false;
			for (const i of br.plan.order)
				if (t.addStat(i)) {
					any = true;
					break;
				}
			if (!any) break;
		}
	}
	const ups = upgradesFor(t.defId, t.level);
	if (ups.length) {
		const want = ups.find((u) => br.plan.path.includes(u.id));
		t.setDef((want ?? ups[Math.floor(Math.random() * ups.length)]).id);
	}
};

/** 主砲の弾の速さ */
const mainSpeed = (t: Tank): number => {
	const b = t.def.barrels.find((x) => x.kind !== "drone") ?? t.def.barrels[0];
	return t.n.bulletSpeed * (b?.spd ?? 1);
};

/** 弾の届く距離 */
const range = (t: Tank): number => {
	if (t.def.drones) return 900 * t.fov();
	return mainSpeed(t) * 150 * 0.95;
};

export const botThink = (t: Tank, w: World, skill: Skill): void => {
	let br = brains.get(t);
	if (!br) {
		br = new Brain();
		brains.set(t, br);
		br.lastHp = t.hp;
	}
	const S = SKILL[skill];
	grow(t, br);

	// 当てられたら回りこむ向きを変える
	if (t.hp < br.lastHp - 1 && Math.random() < 0.35) br.strafe *= -1;
	br.lastHp = t.hp;
	if (--br.strafeT <= 0) {
		br.strafeT = 40 + Math.random() * (skill === 2 ? 70 : 120);
		if (Math.random() < 0.55) br.strafe *= -1;
	}

	const view = 950 * t.fov();
	if (w.frame % S.react === 0) perceive(t, w, br, S, view);

	let mx = 0;
	let my = 0;
	t.repel = false;
	const hpk = t.hp / t.maxHp;
	const ram = br.plan.dist === 0 || t.def.noGun;

	if (br.mode === "fight" && br.target && !br.target.dead) {
		const e = br.target as Tank;
		const d = Math.hypot(e.x - t.x, e.y - t.y);
		const ux = (e.x - t.x) / (d || 1);
		const uy = (e.y - t.y) / (d || 1);
		if (ram) {
			// 相手の動く先へ突っこむ
			const sp = t.n.speed * (t.def.speed ?? 1) * 1.1;
			const p = leadPoint(t.x, t.y, e, sp, S.lead);
			const px = p.x - t.x;
			const py = p.y - t.y;
			const pl = Math.hypot(px, py) || 1;
			mx = px / pl;
			my = py / pl;
			// 近づくまでは少し横に揺れて弾をかわす
			if (d > 260) {
				mx += -uy * br.strafe * 0.35 * S.strafe;
				my += ux * br.strafe * 0.35 * S.strafe;
			}
			aimAt(t, e, S, br);
			if (t.def.id === "triangle" || t.def.id === "booster") t.firing = true;
			else t.firing = d < range(t);
		} else {
			let pref = br.plan.dist;
			if (e.def.noGun) pref = Math.max(pref, 560);
			if (e.def.fov && e.def.fov > 1.25 && !t.def.fov)
				pref = Math.min(pref, 380);
			pref *= 0.85 + 0.3 * (1 - hpk);
			const radial = clamp((d - pref) / 160, -1, 1);
			mx = ux * radial - uy * br.strafe * S.strafe;
			my = uy * radial + ux * br.strafe * S.strafe;
			if (t.def.drones) droneAttack(t, e, br, S, w);
			else {
				aimAt(t, e, S, br);
				t.firing = d < range(t) * 1.05;
			}
		}
	} else if (br.mode === "flee" && br.threats.length) {
		// 脅威の重みつき平均から遠ざかる
		let ax = 0;
		let ay = 0;
		for (const e of br.threats) {
			const d = Math.hypot(e.x - t.x, e.y - t.y) || 1;
			const k = power(e) / (d * d);
			ax += ((t.x - e.x) / d) * k;
			ay += ((t.y - e.y) / d) * k;
		}
		const al = Math.hypot(ax, ay) || 1;
		mx = ax / al;
		my = ay / al;
		const e = br.threats[0];
		if (t.def.id === "triangle" || t.def.id === "booster") {
			// 推進砲は相手に背を向けて撃つと、後ろの砲の反動で速く逃げられる
			t.aimX = t.x + mx * 200;
			t.aimY = t.y + my * 200;
			t.firing = true;
		} else if (t.def.drones) {
			// ドローンを自分と相手の間に集めて盾にする
			const d = Math.hypot(e.x - t.x, e.y - t.y) || 1;
			t.aimX = t.x + ((e.x - t.x) / d) * 140;
			t.aimY = t.y + ((e.y - t.y) / d) * 140;
			t.firing = true;
		} else {
			aimAt(t, e, S, br);
			t.firing = !t.def.noGun;
		}
	} else {
		// 図形を集める
		const s = br.shape;
		if (s && !s.dead) {
			const d = Math.hypot(s.x - t.x, s.y - t.y);
			const ux = (s.x - t.x) / (d || 1);
			const uy = (s.y - t.y) / (d || 1);
			if (ram) {
				mx = ux;
				my = uy;
			} else {
				const pref = t.def.drones ? 260 : 200 + s.r;
				const radial = clamp((d - pref) / 120, -1, 1);
				mx = ux * radial - uy * 0.2 * br.strafe;
				my = uy * radial + ux * 0.2 * br.strafe;
			}
			if (t.def.drones) {
				const p = leadPoint(t.x, t.y, s, 4);
				t.aimX = p.x;
				t.aimY = p.y;
				t.firing = true;
			} else {
				const p = leadPoint(t.x, t.y, s, mainSpeed(t));
				t.aimX = p.x;
				t.aimY = p.y;
				t.firing = !t.def.noGun && d < range(t) * 0.8;
			}
		} else {
			// 何もなければ歩き回る
			if (
				--br.wander.t <= 0 ||
				Math.hypot(br.wander.x - t.x, br.wander.y - t.y) < 150
			) {
				br.wander.t = 400;
				for (let i = 0; i < 8; i++) {
					br.wander.x = (Math.random() * 2 - 1) * (HALF - 400);
					br.wander.y = (Math.random() * 2 - 1) * (HALF - 400);
					if (
						Math.hypot(br.wander.x, br.wander.y) > NEST + 300 ||
						t.level >= 30
					)
						break;
				}
			}
			const dx = br.wander.x - t.x;
			const dy = br.wander.y - t.y;
			const dl = Math.hypot(dx, dy) || 1;
			mx = dx / dl;
			my = dy / dl;
			t.aimX = t.x + mx * 300;
			t.aimY = t.y + my * 300;
			t.firing = false;
		}
	}

	// 弾をよける
	const [dx, dy] = dodge(t, w, S);
	mx += dx * S.dodge;
	my += dy * S.dodge;

	// 壁ぎわを避ける
	const edge = 260;
	if (t.x > HALF - edge) mx -= (t.x - (HALF - edge)) / edge;
	if (t.x < -HALF + edge) mx += (-HALF + edge - t.x) / edge;
	if (t.y > HALF - edge) my -= (t.y - (HALF - edge)) / edge;
	if (t.y < -HALF + edge) my += (-HALF + edge - t.y) / edge;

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

	const ml = Math.hypot(mx, my);
	if (ml > 1) {
		mx /= ml;
		my /= ml;
	}
	t.moveX = mx;
	t.moveY = my;
	t.autoFire = false;
};

/** 敵を見て、戦う・逃げる・集めるを決める */
const perceive = (
	t: Tank,
	w: World,
	br: Brain,
	S: (typeof SKILL)[number],
	view: number,
): void => {
	const me = power(t);
	const hpk = t.hp / t.maxHp;
	const enemies: Tank[] = [];
	for (const e of w.tanks) {
		if (e === t || e.dead || e.shield > 0) continue;
		const d = Math.hypot(e.x - t.x, e.y - t.y);
		if (d < view) enemies.push(e);
	}
	enemies.sort(
		(a, b) =>
			Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y),
	);
	br.threats = enemies.filter((e) => Math.hypot(e.x - t.x, e.y - t.y) < 750);
	const near = br.threats.reduce((a, e) => a + power(e), 0);

	// 逃げる：体力が少ない、または近くの敵がまとめて強い
	const ramming = br.plan.dist === 0;
	if (
		br.threats.length &&
		(hpk < S.retreat ||
			near > me * (ramming ? 1.2 : 1.45) ||
			(t.level < 12 && near > me * 1.1))
	) {
		br.mode = "flee";
		br.target = br.threats[0];
		return;
	}

	// 戦う相手：近くて、弱っていて、勝てそうな相手
	let best: Tank | null = null;
	let bs = Number.POSITIVE_INFINITY;
	for (const e of enemies) {
		const d = Math.hypot(e.x - t.x, e.y - t.y);
		const ratio = power(e) / me;
		if (ratio > 1.6) continue;
		// レベルの低い相手は、倒しても得るものが少ないので近くにいるときだけ
		if (t.level >= 25 && e.level < 12 && d > 420) continue;
		const s =
			d / 500 +
			(e.hp / e.maxHp) * 1.2 +
			ratio * 1.5 -
			Math.log10(1 + e.score) * 0.3;
		if (s < bs) {
			bs = s;
			best = e;
		}
	}
	// 戦い続けている相手はそのまま（ふらふら変えない）
	if (br.mode === "fight" && br.target instanceof Object && !br.target.dead) {
		const cur = br.target as Tank;
		if (enemies.includes(cur) && power(cur) / me < 1.8) best = cur;
	}
	if (best && hpk > S.retreat + 0.1) {
		br.mode = "fight";
		br.target = best;
		br.jitter = (Math.random() * 2 - 1) * S.jitter;
		return;
	}

	br.mode = "farm";
	br.target = null;
	if (w.frame % 10 === 0 || !br.shape || br.shape.dead)
		br.shape = pickShape(t, w, view);
	br.jitter = (Math.random() * 2 - 1) * S.jitter;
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
		if (v > bs) {
			bs = v;
			best = b;
		}
	}
	return best;
};

const aimAt = (
	t: Tank,
	e: Body,
	S: (typeof SKILL)[number],
	br: Brain,
): void => {
	const p = leadPoint(t.x, t.y, e, mainSpeed(t), S.lead);
	const a = Math.atan2(p.y - t.y, p.x - t.x) + br.jitter;
	const d = Math.hypot(p.x - t.x, p.y - t.y);
	t.aimX = t.x + Math.cos(a) * d;
	t.aimY = t.y + Math.sin(a) * d;
};

/**
 * ドローンで攻める。
 * ふだんは相手の少し先を狙う（ドローンはカーソルで止まるので、先を狙うと当たり続ける）。
 * ときどき相手の位置から散らして（離す）、まわりから一斉に戻す（はさみうち）。
 */
const droneAttack = (
	t: Tank,
	e: Tank,
	br: Brain,
	S: (typeof SKILL)[number],
	w: World,
): void => {
	const p = leadPoint(t.x, t.y, e, 4.5, S.lead);
	// 少し先（相手の進む向き）を狙う
	const ahead = 40;
	const v = Math.hypot(e.vx, e.vy);
	let ax = p.x + (v > 0.3 ? (e.vx / v) * ahead : 0);
	let ay = p.y + (v > 0.3 ? (e.vy / v) * ahead : 0);
	ax += Math.cos(br.jitter * 20) * 10;
	ay += Math.sin(br.jitter * 20) * 10;

	// ドローンが相手のまわりに集まっていたら、ときどき散らして囲む
	br.clawT--;
	let close = 0;
	for (const s of w.shots)
		if (
			s.owner === t &&
			s.kind === "drone" &&
			!s.dead &&
			Math.hypot(s.x - e.x, s.y - e.y) < 160
		)
			close++;
	if (
		br.clawT < -200 &&
		close >= Math.max(3, t.drones * 0.6) &&
		Math.random() < 0.04
	)
		br.clawT = 12;
	t.aimX = ax;
	t.aimY = ay;
	if (br.clawT > 0) {
		t.aimX = e.x;
		t.aimY = e.y;
		t.repel = true;
		t.firing = false;
	} else t.firing = true;
};

/** 飛んでくる弾とドローンをよける向き */
const dodge = (
	t: Tank,
	w: World,
	S: (typeof SKILL)[number],
): [number, number] => {
	let ox = 0;
	let oy = 0;
	for (const b of w.near(t.x, t.y, 520)) {
		if (!(b instanceof Shot) || b.dead || b.team === t.team) continue;
		const px = t.x - b.x;
		const py = t.y - b.y;
		const vx = b.vx - t.vx * 0.5;
		const vy = b.vy - t.vy * 0.5;
		const vv = vx * vx + vy * vy;
		if (vv < 0.5) continue;
		// いちばん近づく時間と距離
		const tc = (px * vx + py * vy) / vv;
		if (tc < 0 || tc > S.look) continue;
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
			nx = -vy / vl;
			ny = vx / vl;
			nl = 1;
		}
		const k =
			((safe - cd) / safe + 0.4) *
			(b.dmg / 10 + 0.6) *
			(1 - tc / (S.look + 10));
		ox += (nx / nl) * k;
		oy += (ny / nl) * k;
	}
	return [ox, oy];
};
