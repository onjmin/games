// CPUが入り乱れる FFA に、レジェンドを1人入れて、やられるまでにスコアがどこまで伸びるかを調べる。
//   pnpm tank-ffa [名前|all] [回数] [分] [モード]
// 名前を all にするとレジェンド全員。モードは ffa（省いたとき）・teams2・teams4・maze。CPU は Singapore（60体・腕前 0.15/0.45/0.4）と同じ。
// レジェンドは LV（環境変数。省くと45）で入る。ゲームでも達人は Lv20〜45 で入ってくる。
// アリーナが閉じるか、GOAL に届いたら打ち切る。TRACE=1 でレジェンドの様子を出す。

import { appendFileSync, mkdirSync } from "node:fs";
import {
	botColor,
	botName,
	botThink,
	brainOf,
	isLegend,
	masterTune,
	onScreen,
	playTest,
	presetBuild,
	presetTank,
	presetTune,
	RECORDS,
	type Skill,
	styleOf,
	type TUNE,
} from "../src/tank/bot";
import { scoreFor } from "../src/tank/stats";
import { type Mode, Shape, Shot, Tank, World } from "../src/tank/world";

/**
 * REC=1 のとき、人の訓練記録（src/tank/record.ts）と同じ形でレジェンドを recordings/sim-名前-回.ndjson に残す。
 * 人の記録とくらべるため
 */
const REC = !!process.env.REC;
let recFile = "";
if (REC) {
	const g = globalThis as Record<string, unknown>;
	g.location = { search: "?record" };
	g.document = { createElement: () => ({ style: {} }), body: { append() {} } };
	g.addEventListener = () => {};
	g.fetch = async (_u: string, o: { body: string }) => {
		mkdirSync("recordings", { recursive: true });
		appendFileSync(`recordings/${recFile}.ndjson`, o.body);
	};
}
const record = REC ? (await import("../src/tank/record")).record : null;

/** 戦車の id（overlord など）でレジェンドを選ぶ。名前で選ぶと、その人の1つ目の記録の戦車 */
const LEGENDS = RECORDS.map((r) => r[0]);
const tankOf = (arg: string): string =>
	RECORDS.find((r) => r[0] === arg || r[1] === arg)?.[0] ?? "overlord";
const nameOf = (tank: string): string =>
	RECORDS.find((r) => r[0] === tank)?.[1] ?? "αηιmαl";
const BOTS = 60;
const MIX = [0.15, 0.45, 0.4];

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

const roll = (): Skill => {
	const r = Math.random();
	return r < MIX[0] ? 0 : r < MIX[0] + MIX[1] ? 1 : 2;
};

interface Result {
	score: number;
	min: number;
	why: string;
	kills: number;
	killer: string;
	def: string;
}

