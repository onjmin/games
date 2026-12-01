// 戦場：戦車・図形・弾・ドローンの動きと当たり判定。
//
// 当たると、おたがいの「攻撃力」ぶん体力が減る。重なっている間は1秒に25回（原作の1ティック）減る。
// 戦車の体当たりは、戦車へは1.5倍、弾とドローンへは1/4（原作のwikiの値）。
// 弾は耐久（貫通）がなくなるまで当たり続けるので、体当たりの強い戦車ほど弾を早く消して受けるダメージが減る。
// 体力が0になると、最後に当てた戦車の手柄になる。

import {
	levelOf,
	MAX_LEVEL,
	pointsAt,
	STAT_MAX,
	scoreFor,
	tankNumbers,
} from "./stats";
import { type Barrel, TANK, type TankDef } from "./tanks";

/** 戦場の半分の幅（中心が0） */
export const HALF = 2600;
/** 真ん中の巣（大きい五角形と突撃三角が出る） */
export const NEST = 640;
/** ダメージを与える回数（1秒あたり） */
const TICKS = 25;
const GRID = 140;

export type Mode = "ffa" | "maze" | "teams2" | "teams4";
export const MODES: { id: Mode; name: string; teams: number }[] = [
	{ id: "ffa", name: "FFA", teams: 0 },
	{ id: "maze", name: "Maze", teams: 0 },
	{ id: "teams2", name: "2 Teams", teams: 2 },
	{ id: "teams4", name: "4 Teams", teams: 4 },
];
export const TEAM_COLORS = ["#4f9ef8", "#f0606a", "#4cc98a", "#b27cf2"];

/** 迷路の区画の大きさ。戦場は CELLS×CELLS の区画に分かれる */
export const CELL = 200;
export const CELLS = (HALF * 2) / CELL;
const cellOf = (v: number) => Math.floor((v + HALF) / CELL);

/** チームの陣地（入ってきた敵は削られる） */
export interface Base {
	side: number;
	x0: number;
	y0: number;
	x1: number;
	y1: number;
}

const makeBases = (teams: number): Base[] => {
	const B = 520;
	const C = 700;
	if (teams === 2)
		return [
			{ side: 0, x0: -HALF, y0: -HALF, x1: -HALF + B, y1: HALF },
			{ side: 1, x0: HALF - B, y0: -HALF, x1: HALF, y1: HALF },
		];
	if (teams === 4)
		return [
			{ side: 0, x0: -HALF, y0: -HALF, x1: -HALF + C, y1: -HALF + C },
			{ side: 1, x0: HALF - C, y0: HALF - C, x1: HALF, y1: HALF },
			{ side: 2, x0: HALF - C, y0: -HALF, x1: HALF, y1: -HALF + C },
			{ side: 3, x0: -HALF, y0: HALF - C, x1: -HALF + C, y1: HALF },
		];
	return [];
};

/**
 * 迷路を作る。2×2区画の部屋を9×9に並べ、間を1区画の壁で仕切る。
 * 一筆書きの迷路を掘ってから、壁をいくつか抜いて回り道を作る。真ん中（巣）は広場にする。
 */
const makeMaze = (): Uint8Array => {
	const n = CELLS;
	const g = new Uint8Array(n * n);
	const R = 9;
	const at = (i: number) => i * 3;
	for (let k = 0; k < R - 1; k++) {
		const w = at(k) + 2;
		for (let i = 0; i < n; i++) {
			g[w * n + i] = 1;
			g[i * n + w] = 1;
		}
	}
	/** 部屋 (i,j) と、右（dir 0）または下（dir 1）の部屋の間の壁を抜く */
	const open = (i: number, j: number, dir: number) => {
		for (let k = 0; k < 2; k++) {
			if (dir === 0) g[(at(j) + k) * n + at(i) + 2] = 0;
			else g[(at(j) + 2) * n + at(i) + k] = 0;
		}
	};
	const seen = new Uint8Array(R * R);
	const stack: [number, number][] = [[4, 4]];
	seen[4 * R + 4] = 1;
	while (stack.length) {
		const [i, j] = stack[stack.length - 1];
		const next = (
			[
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1],
			] as const
		)
			.map(([dx, dy]) => [i + dx, j + dy, dx] as const)
			.filter(
				([x, y]) => x >= 0 && y >= 0 && x < R && y < R && !seen[y * R + x],
			);
		if (!next.length) {
			stack.pop();
			continue;
		}
		const [x, y, dx] = next[Math.floor(Math.random() * next.length)];
		if (dx) open(Math.min(i, x), j, 0);
		else open(i, Math.min(j, y), 1);
		seen[y * R + x] = 1;
		stack.push([x, y]);
	}
	// 回り道
	for (let i = 0; i < R; i++)
		for (let j = 0; j < R; j++) {
			if (i < R - 1 && Math.random() < 0.3) open(i, j, 0);
			if (j < R - 1 && Math.random() < 0.3) open(i, j, 1);
		}
	// 4方向とも抜けた柱は半分ほど取る
	for (let a = 0; a < R - 1; a++)
		for (let b = 0; b < R - 1; b++) {
			const x = at(a) + 2;
			const y = at(b) + 2;
			const free =
				!g[(y - 1) * n + x] &&
				!g[(y + 1) * n + x] &&
				!g[y * n + x - 1] &&
				!g[y * n + x + 1];
			if (free && Math.random() < 0.5) g[y * n + x] = 0;
		}
	// 真ん中の広場
	for (let y = 9; y <= 16; y++) for (let x = 9; x <= 16; x++) g[y * n + x] = 0;
	return g;
};

let nextId = 1;

