// 世界：地形・資源・建てもの・動物・人。画面や入力は知らない（node でも動く）。

import {
	BUILDS,
	type BuildKind,
	type Cost,
	HAND,
	ITEMS,
	type ItemId,
	type Recipe,
	type Tool,
} from "./items";

export const HALF = 3000;
export const CELL = 100;
export const CELLS = (HALF * 2) / CELL;
export const SNAP = 64;
export const DAY = 60 * 60 * 4;
export const NIGHT = 60 * 60 * 2;
export const CYCLE = DAY + NIGHT;
export const SLOTS = 12;
export const SPEED = 3.4;
/** 焚き火があたたかい距離 */
export const WARM_R = 190;

export const MEADOW = 0;
export const FOREST = 1;
export const ROCK = 2;
export const MARSH = 3;
export const SNOW = 4;

export type NodeKind = "tree" | "pine" | "rock" | "ore" | "bush" | "reed";

interface NodeDef {
	r: number;
	max: number;
	solid: boolean;
	/** 1つ戻るまでのフレーム */
	regen: number;
	gives: ItemId;
}

export const NODES: Record<NodeKind, NodeDef> = {
	tree: { r: 22, max: 30, solid: true, regen: 300, gives: "wood" },
	pine: { r: 22, max: 30, solid: true, regen: 300, gives: "wood" },
	rock: { r: 32, max: 30, solid: true, regen: 400, gives: "stone" },
	ore: { r: 28, max: 12, solid: true, regen: 1200, gives: "ore" },
	bush: { r: 22, max: 6, solid: false, regen: 900, gives: "berry" },
	reed: { r: 20, max: 8, solid: false, regen: 600, gives: "fiber" },
};

export interface Node {
	type: "node";
	kind: NodeKind;
	x: number;
	y: number;
	r: number;
	stock: number;
	regenT: number;
	/** たたかれて揺れる残りフレーム */
	shake: number;
	/** 見た目のばらつき */
	seed: number;
}

export interface Build {
	type: "build";
	kind: BuildKind;
	x: number;
	y: number;
	r: number;
	hp: number;
	owner: Surv | null;
	/** 焚き火の残りフレーム */
	fuel: number;
	hurtT: number;
	dead: boolean;
}

export type AnimalKind = "rabbit" | "boar" | "wolf";

export interface Animal {
	type: "animal";
	kind: AnimalKind;
	x: number;
	y: number;
	vx: number;
	vy: number;
	ang: number;
	r: number;
	hp: number;
	cd: number;
	target: Surv | null;
	angryT: number;
	wx: number;
	wy: number;
	hurtT: number;
	dead: boolean;
	id: number;
}

const ANIMALS: Record<
	AnimalKind,
	{ r: number; hp: number; speed: number; dmg: number; score: number }
> = {
	rabbit: { r: 12, hp: 18, speed: 3.7, dmg: 0, score: 10 },
	boar: { r: 20, hp: 70, speed: 3.0, dmg: 12, score: 30 },
	wolf: { r: 17, hp: 55, speed: 3.25, dmg: 10, score: 50 },
};

export interface Stack {
	id: ItemId;
	n: number;
}

export interface Arrow {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	owner: Surv;
}

export interface Bag {
	x: number;
	y: number;
	items: Stack[];
	life: number;
}

export interface Fx {
	x: number;
	y: number;
	text: string;
	color: string;
	t: number;
}

export class Surv {
	readonly type = "surv";
	x = 0;
	y = 0;
	vx = 0;
	vy = 0;
	ang = 0;
	r = 20;
	hp = 100;
	food = 100;
	warm = 100;
	inv: (Stack | null)[] = new Array(SLOTS).fill(null);
	sel = 0;
	coat = false;
	/** 振っている残りフレーム（絵のため） */
	swing = 0;
	cd = 0;
	score = 0;
	kills = 0;
	dead = false;
	deadT = 0;
	/** 出たばかりで守られている残りフレーム */
	safe = 0;
	hurtT = 0;
	/** 最後に殴ってきた相手と、そのフレーム */
	hitBy: Surv | null = null;
	hitAt = -9999;
	/** サーバーから抜けた（建てものが朽ちていく） */
	gone = false;
	bornAt = 0;
	cause = "";
	// 入力
	mx = 0;
	my = 0;
	use = false;

	constructor(
		public name: string,
		public color: string,
		readonly bot: boolean,
	) {}

	get held(): ItemId | null {
		return this.inv[this.sel]?.id ?? null;
	}

	count(id: ItemId): number {
		let n = 0;
		for (const s of this.inv) if (s?.id === id) n += s.n;
		return n;
	}

	has(cost: Cost): boolean {
		for (const k in cost)
			if (this.count(k as ItemId) < (cost[k as ItemId] ?? 0)) return false;
		return true;
	}