export const run = (name: string, minutes: number, mode: Mode): Result => {
	const w = new World(mode);
	const join = (t: Tank) => {
		if (!w.teams) return;
		const n = new Array(w.teams).fill(0);
		for (const o of w.tanks) if (!o.dead && o.side >= 0) n[o.side]++;
		const s = n.indexOf(Math.min(...n));
		t.setSide(s);
	};
	const skills = new WeakMap<Tank, Skill>();
	const add = (start: boolean): Tank => {
		const used = new Set(w.tanks.filter((t) => !t.dead).map((t) => t.name));
		// 確かめるレジェンドとかぶらないよう、ほかのレジェンドは入れない
		let n = botName(used, { any: 3, jp: 3, asia: 3 });
		while (isLegend(n)) n = botName(used, { any: 3 });
		const t = new Tank(n, botColor(), true);
		skills.set(t, roll());
		join(t);
		const lv =
			start && Math.random() < 0.4
				? 45
				: start
					? 1 + Math.floor(44 * Math.random() ** 1.2)
					: 1 + Math.floor(16 * Math.random() ** 2);
		t.addScore(scoreFor(lv));
		t.hp = t.maxHp;
		w.spawnTank(t);
		return t;
	};
	let respawnAt: number[] = [];
	const refill = () => {
		const alive = w.tanks.filter((t) => t.bot && !t.dead && t !== me).length;
		if (!w.closing && alive + respawnAt.length < BOTS)
			respawnAt.push(w.frame + 200 + Math.random() * 300);
		respawnAt = respawnAt.filter((f) => {
			if (w.frame < f) return true;
			add(false);
			return false;
		});
	};
	const think = () => {
		for (const t of w.tanks)
			if (t.bot && !t.dead) botThink(t, w, t === me ? 2 : (skills.get(t) ?? 1));
	};
	let me: Tank | null = null;
	for (let i = 0; i < BOTS; i++) add(true);
	for (let i = 0; i < 20 * 60; i++) {
		think();
		w.step();
		refill();
	}
	const tank = tankOf(name);
	me = new Tank(nameOf(tank), "#888", true);
	presetTank.set(me, tank);
	// STYLE・DIST・HOLD でレジェンドの戦い方と間合いを試せる
	if (process.env.STYLE) playTest.style = process.env.STYLE as never;
	if (process.env.DIST) playTest.dist = +process.env.DIST;
	if (process.env.HOLD) playTest.hold = process.env.HOLD.split(",");
	// CHEAT=1 で、狙いと反応を機械の速さにする（人の手の遅さをなくしたらどこまで伸びるか）
	if (process.env.CHEAT) playTest.cheat = true;
	join(me);
	// T_数字の名前（環境変数。例：T_fear=1.2）でレジェンドの数字（bot.ts の TUNE）を試せる
	const tune = { ...masterTune(me.name, tank) };
	for (const k of Object.keys(tune) as (keyof typeof TUNE)[]) {
		const v = process.env[`T_${k}`];
		if (v !== undefined) tune[k] = +v;
	}
	presetTune.set(me, tune);
	// BUILD=00777777 のように8けたで強化を決められる
	if (process.env.BUILD)
		presetBuild.set(
			me,
			[...process.env.BUILD].map((c) => Number.parseInt(c, 36)),
		);
	me.addScore(scoreFor(+(process.env.LV ?? 45)));
	me.hp = me.maxHp;
	w.spawnTank(me);
	let killer = "";
	const ring: string[] = [];
	const lives: number[] = [];
	w.ev = {
		tankDied: (t, by) => {
			if (t !== me && t.level >= 45) lives.push((w.frame - t.bornAt) / 3600);
			if (t === me)
				killer = by
					? `${by.name || "?"}(${by.defId} Lv${by.level} ${styleOf(by) ?? "-"}${me && w.tanks.filter((o) => !o.dead && !o.npc).every((o) => o.score <= me.score) ? " 自分が1位" : ""})`
					: "?";
		},
		hurt: (a, b, dmg) => {
			if (a !== me || !DMG) return;
			const by = b instanceof Tank ? b : b instanceof Shot ? b.owner : null;
			const what =
				b instanceof Shape
					? b.crasher
						? "突撃三角"
						: "図形"
					: b instanceof Tank
						? "体当たり"
						: b instanceof Shot
							? b.kind
							: "陣地";
			const seen = by
				? onScreen(me, by.x, by.y)
					? "見える"
					: "見えない"
				: "-";
			const br = brainOf(me);
			const who = !by
				? "-"
				: by === br?.target
					? "相手"
					: br?.threats.includes(by)
						? "近くの敵"
						: "ほか";
			const k = `${what}	${seen}	${who}	${br?.mode}	${me.hp / me.maxHp < 0.5 ? "深手" : "元気"}`;
			hurtSum.set(k, (hurtSum.get(k) ?? 0) + dmg / me.maxHp);
		},
	};
	let hpPrev = me.maxHp;
	const hits: { f: number; d: number; who: string; st: string }[] = [];
	const end = minutes * 60 * 60;
	for (let f = 0; f < end; f++) {
		think();
		w.step();
		record?.(w, me);
		refill();
		if (TRACE && f % 30 === 0) trace(w, me);
		if (MODES) {
			const b = brainOf(me);
			const k = `${b?.mode}${me.hp / me.maxHp < 0.7 ? "(体力7割未満)" : ""}`;
			modeSum.set(k, (modeSum.get(k) ?? 0) + 1);
		}
		if (PROG && f % (PROG * 3600) === 0 && f)
			console.log(
				`  ${f / 3600}分 ${km(me.score)} 倒した${me.kills} hp${Math.round((100 * me.hp) / me.maxHp)}% 戦車${w.tanks.length} 弾${w.shots.length} 図形${w.shapes.length}`,
			);
		if (PROG && process.env.CENSUS && f % (PROG * 3600) === 0 && f) {
			const sc = w.tanks
				.filter((o) => !o.dead && o !== me)
				.map((o) => o.score)
				.sort((x, y) => y - x);
			console.log(
				`    Lv45 ${w.tanks.filter((o) => !o.dead && o !== me && o.level >= 45).length}体 Lv30〜44 ${w.tanks.filter((o) => !o.dead && o !== me && o.level >= 30 && o.level < 45).length}体 上位 ${sc.slice(0, 10).map(km).join(" ")} 真ん中 ${km(sc[Math.floor(sc.length / 2)] ?? 0)}`,
			);
		}
		if (LAST && f % 30 === 0) {
			ring.push(line(w, me));
			if (ring.length > 50) ring.shift();
		}
		if (LAST) {
			// 落ちる前の5秒に、だれからどれだけ削られたか
			const d = hpPrev - me.hp;
			if (d > 0.5) {
				const by = me.lastBy;
				const dn = w.shots.filter(
					(sh) => sh.owner === me && sh.droneLike && !sh.dead,
				).length;
				hits.push({
					f,
					d,
					who: by
						? `${by.defId}${by.level}@${Math.round(Math.hypot(by.x - me.x, by.y - me.y) / 100) * 100}`
						: "?",
					st: `${brainOf(me)?.mode} 球${dn} hp${Math.round((100 * hpPrev) / me.maxHp)}`,
				});
			}
			hpPrev = me.dead ? me.maxHp : me.hp;
			if (me.dead) {
				const rec = hits.filter((h) => h.f > f - 300);
				const sum = new Map<string, number>();
				for (const h of rec) sum.set(h.who, (sum.get(h.who) ?? 0) + h.d);
				console.log(
					`BURST はじめ[${rec[0]?.st}] ${((f - (rec[0]?.f ?? f)) / 60).toFixed(1)}秒 ${[
						...sum,
					]
						.sort((x, y) => y[1] - x[1])
						.map(([k, v]) => `${k}:${Math.round((100 * v) / me.maxHp)}%`)
						.join(" ")}`,
				);
			}
		}
		if (LAST && me.dead) console.log(ring.join("\n"));
		if (process.env.LIVES && f === end - 1) {
			const top = Math.max(
				...w.tanks.filter((o) => !o.dead).map((o) => o.score),
			);
			lives.sort((a, b) => a - b);
			console.log(
				`Lv45でやられたCPU ${lives.length}体 生きた時間の中央 ${lives[lives.length >> 1]?.toFixed(1)}分 いまの1位 ${Math.round(top)}`,
			);
		}
		if (me.dead)
			return {
				score: me.score,
				def: `${me.defId}Lv${me.level}`,
				min: f / 3600,
				why: "dead",
				kills: me.kills,
				killer,
			};
		if (w.closing)
			return {
				score: me.score,
				def: `${me.defId}Lv${me.level}`,
				min: f / 3600,
				why: "closed",
				kills: me.kills,
				killer,
			};
		if (me.score >= GOAL)
			return {
				score: me.score,
				def: `${me.defId}Lv${me.level}`,
				min: f / 3600,
				why: "goal",
				kills: me.kills,
				killer,
			};
	}
	return {
		score: me.score,
		def: `${me.defId}Lv${me.level}`,
		min: minutes,
		why: "time",
		kills: me.kills,
		killer,
	};
};