export class Body {
	id = nextId++;
	x = 0;
	y = 0;
	vx = 0;
	vy = 0;
	r = 10;
	hp = 10;
	maxHp = 10;
	/** 当たった相手に与える攻撃力 */
	dmg = 1;
	/** 同じ team どうしは当たらない（図形は -1） */
	team = -1;
	angle = 0;
	dead = false;
	/** 消える演出のフレーム */
	deadT = 0;
	/** 当たって白く光るフレーム */
	hitT = 0;
	/** 相手の id → 最後に当たったティック */
	hits = new Map<number, number>();
	/** 最後に当ててきた戦車（倒したときの手柄） */
	lastBy: Tank | null = null;
	mass(): number {
		return this.r * this.r;
	}
}

export type ShapeType =
	| "square"
	| "triangle"
	| "pentagon"
	| "alpha"
	| "crasher"
	| "bigcrasher";

export const SHAPE_INFO: Record<
	ShapeType,
	{
		sides: number;
		r: number;
		hp: number;
		dmg: number;
		xp: number;
		color: string;
	}
> = {
	square: { sides: 4, r: 19, hp: 10, dmg: 8, xp: 10, color: "#ffd166" },
	triangle: { sides: 3, r: 19, hp: 30, dmg: 8, xp: 25, color: "#ff7b6b" },
	pentagon: { sides: 5, r: 32, hp: 100, dmg: 12, xp: 130, color: "#8f86ff" },
	alpha: { sides: 5, r: 92, hp: 3000, dmg: 20, xp: 3000, color: "#8f86ff" },
	crasher: { sides: 3, r: 12, hp: 10, dmg: 8, xp: 15, color: "#ff8ad8" },
	bigcrasher: { sides: 3, r: 18, hp: 30, dmg: 8, xp: 25, color: "#ff8ad8" },
};

export class Shape extends Body {
	spin = (Math.random() - 0.5) * 0.02;
	drift = Math.random() * Math.PI * 2;
	/** 出てくる演出（0→1） */
	grow = 0;
	constructor(
		readonly type: ShapeType,
		readonly nest: boolean,
	) {
		super();
		const s = SHAPE_INFO[type];
		this.r = s.r;
		this.hp = this.maxHp = s.hp;
		this.dmg = s.dmg;
		this.angle = Math.random() * Math.PI * 2;
	}
	get xp(): number {
		return SHAPE_INFO[this.type].xp;
	}
	get crasher(): boolean {
		return this.type === "crasher" || this.type === "bigcrasher";
	}
}

export class Shot extends Body {
	life = 0;
	/** ドローンの最高速 */
	speed = 0;
	/** 四角形のドローン（屍術車） */
	square = false;
	/** 待機中に戦車のまわりを回る位置 */
	slot = Math.random() * Math.PI * 2;
	constructor(
		readonly kind: "bullet" | "drone",
		readonly owner: Tank,
	) {
		super();
		this.team = owner.team;
	}
	override mass(): number {
		return this.kind === "drone" ? this.r * this.r * 0.6 : this.r * this.r;
	}
}

export interface Particle {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	max: number;
	r: number;
	color: string;
}

export class Tank extends Body {
	defId = "basic";
	score = 0;
	level = 1;
	stats = [0, 0, 0, 0, 0, 0, 0, 0];
	/** 進化を「あとで」にしたら、このレベルまで選択肢を出さない */
	skipLv = 0;
	cd: number[] = [];
	recoil: number[] = [];
	/** 入力：移動の向き（長さ1まで） */
	moveX = 0;
	moveY = 0;
	/** 入力：狙う場所（ワールド座標） */
	aimX = 0;
	aimY = 0;
	firing = false;
	/** ドローンを離す（右クリック・Shift） */
	repel = false;
	autoFire = false;
	autoSpin = false;
	/** 出てきたときの無敵 */
	shield = 150;
	/** 最後にダメージを受けてからのフレーム */
	calm = 0;
	kills = 0;
	bornAt = 0;
	killerName = "";
	drones = 0;
	/** チームの番号（-1 はチームなし） */
	side = -1;
	constructor(
		public name: string,
		public color: string,
		readonly bot: boolean,
	) {
		super();
		this.team = this.id;
		this.refresh();
		this.hp = this.maxHp;
	}

