// レジェンドが Lv45 のCPU 1体と出会ってから、倒すまでの速さと受ける傷を測る。
//   node … scripts/tank-lab.ts [名前] [回数] [秒]
// FFA の戦場にレジェンドと相手だけを置く。相手の戦車はいつものCPUと同じ割合で決まる（腕前はいちばん上）。
// T_数字の名前（例：T_flank=0）でレジェンドの数字（bot.ts の TUNE）を試せる。BY=1 で相手の戦車ごとに出す。

import {
	botThink,
	brainOf,
	masterTune,
	playTest,
	presetBuild,
	presetStyle,
	presetTank,
	presetTune,
	RECORDS,
	type TUNE,
} from "../src/tank/bot";
import { scoreFor } from "../src/tank/stats";
import { Tank, World } from "../src/tank/world";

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

const [nameArg, nArg, secArg] = process.argv.slice(2);
/** 戦車の id（overlord など）か、持ち主の名前 */
const rec =
	RECORDS.find((r) => r[0] === nameArg || r[1] === nameArg) ??
	RECORDS.find((r) => r[0] === "overlord");
const name = rec?.[1] ?? "αηιmαl";
const tankId = rec?.[0] ?? "overlord";
const n = +(nArg ?? 200);
const limit = +(secArg ?? 40) * 60;

// STYLE・LDIST でレジェンドの戦い方と間合いを試せる
if (process.env.STYLE) playTest.style = process.env.STYLE as never;
if (process.env.LDIST) playTest.dist = +process.env.LDIST;
const TRACE = !!process.env.TRACE;
const ONLY = process.env.ONLY ?? "";
const EVERY = +(process.env.EVERY ?? 15);
/** 出会う前に1人で集める時間（フレーム）・出会う距離・はじめの体力・相手の人数・相手のレベル */
const PRE = +(process.env.PRE ?? 900);
const DIST = +(process.env.DIST ?? 1300);
const HP = +(process.env.HP ?? 1);
const OPS = +(process.env.OPS ?? 1);
const OPLV = +(process.env.OPLV ?? 45);
/** 相手の型（OPSTYLE=tackler・rammer。省くといつもの割合） */
const OPSTYLE = process.env.OPSTYLE ?? "";
/** 相手の腕前（0〜2） */
const SK = +(process.env.SK ?? 2) as 0 | 1 | 2;

interface R {
	def: string;
	/** 倒すまでの秒（倒せなければ -1） */
	kill: number;
	dead: boolean;
	/** 減った体力（最大を1として） */
	lost: number;
}

