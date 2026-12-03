// CPU：資源と箱をあさって道具と銃を作り、拠点を建て、夜は焚き火のそばで過ごす。
// 腕前（Casual・Skilled・Expert）で、どこまで作るか・反応の速さ・狙いの正確さが変わる。

import { makeName, type NameOrigin } from "../tank/names";
import {
	HAND,
	ITEMS,
	type ItemId,
	levelNeed,
	type PlaceKind,
	power,
	RECIPE,
	type Recipe,
	type Tool,
} from "./items";
import {
	type Animal,
	ASH,
	type Build,
	type Node,
	type NodeKind,
	PACK_SLOTS,
	type Surv,
	snap,
	type Target,
	TOXIC,
	type World,
} from "./world";

export type { NameOrigin };
export type Skill = 0 | 1 | 2;

type Act =
	| { k: "stay" }
	| { k: "go"; x: number; y: number; run?: boolean }
	| { k: "flee"; x: number; y: number; until: number }
	| { k: "use"; tgt: Target; slot: number; since: number };

export interface Brain {
	skill: Skill;
	/** 人を襲うか */
	raider: boolean;
	home: { x: number; y: number } | null;
	bench: Build | null;
	furnace: Build | null;
	walls: number;
	act: Act;
	/** 次のフレームで1回だけ使うスロット */
	useNow: number;
	thinkAt: number;
	lx: number;
	ly: number;
	checkAt: number;
	detour: number;
	side: number;
	wander: { x: number; y: number } | null;
	prey: Surv | null;
	aim: number;
	/** たどりつけなかったもの */
	skip: Set<Target>;
}

const brains = new WeakMap<Surv, Brain>();

export const brainOf = (t: Surv, skill: Skill = 1): Brain => {
	let b = brains.get(t);
	if (!b) {
		b = {
			skill,
			raider: Math.random() < [0.03, 0.1, 0.18][skill],
			home: null,
			bench: null,
			furnace: null,
			walls: 0,
			act: { k: "stay" },
			useNow: -1,
			thinkAt: 0,
			lx: 0,
			ly: 0,
			checkAt: 0,
			detour: 0,
			side: 1,
			wander: null,
			prey: null,
			aim: 0,
			skip: new Set(),
		};
		brains.set(t, b);
	}
	return b;
};

const COLORS = [
	"#c9785c",
	"#d8b878",
	"#7fa08a",
	"#6f93b8",
	"#a884b8",
	"#c98a9c",
	"#8fb064",
	"#b89c54",
	"#74b0ae",
	"#a0a8b4",
];
export const botColor = (): string =>
	COLORS[Math.floor(Math.random() * COLORS.length)];

export const botName = (
	used: Set<string>,
	origins: Partial<Record<NameOrigin, number>>,
): string => {
	// このゲームは名前なしでは入れないので、空の名前は引き直す
	const keys = Object.keys(origins) as NameOrigin[];
	const sum = keys.reduce((a, k) => a + (origins[k] ?? 0), 0);
	for (let i = 0; i < 8; i++) {
		let r = Math.random() * sum;
		let o = keys[0];
		for (const k of keys) {
			r -= origins[k] ?? 0;
			if (r <= 0) {
				o = k;
				break;
			}
		}
		const n = makeName(o, used);
		if (n.trim()) return n;
	}
	return `Guest${1000 + Math.floor(Math.random() * 9000)}`;
};

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
	Math.hypot(a.x - b.x, a.y - b.y);

/** 手に持って振っても、何も起きないもの */
const NEUTRAL = new Set<ItemId>([
	"stone",
	"fiber",
	"ore",
	"iron",
	"hide",
	"arrow",
	"ammo",
	"sulfur",
	"powder",
	"parts",
]);

