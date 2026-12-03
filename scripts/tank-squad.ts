// 組（チーミング）の強さを見る。組の動きを入れたときと切ったとき（同じ戦車・同じ腕前のまま1人ずつ動く）で、
// 組の人が1分あたりに稼ぐ点・倒した数・やられた数をくらべる。
//   pnpm tank-squad [モード] [回数] [分]
// モードは ffa・maze・teams2・teams4（省くと teams4）。ONJ=1 でおんJ軍を必ず出す。
import { botColor, botName, botThink, type Skill } from "../src/tank/bot";
import {
	bindSquad,
	roleOf,
	squadOf,
	squadPick,
	squadRules,
} from "../src/tank/squad";
import { scoreFor } from "../src/tank/stats";
import { type Mode, Shot, Tank, World } from "../src/tank/world";

const hurtBy = { mate: 0, other: 0 };
const mateBy = new Map<string, number>();

const BOTS = 60;
const MIX = [0.15, 0.45, 0.4];
const roll = (): Skill => {
	const r = Math.random();
	return r < MIX[0] ? 0 : r < MIX[0] + MIX[1] ? 1 : 2;
};

interface Tally {
	score: number;
	min: number;
	kills: number;
	deaths: number;
}
const blank = (): Tally => ({ score: 0, min: 0, kills: 0, deaths: 0 });

const run = (mode: Mode, minutes: number, on: boolean) => {
	squadRules.on = on;
	squadRules.rate = 30;
	squadRules.max = 6;
	squadRules.onj = process.env.ONJ ? 1 : 0;
	const w = new World(mode);
	const skills = new WeakMap<Tank, Skill>();
	const start = new WeakMap<Tank, { s: number; f: number; k: number }>();
	const out = new Map<string, Tally>();
	const add = (pre: boolean) => {
		const used = new Set(w.tanks.filter((t) => !t.dead).map((t) => t.name));
		const sq = squadPick(w, used, true);
		const t = new Tank(
			sq ? sq.name : botName(used, { any: 3 }),
			botColor(),
			true,
		);
		skills.set(t, sq ? sq.skill : roll());
		if (w.teams) {
			const n = new Array(w.teams).fill(0);
			for (const o of w.tanks) if (!o.dead && o.side >= 0) n[o.side]++;
			t.setSide(n.indexOf(Math.min(...n)));
		}
		if (sq) {
			if (sq.side !== null && w.teams) t.setSide(sq.side);
			bindSquad(t, sq);
		}
		const lv =
			sq?.level ??
			(pre && Math.random() < 0.4
				? 45
				: pre
					? 1 + Math.floor(44 * Math.random() ** 1.2)
					: 1 + Math.floor(16 * Math.random() ** 2));
		t.addScore(scoreFor(lv));
		t.hp = t.maxHp;
		w.spawnTank(t);
		start.set(t, { s: t.score, f: w.frame, k: t.kills });
	};
	const group = (t: Tank): string | null => {
		const s = squadOf(t);
		if (!s) return skills.get(t) === 2 ? "solo2" : null;
		return `${s.squad.kind}:${roleOf(t)}${s.m.traitor ? "(裏)" : ""}`;
	};
	const close = (t: Tank, dead: boolean) => {
		const g = group(t);
		const s0 = start.get(t);
		if (!g || !s0) return;
		const T = out.get(g) ?? blank();
		T.score += t.score - s0.s;
		T.min += (w.frame - s0.f) / 3600;
		T.kills += t.kills - s0.k;
		if (dead) T.deaths++;
		out.set(g, T);
	};
	w.ev = {
		tankDied: (t) => close(t, true),
		// 組の人が削られた量：仲間の弾・体から／ほかから
		hurt: (a, b, dmg) => {
			if (!(a instanceof Tank) || !squadOf(a)) return;
			const by = b instanceof Tank ? b : b instanceof Shot ? b.owner : null;
			const k =
				by && by !== a && squadOf(by)?.squad === squadOf(a)?.squad
					? "mate"
					: "other";
			hurtBy[k] += dmg / a.maxHp;
			if (k === "mate") {
				const kind = b instanceof Shot ? b.kind : "体";
				mateBy.set(kind, (mateBy.get(kind) ?? 0) + dmg / a.maxHp);
			}
		},
	};
	let respawnAt: number[] = [];
	for (let i = 0; i < BOTS; i++) add(true);
	const end = minutes * 3600;
	for (let f = 0; f < end; f++) {
		for (const t of w.tanks)
			if (t.bot && !t.dead) botThink(t, w, skills.get(t) ?? 1);
		w.step();
		const alive = w.tanks.filter((t) => t.bot && !t.dead).length;
		if (!w.closing && alive + respawnAt.length < BOTS)
			respawnAt.push(w.frame + 200 + Math.random() * 300);
		respawnAt = respawnAt.filter((x) => {
			if (w.frame < x) return true;
			add(false);
			return false;
		});
		if (w.closing) break;
	}
	for (const t of w.tanks) if (!t.dead) close(t, false);
	return out;
};

const mode = (process.argv[2] ?? "teams4") as Mode;
const n = +(process.argv[3] ?? 4);
const minutes = +(process.argv[4] ?? 10);
const ONS = process.env.ON ? [process.env.ON === "1"] : [true, false];
for (const on of ONS) {
	const sum = new Map<string, Tally>();
	for (let i = 0; i < n; i++)
		for (const [g, T] of run(mode, minutes, on)) {
			const S = sum.get(g) ?? blank();
			S.score += T.score;
			S.min += T.min;
			S.kills += T.kills;
			S.deaths += T.deaths;
			sum.set(g, S);
		}
	console.log(
		`── 組の動き ${on ? "あり" : "なし"}（${mode} ${n}回×${minutes}分） 仲間から削られた割合 ${((100 * hurtBy.mate) / (hurtBy.mate + hurtBy.other || 1)).toFixed(1)}%`,
	);
	console.log(
		`  仲間から：${[...mateBy].map(([k, v]) => `${k} ${((100 * v) / (hurtBy.mate || 1)).toFixed(0)}%`).join(" ")}`,
	);
	mateBy.clear();
	hurtBy.mate = 0;
	hurtBy.other = 0;
	for (const [g, S] of [...sum].sort()) {
		const h = S.min / 60 || 1;
		console.log(
			`${g.padEnd(18)} ${(S.score / 1000 / (S.min || 1)).toFixed(1)}k/分  倒す ${(S.kills / h).toFixed(1)}/時  やられる ${(S.deaths / h).toFixed(1)}/時  (${S.min.toFixed(0)}分)`,
		);
	}
}
