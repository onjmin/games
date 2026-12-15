/**
 * CPUの頭。いまの状態を clone() して手をためし、盤面の点数（evaluate）がいちばん上がる手をえらぶ。
 *
 * - よわい：1手先だけ。得になる手の中から、点数にゆらぎを足してえらぶ（いちばんの手とはかぎらない）。
 * - ふつう：1手先だけ。
 * - つよい：よさそうな手をいくつかえらび、そのあとの1手まで読む（2手先）。
 *   「このターンで勝てる」順番（におうだちを倒してからリーダー、など）も見つけやすい。
 * MPがふえる手（このターンだけMP+1など）は、どの強さでも、ふえたMPで打てる手まで見て点をつける。
 * テンションスキルと必殺技も、どの強さでも、そのあとの1手まで見て点をつける（ためたテンションはほぼ点から引かない）。
 * さくせんを選ぶ間は、いちばん点の高いものを選ぶ（ターン終了はできない）。
 *
 * 試算は乱数のたねをかえてから行う（占い・ランダムの結果や山札の中をのぞき見しない）。
 * 相手の手札の中身は見ない（枚数だけ）。
 */

import {
	type Action,
	card,
	type Game,
	MAX_TENSION,
	other,
	type Side,
	type Unit,
} from "./engine";

export type Level = 0 | 1 | 2;
export const LEVEL_NAME = ["よわい", "ふつう", "つよい"];

/** テンション1つぶんの点 */
const TENSION_VAL = 0.7;

const life = (hp: number): number =>
	hp <= 0 ? -200 : hp + (hp < 10 ? -(10 - hp) * 0.6 : 0);

const unitValue = (g: Game, s: Side, i: number, u: Unit): number => {
	const has = (k: Parameters<Game["has"]>[1]) => g.has(u, k);
	if (u.bld) return u.hp * 0.4 + (u.silenced ? 0 : (card(u.id).aiValue ?? 0));
	let v = u.atk + u.hp * 0.85 + 0.5;
	if (u.atk <= 0) v = u.hp * 0.55 + 0.3;
	if (has("taunt") && i < 3) v += 1 + u.hp * 0.15;
	if (has("metal")) v += 1 + u.hp * 0.5;
	if (has("poison")) v += 1;
	if (has("snipe")) v += 0.8;
	if (has("double")) v += u.atk * 0.7;
	if (has("stealth")) v += 0.6;
	if (has("pierce")) v += 0.6 + u.atk * 0.15;
	if (has("superPierce")) v += 0.8 + u.atk * 0.4;
	if (has("hardMetal")) v += 1.5 + u.hp * 0.8;
	if (has("rush")) v += 0.3;
	if (has("dark")) v += 2;
	// 絶好調のおまけは攻撃するとなくなるので、半分ほどしか数えない（でないと攻撃をしぶる）
	if (has("hot")) v -= (card(u.id).hotAtk ?? 0) * 0.6;
	// しあわせの国にいるユニットは攻撃できない
	if (g.p[s].terrain[i] === "paradise") v -= u.atk * 0.6;
	if (u.poisoned) v -= 0.8;
	if (u.frozen || u.asleep) v -= u.atk * 0.5;
	// 死相：じきに倒れる
	if (u.doomAt !== undefined) v *= 0.3;
	// HPが減るまで攻撃できない
	if (g.calm(u)) v -= u.atk * 0.5;
	if (!u.silenced) {
		const d = card(u.id);
		v += d.aiValue ?? 0;
		if (i < 3) v += d.aiFront ?? 0;
	}
	// ブロックされている後列は守られているぶんすこし高い
	if (g.blocked(s, i)) v += 0.15 * (u.atk + u.hp);
	return v;
};