/** いちばん点の高い道具のスロット。道具がなければ、素手で振れるスロット */
const bestSlot = (t: Surv, f: (tl: Tool) => number): number => {
	let best = -1;
	let bv = 0;
	let hand = -1;
	for (let i = 0; i < t.inv.length; i++) {
		const s = t.inv[i];
		if (!s) {
			if (hand < 0) hand = i;
			continue;
		}
		const tl = ITEMS[s.id].tool;
		if (tl) {
			const v = f(tl);
			if (v > bv) {
				bv = v;
				best = i;
			}
		} else if (hand < 0 && NEUTRAL.has(s.id)) hand = i;
	}
	if (best >= 0 && bv > f(HAND)) return best;
	if (hand >= 0) return hand;
	return best >= 0 ? best : t.inv.findIndex((s) => s && !!ITEMS[s.id].tool);
};

/** 弾のある銃（いちばん強いもの） */
const gunSlot = (t: Surv): number => {
	let best = -1;
	let bv = 0;
	t.inv.forEach((s, i) => {
		const g = s && ITEMS[s.id].gun;
		if (!g || !(s.mag || t.count(g.ammo))) return;
		const v = power(s.id);
		if (v > bv) {
			bv = v;
			best = i;
		}
	});
	return best;
};

const weaponSlot = (t: Surv): number => {
	const g = gunSlot(t);
	return g >= 0 ? g : bestSlot(t, (tl) => tl.dmg);
};

const myPower = (t: Surv): number => power(t.inv[weaponSlot(t)]?.id ?? null);

const slotFor = (t: Surv, n: Node): number => {
	if (n.kind === "tree" || n.kind === "pine")
		return bestSlot(t, (tl) => tl.wood);
	if (n.kind === "rock") return bestSlot(t, (tl) => tl.stone);
	if (n.kind === "ore" || n.kind === "sulfur")
		return bestSlot(t, (tl) => tl.ore + 0.01);
	return bestSlot(t, () => 0);
};

const SOURCE: Partial<Record<ItemId, NodeKind[]>> = {
	wood: ["tree", "pine"],
	stone: ["rock"],
	ore: ["ore"],
	sulfur: ["sulfur"],
	fiber: ["reed"],
	berry: ["bush"],
};

/** 近くの置ける場所に建てものを置く */
const botPlace = (
	w: World,
	t: Surv,
	kind: PlaceKind,
	cx: number,
	cy: number,
	minR = 70,
): Build | null => {
	for (let ring = 0; ring < 4; ring++)
		for (let i = 0; i < 10; i++) {
			const a = Math.random() * 6.283;
			const r = minR + ring * 40 + Math.random() * 30;
			const x = snap(cx + Math.cos(a) * r);
			const y = snap(cy + Math.sin(a) * r);
			if (Math.hypot(x - t.x, y - t.y) < 50 || w.ruinAt(x, y, 70)) continue;
			if (w.canPlace(kind, x, y)) return w.place(kind, x, y, t);
		}
	return null;
};

/** 行ってもよい場所か（服なしで灰の原、放射線がたまっているのに汚染地帯、はだめ） */
const okPlace = (w: World, t: Surv, x: number, y: number): boolean => {
	const b = w.biomeAt(x, y);
	if (b === ASH && !t.coat) return false;
	if (b === TOXIC && (t.rad > 30 || t.hp < 60)) return false;
	return true;
};

const findNode = (
	w: World,
	t: Surv,
	b: Brain,
	kinds: NodeKind[],
	rad: number,
): Node | null => {
	let best: Node | null = null;
	let bd = rad;
	for (const n of w.nodesNear(t.x, t.y, rad)) {
		if (!n.stock || !kinds.includes(n.kind) || b.skip.has(n)) continue;
		if (!okPlace(w, t, n.x, n.y)) continue;
		const d = dist(n, t);
		if (d < bd) {
			bd = d;
			best = n;
		}
	}
	return best;
};

