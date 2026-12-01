/**
 * CPU の 頭。いまの 状態を clone() して 手を ためし、盤面の 点数（evaluate）が いちばん 上がる 手を えらぶ。
 *
 * - よわい：1手 先だけ。点数に ゆらぎを 足し、ときどき 手を ぬく。
 * - ふつう：1手 先だけ。
 * - つよい：よさそうな 手を いくつか えらび、その あとの 1手まで 読む（2手 先）。
 *   「この ターンで 勝てる」順番（まもりを 倒してから リーダー、など）も 見つけやすい。
 *
 * 試算は 乱数の たねを かえてから 行う（占い・ランダムの 結果や 山札の 中を のぞき見しない）。
 * 相手の 手札の 中身は 見ない（枚数だけ）。
 */

import {
	type Action,
	card,
	type Game,
	other,
	type Side,
	type Unit,
} from "./engine";

export type Level = 0 | 1 | 2;
export const LEVEL_NAME = ["よわい", "ふつう", "つよい"];

const life = (hp: number): number =>
	hp <= 0 ? -200 : hp + (hp < 10 ? -(10 - hp) * 0.6 : 0);

const unitValue = (g: Game, s: Side, i: number, u: Unit): number => {
	const has = (k: Parameters<Game["has"]>[1]) => g.has(u, k);
	let v = u.atk + u.hp * 0.85 + 0.5;
	if (u.atk <= 0) v = u.hp * 0.55 + 0.3;
	if (has("taunt") && i < 3) v += 1 + u.hp * 0.15;
	if (has("shield")) v += 1 + u.atk * 0.4;
	if (has("poison")) v += 2;
	if (has("double")) v += u.atk * 0.7;
	if (has("stealth")) v += 0.6;
	if (has("pierce")) v += 0.6;
	if (u.frozen) v -= u.atk * 0.5;
	if (!u.silenced) v += card(u.id).aiValue ?? 0;
	// ブロックされている 後列は 守られている ぶん すこし 高い
	if (g.blocked(s, i)) v += 0.15 * (u.atk + u.hp);
	return v;
};

/** 次の ターン、s の 相手が リーダーに あたえられそうな ダメージ */
const threat = (g: Game, s: Side): number => {
	const o = other(s);
	const wall = g.wall(s);
	let n = 0;
	g.p[o].field.forEach((u) => {
		if (!u || u.atk <= 0 || u.frozen) return;
		if (wall && !g.has(u, "pierce")) return;
		n += u.atk * (g.has(u, "double") ? 2 : 1);
	});
	if (!wall) n += g.p[o].weapon?.atk ?? 0;
	// 前列の まもりが 受けとめる ぶん
	let soak = 0;
	g.p[s].field.forEach((u, i) => {
		if (u && i < 3 && g.has(u, "taunt")) soak += u.hp;
	});
	return Math.max(0, n - soak);
};

export const evaluate = (g: Game, me: Side): number => {
	if (g.winner === me) return 1e6 - g.turn;
	if (g.winner === 2) return -5e5;
	if (g.winner !== null) return -1e6;
	const op = other(me);
	const P = g.p[me];
	const O = g.p[op];
	let v = life(P.hp) * 0.9 - life(O.hp);
	for (const [s, sign] of [
		[me, 1],
		[op, -1],
	] as [Side, number][])
		g.p[s].field.forEach((u, i) => {
			if (u) v += sign * unitValue(g, s, i, u);
		});
	const handVal = (s: Side) =>
		g.p[s].hand.reduce((a, h) => a + 0.75 + Math.min(h.cost, 8) * 0.12, 0);
	v += handVal(me) - O.hand.length * 1.1;
	if (P.weapon) v += P.weapon.atk * P.weapon.dur * 0.55;
	if (O.weapon) v -= O.weapon.atk * O.weapon.dur * 0.55;
	v += P.tension * 0.7 - O.tension * 0.7;
	if (g.wall(me) && g.units(me).length) v += 1.5;
	// 守りの 危なさ／攻めの 見こみ
	const danger = threat(g, me);
	if (danger >= P.hp) v -= 25;
	else v -= danger * 0.25;
	const chance = threat(g, op);
	if (chance >= O.hp) v += 12;
	else v += chance * 0.15;
	return v;
};

const tryAct = (g: Game, a: Action): Game => {
	const c = g.clone();
	c.seed = (Math.random() * 2 ** 32) >>> 0;
	c.apply(a);
	return c;
};

/** つぎの 1手（"end" なら ターン終了） */
export const chooseAction = (g: Game, level: Level): Action => {
	const me = g.cur;
	const acts = g.legal().filter((a) => a.t !== "end");
	if (!acts.length) return { t: "end" };
	const base = evaluate(g, me);
	const noise = level === 0 ? 3 : 0;
	const scored = acts.map((a) => {
		const c = tryAct(g, a);
		return { a, c, v: evaluate(c, me) + (Math.random() - 0.5) * noise };
	});
	scored.sort((x, y) => y.v - x.v);
	if (level >= 2) {
		// 上位の 手は、その あとの 1手まで 見て 点を つける
		for (const s of scored.slice(0, 10)) {
			if (s.c.winner !== null || s.c.cur !== me) continue;
			let best = s.v;
			for (const b of s.c.legal()) {
				if (b.t === "end") continue;
				const v2 = evaluate(tryAct(s.c, b), me);
				if (v2 > best) best = v2;
			}
			// 2手めの 見こみは 少し 割りびく（読みどおりに ならない ことも ある）
			s.v = Math.max(s.v, s.v + (best - s.v) * 0.8);
		}
		scored.sort((x, y) => y.v - x.v);
	}
	const top = scored[0];
	if (level === 0 && Math.random() < 0.12) return { t: "end" };
	return top.v > base + 0.05 ? top.a : { t: "end" };
};

/** 最初の 手札の 交換：重い カードと、2枚め 以降の 同じ カードを もどす */
export const chooseMulligan = (g: Game, s: Side): number[] => {
	const seen = new Set<string>();
	const out: number[] = [];
	g.p[s].hand.forEach((h, i) => {
		if (h.cost >= 5 || (seen.has(h.id) && h.cost >= 3)) out.push(i);
		seen.add(h.id);
	});
	return out;
};