const one = (seed: number): R | null => {
	seeded(seed);
	const w = new World("ffa");
	const me = new Tank(name, "#888", true);
	presetTank.set(me, tankId);
	const tune = { ...masterTune(name, tankId) };
	for (const k of Object.keys(tune) as (keyof typeof TUNE)[]) {
		const v = process.env[`T_${k}`];
		if (v !== undefined) tune[k] = +v;
	}
	presetTune.set(me, tune);
	if (process.env.BUILD)
		presetBuild.set(
			me,
			[...process.env.BUILD].map((c) => Number.parseInt(c, 36)),
		);
	me.addScore(scoreFor(45));
	w.spawnTank(me);
	const a = Math.random() * Math.PI * 2;
	me.x = Math.cos(a) * 3000;
	me.y = Math.sin(a) * 3000;
	me.shield = 0;
	// 出会う前に、ドローンがそろうまで1人で集めさせる
	for (let f = 0; f < PRE; f++) {
		botThink(me, w, 2);
		w.step();
	}
	const ops: Tank[] = [];
	for (let i = 0; i < OPS; i++) {
		// OPLEGEND=overlord のとき、相手もレジェンド（その戦車の記録を持つ人）にする
		const ol = process.env.OPLEGEND;
		const o = new Tank(
			ol ? (RECORDS.find((r) => r[0] === ol)?.[1] ?? "") : `cpu${seed}_${i}`,
			"#f66",
			true,
		);
		if (ol) {
			presetTank.set(o, ol);
			// OPT_数字の名前 で、相手のレジェンドの数字を変える（例：OPT_fear=3 で必ず挑ませる）
			const ot = { ...masterTune(o.name, ol) };
			for (const k of Object.keys(ot) as (keyof typeof TUNE)[]) {
				const v = process.env[`OPT_${k}`];
				if (v !== undefined) ot[k] = +v;
			}
			presetTune.set(o, ot);
		}
		if (OPSTYLE) presetStyle.set(o, OPSTYLE as never);
		o.addScore(scoreFor(OPLV));
		w.spawnTank(o);
		const b = Math.random() * Math.PI * 2;
		o.x = me.x + Math.cos(b) * DIST;
		o.y = me.y + Math.sin(b) * DIST;
		o.shield = 0;
		ops.push(o);
	}
	// SWARM=1 のとき、必ず挑んでくるレジェンドの Overlord を1体足す（ほかと戦う横から群れが来る形）
	if (process.env.SWARM) {
		const name = RECORDS.find((r) => r[0] === "overlord")?.[1] ?? "";
		const o = new Tank(name, "#f66", true);
		presetTank.set(o, "overlord");
		presetTune.set(o, {
			...masterTune(name, "overlord"),
			duel: 0,
			bold: 0.3,
			even: 9,
			fear: 4,
			fearTop: 4,
			crowdGun: 900,
		});
		o.addScore(scoreFor(45));
		w.spawnTank(o);
		const b = Math.random() * Math.PI * 2;
		o.x = me.x + Math.cos(b) * (DIST + 200);
		o.y = me.y + Math.sin(b) * (DIST + 200);
		o.shield = 0;
		for (let f = 0; f < 600; f++) {
			botThink(o, w, 2);
			if (f % 2) w.step();
		}
		ops.push(o);
	}
	// RUSH=24 のとき、Lv24 のタックラーを1体足す（別の相手から逃げる間に突っこまれる形）
	if (process.env.RUSH) {
		const o = new Tank(`rush${seed}`, "#f66", true);
		presetStyle.set(o, "tackler" as never);
		o.addScore(scoreFor(+process.env.RUSH));
		w.spawnTank(o);
		const b = Math.random() * Math.PI * 2;
		o.x = me.x + Math.cos(b) * (DIST + 300);
		o.y = me.y + Math.sin(b) * (DIST + 300);
		o.shield = 0;
		ops.push(o);
	}
	const op = ops[0];
	// OP=overlord のとき、相手がその戦車の回だけ測る
	if (process.env.OP) {
		botThink(op, w, SK);
		if (brainOf(op)?.plan.path.at(-1) !== process.env.OP) return null;
	}
	me.hp = me.maxHp * HP;
	let low = 1;
	for (let f = 0; f < limit; f++) {
		if (process.env.NODRONE)
			for (const sh of w.shots) if (sh.owner === me) sh.dead = true;
		botThink(me, w, 2);
		for (const o of ops) if (!o.dead) botThink(o, w, SK);
		w.step();
		if (f === 5) for (const o of ops) o.hp = o.maxHp;
		if (TRACE && f % EVERY === 0 && (!ONLY || op.defId === ONLY)) {
			let dn = 0;
			let cx = 0;
			let cy = 0;
			let far = 0;
			for (const s of w.shots)
				if (s.owner === me && s.droneLike && !s.dead) {
					dn++;
					cx += s.x;
					cy += s.y;
				}
			for (const s of w.shots)
				if (s.owner === me && s.droneLike && !s.dead)
					far = Math.max(far, Math.hypot(s.x - cx / dn, s.y - cy / dn));
			const br = brainOf(me);
			const ob = brainOf(op);
			// 敵のドローン：500以内の数・いちばん近い距離、自分が撃っているか・砲の向き
			let en = 0;
			let ed = 9999;
			for (const q of w.shots)
				if (q.owner !== me && q.droneLike && !q.dead) {
					const d = Math.hypot(q.x - me.x, q.y - me.y);
					if (d < 500) en++;
					ed = Math.min(ed, d);
				}
			const sw = ops[ops.length - 1];
			console.log(
				`敵球${en} 最寄${Math.round(ed)} 撃${me.firing ? 1 : 0} 砲${me.angle.toFixed(2)} 群れ主[距離${Math.round(Math.hypot(sw.x - me.x, sw.y - me.y))} 向き${Math.atan2(sw.y - me.y, sw.x - me.x).toFixed(2)} hp${Math.round((100 * sw.hp) / sw.maxHp)}] 動(${me.moveX.toFixed(1)},${me.moveY.toFixed(1)}) ${(f / 60).toFixed(2)}s ${op.defId} 距離${Math.round(Math.hypot(op.x - me.x, op.y - me.y))} 自分hp${Math.round((100 * me.hp) / me.maxHp)} 相手hp${Math.round((100 * op.hp) / op.maxHp)} ${br?.mode} 球${dn} 群れ→相手${dn ? Math.round(Math.hypot(cx / dn - op.x, cy / dn - op.y)) : "-"} 広がり${Math.round(far)} 群れ→自分${dn ? Math.round(Math.hypot(cx / dn - me.x, cy / dn - me.y)) : "-"} 突${br?.diveT} 狙い→相手${Math.round(Math.hypot(me.aimX - op.x, me.aimY - op.y))} 相手${ob?.mode} 相手の砲のずれ${Math.abs(Math.atan2(Math.sin(op.angle - Math.atan2(me.y - op.y, me.x - op.x)), Math.cos(op.angle - Math.atan2(me.y - op.y, me.x - op.x)))).toFixed(1)}`,
			);
		}
		low = Math.min(low, me.hp / me.maxHp);
		if (me.dead) return { def: op.defId, kill: -1, dead: true, lost: 1 };
		if (op.dead)
			return { def: op.defId, kill: f / 60, dead: false, lost: 1 - low };
	}
	return { def: op.defId, kill: -1, dead: false, lost: 1 - low };
};

const rs: R[] = [];
for (let i = 0; rs.length < n && i < n * 400; i++) {
	// SEED0 で乱数の組を変える（並べて走らせるとき）
	const r = one(5000 + (i + 1000 * +(process.env.SEED0 ?? 0)) * 131);
	if (r) rs.push(r);
}
const show = (label: string, a: R[]): void => {
	const k = a.filter((r) => r.kill >= 0);
	const ts = k.map((r) => r.kill).sort((x, y) => x - y);
	const q = (p: number) => (ts.length ? ts[Math.floor(ts.length * p)] : 0);
	console.log(
		`${label}	${a.length}回	倒した ${Math.round((100 * k.length) / a.length)}%	やられた ${Math.round((100 * a.filter((r) => r.dead).length) / a.length)}%	倒すまで 中央 ${q(0.5).toFixed(1)}秒（速い方 ${q(0.25).toFixed(1)}・遅い方 ${q(0.75).toFixed(1)}）	減った体力 ${(a.reduce((s, r) => s + r.lost, 0) / a.length).toFixed(2)}`,
	);
};
show(name, rs);
if (process.env.BY) {
	const by = new Map<string, R[]>();
	for (const r of rs) by.set(r.def, [...(by.get(r.def) ?? []), r]);
	for (const [d, a] of [...by].sort((x, y) => y[1].length - x[1].length))
		show(d, a);
}