	get def(): TankDef {
		return TANK[this.defId];
	}
	/** チームに入る。同じ team どうしは当たらない */
	setSide(s: number): void {
		this.side = s;
		this.team = s >= 0 ? -10 - s : this.id;
	}
	get n() {
		return tankNumbers(this.level, this.stats);
	}
	/** 使える強化ポイント */
	get points(): number {
		return pointsAt(this.level) - this.stats.reduce((a, b) => a + b, 0);
	}
	statMax(i: number): number {
		if (this.def.noGun) return i >= 3 && i <= 6 ? 0 : 10;
		return STAT_MAX;
	}
	maxDrones(): number {
		const d = this.def;
		if (!d.drones) return 0;
		return d.convert ? d.drones + 2 * this.stats[6] : d.drones;
	}
	addStat(i: number): boolean {
		if (this.points <= 0 || this.stats[i] >= this.statMax(i)) return false;
		this.stats[i]++;
		this.refresh();
		return true;
	}
	addScore(v: number): number {
		const before = this.level;
		this.score += v;
		this.level = levelOf(this.score);
		if (this.level !== before) this.refresh();
		return this.level - before;
	}
	setDef(id: string): void {
		this.defId = id;
		this.cd = this.def.barrels.map(() => 0);
		this.recoil = this.def.barrels.map(() => 0);
		// 体当たり専用になったら、砲の強化は戻す
		if (this.def.noGun) for (let i = 3; i <= 6; i++) this.stats[i] = 0;
		this.refresh();
	}
	/** レベルや強化が変わったら体力の上限などを合わせる */
	refresh(): void {
		const n = this.n;
		const k = this.maxHp > 0 ? this.hp / this.maxHp : 1;
		this.r = n.radius;
		this.maxHp = n.maxHp;
		this.hp = Math.min(this.maxHp, this.maxHp * k);
		this.dmg = n.body + 4 * (this.def.body ?? 0);
		if (this.cd.length !== this.def.barrels.length) {
			this.cd = this.def.barrels.map(() => 0);
			this.recoil = this.def.barrels.map(() => 0);
		}
	}
	override mass(): number {
		return this.r * this.r * (this.def.spike ? 1.6 : 1.2);
	}
	/** 視野（1が基準） */
	fov(): number {
		return this.n.fov * (this.def.fov ?? 1);
	}
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export interface WorldEvents {
	/** 戦車がやられた */
	tankDied?: (t: Tank, by: Tank | null) => void;
	/** 戦車が何かを倒した */
	killed?: (by: Tank, target: Body, gain: number) => void;
	levelUp?: (t: Tank, lv: number) => void;
	shot?: (t: Tank, b: Barrel) => void;
	hurt?: (t: Tank, amount: number) => void;
}

export class World {
	frame = 0;
	tanks: Tank[] = [];
	shapes: Shape[] = [];
	shots: Shot[] = [];
	parts: Particle[] = [];
	player: Tank | null = null;
	alphaWait = 0;
	ev: WorldEvents = {};
	readonly teams: number;
	/** 迷路の壁（CELLS×CELLS、1が壁）。迷路でなければ null */
	readonly walls: Uint8Array | null;
	readonly bases: Base[];
	private grid = new Map<number, Body[]>();
	/** 迷路の道のり（ゴールの区画 → 各区画までの歩数） */
	private flows = new Map<number, Int16Array>();

	constructor(readonly mode: Mode = "ffa") {
		this.teams = MODES.find((m) => m.id === mode)?.teams ?? 0;
		this.walls = mode === "maze" ? makeMaze() : null;
		this.bases = makeBases(this.teams);
		// はじめから図形を並べておく
		for (let i = 0; i < 400; i++) this.fillShapes(true);
	}

	// ───────── 壁と陣地 ─────────

	wallCell(cx: number, cy: number): boolean {
		if (!this.walls || cx < 0 || cy < 0 || cx >= CELLS || cy >= CELLS)
			return false;
		return this.walls[cy * CELLS + cx] === 1;
	}

	/** 円が壁に重なるか */
	hitsWall(x: number, y: number, r: number): boolean {
		if (!this.walls) return false;
		for (let cx = cellOf(x - r); cx <= cellOf(x + r); cx++)
			for (let cy = cellOf(y - r); cy <= cellOf(y + r); cy++) {
				if (!this.wallCell(cx, cy)) continue;
				const bx = cx * CELL - HALF;
				const by = cy * CELL - HALF;
				const px = Math.max(bx, Math.min(bx + CELL, x));
				const py = Math.max(by, Math.min(by + CELL, y));
				if ((x - px) ** 2 + (y - py) ** 2 < r * r) return true;
			}
		return false;
	}

	/** 壁にめりこんだら押し出し、壁へ向かう速さを消す */
	private pushOut(b: Body): void {
		for (let cx = cellOf(b.x - b.r); cx <= cellOf(b.x + b.r); cx++)
			for (let cy = cellOf(b.y - b.r); cy <= cellOf(b.y + b.r); cy++) {
				if (!this.wallCell(cx, cy)) continue;
				const bx0 = cx * CELL - HALF;
				const by0 = cy * CELL - HALF;
				const bx1 = bx0 + CELL;
				const by1 = by0 + CELL;
				const px = Math.max(bx0, Math.min(bx1, b.x));
				const py = Math.max(by0, Math.min(by1, b.y));
				const dx = b.x - px;
				const dy = b.y - py;
				const d = Math.hypot(dx, dy);
				if (d >= b.r) continue;
				let nx: number;
				let ny: number;
				let over: number;
				if (d > 1e-6) {
					nx = dx / d;
					ny = dy / d;
					over = b.r - d;
				} else {
					// 中心が壁の中：いちばん近い辺から出す
					const e = [b.x - bx0, bx1 - b.x, b.y - by0, by1 - b.y];
					const m = Math.min(...e);
					const i = e.indexOf(m);
					nx = i === 0 ? -1 : i === 1 ? 1 : 0;
					ny = i === 2 ? -1 : i === 3 ? 1 : 0;
					over = m + b.r;
				}
				b.x += nx * over;
				b.y += ny * over;
				const vn = b.vx * nx + b.vy * ny;
				if (vn < 0) {
					b.vx -= vn * nx;
					b.vy -= vn * ny;
				}
			}
	}

	/** 2点の間に壁がないか（pad：その幅の帯で調べる） */
	clear(x0: number, y0: number, x1: number, y1: number, pad = 0): boolean {
		if (!this.walls) return true;
		const d = Math.hypot(x1 - x0, y1 - y0);
		const n = Math.ceil(d / 40);
		const ox = d ? (-(y1 - y0) / d) * pad : 0;
		const oy = d ? ((x1 - x0) / d) * pad : 0;
		for (let i = 0; i <= n; i++) {
			const x = x0 + ((x1 - x0) * i) / (n || 1);
			const y = y0 + ((y1 - y0) * i) / (n || 1);
			if (this.wallCell(cellOf(x), cellOf(y))) return false;
			if (
				pad &&
				(this.wallCell(cellOf(x + ox), cellOf(y + oy)) ||
					this.wallCell(cellOf(x - ox), cellOf(y - oy)))
			)
				return false;
		}
		return true;
	}

