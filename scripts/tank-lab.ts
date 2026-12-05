// レジェンドが Lv45 のCPU 1体と出会ってから、倒すまでの速さと受ける傷を測る。
//   node … scripts/tank-lab.ts [名前] [回数] [秒]
// FFA の戦場にレジェンドと相手だけを置く。相手の戦車はいつものCPUと同じ割合で決まる（腕前はいちばん上）。
// T_数字の名前（例：T_flank=0）でレジェンドの数字（bot.ts の TUNE）を試せる。BY=1 で相手の戦車ごとに出す。

import {
	botThink,
	brainOf,
	masterTune,
	presetBuild,
	presetTune,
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
const name = nameArg ?? "αηιmαl";
const n = +(nArg ?? 200);
const limit = +(secArg ?? 40) * 60;

const TRACE = !!process.env.TRACE;
const ONLY = process.env.ONLY ?? "";
const EVERY = +(process.env.EVERY ?? 15);

interface R {
	def: string;
	/** 倒すまでの秒（倒せなければ -1） */
	kill: number;
	dead: boolean;
	/** 減った体力（最大を1として） */
	lost: number;
}

const one = (seed: number): R => {
	seeded(seed);
	const w = new World("ffa");
	const me = new Tank(name, "#888", true);
	const tune = { ...masterTune(name) };
	for (const k of Object.keys(tune) as (keyof typeof TUNE)[]) {
		const v = process.env[`T_${k}`];
		if (v !== undefined) tune[k] = +v;
	}
	presetTune.set(me, tune);
	if (process.env.BUILD)
		presetBuild.set(me, [...process.env.BUILD].map(Number));
	me.addScore(scoreFor(45));
	const op = new Tank(`cpu${seed}`, "#f66", true);
	op.addScore(scoreFor(45));
	w.spawnTank(me);
	const a = Math.random() * Math.PI * 2;
	me.x = Math.cos(a) * 3000;
	me.y = Math.sin(a) * 3000;
	me.shield = 0;
	// 出会う前に、ドローンがそろうまで1人で集めさせる
	for (let f = 0; f < 900; f++) {
		botThink(me, w, 2);
		w.step();
	}
	w.spawnTank(op);
	const b = Math.random() * Math.PI * 2;
	op.x = me.x + Math.cos(b) * 1300;
	op.y = me.y + Math.sin(b) * 1300;
	op.shield = 0;
	me.hp = me.maxHp;
	let low = 1;
	for (let f = 0; f < limit; f++) {
		botThink(me, w, 2);
		botThink(op, w, 2);
		w.step();
		if (f === 5) op.hp = op.maxHp;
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
			console.log(
				`${(f / 60).toFixed(2)}s ${op.defId} 距離${Math.round(Math.hypot(op.x - me.x, op.y - me.y))} 自分hp${Math.round((100 * me.hp) / me.maxHp)} 相手hp${Math.round((100 * op.hp) / op.maxHp)} ${br?.mode} 球${dn} 群れ→相手${dn ? Math.round(Math.hypot(cx / dn - op.x, cy / dn - op.y)) : "-"} 広がり${Math.round(far)} 群れ→自分${dn ? Math.round(Math.hypot(cx / dn - me.x, cy / dn - me.y)) : "-"} 突${br?.diveT} 狙い→相手${Math.round(Math.hypot(me.aimX - op.x, me.aimY - op.y))} 相手${ob?.mode} 相手の砲のずれ${Math.abs(Math.atan2(Math.sin(op.angle - Math.atan2(me.y - op.y, me.x - op.x)), Math.cos(op.angle - Math.atan2(me.y - op.y, me.x - op.x)))).toFixed(1)}`,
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
for (let i = 0; i < n; i++) rs.push(one(5000 + i * 131));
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