const findCrate = (w: World, t: Surv, b: Brain, rad: number): Build | null => {
	let best: Build | null = null;
	let bd = rad;
	for (const c of w.buildsNear(t.x, t.y, rad)) {
		if (c.kind !== "crate" || c.dead || b.skip.has(c)) continue;
		if (!okPlace(w, t, c.x, c.y)) continue;
		const d = dist(c, t);
		if (d < bd) {
			bd = d;
			best = c;
		}
	}
	return best;
};

const findFire = (w: World, t: Surv, rad: number): Build | null => {
	let best: Build | null = null;
	let bd = rad;
	for (const b of w.buildsNear(t.x, t.y, rad)) {
		if (b.kind !== "fire" || b.dead || b.fuel < 600) continue;
		const d = dist(b, t);
		if (d < bd) {
			bd = d;
			best = b;
		}
	}
	return best;
};

const useItem = (t: Surv, b: Brain, id: ItemId): boolean => {
	const i = t.slotOf(id);
	if (i < 0 || t.cd > 0) return false;
	b.useNow = i;
	return true;
};

const use = (w: World, b: Brain, tgt: Target, slot: number): Act => {
	const a = b.act;
	return {
		k: "use",
		tgt,
		slot,
		since: a.k === "use" && a.tgt === tgt ? a.since : w.frame,
	};
};

const roam = (w: World, t: Surv, b: Brain): Act => {
	if (!b.wander || dist(b.wander, t) < 120) {
		b.wander = null;
		for (let i = 0; i < 20; i++) {
			const a = Math.random() * 6.283;
			const r = 500 + Math.random() * 900;
			const c = b.home && Math.random() < 0.4 ? b.home : t;
			const x = Math.max(-2800, Math.min(2800, c.x + Math.cos(a) * r));
			const y = Math.max(-2800, Math.min(2800, c.y + Math.sin(a) * r));
			if (!okPlace(w, t, x, y) || w.ruinAt(x, y, 40)) continue;
			b.wander = { x, y };
			break;
		}
	}
	return b.wander ? { k: "go", ...b.wander } : { k: "stay" };
};

/** 箱をあさりにいく */
const loot = (w: World, t: Surv, b: Brain, rad: number): Act | null => {
	const c = findCrate(w, t, b, rad);
	return c
		? use(
				w,
				b,
				c,
				bestSlot(t, (tl) => tl.dmg),
			)
		: null;
};

/** その材料を取りにいく */
const gather = (w: World, t: Surv, b: Brain, m: ItemId): Act => {
	if (m === "hide" || m === "meat") {
		const strong = myPower(t) >= 22 && t.hp > 70;
		let best: Animal | null = null;
		let bd = 900;
		for (const a of w.animals) {
			if (a.kind === "rabbit" || (a.kind === "wolf" && !strong)) continue;
			if (!okPlace(w, t, a.x, a.y)) continue;
			const d = dist(a, t);
			if (d < bd) {
				bd = d;
				best = a;
			}
		}
		if (best && myPower(t) >= 10 && t.hp > 50)
			return use(w, b, best, weaponSlot(t));
		return roam(w, t, b);
	}
	// 部品は箱からしか出ない。くず鉄と布も箱から出る
	if (m === "parts") return loot(w, t, b, 1800) ?? roam(w, t, b);
	const kinds = SOURCE[m];
	if (!kinds) return roam(w, t, b);
	const cur = b.act.k === "use" ? b.act.tgt : null;
	if (cur && cur.type === "node" && cur.stock && kinds.includes(cur.kind))
		return use(w, b, cur, slotFor(t, cur));
	const rad = [900, 1400, 1800][b.skill];
	const n = findNode(w, t, b, kinds, rad);
	if (n) {
		b.wander = null;
		return use(w, b, n, slotFor(t, n));
	}
	if (m === "ore" || m === "fiber") return loot(w, t, b, rad) ?? roam(w, t, b);
	return roam(w, t, b);
};