	/** 入った数を返す */
	add(id: ItemId, n: number): number {
		const max = ITEMS[id].stack;
		let left = n;
		for (const s of this.inv)
			if (s?.id === id && s.n < max) {
				const k = Math.min(left, max - s.n);
				s.n += k;
				left -= k;
				if (!left) return n;
			}
		for (let i = 0; i < SLOTS && left; i++)
			if (!this.inv[i]) {
				const k = Math.min(left, max);
				this.inv[i] = { id, n: k };
				left -= k;
			}
		return n - left;
	}

	take(id: ItemId, n: number): void {
		let left = n;
		for (let i = SLOTS - 1; i >= 0 && left; i--) {
			const s = this.inv[i];
			if (s?.id !== id) continue;
			const k = Math.min(left, s.n);
			s.n -= k;
			left -= k;
			if (!s.n) this.inv[i] = null;
		}
	}

	slotOf(id: ItemId): number {
		return this.inv.findIndex((s) => s?.id === id);
	}

	tool(): Tool {
		const h = this.held;
		return (h && ITEMS[h].tool) || HAND;
	}
}

export type Target = Surv | Animal | Node | Build;

class Grid<T extends { x: number; y: number }> {
	private m = new Map<number, T[]>();
	constructor(readonly size = 256) {}
	private key(x: number, y: number): number {
		return (
			(Math.floor(x / this.size) + 512) * 4096 + Math.floor(y / this.size) + 512
		);
	}
	add(e: T): void {
		const k = this.key(e.x, e.y);
		const a = this.m.get(k);
		if (a) a.push(e);
		else this.m.set(k, [e]);
	}
	remove(e: T): void {
		const a = this.m.get(this.key(e.x, e.y));
		if (!a) return;
		const i = a.indexOf(e);
		if (i >= 0) a.splice(i, 1);
	}
	near(x: number, y: number, rad: number, out: T[] = []): T[] {
		const s = this.size;
		const x0 = Math.floor((x - rad) / s);
		const x1 = Math.floor((x + rad) / s);
		const y0 = Math.floor((y - rad) / s);
		const y1 = Math.floor((y + rad) / s);
		for (let cx = x0; cx <= x1; cx++)
			for (let cy = y0; cy <= y1; cy++) {
				const a = this.m.get((cx + 512) * 4096 + cy + 512);
				if (a) for (const e of a) out.push(e);
			}
		return out;
	}
}