/** 打ち切るスコア（GOAL。省くと 5m） */
const GOAL = +(process.env.GOAL ?? 5e6);
/** MODES=1 のとき、集める・戦う・逃げるに使った時間の割合を出す */
const MODES = !!process.env.MODES;
const modeSum = new Map<string, number>();
/** DMG=1 のとき、レジェンドが何から削られたかをまとめて出す（最大体力を1として） */
const DMG = !!process.env.DMG;
const hurtSum = new Map<string, number>();
/** 1.02m・929k のように */
const km = (v: number): string =>
	v >= 1e6 ? `${(v / 1e6).toFixed(2)}m` : `${Math.round(v / 1000)}k`;
/** TRACE=1 のとき、レジェンドの様子を0.5秒ごとに出す */
const TRACE = !!process.env.TRACE;
/** PROG=10 のとき、10分ごとにスコアを出す */
const PROG = +(process.env.PROG ?? 0);
/** LAST=1 のとき、やられる前の8秒だけ出す */
const LAST = !!process.env.LAST;
const trace = (w: World, me: Tank): void => console.log(line(w, me));
const line = (w: World, me: Tank): string => {
	const br = brainOf(me);
	const e = br?.target;
	const foes = w.tanks
		.filter((o) => !o.dead && o !== me && o.team !== me.team)
		.map((o) => ({ o, d: Math.hypot(o.x - me.x, o.y - me.y) }))
		.sort((a, b) => a.d - b.d)
		.slice(0, 3)
		.map(({ o, d }) => `${o.defId}${o.level}@${Math.round(d)}`);
	return `${(w.frame / 60).toFixed(1)}s (${Math.round(me.x)},${Math.round(me.y)}) Lv${me.level} ${me.defId} hp${Math.round((100 * me.hp) / me.maxHp)}% ${br?.mode} ${e ? `${e.defId}${e.level}` : "-"} 相手[${e ? `hp${Math.round((100 * e.hp) / e.maxHp)} 距離${Math.round(Math.hypot(e.x - me.x, e.y - me.y))} ${e.dead ? "倒れた" : (brainOf(e)?.mode ?? "")}` : ""}] 球${w.shots.filter((q) => q.owner === me && q.droneLike && !q.dead).length}${e && me.def.drones ? ` 狙い→相手${Math.round(Math.hypot(me.aimX - e.x, me.aimY - e.y))} 球→相手${Math.round(Math.min(9999, ...w.shots.filter((q) => q.owner === me && q.droneLike && !q.dead).map((q) => Math.hypot(q.x - e.x, q.y - e.y))))} 離${me.repel ? 1 : 0}撃${me.firing ? 1 : 0}` : ""} 脅威${br?.threats.length} 行き先(${Math.round(br?.wander.x ?? 0)},${Math.round(br?.wander.y ?? 0)},${br?.wander.t}) 錨${br?.anchor ? `${Math.round(br.anchor.x)},${Math.round(br.anchor.y)}` : "-"} ${br?.quirk} ${br?.hunting ? "探" : ""} 近く ${foes.join(" ")} 撃たれ ${me.lastBy ? `${me.lastBy.defId}${me.lastBy.level}@${Math.round(Math.hypot(me.lastBy.x - me.x, me.lastBy.y - me.y))}` : "-"}`;
};