/** レシピを作る。足りなければ覚える・材料を取りにいく。作りはじめたら null */
const make = (
	w: World,
	t: Surv,
	b: Brain,
	r: Recipe,
	depth = 0,
): Act | null => {
	if (!w.learn(t, r)) return idle(w, t, b);
	for (const k in r.cost) {
		const id = k as ItemId;
		if (t.count(id) + t.pending(id) >= (r.cost[id] ?? 0)) {
			if (t.count(id) < (r.cost[id] ?? 0)) return { k: "stay" };
			continue;
		}
		const sub = RECIPE[id];
		if (sub && depth < 2 && id !== "steak")
			return make(w, t, b, sub, depth + 1) ?? { k: "stay" };
		return gather(w, t, b, id);
	}
	if (r.near && !w.nearBuild(t.x, t.y, r.near)) {
		const at =
			r.near === "bench" ? b.bench : r.near === "furnace" ? b.furnace : null;
		if (at && !at.dead) return { k: "go", x: at.x, y: at.y + 60 };
		const f = r.near === "fire" ? findFire(w, t, 600) : null;
		if (f) return { k: "go", x: f.x, y: f.y + 50 };
		return roam(w, t, b);
	}
	w.craft(t, r);
	return null;
};

const R = (id: ItemId): Recipe => RECIPE[id] as Recipe;

/** することがないとき：箱をあさり、たくわえを増やしながら歩きまわる */
const idle = (w: World, t: Surv, b: Brain): Act => {
	const c = loot(w, t, b, 700);
	if (c) return c;
	if (t.count("wood") < 40) return gather(w, t, b, "wood");
	if (
		t.count("steak") + t.count("meat") + t.count("can") < 3 &&
		myPower(t) >= 10
	)
		return gather(w, t, b, "meat");
	if (t.count("berry") < 12) return gather(w, t, b, "berry");
	return loot(w, t, b, 1800) ?? roam(w, t, b);
};

/** 次に作るもの・やること */
const progress = (w: World, t: Surv, b: Brain): Act => {
	const has = (...ids: ItemId[]) =>
		ids.some((i) => t.count(i) + t.pending(i) > 0);
	if (b.bench?.dead) b.bench = null;
	if (b.furnace?.dead) b.furnace = null;
	const go = (id: ItemId): Act => make(w, t, b, R(id)) ?? { k: "stay" };
	const home = b.home ?? t;
	/** 手にある建てものを拠点に置く */
	const put = (kind: PlaceKind, minR = 70): Build | null => {
		if (dist(home, t) > 200) return null;
		const p = botPlace(w, t, kind, home.x, home.y, minR);
		if (p) t.take(kind, 1);
		return p;
	};
	const goHome: Act = { k: "go", x: home.x, y: home.y + 60 };

	if (!has("axe", "iaxe")) return go("axe");
	if (!has("pick", "ipick")) return go("pick");
	if (!has("fire")) return go("fire");
	if (!b.bench) {
		if (t.count("bench")) {
			if (w.biomeAt(t.x, t.y) === TOXIC) return roam(w, t, b);
			const p = botPlace(w, t, "bench", t.x, t.y);
			if (p) {
				t.take("bench", 1);
				b.bench = p;
				b.home = { x: p.x, y: p.y };
			} else return roam(w, t, b);
			return { k: "stay" };
		}
		return go("bench");
	}
	// 近くの箱は先にあさる
	const near = loot(w, t, b, 350);
	if (near) return near;
	if (!has("spear", "sword")) return go("spear");
	if (t.count("berry") + t.count("can") * 3 < 5) {
		const n = findNode(w, t, b, ["bush"], 500);
		if (n) return use(w, b, n, slotFor(t, n));
	}
	if (b.skill === 0) return idle(w, t, b);
	if (t.count("bandage") + t.pending("bandage") < 2) return go("bandage");
	if (!w.bedOf(t)) {
		if (t.count("bed")) {
			put("bed");
			return dist(home, t) > 200 ? goHome : { k: "stay" };
		}
		return go("bed");
	}
	if (!t.coat && !t.count("coat")) return go("coat");
	if (!t.pack && !t.count("pack") && b.skill > 0) return go("pack");
	const wantWalls = b.skill === 2 ? 8 : 4;
	if (b.walls < wantWalls) {
		if (t.count("wall")) {
			if (dist(home, t) > 200) return goHome;
			put("wall", 130);
			b.walls++;
			return { k: "stay" };
		}
		return go("wall");
	}
	if (!b.furnace) {
		if (t.count("furnace")) {
			if (dist(home, t) > 200) return goHome;
			b.furnace = put("furnace");
			return { k: "stay" };
		}
		return go("furnace");
	}
	if (!has("ipick")) return go("ipick");
	if (!has("sword")) return go("sword");
	// 銃：部品がたまったら作る。弾は硫黄から
	const gun = (["rifle", "shotgun", "pistol"] as const).find((g) => has(g));
	if (!gun) {
		if (t.count("parts") >= 4 || b.skill === 2) return go("pistol");
	} else if (t.count("ammo") + t.pending("ammo") < 12 && b.skill === 2)
		return go("ammo");
	if (!has("iaxe")) return go("iaxe");
	if (gun === "pistol" && b.skill === 2 && t.count("parts") >= 6)
		return go("shotgun");
	return idle(w, t, b);
};