const hash = (x: number, y: number, s: number): number => {
	let h =
		(Math.imul(x, 374761393) +
			Math.imul(y, 668265263) +
			Math.imul(s, 1442695041)) |
		0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const vnoise = (x: number, y: number, s: number): number => {
	const xi = Math.floor(x);
	const yi = Math.floor(y);
	const fx = x - xi;
	const fy = y - yi;
	const u = fx * fx * (3 - 2 * fx);
	const v = fy * fy * (3 - 2 * fy);
	const a = hash(xi, yi, s);
	const b = hash(xi + 1, yi, s);
	const c = hash(xi, yi + 1, s);
	const d = hash(xi + 1, yi + 1, s);
	return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

export const snap = (v: number): number =>
	Math.floor(v / SNAP) * SNAP + SNAP / 2;

export interface WorldEvents {
	sfx?: (name: string, x: number, y: number) => void;
	death?: (t: Surv, by: Surv | null, cause: string) => void;
}

/** 生きものがいる場所ごとの、資源の出やすさ（1区画あたり） */
const DENSITY: [NodeKind, number][][] = [
	[
		["tree", 0.06],
		["bush", 0.07],
		["rock", 0.03],
		["reed", 0.015],
	],
	[
		["tree", 0.3],
		["bush", 0.04],
		["rock", 0.02],
	],
	[
		["rock", 0.2],
		["ore", 0.06],
		["tree", 0.03],
	],
	[
		["reed", 0.22],
		["tree", 0.05],
		["bush", 0.03],
	],
	[
		["pine", 0.1],
		["rock", 0.07],
		["ore", 0.07],
	],
];

export class World {
	frame = 0;
	readonly biome = new Uint8Array(CELLS * CELLS);
	readonly nodes: Node[] = [];
	readonly nodeGrid = new Grid<Node>();
	builds: Build[] = [];
	readonly buildGrid = new Grid<Build>();
	survs: Surv[] = [];
	animals: Animal[] = [];
	arrows: Arrow[] = [];
	bags: Bag[] = [];
	fx: Fx[] = [];
	ev: WorldEvents = {};
	/** 画面で見ている人（効果の文字はこの人の分だけ出す） */
	me: Surv | null = null;
	private nextId = 1;
	private tmpN: Node[] = [];
	private tmpB: Build[] = [];

	constructor(seed = Math.floor(Math.random() * 1e9)) {
		for (let cy = 0; cy < CELLS; cy++)
			for (let cx = 0; cx < CELLS; cx++) {
				const px = cx * CELL - HALF + CELL / 2;
				const py = cy * CELL - HALF + CELL / 2;
				const e =
					vnoise(px / 700, py / 700, seed) * 0.65 +
					vnoise(px / 240, py / 240, seed + 3) * 0.35;
				const m = vnoise(px / 800 + 50, py / 800 + 50, seed + 7);
				let b = MEADOW;
				if (py + (e - 0.5) * 1400 < -1500) b = SNOW;
				else if (e > 0.6) b = ROCK;
				else if (m > 0.6 && e < 0.5) b = MARSH;
				else if (m > 0.45) b = FOREST;
				this.biome[cy * CELLS + cx] = b;
				for (const [kind, p] of DENSITY[b]) {
					if (Math.random() >= p) continue;
					const def = NODES[kind];
					const x = px + (Math.random() - 0.5) * (CELL - 10);
					const y = py + (Math.random() - 0.5) * (CELL - 10);
					if (Math.abs(x) > HALF - 40 || Math.abs(y) > HALF - 40) continue;
					if (
						this.nodeGrid
							.near(x, y, 90)
							.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + def.r + 46)
					)
						continue;
					const n: Node = {
						type: "node",
						kind,
						x,
						y,
						r: def.r,
						stock: def.max,
						regenT: 0,
						shake: 0,
						seed: Math.random(),
					};
					this.nodes.push(n);
					this.nodeGrid.add(n);
				}
			}
	}

	biomeAt(x: number, y: number): number {
		const cx = Math.max(0, Math.min(CELLS - 1, Math.floor((x + HALF) / CELL)));
		const cy = Math.max(0, Math.min(CELLS - 1, Math.floor((y + HALF) / CELL)));
		return this.biome[cy * CELLS + cx];
	}

	get day(): number {
		return Math.floor(this.frame / CYCLE) + 1;
	}

	/** 暗さ（0＝昼、1＝夜）。夕方と明け方の20秒でなめらかに変わる */
	dark(): number {
		const t = this.frame % CYCLE;
		const fade = 1200;
		if (t < DAY - fade) return 0;
		if (t < DAY) return (t - (DAY - fade)) / fade;
		if (t < CYCLE - fade) return 1;
		return (CYCLE - t) / fade;
	}

	get night(): boolean {
		return this.dark() > 0.5;
	}

	nodesNear(x: number, y: number, rad: number): Node[] {
		return this.nodeGrid.near(x, y, rad);
	}

	buildsNear(x: number, y: number, rad: number): Build[] {
		return this.buildGrid.near(x, y, rad);
	}

	/** そばにある、その種類の建てもの */
	nearBuild(x: number, y: number, kind: BuildKind, d = 120): Build | undefined {
		this.tmpB.length = 0;
		for (const b of this.buildGrid.near(x, y, d, this.tmpB))
			if (b.kind === kind && !b.dead && Math.hypot(b.x - x, b.y - y) < d)
				return b;
		return undefined;
	}

	canCraft(t: Surv, r: Recipe): boolean {
		return t.has(r.cost) && (!r.near || !!this.nearBuild(t.x, t.y, r.near));
	}

	craft(t: Surv, r: Recipe): boolean {
		if (t.dead || !this.canCraft(t, r)) return false;
		for (const k in r.cost) t.take(k as ItemId, r.cost[k as ItemId] ?? 0);
		const got = t.add(r.id, r.n);
		if (got < r.n) this.dropBag(t.x, t.y, [{ id: r.id, n: r.n - got }]);
		t.score += r.score;
		this.ev.sfx?.("craft", t.x, t.y);
		return true;
	}

	/** そこが空いているか（木・岩・建てものに重ならない） */
	free(x: number, y: number, r: number): boolean {
		if (Math.abs(x) > HALF - r || Math.abs(y) > HALF - r) return false;
		this.tmpN.length = 0;
		for (const n of this.nodeGrid.near(x, y, r + 40, this.tmpN))
			if (NODES[n.kind].solid && Math.hypot(n.x - x, n.y - y) < n.r + r)
				return false;
		this.tmpB.length = 0;
		for (const b of this.buildGrid.near(x, y, r + 40, this.tmpB))
			if (!b.dead && Math.hypot(b.x - x, b.y - y) < b.r + r) return false;
		return true;
	}

	canPlace(kind: BuildKind, x: number, y: number): boolean {
		const def = BUILDS[kind];
		if (Math.abs(x) > HALF - 40 || Math.abs(y) > HALF - 40) return false;
		this.tmpN.length = 0;
		for (const n of this.nodeGrid.near(x, y, 80, this.tmpN))
			if (Math.hypot(n.x - x, n.y - y) < n.r + def.r - 8) return false;
		this.tmpB.length = 0;
		for (const b of this.buildGrid.near(x, y, 80, this.tmpB))
			if (!b.dead && Math.hypot(b.x - x, b.y - y) < 48) return false;
		if (def.solid)
			for (const s of this.survs)
				if (!s.dead && Math.hypot(s.x - x, s.y - y) < def.r + 4) return false;
		return true;
	}

	/** 手に持った建てものを置く場所 */
	placeSpot(t: Surv): { x: number; y: number } {
		return {
			x: snap(t.x + Math.cos(t.ang) * 62),
			y: snap(t.y + Math.sin(t.ang) * 62),
		};
	}

	place(kind: BuildKind, x: number, y: number, owner: Surv | null): Build {
		const def = BUILDS[kind];
		const b: Build = {
			type: "build",
			kind,
			x,
			y,
			r: def.r,
			hp: def.hp,
			owner,
			fuel: kind === "fire" ? 60 * 60 * 4 : 0,
			hurtT: 0,
			dead: false,
		};
		this.builds.push(b);
		this.buildGrid.add(b);
		return b;
	}

	/** その人の寝床 */
	bedOf(t: Surv): Build | undefined {
		return this.builds.find(
			(b) => b.kind === "bed" && b.owner === t && !b.dead,
		);
	}

	/** 世界に出す（寝床があればそこ、なければ雪のないどこか） */
	spawn(t: Surv, far?: Surv | null): void {
		const bed = this.bedOf(t);
		let x = 0;
		let y = 0;
		if (bed) {
			x = bed.x;
			y = bed.y;
		} else
			for (let i = 0; i < 200; i++) {
				x = (Math.random() * 2 - 1) * (HALF - 200);
				y = (Math.random() * 2 - 1) * (HALF - 200);
				if (this.biomeAt(x, y) === SNOW || !this.free(x, y, 30)) continue;
				if (far && Math.hypot(far.x - x, far.y - y) < 900) continue;
				if (
					this.animals.some(
						(a) => a.kind === "wolf" && Math.hypot(a.x - x, a.y - y) < 500,
					)
				)
					continue;
				break;
			}
		t.x = x;
		t.y = y;
		t.vx = t.vy = 0;
		t.hp = 100;
		t.food = 100;
		t.warm = 100;
		t.dead = false;
		t.deadT = 0;
		t.safe = 240;
		t.cd = 0;
		t.swing = 0;
		t.hitBy = null;
		t.bornAt = this.frame;
		if (!this.survs.includes(t)) this.survs.push(t);
	}

	/** サーバーから抜ける */
	leave(t: Surv): void {
		t.gone = true;
		t.dead = true;
		this.survs = this.survs.filter((o) => o !== t);
	}

	dropBag(x: number, y: number, items: Stack[]): void {
		if (items.length) this.bags.push({ x, y, items, life: 60 * 60 * 3 });
	}

	/** 手のものを足元に置く */
	drop(t: Surv): void {
		const s = t.inv[t.sel];
		if (!s || t.dead) return;
		t.inv[t.sel] = null;
		this.dropBag(t.x + Math.cos(t.ang) * 50, t.y + Math.sin(t.ang) * 50, [s]);
	}

	private say(t: Surv, x: number, y: number, text: string, color = "#fff") {
		if (t === this.me) this.fx.push({ x, y, text, color, t: 0 });
	}

	hurt(t: Surv, dmg: number, by: Surv | null, cause: string): void {
		if (t.dead || (t.safe > 0 && cause !== "cold" && cause !== "hunger"))
			return;
		const d =
			t.coat && cause !== "cold" && cause !== "hunger" ? dmg * 0.7 : dmg;
		t.hp -= d;
		if (d >= 1) {
			t.hurtT = 8;
			if (t === this.me) this.ev.sfx?.("hurt", t.x, t.y);
		}
		if (by) {
			t.hitBy = by;
			t.hitAt = this.frame;
		}
		if (t.hp > 0) return;
		t.hp = 0;
		t.dead = true;
		t.deadT = 0;
		t.cause = cause;
		const items = t.inv.filter((s): s is Stack => !!s);
		if (t.coat) items.push({ id: "coat", n: 1 });
		t.inv = new Array(SLOTS).fill(null);
		t.coat = false;
		this.dropBag(t.x, t.y, items);
		const killer =
			by ?? (t.hitBy && this.frame - t.hitAt < 600 ? t.hitBy : null);
		if (killer && killer !== t) {
			killer.kills++;
			killer.score += 100 + Math.floor(t.score * 0.25);
		}
		this.ev.death?.(t, killer, cause);
	}

	private hitAnimal(a: Animal, dmg: number, by: Surv | null): void {
		a.hp -= dmg;
		a.hurtT = 8;
		if (by && a.kind !== "rabbit") {
			a.target = by;
			a.angryT = 600;
		}
		if (a.hp > 0) return;
		a.dead = true;
		if (!by) return;
		const loot: [ItemId, number][] =
			a.kind === "rabbit"
				? [["meat", 1]]
				: a.kind === "boar"
					? [
							["meat", 3],
							["hide", 1],
						]
					: [
							["meat", 2],
							["hide", 2],
						];
		const left: Stack[] = [];
		for (const [id, n] of loot) {
			const got = by.add(id, n);
			if (got < n) left.push({ id, n: n - got });
			this.say(by, a.x, a.y - 10 * left.length, `+${n} ${ITEMS[id].name}`);
		}
		this.dropBag(a.x, a.y, left);
		by.score += ANIMALS[a.kind].score;
	}

	private hitBuild(b: Build, dmg: number, by: Surv | null): void {
		b.hp -= dmg;
		b.hurtT = 8;
		if (b.hp > 0) return;
		this.removeBuild(b);
		if (by) this.ev.sfx?.("break", b.x, b.y);
	}

	removeBuild(b: Build): void {
		b.dead = true;
		this.buildGrid.remove(b);
	}

	/** 手のものを使う */
	private act(t: Surv): void {
		const st = t.inv[t.sel];
		const def = st ? ITEMS[st.id] : null;
		if (st && def) {
			if (def.food) {
				if (t.food > 97) return;
				t.food = Math.min(100, t.food + def.food);
				t.take(st.id, 1);
				t.cd = 18;
				this.ev.sfx?.("eat", t.x, t.y);
				return;
			}
			if (def.heal) {
				if (t.hp > 97) return;
				t.hp = Math.min(100, t.hp + def.heal);
				t.take(st.id, 1);
				t.cd = 40;
				this.ev.sfx?.("craft", t.x, t.y);
				return;
			}
			if (def.wear) {
				if (t.coat) return;
				t.coat = true;
				t.take(st.id, 1);
				t.cd = 20;
				this.ev.sfx?.("craft", t.x, t.y);
				return;
			}
			if (def.place) {
				const p = this.placeSpot(t);
				t.cd = 12;
				if (!this.canPlace(def.place, p.x, p.y)) return;
				if (def.place === "bed") {
					const old = this.bedOf(t);
					if (old) this.removeBuild(old);
				}
				this.place(def.place, p.x, p.y, t);
				t.take(st.id, 1);
				this.ev.sfx?.("place", p.x, p.y);
				return;
			}
			if (def.bow) {
				if (!t.count("arrow")) {
					this.say(t, t.x, t.y - 40, "No arrows", "#ffb0a0");
					t.cd = 30;
					return;
				}
				t.take("arrow", 1);
				t.cd = 48;
				t.swing = 10;
				this.arrows.push({
					x: t.x + Math.cos(t.ang) * 26,
					y: t.y + Math.sin(t.ang) * 26,
					vx: Math.cos(t.ang) * 15,
					vy: Math.sin(t.ang) * 15,
					life: 46,
					owner: t,
				});
				this.ev.sfx?.("bow", t.x, t.y);
				return;
			}
		}
		this.swing(t);
	}

	private swing(t: Surv): void {
		const tool = t.tool();
		t.cd = tool.cd;
		t.swing = 12;
		const reach = t.r + tool.reach;
		let best: Target | null = null;
		let bestD = Number.POSITIVE_INFINITY;
		const see = (c: Target, bias: number) => {
			const dx = c.x - t.x;
			const dy = c.y - t.y;
			const d = Math.hypot(dx, dy) - c.r;
			if (d > reach) return;
			let da = Math.atan2(dy, dx) - t.ang;
			da = Math.atan2(Math.sin(da), Math.cos(da));
			if (Math.abs(da) > 0.95 && d > 4) return;
			if (d - bias < bestD) {
				bestD = d - bias;
				best = c;
			}
		};
		for (const s of this.survs) if (s !== t && !s.dead) see(s, 4);
		for (const a of this.animals) if (!a.dead) see(a, 4);
		this.tmpN.length = 0;
		for (const n of this.nodeGrid.near(t.x, t.y, reach + 40, this.tmpN))
			see(n, 0);
		this.tmpB.length = 0;
		for (const b of this.buildGrid.near(t.x, t.y, reach + 40, this.tmpB))
			if (!b.dead) see(b, 0);
		const c = best as Target | null;
		if (!c) {
			this.ev.sfx?.("swing", t.x, t.y);
			return;
		}
		if (c.type === "surv") {
			this.hurt(c, tool.dmg, t, "player");
			const a = Math.atan2(c.y - t.y, c.x - t.x);
			c.vx += Math.cos(a) * 3;
			c.vy += Math.sin(a) * 3;
			this.ev.sfx?.("hit", c.x, c.y);
		} else if (c.type === "animal") {
			this.hitAnimal(c, tool.dmg, t);
			const a = Math.atan2(c.y - t.y, c.x - t.x);
			c.vx += Math.cos(a) * 3;
			c.vy += Math.sin(a) * 3;
			this.ev.sfx?.("hit", c.x, c.y);
		} else if (c.type === "node") this.gather(t, c, tool);
		else {
			if (c.kind === "fire" && t.held === "wood") {
				t.take("wood", 1);
				c.fuel = Math.min(60 * 60 * 8, c.fuel + 60 * 45);
				this.say(t, c.x, c.y - 20, "+fuel", "#ffc070");
				this.ev.sfx?.("place", c.x, c.y);
				return;
			}
			const stone = BUILDS[c.kind].stone;
			const k =
				c.owner === t
					? 6
					: stone
						? 0.4 + tool.stone * 0.6
						: 0.4 + tool.wood * 0.6;
			this.hitBuild(c, tool.dmg * k, t);
			this.ev.sfx?.(stone ? "rock" : "chop", c.x, c.y);
		}
	}

	private gather(t: Surv, n: Node, tool: Tool): void {
		n.shake = 10;
		const def = NODES[n.kind];
		const want =
			def.gives === "wood"
				? tool.wood
				: def.gives === "stone"
					? tool.stone
					: def.gives === "ore"
						? tool.ore
						: 2;
		this.ev.sfx?.(
			def.gives === "wood" ? "chop" : def.solid ? "rock" : "rustle",
			n.x,
			n.y,
		);
		if (!want) {
			this.say(t, n.x, n.y - 30, "Need a pick", "#ffb0a0");
			return;
		}
		if (!n.stock) {
			this.say(t, n.x, n.y - 30, "Empty", "#c0c8d8");
			return;
		}
		const got = t.add(def.gives, Math.min(want, n.stock));
		if (!got) {
			this.say(t, n.x, n.y - 30, "Bag is full", "#ffb0a0");
			return;
		}
		n.stock -= got;
		t.score += got;
		this.say(t, n.x, n.y - 30, `+${got} ${ITEMS[def.gives].name}`);
	}

	/** 木・岩・建てものから押し出す */
	private collide(e: { x: number; y: number; r: number }, who: Surv | null) {
		this.tmpN.length = 0;
		for (const n of this.nodeGrid.near(e.x, e.y, e.r + 40, this.tmpN)) {
			if (!NODES[n.kind].solid) continue;
			const dx = e.x - n.x;
			const dy = e.y - n.y;
			const d = Math.hypot(dx, dy) || 0.01;
			const min = e.r + n.r;
			if (d < min) {
				e.x += (dx / d) * (min - d);
				e.y += (dy / d) * (min - d);
			}
		}
		this.tmpB.length = 0;
		for (const b of this.buildGrid.near(e.x, e.y, e.r + 40, this.tmpB)) {
			if (b.dead || !BUILDS[b.kind].solid) continue;
			if (b.kind === "door" && who && b.owner === who) continue;
			const dx = e.x - b.x;
			const dy = e.y - b.y;
			const d = Math.hypot(dx, dy) || 0.01;
			const min = e.r + b.r;
			if (d < min) {
				e.x += (dx / d) * (min - d);
				e.y += (dy / d) * (min - d);
			}
		}
		const lim = HALF - e.r;
		e.x = Math.max(-lim, Math.min(lim, e.x));
		e.y = Math.max(-lim, Math.min(lim, e.y));
	}

	/** 焚き火のあたたかさが届いているか */
	warmAt(x: number, y: number): boolean {
		return !!this.nearBuild(x, y, "fire", WARM_R);
	}

	private stepSurv(t: Surv): void {
		if (t.dead) {
			t.deadT++;
			return;
		}
		let mx = t.mx;
		let my = t.my;
		const l = Math.hypot(mx, my);
		if (l > 1) {
			mx /= l;
			my /= l;
		}
		t.vx += (mx * SPEED - t.vx) * 0.22;
		t.vy += (my * SPEED - t.vy) * 0.22;
		t.x += t.vx;
		t.y += t.vy;
		this.collide(t, t);

		// 空腹・寒さ・体力
		t.food = Math.max(0, t.food - 100 / (60 * 60 * 5));
		const snow = this.biomeAt(t.x, t.y) === SNOW;
		const dark = this.dark();
		let dw: number;
		if (this.warmAt(t.x, t.y)) dw = 0.09;
		else {
			const cold = dark * 0.016 + (snow ? 0.012 : 0);
			dw = cold > 0.002 ? -cold * (t.coat ? 0.45 : 1) : 0.03;
		}
		t.warm = Math.max(0, Math.min(100, t.warm + dw));
		if (t.food <= 0) this.hurt(t, 0.02, null, "hunger");
		if (t.warm <= 0) this.hurt(t, 0.03, null, "cold");
		if (!t.dead && t.food > 30 && t.warm > 30)
			t.hp = Math.min(100, t.hp + 0.012);
		if (this.frame % 60 === 0) t.score++;

		if (t.cd > 0) t.cd--;
		if (t.swing > 0) t.swing--;
		if (t.safe > 0) t.safe--;
		if (t.hurtT > 0) t.hurtT--;
		if (t.use && t.cd === 0 && !t.dead) {
			t.safe = 0;
			this.act(t);
		}
	}

	private stepAnimal(a: Animal): void {
		const def = ANIMALS[a.kind];
		if (a.hurtT > 0) a.hurtT--;
		if (a.cd > 0) a.cd--;
		if (a.angryT > 0) a.angryT--;
		let tx = a.wx;
		let ty = a.wy;
		let sp = 1.1;
		if ((this.frame + a.id * 7) % 15 === 0) {
			// 考える
			if (a.target && (a.target.dead || a.target.gone)) a.target = null;
			if (a.kind === "wolf") {
				const range = 280 + this.dark() * 140;
				if (!a.target) {
					let bd = range;
					for (const s of this.survs) {
						if (s.dead || s.safe > 0) continue;
						const d = Math.hypot(s.x - a.x, s.y - a.y);
						if (d < bd && !this.warmAt(s.x, s.y)) {
							bd = d;
							a.target = s;
						}
					}
				} else if (
					Math.hypot(a.target.x - a.x, a.target.y - a.y) > 700 ||
					(a.angryT === 0 && this.warmAt(a.target.x, a.target.y))
				)
					a.target = null;
			} else if (a.kind === "boar") {
				if (a.angryT === 0) a.target = null;
			} else {
				// うさぎ：近い人から逃げる
				a.target = null;
				for (const s of this.survs)
					if (!s.dead && Math.hypot(s.x - a.x, s.y - a.y) < 190) a.target = s;
			}
			if (Math.random() < 0.06 || Math.hypot(a.wx - a.x, a.wy - a.y) < 20) {
				a.wx = a.x + (Math.random() - 0.5) * 500;
				a.wy = a.y + (Math.random() - 0.5) * 500;
				if (a.kind === "wolf" && this.dark() < 0.5 && Math.random() < 0.5)
					a.wy -= 150; // 昼は北の雪へ帰っていく
			}
		}
		const g = a.target;
		if (g) {
			if (a.kind === "rabbit") {
				tx = a.x * 2 - g.x;
				ty = a.y * 2 - g.y;
				sp = def.speed;
			} else {
				tx = g.x;
				ty = g.y;
				sp = def.speed;
				if (a.cd === 0 && Math.hypot(g.x - a.x, g.y - a.y) < a.r + g.r + 8) {
					a.cd = 50;
					this.hurt(g, def.dmg, null, a.kind);
					if (g === this.me) this.ev.sfx?.("bite", g.x, g.y);
				}
			}
		}
		// おおかみは火に近づかない
		if (a.kind === "wolf" && a.angryT === 0) {
			const f = this.nearBuild(a.x, a.y, "fire", WARM_R + 20);
			if (f) {
				tx = a.x * 2 - f.x;
				ty = a.y * 2 - f.y;
				sp = def.speed;
			}
		}
		const dx = tx - a.x;
		const dy = ty - a.y;
		const d = Math.hypot(dx, dy);
		if (d > 4) {
			a.vx += ((dx / d) * sp - a.vx) * 0.15;
			a.vy += ((dy / d) * sp - a.vy) * 0.15;
			a.ang = Math.atan2(a.vy, a.vx);
		} else {
			a.vx *= 0.8;
			a.vy *= 0.8;
		}
		a.x += a.vx;
		a.y += a.vy;
		this.collide(a, null);
	}

	private spawnAnimals(): void {
		const n = { rabbit: 0, boar: 0, wolf: 0 };
		for (const a of this.animals) n[a.kind]++;
		const night = this.night;
		const cap = { rabbit: 45, boar: 22, wolf: night ? 34 : 12 };
		for (const kind of ["rabbit", "boar", "wolf"] as const) {
			if (n[kind] >= cap[kind]) continue;
			const x = (Math.random() * 2 - 1) * (HALF - 100);
			const y = (Math.random() * 2 - 1) * (HALF - 100);
			const b = this.biomeAt(x, y);
			if (kind === "rabbit" && (b === SNOW || b === ROCK)) continue;
			if (kind === "boar" && b !== FOREST && b !== MEADOW) continue;
			if (kind === "wolf" && !night && b !== SNOW) continue;
			if (!this.free(x, y, 24)) continue;
			if (this.survs.some((s) => Math.hypot(s.x - x, s.y - y) < 800)) continue;
			const def = ANIMALS[kind];
			this.animals.push({
				type: "animal",
				kind,
				x,
				y,
				vx: 0,
				vy: 0,
				ang: Math.random() * 6.28,
				r: def.r,
				hp: def.hp,
				cd: 0,
				target: null,
				angryT: 0,
				wx: x,
				wy: y,
				hurtT: 0,
				dead: false,
				id: this.nextId++,
			});
		}
		// 朝になったら、雪の外のおおかみは人目のないところで消えていく
		if (!night && n.wolf > cap.wolf) {
			const a = this.animals.find(
				(o) =>
					o.kind === "wolf" &&
					!o.target &&
					this.biomeAt(o.x, o.y) !== SNOW &&
					!this.survs.some((s) => Math.hypot(s.x - o.x, s.y - o.y) < 800),
			);
			if (a) a.dead = true;
		}
	}

	step(): void {
		this.frame++;
		const f = this.frame;
		for (const t of this.survs) this.stepSurv(t);

		// 人どうしは押しあう
		const S = this.survs;
		for (let i = 0; i < S.length; i++) {
			const a = S[i];
			if (a.dead) continue;
			for (let j = i + 1; j < S.length; j++) {
				const b = S[j];
				if (b.dead) continue;
				const dx = b.x - a.x;
				const dy = b.y - a.y;
				if (Math.abs(dx) > 40 || Math.abs(dy) > 40) continue;
				const d = Math.hypot(dx, dy) || 0.01;
				if (d >= 40) continue;
				const k = (40 - d) / 2 / d;
				a.x -= dx * k;
				a.y -= dy * k;
				b.x += dx * k;
				b.y += dy * k;
			}
		}

		for (const a of this.animals) if (!a.dead) this.stepAnimal(a);
		if (f % 20 === 0) this.spawnAnimals();

		// 矢
		for (const a of this.arrows) {
			a.x += a.vx;
			a.y += a.vy;
			a.life--;
			if (a.life <= 0) continue;
			for (const s of this.survs)
				if (
					s !== a.owner &&
					!s.dead &&
					Math.hypot(s.x - a.x, s.y - a.y) < s.r + 4
				) {
					this.hurt(s, 26, a.owner, "player");
					this.ev.sfx?.("hit", s.x, s.y);
					a.life = 0;
					break;
				}
			if (a.life <= 0) continue;
			for (const o of this.animals)
				if (!o.dead && Math.hypot(o.x - a.x, o.y - a.y) < o.r + 4) {
					this.hitAnimal(o, 26, a.owner);
					a.life = 0;
					break;
				}
			if (a.life <= 0) continue;
			if (!this.free(a.x, a.y, 2)) {
				const b = this.buildsNear(a.x, a.y, 40).find(
					(o) => !o.dead && Math.hypot(o.x - a.x, o.y - a.y) < o.r + 2,
				);
				if (b && b.owner !== a.owner) this.hitBuild(b, 6, a.owner);
				a.life = 0;
			}
		}
		this.arrows = this.arrows.filter((a) => a.life > 0);

		// 建てもの
		let rm = false;
		for (const b of this.builds) {
			if (b.dead) {
				rm = true;
				continue;
			}
			if (b.hurtT > 0) b.hurtT--;
			if (b.kind === "fire" && --b.fuel <= 0) this.removeBuild(b);
			else if (b.owner?.gone && f % 30 === 0) {
				b.hp -= BUILDS[b.kind].hp / 400;
				if (b.hp <= 0) this.removeBuild(b);
			}
			if (b.kind === "spike" && f % 30 === 0) {
				for (const s of this.survs)
					if (
						s !== b.owner &&
						!s.dead &&
						Math.hypot(s.x - b.x, s.y - b.y) < b.r + s.r - 6
					)
						this.hurt(s, 8, b.owner, "spikes");
				for (const a of this.animals)
					if (!a.dead && Math.hypot(a.x - b.x, a.y - b.y) < b.r + a.r - 6)
						this.hitAnimal(a, 8, null);
			}
		}
		if (rm) this.builds = this.builds.filter((b) => !b.dead);
		this.animals = this.animals.filter((a) => !a.dead);

		// 資源は少しずつ戻る
		if (f % 10 === 0)
			for (const n of this.nodes) {
				if (n.shake > 0) n.shake = Math.max(0, n.shake - 10);
				const def = NODES[n.kind];
				if (n.stock >= def.max) continue;
				n.regenT += 10;
				if (n.regenT >= def.regen) {
					n.regenT = 0;
					n.stock++;
				}
			}

		// 落ちている袋
		for (const g of this.bags) {
			g.life--;
			for (const s of this.survs) {
				if (s.dead || Math.hypot(s.x - g.x, s.y - g.y) > 34) continue;
				for (const it of g.items) {
					const got = s.add(it.id, it.n);
					it.n -= got;
					if (got) {
						this.say(s, g.x, g.y - 20, `+${got} ${ITEMS[it.id].name}`);
						if (s === this.me) this.ev.sfx?.("place", g.x, g.y);
					}
				}
				g.items = g.items.filter((it) => it.n > 0);
			}
			if (!g.items.length) g.life = 0;
		}
		this.bags = this.bags.filter((g) => g.life > 0);

		for (const x of this.fx) x.t++;
		if (this.fx.length) this.fx = this.fx.filter((x) => x.t < 50);
	}
}