const [arg, nArg, mArg, modeArg] = process.argv.slice(2);
const mode = (modeArg ?? "ffa") as Mode;
const names = arg && arg !== "all" ? [arg] : LEGENDS;
const n = +(nArg ?? 4);
/** S0=8 のとき、8回目の種から始める（並べて走らせるとき） */
const S0 = +(process.env.S0 ?? 0);
const minutes = +(mArg ?? 60);
for (const name of names) {
	const rs: Result[] = [];
	for (let i = 0; i < n; i++) {
		seeded(1000 + (i + S0) * 7919);
		recFile = `${process.env.REC === "1" ? "sim" : process.env.REC}-${name}-${i + S0}`;
		const t0 = Date.now();
		const r = run(name, minutes, mode);
		rs.push(r);
		console.log(
			`${name} ${r.def} #${i}: ${km(r.score)} ${r.min.toFixed(1)}分 ${r.why} 倒した${r.kills} ${r.killer} (${((Date.now() - t0) / 1000).toFixed(0)}s)`,
		);
	}
	const avg = rs.reduce((a, r) => a + r.score, 0) / n;
	const min = rs.reduce((a, r) => a + r.min, 0) / n;
	console.log(
		`${name} 平均 ${km(avg)} ${min.toFixed(1)}分 最高 ${km(Math.max(...rs.map((r) => r.score)))} 届いた ${rs.filter((r) => r.why === "goal").length}/${n}`,
	);
}
if (MODES) {
	const sum = [...modeSum.values()].reduce((a, v) => a + v, 0);
	console.log(
		`MODES ${[...modeSum]
			.sort((a, b) => b[1] - a[1])
			.map(([k, v]) => `${k} ${Math.round((100 * v) / sum)}%`)
			.join(" ")}`,
	);
}
if (DMG) {
	const all = [...hurtSum].sort((a, b) => b[1] - a[1]);
	const sum = all.reduce((a, [, v]) => a + v, 0);
	for (const [k, v] of all.slice(0, 25))
		console.log(`${((100 * v) / sum).toFixed(1)}%	${k}`);
}