/** 持ちものがいっぱいなら、いらないものから捨てる */
const tidy = (w: World, t: Surv, b: Brain): void => {
	if (t.inv.filter((s) => !s).length >= 2) return;
	const gun = gunSlot(t) >= 0 || t.count("pistol") > 0;
	const drop: [ItemId, boolean][] = [
		["axe", t.count("iaxe") > 0],
		["pick", t.count("ipick") > 0],
		["spear", t.count("sword") > 0],
		["bow", gun],
		["meat", !findFire(w, t, 600)],
		["berry", t.count("can") > 0],
		["sulfur", b.skill < 2 || !b.furnace],
		["powder", !gun && b.skill < 2],
		["ammo", !gun],
		["parts", b.skill < 1 || !b.bench],
		["pills", t.count("pills") > 3 || t.rad < 10],
		["ore", !b.furnace],
		["iron", !b.bench],
		["hide", t.coat && t.pack],
		["fiber", true],
		["stone", t.count("stone") > 40],
		["arrow", !t.count("bow")],
	];
	for (const [id, ok] of drop)
		if (ok && t.count(id)) {
			t.take(id, 999);
			return;
		}
};

const decide = (w: World, t: Surv, b: Brain): Act => {
	const f = w.frame;
	tidy(w, t, b);
	// 逃げている途中は逃げきる
	if (b.act.k === "flee" && f < b.act.until) return b.act;
	// 長くたどりつけないものはあきらめる
	if (b.act.k === "use" && f - b.act.since > 60 * 14) {
		const g = b.act.tgt;
		if (g.type === "node" || (g.type === "build" && g.kind === "crate")) {
			b.skip.add(g);
			if (b.skip.size > 30) b.skip.clear();
			b.act = { k: "stay" };
		}
	}

	// 放射線がたまったら、まず汚染地帯を出る
	const here = w.biomeAt(t.x, t.y);
	if (here === TOXIC && t.rad > 45) {
		useItem(t, b, "pills");
		for (const r of [250, 500, 900, 1400])
			for (let i = 0; i < 8; i++) {
				const a = (i / 8) * 6.283;
				const x = t.x + Math.cos(a) * r;
				const y = t.y + Math.sin(a) * r;
				if (
					Math.abs(x) < 2900 &&
					Math.abs(y) < 2900 &&
					w.biomeAt(x, y) !== TOXIC &&
					!w.ruinAt(x, y, 40)
				)
					return { k: "go", x, y, run: t.rad > 75 };
			}
	}
	// 落ちている袋を拾う
	if (t.inv.some((s) => !s))
		for (const g of w.bags)
			if (dist(g, t) < 220 && okPlace(w, t, g.x, g.y))
				return { k: "go", x: g.x, y: g.y };

	// 危ないもの
	let threat: Surv | Animal | null = null;
	let td = 320;
	for (const a of w.animals)
		if (a.target === t && a.kind !== "rabbit") {
			const d = dist(a, t);
			if (d < td) {
				td = d;
				threat = a;
			}
		}
	const foe = t.hitBy;
	// かすっただけなら相手にしない
	if (foe && !foe.dead && f - t.hitAt < 480 && dist(foe, t) < 600 && t.hp < 85)
		threat = foe;
	const pw = myPower(t);
	if (threat) {
		const their = threat.type === "surv" ? power(threat.held) : 10;
		const weak =
			t.hp < 35 || (threat.type === "animal" ? pw < 10 : pw < their * 0.6);
		if (weak) {
			if (t.hp < 50) useItem(t, b, "bandage");
			const fire = threat.type === "animal" ? findFire(w, t, 500) : null;
			if (fire && dist(fire, t) > 60)
				return { k: "go", x: fire.x, y: fire.y, run: true };
			return { k: "flee", x: threat.x, y: threat.y, until: f + 120 };
		}
		return use(w, b, threat, weaponSlot(t));
	}

	if (t.hp < 60 && useItem(t, b, "bandage")) return b.act;
	if (t.rad > 45 && useItem(t, b, "pills")) return b.act;
	if (t.food < 55) {
		const id = t.count("steak")
			? "steak"
			: t.count("can")
				? "can"
				: t.count("berry")
					? "berry"
					: t.food < 30 && t.count("meat")
						? "meat"
						: null;
		if (id && useItem(t, b, id)) return b.act;
	}
	if (t.count("coat") && !t.coat && useItem(t, b, "coat")) return b.act;
	if (t.count("pack") && !t.pack && useItem(t, b, "pack")) return b.act;
	if (t.count("meat") && !t.pending("steak") && w.nearBuild(t.x, t.y, "fire"))
		w.craft(t, R("steak"));

	// 灰の原で凍えそうなら南へ
	if (!t.coat && t.warm < 55 && here === ASH && w.dark() < 0.3)
		return { k: "go", x: t.x, y: t.y + 600 };

	// 寒さ：夜は焚き火のそば
	const dark = w.dark();
	if (dark > 0.25 || t.warm < 45) {
		const fire = findFire(w, t, 700);
		const noFood = !t.count("berry") && !t.count("steak") && !t.count("can");
		if (fire) {
			if (dist(fire, t) > 110) return { k: "go", x: fire.x, y: fire.y + 60 };
			if (t.food < 40 && noFood) {
				// 腹がへったら火のそばを離れてでも食べものを探す
			} else if (t.warm < 92 || !(b.skill === 2 && t.coat)) {
				if (t.count("wood") > 3 && fire.fuel < 60 * 60 && fire.owner === t) {
					const i = t.slotOf("wood");
					if (i >= 0) return use(w, b, fire, i);
				}
				return { k: "stay" };
			}
		} else if (t.count("fire")) {
			if (botPlace(w, t, "fire", t.x, t.y, 60)) t.take("fire", 1);
			return { k: "stay" };
		} else return make(w, t, b, R("fire")) ?? { k: "stay" };
	}

	// 空腹
	if (
		t.food < 60 &&
		!t.count("berry") &&
		!t.count("steak") &&
		!t.count("can")
	) {
		const n = findNode(w, t, b, ["bush"], 1500);
		if (n) return use(w, b, n, slotFor(t, n));
		if (t.count("meat")) {
			const fire = findFire(w, t, 800);
			if (fire) return { k: "go", x: fire.x, y: fire.y + 50 };
		}
		if (pw >= 10) return gather(w, t, b, "meat");
		return roam(w, t, b);
	}

	// 人を襲う
	if (b.raider && pw >= 22 && t.hp > 70) {
		if (b.prey && (b.prey.dead || b.prey.gone || dist(b.prey, t) > 700))
			b.prey = null;
		if (!b.prey && f % 5 === 0)
			for (const s of w.survs) {
				if (s === t || s.dead || s.safe > 0) continue;
				if (dist(s, t) < 420 && power(s.held) <= pw && s.score > 150) {
					b.prey = s;
					break;
				}
			}
		if (b.prey) return use(w, b, b.prey, weaponSlot(t));
	}

	return progress(w, t, b);
};

