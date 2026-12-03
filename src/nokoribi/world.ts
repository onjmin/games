// 世界：地形・資源・廃墟・建てもの・動物・人。画面や入力は知らない（node でも動く）。

import {
	BUILDS,
	type BuildKind,
	type Cost,
	HAND,
	ITEMS,
	type ItemId,
	LOOT,
	levelOf,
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
export const SPEED = 3.2;
export const RUN = 1.45;
/** 焚き火があたたかい距離 */
export const WARM_R = 190;

export const PLAIN = 0;
export const WOODS = 1;
export const ROCK = 2;
/** 汚染地帯：放射線がたまる。残骸と硫黄が多い */
export const TOXIC = 3;
/** 灰の原：昼でも寒い */
export const ASH = 4;

export type NodeKind =
	| "tree"
	| "pine"
	| "rock"
	| "ore"
	| "sulfur"
	| "bush"
	| "reed";

interface NodeDef {
	r: number;
	max: number;
	solid: boolean;
	/** 1つ戻るまでのフレーム */
	regen: number;
	gives: ItemId;
}

export const NODES: Record<NodeKind, NodeDef> = {
	tree: { r: 20, max: 30, solid: true, regen: 300, gives: "wood" },
	pine: { r: 20, max: 30, solid: true, regen: 300, gives: "wood" },
	rock: { r: 32, max: 30, solid: true, regen: 400, gives: "stone" },
	ore: { r: 34, max: 14, solid: true, regen: 1000, gives: "ore" },
	sulfur: { r: 26, max: 10, solid: true, regen: 1200, gives: "sulfur" },
	bush: { r: 22, max: 6, solid: false, regen: 900, gives: "berry" },
	reed: { r: 20, max: 6, solid: false, regen: 700, gives: "fiber" },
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
	max: number;
	owner: Surv | null;
	/** 焚き火の残りフレーム */
	fuel: number;
	hurtT: number;
	dead: boolean;
	/** 廃墟の壁 */
	ruin: boolean;
}

/** 廃墟の建物。屋根があり、中にいないと中は見えない */
export interface Ruin {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
	/** 壁の切れ目（入口）と、その外の点 */
	doors: { x: number; y: number; ox: number; oy: number }[];
	seed: number;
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
	wolf: { r: 17, hp: 55, speed: 3.5, dmg: 10, score: 50 },
};

export interface Stack {
	id: ItemId;
	n: number;
}

export interface Shot {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	dmg: number;
	owner: Surv;
	/** 弾（矢でない） */
	bullet: boolean;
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
	rad = 0;
	stam = 100;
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
	/** 作っている途中のもの（先頭から順に） */
	queue: { r: Recipe; left: number }[] = [];
	/** 覚えたレシピ */
	known = new Set<ItemId>();
	spent = 0;
	// 入力
	mx = 0;
	my = 0;
	use = false;
	run = false;

	constructor(
		public name: string,
		public color: string,
		readonly bot: boolean,
	) {}

	get held(): ItemId | null {
		return this.inv[this.sel]?.id ?? null;
	}

	get level(): number {
		return levelOf(this.score);
	}

	/** まだ使っていないポイント */
	get points(): number {
		return this.level - 1 - this.spent;
	}

	knows(r: Recipe): boolean {
		return r.sp === 0 || this.known.has(r.id);
	}

	count(id: ItemId): number {
		let n = 0;
		for (const s of this.inv) if (s?.id === id) n += s.n;
		return n;
	}

	/** 作っている途中の数 */
	pending(id: ItemId): number {
		let n = 0;
		for (const q of this.queue) if (q.r.id === id) n += q.r.n;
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

/** 場所ごとの、資源の出やすさ（1区画あたり） */
const DENSITY: [NodeKind, number][][] = [
	[
		["tree", 0.05],
		["bush", 0.06],
		["rock", 0.03],
		["reed", 0.03],
		["ore", 0.012],
	],
	[
		["tree", 0.26],
		["bush", 0.04],
		["rock", 0.02],
		["reed", 0.02],
	],
	[
		["rock", 0.2],
		["ore", 0.03],
		["sulfur", 0.03],
		["tree", 0.03],
	],
	[
		["ore", 0.1],
		["sulfur", 0.06],
		["reed", 0.06],
		["tree", 0.04],
	],
	[
		["pine", 0.1],
		["rock", 0.07],
		["ore", 0.05],
	],
];

export class World {
	frame = 0;
	readonly biome = new Uint8Array(CELLS * CELLS);
	nodes: Node[] = [];
	readonly nodeGrid = new Grid<Node>();
	builds: Build[] = [];
	readonly buildGrid = new Grid<Build>();
	readonly ruins: Ruin[] = [];
	/** 箱が出る場所。壊されると、しばらくしてまた出る */
	private crates: { x: number; y: number; b: Build | null; at: number }[] = [];
	survs: Surv[] = [];
	animals: Animal[] = [];
	shots: Shot[] = [];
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
				const tx = vnoise(px / 600 + 90, py / 600 + 90, seed + 11);
				let b = PLAIN;
				if (py + (e - 0.5) * 1400 < -1700) b = ASH;
				else if (tx > 0.66) b = TOXIC;
				else if (e > 0.6) b = ROCK;
				else if (m > 0.5) b = WOODS;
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
		this.makeRuins();
	}

	/** 廃墟の建物と、外に落ちている箱 */
	private makeRuins(): void {
		for (let i = 0; i < 600 && this.ruins.length < 26; i++) {
			const cw = 4 + Math.floor(Math.random() * 3);
			const ch = 3 + Math.floor(Math.random() * 3);
			const x0 =
				Math.floor(((Math.random() * 2 - 1) * (HALF - 500)) / SNAP) * SNAP;
			const y0 =
				Math.floor(((Math.random() * 2 - 1) * (HALF - 500)) / SNAP) * SNAP;
			const x1 = x0 + cw * SNAP;
			const y1 = y0 + ch * SNAP;
			if (this.biomeAt((x0 + x1) / 2, (y0 + y1) / 2) === ASH) continue;
			if (
				this.ruins.some(
					(r) =>
						x0 < r.x1 + 260 &&
						x1 > r.x0 - 260 &&
						y0 < r.y1 + 260 &&
						y1 > r.y0 - 260,
				)
			)
				continue;
			// 敷地の資源をどける
			const gone = this.nodes.filter(
				(n) => n.x > x0 - 60 && n.x < x1 + 60 && n.y > y0 - 60 && n.y < y1 + 60,
			);
			for (const n of gone) this.nodeGrid.remove(n);
			if (gone.length) this.nodes = this.nodes.filter((n) => !gone.includes(n));
			const ruin: Ruin = { x0, y0, x1, y1, doors: [], seed: Math.random() };
			// まわりの壁。入口を1〜2か所あける
			const edge: { x: number; y: number; ox: number; oy: number }[] = [];
			for (let cx = 0; cx < cw; cx++)
				for (let cy = 0; cy < ch; cy++) {
					const side =
						cy === 0
							? [0, -1]
							: cy === ch - 1
								? [0, 1]
								: cx === 0
									? [-1, 0]
									: cx === cw - 1
										? [1, 0]
										: null;
					if (!side) continue;
					const corner =
						(cx === 0 || cx === cw - 1) && (cy === 0 || cy === ch - 1);
					edge.push({
						x: x0 + cx * SNAP + SNAP / 2,
						y: y0 + cy * SNAP + SNAP / 2,
						ox: corner ? 0 : side[0],
						oy: corner ? 0 : side[1],
					});
				}
			const open = edge.filter((e) => e.ox || e.oy);
			const nd = 1 + Math.floor(Math.random() * 2);
			for (let k = 0; k < nd; k++) {
				const d = open[Math.floor(Math.random() * open.length)];
				if (ruin.doors.some((o) => Math.hypot(o.x - d.x, o.y - d.y) < 100))
					continue;
				ruin.doors.push({
					x: d.x,
					y: d.y,
					ox: d.x + d.ox * 62,
					oy: d.y + d.oy * 62,
				});
			}
			for (const e of edge) {
				if (ruin.doors.some((d) => d.x === e.x && d.y === e.y)) continue;
				const b = this.place("swall", e.x, e.y, null);
				b.ruin = true;
				b.hp = b.max = 2500;
			}
			const nc = 1 + Math.floor(Math.random() * 3);
			for (let k = 0; k < nc; k++) {
				const x =
					x0 + (1 + Math.floor(Math.random() * (cw - 2))) * SNAP + SNAP / 2;
				const y =
					y0 + (1 + Math.floor(Math.random() * (ch - 2))) * SNAP + SNAP / 2;
				if (this.crates.some((c) => c.x === x && c.y === y)) continue;
				// 入口のすぐ内側はあけておく
				if (ruin.doors.some((d) => Math.hypot(d.x - x, d.y - y) < 70)) continue;
				this.crates.push({ x, y, b: this.place("crate", x, y, null), at: 0 });
			}
			this.ruins.push(ruin);
		}
		// 外に落ちている箱（汚染地帯に多い）
		for (let i = 0; i < 400 && this.crates.length < 95; i++) {
			const x = snap((Math.random() * 2 - 1) * (HALF - 200));
			const y = snap((Math.random() * 2 - 1) * (HALF - 200));
			if (this.biomeAt(x, y) !== TOXIC && Math.random() < 0.8) continue;
			if (this.ruinAt(x, y, 80) || !this.canPlace("crate", x, y)) continue;
			this.crates.push({ x, y, b: this.place("crate", x, y, null), at: 0 });
		}
	}

	/** その点がある廃墟（壁の列もふくむ） */
	ruinAt(x: number, y: number, pad = 0): Ruin | null {
		for (const r of this.ruins)
			if (x > r.x0 - pad && x < r.x1 + pad && y > r.y0 - pad && y < r.y1 + pad)
				return r;
		return null;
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
		return (
			t.knows(r) &&
			t.queue.length < 5 &&
			t.has(r.cost) &&
			(!r.near || !!this.nearBuild(t.x, t.y, r.near))
		);
	}

	/** 材料を払って、作りはじめる。できあがるまで少しかかる */
	craft(t: Surv, r: Recipe): boolean {
		if (t.dead || !this.canCraft(t, r)) return false;
		for (const k in r.cost) t.take(k as ItemId, r.cost[k as ItemId] ?? 0);
		t.queue.push({ r, left: r.time });
		if (t === this.me) this.ev.sfx?.("place", t.x, t.y);
		return true;
	}

	/** ポイントを使ってレシピを覚える */
	learn(t: Surv, r: Recipe): boolean {
		if (t.knows(r)) return true;
		if (t.points < r.sp) return false;
		t.spent += r.sp;
		t.known.add(r.id);
		if (t === this.me) this.ev.sfx?.("craft", t.x, t.y);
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
			max: def.hp,
			owner,
			fuel: kind === "fire" ? 60 * 60 * 4 : 0,
			hurtT: 0,
			dead: false,
			ruin: false,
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

	/** 世界に出す（寝床があればそこ、なければ安全などこか） */
	spawn(t: Surv, far?: Surv | null): void {
		const bed = this.bedOf(t);
		let x = 0;
		let y = 0;
		if (bed) {
			x = bed.x;
			y = bed.y;
		} else
			for (let i = 0; i < 300; i++) {
				x = (Math.random() * 2 - 1) * (HALF - 200);
				y = (Math.random() * 2 - 1) * (HALF - 200);
				const b = this.biomeAt(x, y);
				if (b === ASH || b === TOXIC || !this.free(x, y, 30)) continue;
				if (this.ruinAt(x, y, 40)) continue;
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
		t.rad = 0;
		t.stam = 100;
		t.dead = false;
		t.deadT = 0;
		t.safe = 240;
		t.cd = 0;
		t.swing = 0;
		t.hitBy = null;
		t.queue = [];
		t.known = new Set();
		t.spent = 0;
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
		const inner =
			cause === "cold" || cause === "hunger" || cause === "radiation";
		if (t.dead || (t.safe > 0 && !inner)) return;
		const d = t.coat && !inner ? dmg * 0.7 : dmg;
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
		t.queue = [];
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
		if (b.kind !== "crate") return;
		// 箱の中身
		const rich = this.biomeAt(b.x, b.y) === TOXIC || !!this.ruinAt(b.x, b.y);
		const items: Stack[] = [];
		const total = LOOT.reduce((a, l) => a + l[3], 0);
		for (let k = rich ? 3 : 2; k > 0; k--) {
			let r = Math.random() * total;
			for (const [id, lo, hi, w] of LOOT) {
				r -= w;
				if (r > 0) continue;
				const n = lo + Math.floor(Math.random() * (hi - lo + 1));
				const same = items.find((s) => s.id === id);
				if (same && ITEMS[id].stack > 1) same.n += n;
				else if (!same) items.push({ id, n });
				break;
			}
		}
		this.dropBag(b.x, b.y, items);
		if (by) by.score += 15;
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
			if (def.cure) {
				if (t.rad < 3) return;
				t.rad = Math.max(0, t.rad - def.cure);
				t.take(st.id, 1);
				t.cd = 40;
				this.ev.sfx?.("eat", t.x, t.y);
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
			if (def.gun) {
				const g = def.gun;
				if (!t.count(g.ammo)) {
					this.say(
						t,
						t.x,
						t.y - 40,
						`No ${ITEMS[g.ammo].name.toLowerCase()}`,
						"#ffb0a0",
					);
					t.cd = 30;
					return;
				}
				t.take(g.ammo, 1);
				t.cd = g.cd;
				t.swing = 6;
				const bullet = g.ammo === "ammo";
				for (let i = 0; i < g.pellets; i++) {
					const a = t.ang + (Math.random() - 0.5) * 2 * g.spread;
					const sp = g.speed * (g.pellets > 1 ? 0.85 + Math.random() * 0.3 : 1);
					this.shots.push({
						x: t.x + Math.cos(t.ang) * 30,
						y: t.y + Math.sin(t.ang) * 30,
						vx: Math.cos(a) * sp,
						vy: Math.sin(a) * sp,
						life: g.life,
						dmg: g.dmg,
						owner: t,
						bullet,
					});
				}
				this.ev.sfx?.(
					!bullet ? "bow" : g.pellets > 1 ? "shotgun" : "gun",
					t.x,
					t.y,
				);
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
				c.kind === "crate"
					? 1
					: c.owner === t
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
					: def.gives === "ore" || def.gives === "sulfur"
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
		// 走る：スタミナを使う
		let sp = SPEED;
		if (t.run && l > 0.3 && t.stam > 1) {
			sp *= RUN;
			t.stam = Math.max(0, t.stam - 0.45);
		} else if (!t.run || l < 0.3) t.stam = Math.min(100, t.stam + 0.22);
		t.vx += (mx * sp - t.vx) * 0.22;
		t.vy += (my * sp - t.vy) * 0.22;
		t.x += t.vx;
		t.y += t.vy;
		this.collide(t, t);

		// 空腹・寒さ・放射線・体力
		t.food = Math.max(0, t.food - 100 / (60 * 60 * 5));
		const biome = this.biomeAt(t.x, t.y);
		const dark = this.dark();
		let dw: number;
		if (this.warmAt(t.x, t.y)) dw = 0.09;
		else {
			const cold = dark * 0.016 + (biome === ASH ? 0.012 : 0);
			dw = cold > 0.002 ? -cold * (t.coat ? 0.45 : 1) : 0.03;
		}
		t.warm = Math.max(0, Math.min(100, t.warm + dw));
		t.rad = Math.max(
			0,
			Math.min(100, t.rad + (biome === TOXIC ? 0.024 : -0.015)),
		);
		if (t.food <= 0) this.hurt(t, 0.02, null, "hunger");
		if (t.warm <= 0) this.hurt(t, 0.03, null, "cold");
		if (t.rad >= 100) this.hurt(t, 0.05, null, "radiation");
		if (!t.dead && t.food > 30 && t.warm > 30 && t.rad < 60)
			t.hp = Math.min(100, t.hp + 0.012);
		if (this.frame % 60 === 0) t.score++;

		// 作っているもの
		const q = t.queue[0];
		if (q) {
			q.left--;
			if (q.left <= 0) {
				t.queue.shift();
				const got = t.add(q.r.id, q.r.n);
				if (got < q.r.n)
					this.dropBag(t.x, t.y, [{ id: q.r.id, n: q.r.n - got }]);
				t.score += q.r.score;
				this.ev.sfx?.("craft", t.x, t.y);
				this.say(t, t.x, t.y - 44, `${ITEMS[q.r.id].name} ready`, "#ffe9a8");
			}
		}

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
		// 野犬は火に近づかない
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
		const cap = { rabbit: 40, boar: 22, wolf: night ? 34 : 14 };
		for (const kind of ["rabbit", "boar", "wolf"] as const) {
			if (n[kind] >= cap[kind]) continue;
			const x = (Math.random() * 2 - 1) * (HALF - 100);
			const y = (Math.random() * 2 - 1) * (HALF - 100);
			const b = this.biomeAt(x, y);
			if (kind !== "wolf" && b !== PLAIN && b !== WOODS) continue;
			// 野犬は昼は汚染地帯と灰の原に、夜はどこにでも出る
			if (kind === "wolf" && !night && b !== ASH && b !== TOXIC) continue;
			if (!this.free(x, y, 24) || this.ruinAt(x, y, 30)) continue;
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
		// 朝になったら、よぶんな野犬は人目のないところで消えていく
		if (!night && n.wolf > cap.wolf) {
			const a = this.animals.find(
				(o) =>
					o.kind === "wolf" &&
					!o.target &&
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

		// 弾と矢。速いので、1フレームを2つに分けて当たりを見る
		for (const a of this.shots) {
			a.life--;
			for (let k = 0; k < 2 && a.life > 0; k++) {
				a.x += a.vx / 2;
				a.y += a.vy / 2;
				for (const s of this.survs)
					if (
						s !== a.owner &&
						!s.dead &&
						Math.hypot(s.x - a.x, s.y - a.y) < s.r + 4
					) {
						this.hurt(s, a.dmg, a.owner, "player");
						s.vx += a.vx * 0.06;
						s.vy += a.vy * 0.06;
						this.ev.sfx?.("hit", s.x, s.y);
						a.life = 0;
						break;
					}
				if (a.life <= 0) break;
				for (const o of this.animals)
					if (!o.dead && Math.hypot(o.x - a.x, o.y - a.y) < o.r + 4) {
						this.hitAnimal(o, a.dmg, a.owner);
						a.life = 0;
						break;
					}
				if (a.life <= 0) break;
				if (!this.free(a.x, a.y, 2)) {
					const b = this.buildsNear(a.x, a.y, 40).find(
						(o) => !o.dead && Math.hypot(o.x - a.x, o.y - a.y) < o.r + 2,
					);
					if (b && b.owner !== a.owner)
						this.hitBuild(
							b,
							b.kind === "crate" ? a.dmg : a.dmg * 0.25,
							a.owner,
						);
					a.life = 0;
				}
			}
		}
		this.shots = this.shots.filter((a) => a.life > 0);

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
				b.hp -= b.max / 400;
				if (b.hp <= 0) this.removeBuild(b);
			} else if (b.ruin && b.hp < b.max && f % 60 === 0) b.hp += 5;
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

		// 箱は3分たつと、人目のないときにまた出る
		if (f % 60 === 0)
			for (const c of this.crates) {
				if (c.b && !c.b.dead) continue;
				if (!c.at) c.at = f + 60 * 60 * 3;
				else if (
					f >= c.at &&
					this.canPlace("crate", c.x, c.y) &&
					!this.survs.some((s) => Math.hypot(s.x - c.x, s.y - c.y) < 450)
				) {
					c.b = this.place("crate", c.x, c.y, null);
					c.at = 0;
				}
			}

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