	private flow(goal: number): Int16Array {
		const f = this.flows.get(goal);
		if (f) return f;
		const n = CELLS;
		const dist = new Int16Array(n * n).fill(-1);
		dist[goal] = 0;
		const q = [goal];
		for (let h = 0; h < q.length; h++) {
			const c = q[h];
			const x = c % n;
			const y = (c - x) / n;
			for (const [dx, dy] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1],
			]) {
				const nx = x + dx;
				const ny = y + dy;
				if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
				const k = ny * n + nx;
				if (dist[k] >= 0 || this.wallCell(nx, ny)) continue;
				dist[k] = dist[c] + 1;
				q.push(k);
			}
		}
		this.flows.set(goal, dist);
		return dist;
	}

	/** (x,y) から (gx,gy) へ行くとき、次に目指す点。迷路では壁を回りこむ */
	route(
		x: number,
		y: number,
		gx: number,
		gy: number,
		r: number,
	): { x: number; y: number } {
		if (!this.walls || this.clear(x, y, gx, gy, r)) return { x: gx, y: gy };
		const n = CELLS;
		const cl = (v: number) => Math.max(0, Math.min(n - 1, cellOf(v)));
		const dist = this.flow(cl(gy) * n + cl(gx));
		let cx = cl(x);
		let cy = cl(y);
		let best = { x: gx, y: gy };
		for (let step = 0; step < 6; step++) {
			const here = dist[cy * n + cx];
			let nb = -1;
			let bd = here < 0 ? 1e9 : here;
			for (const [dx, dy] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1],
			]) {
				const k = (cy + dy) * n + cx + dx;
				if (cx + dx < 0 || cy + dy < 0 || cx + dx >= n || cy + dy >= n)
					continue;
				if (dist[k] >= 0 && dist[k] < bd) {
					bd = dist[k];
					nb = k;
				}
			}
			if (nb < 0) break;
			cx = nb % n;
			cy = (nb - cx) / n;
			const p = { x: (cx + 0.5) * CELL - HALF, y: (cy + 0.5) * CELL - HALF };
			// 見通せるいちばん先の区画を目指す
			if (step === 0 || this.clear(x, y, p.x, p.y, r)) best = p;
			else break;
		}
		return best;
	}

	/** その場所の陣地のチーム（-1 は陣地の外） */
	baseAt(x: number, y: number): number {
		for (const b of this.bases)
			if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return b.side;
		return -1;
	}

	/** 壁と陣地を避けた、何もない場所 */
	openSpot(r: number, ok: (x: number, y: number) => boolean = () => true) {
		for (let i = 0; i < 40; i++) {
			const x = rand(-HALF + r + 60, HALF - r - 60);
			const y = rand(-HALF + r + 60, HALF - r - 60);
			if (this.hitsWall(x, y, r) || this.baseAt(x, y) >= 0) continue;
			if (ok(x, y)) return { x, y };
		}
		return { x: 0, y: 0 };
	}

	// ───────── 出現 ─────────

	/** 戦車を空いている場所に出す */
	spawnTank(t: Tank): void {
		// 敵から離れた場所を選ぶ（遠ければどこでもよいので、離れすぎた壁ぎわにはこだわらない）
		let best = { x: 0, y: 0, d: -1 };
		const home = this.bases.find((b) => b.side === t.side);
		for (let i = 0; i < 16; i++) {
			let x: number;
			let y: number;
			if (home) {
				// チーム戦は自分の陣地から
				x = rand(home.x0 + 80, home.x1 - 80);
				y = rand(home.y0 + 80, home.y1 - 80);
			} else {
				x = rand(-HALF + 450, HALF - 450);
				y = rand(-HALF + 450, HALF - 450);
				if (Math.hypot(x, y) < NEST + 300) continue;
				if (this.hitsWall(x, y, t.r + 60)) continue;
			}
			let d = 1e9;
			for (const o of this.tanks)
				if (!o.dead && o !== t && o.team !== t.team)
					d = Math.min(d, Math.hypot(o.x - x, o.y - y));
			d = Math.min(d, 1100) + Math.random() * 100;
			if (d > best.d) best = { x, y, d };
		}
		if (best.d < 0) best = { ...this.openSpot(t.r + 60), d: 0 };
		t.x = best.x;
		t.y = best.y;
		t.aimX = t.x + 100;
		t.aimY = t.y;
		t.bornAt = this.frame;
		t.shield = 150;
		if (!this.tanks.includes(t)) this.tanks.push(t);
	}

	private count(type: ShapeType, nest: boolean): number {
		let n = 0;
		for (const s of this.shapes)
			if (!s.dead && s.type === type && s.nest === nest) n++;
		return n;
	}

	/** 図形が足りなければ1つ足す */
	private fillShapes(instant = false): void {
		const want: [ShapeType, boolean, number][] = [
			["square", false, 230],
			["triangle", false, 80],
			["pentagon", false, 22],
			["pentagon", true, 16],
			["crasher", true, 10],
			["bigcrasher", true, 5],
		];
		// 迷路は壁のぶん狭いので少なめ
		const k = this.walls ? 0.75 : 1;
		for (const [type, nest, max] of want) {
			if (this.count(type, nest) >= max * k) continue;
			const s = new Shape(type, nest);
			for (let i = 0; i < 10; i++) {
				if (nest) {
					const a = rand(0, Math.PI * 2);
					const d = Math.sqrt(Math.random()) * NEST * 0.9;
					s.x = Math.cos(a) * d;
					s.y = Math.sin(a) * d;
				} else {
					const p = this.openSpot(
						s.r + 20,
						(x, y) => Math.hypot(x, y) >= NEST + 100,
					);
					s.x = p.x;
					s.y = p.y;
				}
				// 見ている前にいきなり出ないように
				const p = this.player;
				if (!instant && p && !p.dead && Math.hypot(p.x - s.x, p.y - s.y) < 700)
					continue;
				break;
			}
			s.grow = instant ? 1 : 0;
			this.shapes.push(s);
			return;
		}
		// 大きい五角形は1つだけ。倒されたらしばらくして出る
		if (this.alphaWait > 0) this.alphaWait--;
		else if (!this.shapes.some((s) => s.type === "alpha" && !s.dead)) {
			const s = new Shape("alpha", true);
			s.grow = instant ? 1 : 0;
			this.shapes.push(s);
		}
	}

	// ───────── 1フレーム ─────────

	step(): void {
		this.frame++;
		for (const t of this.tanks) if (!t.dead) this.stepTank(t);
		for (const s of this.shapes) if (!s.dead) this.stepShape(s);
		for (const s of this.shots) if (!s.dead) this.stepShot(s);
		this.collide();
		if (this.walls) {
			for (const t of this.tanks) if (!t.dead) this.pushOut(t);
			for (const s of this.shapes) if (!s.dead) this.pushOut(s);
			for (const s of this.shots)
				if (!s.dead && s.kind === "drone") this.pushOut(s);
		}
		if (this.bases.length) this.guardBases();
		this.reap();
		this.fillShapes();
		for (const p of this.parts) {
			p.x += p.vx;
			p.y += p.vy;
			p.vx *= 0.92;
			p.vy *= 0.92;
			p.life--;
		}
		this.parts = this.parts.filter((p) => p.life > 0);
	}

	/** 陣地に入った敵の戦車は削られて押し戻され、敵の弾とドローンは消える */
	private guardBases(): void {
		for (const t of this.tanks) {
			if (t.dead) continue;
			const b = this.baseAt(t.x, t.y);
			if (b < 0 || b === t.side) continue;
			t.hp -= t.maxHp * 0.025;
			t.calm = 0;
			t.hitT = 6;
			t.lastBy = null;
			const d = Math.hypot(t.x, t.y) || 1;
			t.vx -= (t.x / d) * 0.6;
			t.vy -= (t.y / d) * 0.6;
		}
		for (const s of this.shots) {
			if (s.dead) continue;
			const b = this.baseAt(s.x, s.y);
			if (b >= 0 && b !== s.owner.side) this.kill(s, null);
		}
	}

	private stepTank(t: Tank): void {
		const n = t.n;
		const def = t.def;
		// 移動：入力の向きへ加速し、摩擦で止まる
		const sp = n.speed * (def.speed ?? 1);
		let mx = t.moveX;
		let my = t.moveY;
		const ml = Math.hypot(mx, my);
		if (ml > 1) {
			mx /= ml;
			my /= ml;
		}
		t.vx = t.vx * 0.9 + mx * sp * 0.1;
		t.vy = t.vy * 0.9 + my * sp * 0.1;
		t.x += t.vx;
		t.y += t.vy;
		// 壁
		const lim = HALF - t.r;
		if (Math.abs(t.x) > lim) {
			t.x = Math.sign(t.x) * lim;
			t.vx = 0;
		}
		if (Math.abs(t.y) > lim) {
			t.y = Math.sign(t.y) * lim;
			t.vy = 0;
		}

		// 向き
		if (t.autoSpin) t.angle += 0.035;
		else t.angle = Math.atan2(t.aimY - t.y, t.aimX - t.x);

		// 回復：ふだんは少しずつ、30秒当たらないと一気に（1秒に最大体力の10%）
		t.calm++;
		const reg = n.regen + (t.calm > 30 * 60 ? 0.1 : 0);
		t.hp = Math.min(t.maxHp, t.hp + (t.maxHp * reg) / 60);
		if (t.hitT > 0) t.hitT--;

		const fire = t.firing || t.autoFire || t.autoSpin;
		if (t.shield > 0) {
			t.shield--;
			if (fire && !t.bot && this.frame - t.bornAt > 30) t.shield = 0;
		}

		// 砲
		def.barrels.forEach((b, i) => {
			t.recoil[i] *= 0.78;
			const R = n.reload * (b.reload ?? 1);
			if (b.kind === "drone") {
				// ドローンの口は撃たなくても上限まで出し続ける
				if (t.drones >= t.maxDrones()) {
					t.cd[i] = Math.max(t.cd[i] - 1, R * 0.3);
					return;
				}
				t.cd[i] -= 1;
				if (t.cd[i] <= 0) {
					t.cd[i] += R;
					this.fireDrone(t, b, i);
				}
				return;
			}
			if (fire) {
				t.cd[i] -= 1;
				if (t.cd[i] <= 0) {
					t.cd[i] += R;
					this.fireBullet(t, b, i);
				}
			} else t.cd[i] = Math.max(t.cd[i] - 1, (b.delay ?? 0) * R);
		});
	}

	/** 砲身の先の位置 */
	muzzle(t: Tank, b: Barrel): { x: number; y: number; a: number } {
		const a = t.angle + b.a;
		const along = b.len * t.r;
		const side = (b.y ?? 0) * t.r;
		return {
			x: t.x + Math.cos(a) * along - Math.sin(a) * side,
			y: t.y + Math.sin(a) * along + Math.cos(a) * side,
			a,
		};
	}

	private fireBullet(t: Tank, b: Barrel, i: number): void {
		const n = t.n;
		const m = this.muzzle(t, b);
		const a = m.a + (b.spread ? rand(-b.spread, b.spread) : 0);
		const s = new Shot("bullet", t);
		s.r = b.w * t.r * 0.5 * (b.size ?? 1);
		// 砲口から少し内側に出す（壁ぎわでもすり抜けない）
		s.x = m.x - Math.cos(m.a) * s.r;
		s.y = m.y - Math.sin(m.a) * s.r;
		const sp = n.bulletSpeed * (b.spd ?? 1) * rand(0.97, 1.03);
		s.vx = Math.cos(a) * sp + t.vx * 0.25;
		s.vy = Math.sin(a) * sp + t.vy * 0.25;
		s.hp = s.maxHp = n.bulletHp * (b.pen ?? 1);
		s.dmg = n.bulletDmg * (b.dmg ?? 1);
		s.life = 150 * (b.spd && b.spd > 1 ? 1.1 : 1);
		s.angle = a;
		this.shots.push(s);
		const k = 0.16 * (b.recoil ?? 1) * (b.w / 0.84);
		t.vx -= Math.cos(a) * k;
		t.vy -= Math.sin(a) * k;
		t.recoil[i] = 1;
		this.ev.shot?.(t, b);
	}

	private fireDrone(t: Tank, b: Barrel, i: number): void {
		const m = this.muzzle(t, b);
		const d = this.makeDrone(t, b.w * t.r * 0.5);
		d.x = m.x;
		d.y = m.y;
		const sp = d.speed * 0.8;
		d.vx = Math.cos(m.a) * sp;
		d.vy = Math.sin(m.a) * sp;
		d.angle = m.a;
		t.recoil[i] = 1;
	}

	private makeDrone(t: Tank, r: number, square = false): Shot {
		const n = t.n;
		const d = new Shot("drone", t);
		d.r = r;
		d.square = square;
		d.speed = (3.4 + 0.4 * t.stats[3]) * (square ? 0.85 : 1);
		d.hp = d.maxHp = n.bulletHp * (square ? 1.6 : 2);
		d.dmg = n.bulletDmg * (square ? 0.85 : 0.7);
		d.life = Number.POSITIVE_INFINITY;
		this.shots.push(d);
		t.drones++;
		return d;
	}

	private stepShape(s: Shape): void {
		if (s.grow < 1) s.grow = Math.min(1, s.grow + 0.05);
		if (s.hitT > 0) s.hitT--;
		s.angle += s.spin;
		if (s.crasher) {
			// 突撃三角：巣に入ってきた戦車を追う
			let tgt: Tank | null = null;
			let bd = 520;
			for (const t of this.tanks) {
				if (t.dead) continue;
				const d = Math.hypot(t.x - s.x, t.y - s.y);
				if (d < bd && Math.hypot(t.x, t.y) < NEST + 260) {
					bd = d;
					tgt = t;
				}
			}
			if (tgt) {
				const a = Math.atan2(tgt.y - s.y, tgt.x - s.x);
				const sp = s.type === "crasher" ? 0.32 : 0.26;
				s.vx += Math.cos(a) * sp;
				s.vy += Math.sin(a) * sp;
				s.angle = a;
				s.spin = 0;
			} else {
				s.drift += rand(-0.1, 0.1);
				s.vx += Math.cos(s.drift) * 0.05;
				s.vy += Math.sin(s.drift) * 0.05;
				if (!s.spin) s.spin = 0.01;
			}
			s.vx *= 0.92;
			s.vy *= 0.92;
		} else {
			s.drift += rand(-0.02, 0.02);
			s.vx += Math.cos(s.drift) * 0.004;
			s.vy += Math.sin(s.drift) * 0.004;
			s.vx *= 0.95;
			s.vy *= 0.95;
		}
		s.x += s.vx;
		s.y += s.vy;
		// 巣の図形は巣から出ない
		if (s.nest) {
			const d = Math.hypot(s.x, s.y);
			const lim = NEST - s.r * (s.type === "alpha" ? 1 : 0.2);
			if (d > lim) {
				s.x *= lim / d;
				s.y *= lim / d;
				s.drift = Math.atan2(-s.y, -s.x);
			}
		} else {
			const lim = HALF - s.r;
			s.x = Math.max(-lim, Math.min(lim, s.x));
			s.y = Math.max(-lim, Math.min(lim, s.y));
			// 巣には入らない
			const d = Math.hypot(s.x, s.y);
			if (d < NEST + s.r) {
				s.x *= (NEST + s.r) / d;
				s.y *= (NEST + s.r) / d;
			}
		}
	}

	private stepShot(s: Shot): void {
		if (s.hitT > 0) s.hitT--;
		if (s.kind === "bullet") {
			s.x += s.vx;
			s.y += s.vy;
			s.life--;
			if (
				s.life <= 0 ||
				Math.abs(s.x) > HALF + 200 ||
				Math.abs(s.y) > HALF + 200 ||
				this.hitsWall(s.x, s.y, s.r * 0.6)
			)
				this.kill(s, null);
			return;
		}
		this.stepDrone(s);
	}

	/**
	 * ドローンの動き。
	 * - 撃っている間（クリック・自動射撃）：狙う場所へ飛んで、そこで止まって群がる。
	 *   止まるので、動く相手には少し先を狙うと当たり続ける。
	 * - 離す（右クリック・Shift）：狙う場所からまっすぐ遠ざかる。カーソルが近いと散らばり、遠いとまとまったまま動く。
	 * - 何もしていない：戦車の近くの敵や図形を自分で襲う。いなければ戦車のまわりを回る。
	 */
	private stepDrone(s: Shot): void {
		const o = s.owner;
		let tx: number;
		let ty: number;
		let mode: "go" | "away" | "hunt" | "orbit";
		if (o.repel) {
			tx = o.aimX;
			ty = o.aimY;
			mode = "away";
		} else if (o.firing || o.autoFire) {
			tx = o.aimX;
			ty = o.aimY;
			mode = "go";
		} else {
			const tgt = this.idleTarget(s);
			if (tgt) {
				tx = tgt.x;
				ty = tgt.y;
				mode = "hunt";
			} else {
				s.slot += 0.018;
				const rr = o.r * 3.2;
				tx = o.x + Math.cos(s.slot) * rr;
				ty = o.y + Math.sin(s.slot) * rr;
				mode = "orbit";
			}
		}
		let dx = tx - s.x;
		let dy = ty - s.y;
		const dl = Math.hypot(dx, dy) || 1;
		dx /= dl;
		dy /= dl;
		let want = s.speed;
		if (mode === "away") {
			dx = -dx;
			dy = -dy;
		} else if (mode === "go") want *= Math.min(1, dl / 60);
		else if (mode === "orbit") want *= Math.min(1, dl / 90) * 0.8;
		// 目標の速度へ寄せる（行き過ぎず、着いたら止まる）
		s.vx += (dx * want - s.vx) * 0.12;
		s.vy += (dy * want - s.vy) * 0.12;
		s.x += s.vx;
		s.y += s.vy;
		if (Math.hypot(s.vx, s.vy) > 0.4) s.angle = Math.atan2(s.vy, s.vx);
		const lim = HALF - s.r;
		s.x = Math.max(-lim, Math.min(lim, s.x));
		s.y = Math.max(-lim, Math.min(lim, s.y));
	}

	/** 待機中のドローンが襲う相手：戦車の近くにいる、いちばん近い敵か図形 */
	private idleTarget(s: Shot): Body | null {
		const o = s.owner;
		const R = 420 * o.fov();
		let best: Body | null = null;
		let bd = Number.POSITIVE_INFINITY;
		const look = (b: Body) => {
			if (b.dead || b.team === o.team) return;
			if (b instanceof Tank && b.shield > 0) return;
			if (Math.hypot(b.x - o.x, b.y - o.y) > R) return;
			const d = Math.hypot(b.x - s.x, b.y - s.y);
			if (d < bd) {
				bd = d;
				best = b;
			}
		};
		for (const t of this.tanks) look(t);
		// 図形は近くだけ探す（数が多いので格子を使う）
		for (const b of this.near(o.x, o.y, R)) if (b instanceof Shape) look(b);
		return best;
	}

	// ───────── 当たり判定 ─────────

	private key(cx: number, cy: number): number {
		return (cx + 1000) * 4096 + (cy + 1000);
	}

	/** 前のフレームの格子から近くのものを集める */
	near(x: number, y: number, r: number): Body[] {
		const out: Body[] = [];
		const x0 = Math.floor((x - r) / GRID);
		const x1 = Math.floor((x + r) / GRID);
		const y0 = Math.floor((y - r) / GRID);
		const y1 = Math.floor((y + r) / GRID);
		for (let cx = x0; cx <= x1; cx++)
			for (let cy = y0; cy <= y1; cy++) {
				const c = this.grid.get(this.key(cx, cy));
				if (c) for (const b of c) out.push(b);
			}
		return out;
	}

	private collide(): void {
		const g = this.grid;
		g.clear();
		const add = (b: Body) => {
			if (b.dead) return;
			const k = this.key(Math.floor(b.x / GRID), Math.floor(b.y / GRID));
			const c = g.get(k);
			if (c) c.push(b);
			else g.set(k, [b]);
		};
		for (const t of this.tanks) add(t);
		for (const s of this.shapes) add(s);
		for (const s of this.shots) add(s);
		for (const [k, cell] of g) {
			const cx = Math.floor(k / 4096) - 1000;
			const cy = (k % 4096) - 1000;
			for (let ox = -1; ox <= 1; ox++)
				for (let oy = -1; oy <= 1; oy++) {
					const other = g.get(this.key(cx + ox, cy + oy));
					if (!other) continue;
					for (const a of cell)
						for (const b of other) if (a.id < b.id) this.pair(a, b);
				}
		}
	}

	private pair(a: Body, b: Body): void {
		if (a.dead || b.dead) return;
		const dx = b.x - a.x;
		const dy = b.y - a.y;
		const rr = a.r + b.r;
		if (dx * dx + dy * dy >= rr * rr) return;
		const d = Math.hypot(dx, dy) || 0.01;
		const nx = dx / d;
		const ny = dy / d;
		const over = rr - d;
		const aShot = a instanceof Shot ? a : null;
		const bShot = b instanceof Shot ? b : null;

		if (a.team === b.team) {
			// 味方どうし：図形どうしと、同じ持ち主のドローンどうしは押し合う
			if (aShot && bShot) {
				if (aShot.kind === "drone" && bShot.kind === "drone")
					this.push(a, b, nx, ny, over, 0.25);
			} else if (!aShot && !bShot) this.push(a, b, nx, ny, over, 0.3);
			return;
		}

		// 押し合い（弾は相手を押すだけで、自分は止まらない）
		const aBullet = aShot?.kind === "bullet";
		const bBullet = bShot?.kind === "bullet";
		if (aBullet && !bBullet) this.knock(aShot, b);
		else if (bBullet && !aBullet) this.knock(bShot as Shot, a);
		else if (!aBullet && !bBullet) this.push(a, b, nx, ny, over, 0.6);

		// ダメージ
		// 同じ相手には1ティックに1回だけ
		const tick = Math.floor((this.frame * TICKS) / 60);
		const last = a.hits.get(b.id);
		if (last !== undefined && last >= tick) return;
		a.hits.set(b.id, tick);
		if (a.hits.size > 40)
			for (const [k, f] of a.hits) if (tick - f > 4) a.hits.delete(k);
		this.hurt(a, b);
		this.hurt(b, a);
	}

	/** 位置を重ならないように離し、はね返す */
	private push(
		a: Body,
		b: Body,
		nx: number,
		ny: number,
		over: number,
		k: number,
	): void {
		const ma = a.mass();
		const mb = b.mass();
		const fa = mb / (ma + mb);
		const fb = ma / (ma + mb);
		a.x -= nx * over * k * fa;
		a.y -= ny * over * k * fa;
		b.x += nx * over * k * fb;
		b.y += ny * over * k * fb;
		const imp = Math.min(over, 12) * 0.12;
		a.vx -= nx * imp * fa;
		a.vy -= ny * imp * fa;
		b.vx += nx * imp * fb;
		b.vy += ny * imp * fb;
	}

	private knock(s: Shot, b: Body): void {
		const v = Math.hypot(s.vx, s.vy) || 1;
		const k = (0.9 * s.r * s.r) / b.mass();
		b.vx += (s.vx / v) * k;
		b.vy += (s.vy / v) * k;
	}

	/** a が b から攻撃を受ける */
	private hurt(a: Body, b: Body): void {
		if (a instanceof Tank && a.shield > 0) return;
		if (b instanceof Tank && b.shield > 0) return;
		// 戦車の体当たりは、戦車へは1.5倍、弾とドローンへは1/4
		let dmg = b.dmg;
		if (b instanceof Tank) {
			if (a instanceof Tank) dmg *= 1.5;
			else if (a instanceof Shot) dmg *= 0.25;
		}
		a.hp -= dmg;
		if (!(a instanceof Shot && a.kind === "bullet")) a.hitT = 6;
		const by = b instanceof Tank ? b : b instanceof Shot ? b.owner : null;
		if (by) a.lastBy = by;
		if (a instanceof Tank) {
			a.calm = 0;
			this.ev.hurt?.(a, dmg);
		}
	}

	// ───────── 倒れたもの ─────────

	private reap(): void {
		for (const t of this.tanks)
			if (!t.dead && t.hp <= 0) this.kill(t, t.lastBy);
		for (const s of this.shapes)
			if (!s.dead && s.hp <= 0) this.kill(s, s.lastBy);
		for (const s of this.shots) if (!s.dead && s.hp <= 0) this.kill(s, null);
		for (const t of this.tanks) if (t.dead) t.deadT++;
		for (const s of this.shapes) if (s.dead) s.deadT++;
		for (const s of this.shots) if (s.dead) s.deadT++;
		this.shapes = this.shapes.filter((s) => !s.dead || s.deadT < 14);
		this.shots = this.shots.filter((s) => !s.dead || s.deadT < 10);
		this.tanks = this.tanks.filter(
			(t) => !t.dead || t.deadT < 20 || t === this.player,
		);
	}

	kill(b: Body, by: Tank | null): void {
		if (b.dead) return;
		b.dead = true;
		b.deadT = 0;
		if (b instanceof Shot) {
			if (b.kind === "drone") b.owner.drones--;
			return;
		}
		if (b instanceof Shape) {
			this.burst(
				b.x,
				b.y,
				SHAPE_INFO[b.type].color,
				b.type === "alpha" ? 22 : 6,
				b.r,
			);
			if (b.type === "alpha") this.alphaWait = 60 * 60;
			if (by && !by.dead) {
				this.reward(by, b, b.xp);
				// 屍術車：倒した四角形がドローンになる
				if (
					by.def.convert &&
					b.type === "square" &&
					by.drones < by.maxDrones()
				) {
					const d = this.makeDrone(by, b.r * 0.9, true);
					d.x = b.x;
					d.y = b.y;
					d.angle = b.angle;
				}
			}
			return;
		}
		if (b instanceof Tank) {
			this.burst(b.x, b.y, b.color, 14, b.r);
			for (const s of this.shots)
				if (s.owner === b && s.kind === "drone") this.kill(s, null);
			b.killerName = by ? by.name : "";
			if (by && !by.dead && by !== b) {
				by.kills++;
				this.reward(
					by,
					b,
					Math.round(Math.min(b.score, scoreFor(MAX_LEVEL)) * 0.5) + 20,
				);
			}
			this.ev.tankDied?.(b, by);
		}
	}

	private reward(by: Tank, target: Body, gain: number): void {
		const up = by.addScore(gain);
		this.ev.killed?.(by, target, gain);
		if (up > 0) this.ev.levelUp?.(by, by.level);
	}

	burst(x: number, y: number, color: string, n: number, r: number): void {
		for (let i = 0; i < n; i++) {
			const a = rand(0, Math.PI * 2);
			const sp = rand(1, 4) * (r > 50 ? 2 : 1);
			this.parts.push({
				x: x + Math.cos(a) * r * 0.4,
				y: y + Math.sin(a) * r * 0.4,
				vx: Math.cos(a) * sp,
				vy: Math.sin(a) * sp,
				life: 22 + Math.random() * 14,
				max: 36,
				r: rand(3, 6) * (r > 50 ? 1.8 : 1),
				color,
			});
		}
	}
}