const alive = (g: Target): boolean =>
	g.type === "node"
		? g.stock > 0
		: g.type === "surv"
			? !g.dead && !g.gone
			: !g.dead;

/** 廃墟の入口を通る道すじ。いま向かうべき点を返す */
const route = (
	w: World,
	t: Surv,
	tx: number,
	ty: number,
): { x: number; y: number } => {
	const rin = w.ruinAt(t.x, t.y);
	const rto = w.ruinAt(tx, ty);
	if (rin === rto) return { x: tx, y: ty };
	const r = rin ?? rto;
	if (!r?.doors.length) return { x: tx, y: ty };
	let d = r.doors[0];
	for (const o of r.doors)
		if (
			Math.hypot(o.ox - t.x, o.oy - t.y) + Math.hypot(o.ox - tx, o.oy - ty) <
			Math.hypot(d.ox - t.x, d.oy - t.y) + Math.hypot(d.ox - tx, d.oy - ty)
		)
			d = o;
	// 入口のまっすぐ前（中か外）に立ってから、まっすぐ通りぬける
	const nx = (d.ox - d.x) / 62;
	const ny = (d.oy - d.y) / 62;
	const side = Math.abs((t.x - d.x) * -ny + (t.y - d.y) * nx);
	const k = rin ? 1 : -1;
	if (side < 10) return { x: d.x + nx * 110 * k, y: d.y + ny * 110 * k };
	return { x: d.x - nx * 62 * k, y: d.y - ny * 62 * k };
};

