// CPU：資源を集めて道具を作り、拠点を建て、夜は焚き火のそばで過ごす。
// 腕前（Casual・Skilled・Expert）で、どこまで作るか・反応の速さ・狙いの正確さが変わる。

import { makeName, type NameOrigin } from "../tank/names";
import {
	type BuildKind,
	ITEMS,
	type ItemId,
	power,
	RECIPE,
	type Recipe,
	type Tool,
} from "./items";
import {
	type Animal,
	type Build,
	type Node,
	type NodeKind,
	SNOW,
	type Surv,
	snap,
	type Target,
	type World,
} from "./world";

export type { NameOrigin };
export type Skill = 0 | 1 | 2;

type Act =
	| { k: "stay" }
	| { k: "go"; x: number; y: number }
	| { k: "flee"; x: number; y: number; until: number }
	| { k: "use"; tgt: Target; slot: number };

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
		};
		brains.set(t, b);
	}
	return b;
};

const COLORS = [
	"#e07a5f",
	"#f2cc8f",
	"#81b29a",
	"#6fa3d8",
	"#c58bd6",
	"#e8a0b4",
	"#9ad06a",
	"#d8b25a",
	"#7fd0cf",
	"#b0b8c8",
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

const NEUTRAL = new Set<ItemId>([
	"wood",
	"stone",
	"fiber",
	"ore",
	"iron",
	"hide",
	"arrow",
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
		} else if (hand < 0 && NEUTRAL.has(s.id) && s.id !== "wood") hand = i;
	}
	if (
		best >= 0 &&
		bv > f({ dmg: 5, reach: 34, cd: 24, wood: 1, stone: 1, ore: 0 })
	)
		return best;
	if (hand >= 0) return hand;
	return best >= 0 ? best : t.inv.findIndex((s) => s && !!ITEMS[s.id].tool);
};

const weaponSlot = (t: Surv): number => bestSlot(t, (tl) => tl.dmg);

const myPower = (t: Surv): number => {
	const s = t.inv[weaponSlot(t)];
	return power(s?.id ?? null);
};

const slotFor = (t: Surv, n: Node): number => {
	if (n.kind === "tree" || n.kind === "pine")
		return bestSlot(t, (tl) => tl.wood);
	if (n.kind === "rock") return bestSlot(t, (tl) => tl.stone);
	if (n.kind === "ore") return bestSlot(t, (tl) => tl.ore + 0.01);
	return bestSlot(t, () => 0);
};

const SOURCE: Partial<Record<ItemId, NodeKind[]>> = {
	wood: ["tree", "pine"],
	stone: ["rock"],
	ore: ["ore"],
	fiber: ["reed"],
	berry: ["bush"],
};

/** 近くの建てものを置ける場所に置く */
const botPlace = (
	w: World,
	t: Surv,
	kind: BuildKind,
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
			if (Math.hypot(x - t.x, y - t.y) < 50) continue;
			if (w.canPlace(kind, x, y)) return w.place(kind, x, y, t);
		}
	return null;
};