/** 次のターン、s の相手がリーダーにあたえられそうなダメージ */
const threat = (g: Game, s: Side): number => {
	const o = other(s);
	const wall = g.wall(s);
	let n = 0;
	g.p[o].field.forEach((u) => {
		if (!u || u.atk <= 0 || u.frozen || u.asleep || g.calm(u)) return;
		if (wall && !g.has(u, "snipe")) return;
		n += u.atk * (g.has(u, "double") ? 2 : 1);
	});
	if (!wall) n += g.p[o].weapon?.atk ?? 0;
	// 前列のにおうだちが受けとめるぶん
	let soak = 0;
	g.p[s].field.forEach((u, i) => {
		if (u && i < 3 && g.has(u, "taunt")) soak += u.hp;
	});
	return Math.max(0, n - soak);
};

export const evaluate = (g: Game, me: Side): number => {
	if (g.winner === me) return 1e6 - g.turn;
	if (g.winner === 2) return -5e5;
	// 両者敗北は負けとおなじ
	if (g.winner === 3) return -9e5;
	if (g.winner !== null) return -1e6;
	const op = other(me);
	const P = g.p[me];
	const O = g.p[op];
	let v = life(P.hp) * 0.9 - life(O.hp);
	// 次のターンにほかのユニットを全滅させるユニット（まだ起きていない）がいれば、ほかのユニットはほとんど値うちがない
	const wiper = [me, op].some((s) =>
		g.p[s].field.some((u) => u && !u.silenced && !u.used && card(u.id).aiWipe),
	);
	for (const [s, sign] of [
		[me, 1],
		[op, -1],
	] as [Side, number][])
		g.p[s].field.forEach((u, i) => {
			if (!u) return;
			const doomed = wiper && !(card(u.id).aiWipe && !u.used && !u.silenced);
			v += sign * unitValue(g, s, i, u) * (doomed ? 0.2 : 1);
		});
	// 次のターンのMPが減る
	v += (O.manaDown - P.manaDown) * 1.2;
	// 手札：重いカードほど少し高く、コストが下がっていればそのぶんも足す
	const handVal = (s: Side) =>
		g.p[s].hand.reduce((a, h) => {
			const c = card(h.id).cost;
			return a + 0.75 + Math.min(c, 8) * 0.12 + (c - h.cost) * 0.35;
		}, 0);
	v += handVal(me) - O.hand.length * 1.1;
	// 最大MPの差（ふやす効果の分）
	v += (P.maxMana - O.maxMana) * 1.1;
	const weaponVal = (w: (typeof P)["weapon"]) =>
		w ? w.atk * w.dur * 0.55 + (card(w.id).aiValue ?? 0) : 0;
	v += weaponVal(P.weapon) - weaponVal(O.weapon);
	v += (P.tension - O.tension) * TENSION_VAL;
	// 必殺技を持っているあいだは、テンションをスキルに使わずにとっておく
	if (P.tension >= MAX_TENSION && P.hand.some((h) => card(h.id).finisher))
		v += 2.5;
	// ヒーロー（レベルが高いほど強い技が使える）・パワフルバッジ
	const heroVal = (p: typeof P) =>
		p.hero ? 2.5 + p.hero.lv * 1.2 + p.hero.uses * 0.2 : 0;
	v += heroVal(P) - heroVal(O);
	v += (P.badges.length - O.badges.length) * 1.5;
	if (g.wall(me) && g.units(me).length) v += 1.5;
	// 守りの危なさ／攻めの見こみ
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

/** CPUが今は打たない手（カードの aiWait） */
const waits = (g: Game, a: Action): boolean => {
	if (a.t !== "play") return false;
	const h = g.p[g.cur].hand[a.h];
	return !!h && !!card(h.id).aiWait?.(g, g.cur);
};

/** つぎの1手（"end" ならターン終了） */
export const chooseAction = (g: Game, level: Level): Action => {
	const me = g.cur;
	const acts = g.legal().filter((a) => a.t !== "end" && !waits(g, a));
	if (!acts.length) return { t: "end" };
	// さくせんを選ぶ間はほかの手がない
	if (g.choice) {
		let best = acts[0];
		let bv = -Infinity;
		for (const a of acts) {
			const v = evaluate(tryAct(g, a), me);
			if (v > bv) [best, bv] = [a, v];
		}
		return best;
	}
	const base = evaluate(g, me);
	const scored = acts.map((a) => {
		const c = tryAct(g, a);
		return { a, c, v: evaluate(c, me) };
	});
	// MPがふえた手は、そのMPで打てる手まで見る（でないと「MP+1」だけの特技を使わない）
	const mana = g.p[me].mana;
	for (const s of scored) {
		if (s.a.t !== "play" && s.a.t !== "seisui") continue;
		if (s.c.cur !== me || s.c.winner !== null) continue;
		const h = s.a.t === "play" ? g.p[me].hand[s.a.h] : undefined;
		const cost = h ? g.costOf(me, h) : 0;
		if (s.c.p[me].mana <= mana - cost) continue;
		for (const b of s.c.legal().filter((b) => !waits(s.c, b))) {
			if (b.t !== "play") continue;
			const v2 = evaluate(tryAct(s.c, b), me);
			if (v2 > s.v) s.v = v2;
		}
	}
	// テンションスキルは、ためたテンションの点をほぼ返し、そのあとの1手まで見る
	// （でないと「このターン攻撃力+3」のような、あとで効く技を使わない）
	if (g.p[me].tension >= MAX_TENSION) {
		const refund = MAX_TENSION * TENSION_VAL * 0.8;
		for (const s of scored) {
			const fin =
				s.a.t === "play" && card(g.p[me].hand[s.a.h]?.id ?? "").finisher;
			if (s.a.t !== "tension" && !fin) continue;
			s.v += refund;
			if (s.c.cur !== me || s.c.winner !== null) continue;
			for (const b of s.c.legal().filter((b) => !waits(s.c, b))) {
				if (b.t === "end") continue;
				const v2 = evaluate(tryAct(s.c, b), me) + refund;
				if (v2 > s.v) s.v = v2;
			}
		}
	}
	scored.sort((x, y) => y.v - x.v);
	if (level >= 2) {
		// 上位の手は、そのあとの1手まで見て点をつける
		for (const s of scored.slice(0, 10)) {
			if (s.c.winner !== null || s.c.cur !== me) continue;
			let best = s.v;
			for (const b of s.c.legal().filter((b) => !waits(s.c, b))) {
				if (b.t === "end") continue;
				const v2 = evaluate(tryAct(s.c, b), me);
				if (v2 > best) best = v2;
			}
			// 2手めの見こみは少し割りびく（読みどおりにならないこともある）
			s.v = Math.max(s.v, s.v + (best - s.v) * 0.8);
		}
		scored.sort((x, y) => y.v - x.v);
	}
	// 得になる手だけを候補にする（「よわい」でも、殴れるのに殴らずに終わる手抜きはしない）
	const good = scored.filter((s) => s.v > base + 0.05);
	if (!good.length) return { t: "end" };
	if (level === 0) {
		// よわい：点数のゆらぎで、いちばんではない手（悪い交換・ねらいのずれ）をえらぶ
		const noisy = good.map((s) => ({ s, r: s.v + (Math.random() - 0.5) * 8 }));
		noisy.sort((x, y) => y.r - x.r);
		return noisy[0].s.a;
	}
	return good[0].a;
};

/** 最初の手札の交換：重いカードと、2枚め以降の同じカードをもどす */
export const chooseMulligan = (g: Game, s: Side): number[] => {
	const seen = new Set<string>();
	const out: number[] = [];
	g.p[s].hand.forEach((h, i) => {
		if (h.cost >= 5 || (seen.has(h.id) && h.cost >= 3)) out.push(i);
		seen.add(h.id);
	});
	return out;
};