export const botThink = (w: World, t: Surv, b: Brain): void => {
	think(w, t, b);
	topUp(t);
};

const think = (w: World, t: Surv, b: Brain): void => {
	t.use = false;
	t.run = false;
	t.mx = t.my = 0;
	if (t.dead) return;
	if (b.useNow >= 0) {
		t.sel = b.useNow;
		t.use = true;
		b.useNow = -1;
		return;
	}
	if (w.frame >= b.thinkAt) {
		b.thinkAt = w.frame + [20, 12, 8][b.skill];
		b.act = decide(w, t, b);
		b.aim = (Math.random() - 0.5) * [0.5, 0.3, 0.12][b.skill];
	}
	const a = b.act;
	let tx = t.x;
	let ty = t.y;
	let moving = false;
	let direct = false;
	if (a.k === "go") {
		if (Math.hypot(a.x - t.x, a.y - t.y) > 14) {
			tx = a.x;
			ty = a.y;
			moving = true;
			t.run = !!a.run;
		}
	} else if (a.k === "flee") {
		tx = t.x * 2 - a.x;
		ty = t.y * 2 - a.y;
		moving = direct = true;
		t.run = true;
	} else if (a.k === "use") {
		const g = a.tgt;
		if (!alive(g)) {
			b.act = { k: "stay" };
			b.thinkAt = 0;
			return;
		}
		if (a.slot >= 0) t.sel = a.slot;
		const d = Math.hypot(g.x - t.x, g.y - t.y) - g.r - t.r;
		const living = g.type === "surv" || g.type === "animal";
		t.ang = Math.atan2(g.y - t.y, g.x - t.x) + (living ? b.aim : 0);
		const h = t.held;
		const gun = h && living ? ITEMS[h].gun : undefined;
		const armed =
			gun && ((t.inv[t.sel]?.mag ?? 0) > 0 || t.count(gun.ammo) > 0);
		const reach = armed
			? Math.min(360, gun.speed * gun.life * 0.6)
			: t.tool().reach - 8;
		if (d > reach) {
			tx = g.x;
			ty = g.y;
			moving = true;
			t.run = g.type === "surv" && d > 120;
		} else if (armed && d < 130) {
			tx = t.x * 2 - g.x;
			ty = t.y * 2 - g.y;
			moving = direct = true;
		}
		if (d <= reach + 6) t.use = true;
		// 木や箱をたたくとき、そばに人がいたら振らない（まきこまない）
		if (t.use && !living)
			for (const s of w.survs)
				if (s !== t && !s.dead && Math.hypot(s.x - t.x, s.y - t.y) < 95)
					t.use = false;
	}
	if (!moving) return;
	if (!direct) {
		const p = route(w, t, tx, ty);
		tx = p.x;
		ty = p.y;
	}
	let ang = Math.atan2(ty - t.y, tx - t.x);
	// 引っかかったら横へよける
	if (w.frame >= b.checkAt) {
		b.checkAt = w.frame + 30;
		if (Math.hypot(t.x - b.lx, t.y - b.ly) < 25 && b.detour <= 0) {
			b.detour = 30 + Math.floor(Math.random() * 40);
			b.side = Math.random() < 0.5 ? 1 : -1;
		}
		b.lx = t.x;
		b.ly = t.y;
	}
	if (b.detour > 0) {
		b.detour--;
		ang += b.side * 1.35;
	}
	t.mx = Math.cos(ang);
	t.my = Math.sin(ang);
	if (a.k !== "use") t.ang = ang;
};