const findNode = (
	w: World,
	t: Surv,
	kinds: NodeKind[],
	rad: number,
	from: { x: number; y: number } = t,
): Node | null => {
	let best: Node | null = null;
	let bd = rad;
	for (const n of w.nodesNear(from.x, from.y, rad)) {
		if (!n.stock || !kinds.includes(n.kind)) continue;
		if (!t.coat && w.biomeAt(n.x, n.y) === SNOW) continue;
		const d = dist(n, t);
		if (d < bd) {
			bd = d;
			best = n;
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

const roam = (w: World, t: Surv, b: Brain): Act => {
	if (!b.wander || dist(b.wander, t) < 120) {
		for (let i = 0; i < 20; i++) {
			const a = Math.random() * 6.283;
			const r = 500 + Math.random() * 900;
			const c = b.home && Math.random() < 0.4 ? b.home : t;
			const x = Math.max(-2800, Math.min(2800, c.x + Math.cos(a) * r));
			const y = Math.max(-2800, Math.min(2800, c.y + Math.sin(a) * r));
			if (!t.coat && w.biomeAt(x, y) === SNOW) continue;
			b.wander = { x, y };
			break;
		}
	}
	return b.wander ? { k: "go", ...b.wander } : { k: "stay" };
};

/** その材料を取りにいく */
const gather = (w: World, t: Surv, b: Brain, m: ItemId): Act => {
	if (m === "hide" || m === "meat") {
		const strong = myPower(t) >= 22 && t.hp > 70;
		let best: Animal | null = null;
		let bd = 900;
		for (const a of w.animals) {
			if (a.kind === "rabbit" || (a.kind === "wolf" && !strong)) continue;
			const d = dist(a, t);
			if (d < bd) {
				bd = d;
				best = a;
			}
		}
		if (best && myPower(t) >= 10 && t.hp > 50)
			return { k: "use", tgt: best, slot: weaponSlot(t) };
		return roam(w, t, b);
	}
	const kinds = SOURCE[m];
	if (!kinds) return roam(w, t, b);
	const cur = b.act.k === "use" ? b.act.tgt : null;
	if (cur && cur.type === "node" && cur.stock && kinds.includes(cur.kind))
		return { k: "use", tgt: cur, slot: slotFor(t, cur) };
	const n = findNode(w, t, kinds, [900, 1400, 1800][b.skill]);
	if (n) {
		b.wander = null;
		return { k: "use", tgt: n, slot: slotFor(t, n) };
	}
	return roam(w, t, b);
};

/** レシピを作る。足りなければ材料を取りにいく。作れたら null */
const make = (
	w: World,
	t: Surv,
	b: Brain,
	r: Recipe,
	depth = 0,
): Act | null => {
	for (const k in r.cost) {
		const id = k as ItemId;
		if (t.count(id) >= (r.cost[id] ?? 0)) continue;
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

/** 次に作るもの・やること */
const progress = (w: World, t: Surv, b: Brain): Act => {
	const has = (...ids: ItemId[]) => ids.some((i) => t.count(i) > 0);
	if (b.bench?.dead) b.bench = null;
	if (b.furnace?.dead) b.furnace = null;
	const free = t.inv.filter((s) => !s).length;
	if (free < 2) {
		// いらなくなった道具を捨てる
		if (has("iaxe") && has("axe")) t.take("axe", 1);
		else if (has("ipick") && has("pick")) t.take("pick", 1);
		else if (has("sword") && has("spear")) t.take("spear", 1);
		else if (t.count("meat") && !findFire(w, t, 600)) t.take("meat", 99);
	}
	const go = (id: ItemId): Act => make(w, t, b, R(id)) ?? { k: "stay" };

	if (!has("axe", "iaxe")) return go("axe");
	if (!has("pick", "ipick")) return go("pick");
	if (!has("fire")) return go("fire");
	if (!b.bench) {
		if (has("bench")) {
			const p = botPlace(w, t, "bench", t.x, t.y);
			if (p) {
				t.take("bench", 1);
				b.bench = p;
				b.home = { x: p.x, y: p.y };
			}
			return { k: "stay" };
		}
		return go("bench");
	}
	const home = b.home ?? t;
	if (!has("spear", "sword")) return go("spear");
	if (t.count("berry") < 5) {
		const n = findNode(w, t, ["bush"], 500);
		if (n) return { k: "use", tgt: n, slot: slotFor(t, n) };
	}
	if (b.skill === 0) return idle(w, t, b);
	if (t.count("bandage") < 2) return go("bandage");
	if (!w.bedOf(t)) {
		if (has("bed")) {
			if (dist(home, t) > 200) return { k: "go", x: home.x, y: home.y + 60 };
			if (botPlace(w, t, "bed", home.x, home.y)) t.take("bed", 1);
			return { k: "stay" };
		}
		return go("bed");
	}
	if (!t.coat) return go("coat");
	const wantWalls = b.skill === 2 ? 8 : 4;
	if (b.walls < wantWalls) {
		if (has("wall")) {
			if (dist(home, t) > 200) return { k: "go", x: home.x, y: home.y + 60 };
			if (botPlace(w, t, "wall", home.x, home.y, 130)) t.take("wall", 1);
			b.walls++;
			return { k: "stay" };
		}
		return go("wall");
	}
	if (!b.furnace) {
		if (has("furnace")) {
			if (dist(home, t) > 200) return { k: "go", x: home.x, y: home.y + 60 };
			const p = botPlace(w, t, "furnace", home.x, home.y);
			if (p) {
				t.take("furnace", 1);
				b.furnace = p;
			}
			return { k: "stay" };
		}
		return go("furnace");
	}
	if (!has("ipick")) return go("ipick");
	if (!has("sword")) return go("sword");
	if (!has("iaxe")) return go("iaxe");
	if (b.skill === 2) {
		if (!has("bow")) return go("bow");
		if (t.count("arrow") < 10) return go("arrow");
	}
	return idle(w, t, b);
};

/** することがないとき：たくわえを増やしながら歩きまわる */
const idle = (w: World, t: Surv, b: Brain): Act => {
	if (t.count("wood") < 40) return gather(w, t, b, "wood");
	if (t.count("steak") + t.count("meat") < 3 && myPower(t) >= 10)
		return gather(w, t, b, "meat");
	if (t.count("berry") < 12) return gather(w, t, b, "berry");
	return roam(w, t, b);
};

const decide = (w: World, t: Surv, b: Brain): Act => {
	const f = w.frame;
	// 逃げている途中は逃げきる
	if (b.act.k === "flee" && f < b.act.until) return b.act;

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
	if (foe && !foe.dead && f - t.hitAt < 480 && dist(foe, t) < 500) threat = foe;
	const pw = myPower(t);
	if (threat) {
		const their = threat.type === "surv" ? power(threat.held) : 10;
		const weak =
			t.hp < 35 || (threat.type === "animal" ? pw < 10 : pw < their * 0.6);
		if (weak) {
			if (t.hp < 50) useItem(t, b, "bandage");
			const fire = threat.type === "animal" ? findFire(w, t, 500) : null;
			if (fire && dist(fire, t) > 60) return { k: "go", x: fire.x, y: fire.y };
			return { k: "flee", x: threat.x, y: threat.y, until: f + 120 };
		}
		return { k: "use", tgt: threat, slot: weaponSlot(t) };
	}

	if (t.hp < 60 && useItem(t, b, "bandage")) return b.act;
	if (t.food < 55) {
		const id = t.count("steak")
			? "steak"
			: t.count("berry")
				? "berry"
				: t.food < 30 && t.count("meat")
					? "meat"
					: null;
		if (id && useItem(t, b, id)) return b.act;
	}
	if (t.count("coat") && !t.coat && useItem(t, b, "coat")) return b.act;
	if (t.count("meat") && w.nearBuild(t.x, t.y, "fire")) w.craft(t, R("steak"));

	// 雪の中で凍えそうなら南へ
	if (!t.coat && t.warm < 55 && w.biomeAt(t.x, t.y) === SNOW && w.dark() < 0.3)
		return { k: "go", x: t.x, y: t.y + 600 };

	// 寒さ：夜は焚き火のそば
	const dark = w.dark();
	if (dark > 0.25 || t.warm < 45) {
		const fire = findFire(w, t, 700);
		if (fire) {
			if (dist(fire, t) > 110) return { k: "go", x: fire.x, y: fire.y + 60 };
			if (t.food < 40 && !t.count("berry") && !t.count("steak")) {
				// 腹がへったら火のそばを離れてでも食べものを探す
			} else if (t.warm < 92 || !(b.skill === 2 && t.coat)) {
				// 火のそばでできることをする
				if (t.count("wood") > 3 && fire.fuel < 60 * 60 && fire.owner === t) {
					const i = t.slotOf("wood");
					if (i >= 0) return { k: "use", tgt: fire, slot: i };
				}
				return { k: "stay" };
			}
		} else if (t.count("fire")) {
			if (botPlace(w, t, "fire", t.x, t.y, 60)) t.take("fire", 1);
			return { k: "stay" };
		} else return make(w, t, b, R("fire")) ?? { k: "stay" };
	}

	// 空腹
	if (t.food < 60 && !t.count("berry") && !t.count("steak")) {
		const n = findNode(w, t, ["bush"], 1500);
		if (n) return { k: "use", tgt: n, slot: slotFor(t, n) };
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
		if (b.prey) return { k: "use", tgt: b.prey, slot: weaponSlot(t) };
	}

	return progress(w, t, b);
};

const alive = (g: Target): boolean =>
	g.type === "node"
		? g.stock > 0
		: g.type === "surv"
			? !g.dead && !g.gone
			: !g.dead;

export const botThink = (w: World, t: Surv, b: Brain): void => {
	t.use = false;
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
		b.aim = (Math.random() - 0.5) * [0.7, 0.4, 0.15][b.skill];
	}
	const a = b.act;
	let tx = t.x;
	let ty = t.y;
	let moving = false;
	if (a.k === "go") {
		if (Math.hypot(a.x - t.x, a.y - t.y) > 30) {
			tx = a.x;
			ty = a.y;
			moving = true;
		}
	} else if (a.k === "flee") {
		tx = t.x * 2 - a.x;
		ty = t.y * 2 - a.y;
		moving = true;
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
		const bow = t.held === "bow" && t.count("arrow") > 0 && living;
		const reach = bow ? 300 : t.tool().reach - 8;
		if (d > reach) {
			tx = g.x;
			ty = g.y;
			moving = true;
		} else if (bow && d < 140) {
			tx = t.x * 2 - g.x;
			ty = t.y * 2 - g.y;
			moving = true;
		}
		if (d <= reach + 6) t.use = true;
	}
	if (!moving) return;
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

/** 長く続いているサーバーらしく、育ったCPUに道具と拠点を持たせる（lv は0〜1） */
export const seedBot = (w: World, t: Surv, b: Brain, lv: number): void => {
	t.score = Math.floor(lv * lv * 4000 + Math.random() * 100);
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
	t.add("spear", 1);
	t.add("stone", 10 + Math.floor(Math.random() * 20));
	if (lv < 0.55 || b.skill === 0 || !b.home) return;
	botPlace(w, t, "bed", b.home.x, b.home.y);
	t.add("bandage", 2);
	t.coat = true;
	t.add("steak", 3);
	for (let i = 0; i < 4; i++)
		if (botPlace(w, t, "wall", b.home.x, b.home.y, 130)) b.walls++;
	if (lv < 0.75) return;
	b.furnace = botPlace(w, t, "furnace", b.home.x, b.home.y);
	t.take("pick", 1);
	t.add("ipick", 1);
	t.add("sword", 1);
	t.take("spear", 1);
	if (lv < 0.9 || b.skill < 2) return;
	t.take("axe", 1);
	t.add("iaxe", 1);
	t.add("bow", 1);
	t.add("arrow", 20);
};