/** 撃っていないあいだに、手の銃に弾をこめておく */
const topUp = (t: Surv): void => {
	const st = t.inv[t.sel];
	const g = st && ITEMS[st.id].gun;
	if (g && !t.use && (st.mag ?? 0) < g.mag) t.wantReload = true;
};

/** 長く続いているサーバーらしく、育ったCPUに道具と拠点を持たせる（lv は0〜1） */
export const seedBot = (w: World, t: Surv, b: Brain, lv: number): void => {
	t.score = Math.floor(lv * lv * 4000 + Math.random() * 100);
	const know = (...ids: ItemId[]) => {
		for (const id of ids) {
			t.known.add(id);
			t.spent += R(id).sp;
		}
	};
	if (lv < 0.15) return;
	t.add("axe", 1);
	t.add("pick", 1);
	t.add("wood", 20 + Math.floor(Math.random() * 30));
	t.add("berry", 6 + Math.floor(Math.random() * 8));
	t.add("fire", 1);
	if (lv < 0.35) return;
	const p = botPlace(w, t, "bench", t.x, t.y);
	if (p) {
		b.bench = p;
		b.home = { x: p.x, y: p.y };
	}
	know("spear");
	t.add("spear", 1);
	t.add("stone", 10 + Math.floor(Math.random() * 20));
	if (lv < 0.55 || b.skill === 0 || !b.home) return;
	know("bed", "coat", "wall", "pack");
	t.pack = true;
	for (let i = 0; i < PACK_SLOTS; i++) t.inv.push(null);
	botPlace(w, t, "bed", b.home.x, b.home.y);
	t.add("bandage", 2);
	t.coat = true;
	t.add("can", 2);
	for (let i = 0; i < 4; i++)
		if (botPlace(w, t, "wall", b.home.x, b.home.y, 130)) b.walls++;
	if (lv < 0.75) return;
	know("furnace", "ipick", "sword");
	b.furnace = botPlace(w, t, "furnace", b.home.x, b.home.y);
	t.take("pick", 1);
	t.add("ipick", 1);
	t.add("sword", 1);
	t.take("spear", 1);
	if (lv < 0.88) return;
	know("pistol");
	t.add("pistol", 1, 8);
	t.add("ammo", 18);
	if (b.skill < 2) return;
	know("iaxe", "powder");
	t.take("axe", 1);
	t.add("iaxe", 1);
	// 覚えた分に足りるだけのスコア
	t.score = Math.max(t.score, levelNeed(t.spent + 2));
};
