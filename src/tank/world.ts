// 戦場：戦車・図形・弾・ドローンの動きと当たり判定。
//
// 当たると、おたがいの「攻撃力」ぶん体力が減る。重なっている間は1秒に25回（原作の1ティック）減る。
// 戦車の体当たりは、戦車へは1.5倍、弾とドローンへは1/4（原作のwikiの値）。
// 弾は耐久（貫通）がなくなるまで当たり続けるので、体当たりの強い戦車ほど弾を早く消して受けるダメージが減る。
// 体力が0になると、最後に当てた戦車の手柄になる。

import { Rules } from "./modes";
import {
	FRICTION,
	levelOf,
	MAX_LEVEL,
	pointsAt,
	STAT_MAX,
	scoreFor,
	TICK,
	tankNumbers,
	UNIT,
	VEL,
} from "./stats";
import {
	type Barrel,
	BOSSES,
	CLOSER,
	type ShotKind,
	TANK,
	type TankDef,
} from "./tanks";

/** 戦場の半分の幅（中心が0）。原作（diepcustom）の FFA・チーム戦は 22300 四方 */
export const HALF = Math.round(11150 * UNIT);
/** 迷路の区画の大きさ（原作は 635）。戦場は CELLS×CELLS の区画に分かれる */
export const CELL = Math.round(635 * UNIT);
/** 迷路の区画の数（原作は40×40） */
export const CELLS = 40;
/** 迷路の戦場の半分の幅 */
export const MAZE_HALF = (CELL * CELLS) / 2;
/** 真ん中の巣（大きい五角形と突撃三角が出る） */
export const NEST = 640;
/** ダメージを与える回数（1秒あたり） */
const TICKS = 25;
const GRID = 140;
/**
 * 当たったときの押しあい。原作は重なっている間、1ティックごとに
 * 「自分の押されやすさ × 相手の押す力」だけ相手から離れる向きに速さが足される。それを1フレームぶんに直す係数。
 */
const KB = VEL / TICK;
/** 弾の速さと寿命（原作：撃った直後は速さ+30、そこから1ティックに1割ずつ本来の速さへ戻る。寿命は75ティック） */
export const BULLET_LIFE = 75 * TICK;
/** 弾が frames フレームで進む距離（acc は原作の単位の速さ） */
export const bulletDist = (acc: number, frames: number): number =>
	acc * VEL * frames + (30 * VEL * (1 - FRICTION ** frames)) / (1 - FRICTION);
/** ドローン・群れ・子分（持ち主の数に入るもの） */
export const isDroneKind = (k: ShotKind): boolean =>
	k === "drone" || k === "swarm" || k === "minion";
/** 自動砲台：大きさ・砲身・弾（原作の AutoTurret） */
const TURRET = { r: 0.5, len: 1.1, w: 0.588 };

/** 原作の常設モード（日替わりのモードは入れない） */
export type Mode = "ffa" | "teams2" | "teams4" | "maze" | "shuffle" | "sandbox";
export const MODES: {
	id: Mode;
	name: string;
	teams: number;
	maze?: boolean;
}[] = [
	{ id: "ffa", name: "FFA", teams: 0 },
	{ id: "teams2", name: "2 Teams", teams: 2 },
	{ id: "teams4", name: "4 Teams", teams: 4 },
	{ id: "maze", name: "Maze", teams: 0, maze: true },
	// このゲームのオリジナル：30秒ごとに全員の戦車が入れ替わる（modes.ts）
	{ id: "shuffle", name: "Shuffle", teams: 0 },
	// 原作wiki：小さな戦場で、レベルや戦車を自由に変えられる
	{ id: "sandbox", name: "Sandbox", teams: 0 },
];
export const TEAM_COLORS = ["#4f9ef8", "#f0606a", "#4cc98a", "#b27cf2"];
export const TEAM_NAMES = ["Blue", "Red", "Green", "Purple"];

const cellOf = (v: number) => Math.floor((v + MAZE_HALF) / CELL);

/** チームの陣地（入ってきた敵は陣地のドローンが追い払う） */
export interface Base {
	side: number;
	x0: number;
	y0: number;
	x1: number;
	y1: number;
}

/** 陣地と戦場の端の間の隙間（原作も陣地の裏側を通り抜けられる） */
const BASE_GAP = 60;

const makeBases = (mode: Mode): Base[] => {
	// 陣地の大きさは戦場の広さに合わせる
	const B = Math.round((520 * HALF) / 2600);
	const C = Math.round((700 * HALF) / 2600);
	const lo = -HALF + BASE_GAP;
	const hi = HALF - BASE_GAP;
	const teams = MODES.find((m) => m.id === mode)?.teams ?? 0;
	if (teams === 2)
		return [
			{ side: 0, x0: lo, y0: lo, x1: lo + B, y1: hi },
			{ side: 1, x0: hi - B, y0: lo, x1: hi, y1: hi },
		];
	if (teams === 4)
		return [
			// 原作：青が左上、赤が右下、緑が左下、紫が右上
			{ side: 0, x0: lo, y0: lo, x1: lo + C, y1: lo + C },
			{ side: 1, x0: hi - C, y0: hi - C, x1: hi, y1: hi },
			{ side: 2, x0: lo, y0: hi - C, x1: lo + C, y1: hi },
			{ side: 3, x0: hi - C, y0: lo, x1: hi, y1: lo + C },
		];
	return [];
};

/**
 * 迷路を作る（原作 diepcustom の MazeGenerator と同じ作り方・同じ数字）。
 * 1. 30〜59個の壁の「種」を、たがいに4区画以上離し、端を避けてまく
 * 2. 種から壁がまっすぐ伸び、2割で枝分かれ、そうでなければ2割で曲がり、2割で止まる
 * 3. ぽつんと1区画の壁を少し足す
 * 4. 左上の角から行けない閉じた場所は壁で埋める（大きな壁のかたまりができる）
 * 巣も避けないので、巣が壁でつぶれたり、入口が1つの部屋になったりする。
 */
const makeMaze = (): Uint8Array => {
	const n = CELLS;
	const g = new Uint8Array(n * n);
	const BASE = 45;
	const VAR = 30;
	const TURN = 0.2;
	const BRANCH = 0.2;
	const STOP = 0.2;
	const inside = (x: number, y: number) =>
		x > 0 && y > 0 && x < n - 1 && y < n - 1;
	const dirs = [
		[-1, 0],
		[1, 0],
		[0, -1],
		[0, 1],
	];
	/** いまの向きと直角の向き（2つのどちらか） */
	const side = (d: number[]) => {
		const c = dirs.filter((a) => a[0] !== d[0] && a[1] !== d[1]);
		return c[Math.floor(Math.random() * 2)];
	};
	const seeds: { x: number; y: number }[] = [];
	const count = BASE + Math.floor((Math.random() - 0.5) * VAR);
	for (let i = 0; i < 10000 && seeds.length < count; i++) {
		const x = Math.floor(Math.random() * n - 1);
		const y = Math.floor(Math.random() * n - 1);
		if (seeds.some((a) => Math.abs(x - a.x) <= 3 && Math.abs(y - a.y) <= 3))
			continue;
		if (!inside(x, y)) continue;
		seeds.push({ x, y });
		g[y * n + x] = 1;
	}
	// 伸びる途中で枝分かれした種も、あとで同じように伸びる
	for (let k = 0; k < seeds.length; k++) {
		const sd = seeds[k];
		let d = dirs[Math.floor(Math.random() * 4)];
		let r = 1;
		while (r >= STOP) {
			r = Math.random();
			sd.x += d[0];
			sd.y += d[1];
			if (!inside(sd.x, sd.y)) break;
			g[sd.y * n + sd.x] = 1;
			if (Math.random() <= BRANCH) {
				if (seeds.length > BASE + VAR) continue;
				const b = side(d);
				seeds.push({ x: sd.x + b[0], y: sd.y + b[1] });
			} else if (Math.random() <= TURN) d = side(d);
		}
	}
	for (let i = 0; i < 10; i++) {
		const x = Math.floor(Math.random() * n - 1);
		const y = Math.floor(Math.random() * n - 1);
		if (!inside(x, y)) continue;
		let near = false;
		for (let yy = y - 3; yy <= y + 3 && !near; yy++)
			for (let xx = x - 3; xx <= x + 3; xx++)
				if (xx >= 0 && yy >= 0 && xx < n && yy < n && g[yy * n + xx]) {
					near = true;
					break;
				}
		if (!near) g[y * n + x] = 1;
	}
	// 左上の角から行ける場所だけを残し、ほかの閉じた場所は埋める
	const open = new Uint8Array(n * n);
	open[0] = 1;
	const q = [0];
	for (let h = 0; h < q.length; h++) {
		const x = q[h] % n;
		const y = (q[h] - x) / n;
		for (const [dx, dy] of dirs) {
			const nx = x + dx;
			const ny = y + dy;
			if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
			const m = ny * n + nx;
			if (g[m] || open[m]) continue;
			open[m] = 1;
			q.push(m);
		}
	}
	for (let c = 0; c < n * n; c++) if (!open[c]) g[c] = 1;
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
	/** 最後に当ててきたのが陣地やそのドローン・図形のときの名前 */
	lastName = "";
	/** 最後に当たったのが図形か（図形で倒れたら、前に当てた戦車の手柄にしない） */
	lastShape = false;
	/** 押されやすさ（原作の absorbtionFactor） */
	absorb = 1;
	/** 相手を押す力（原作の pushFactor） */
	push = 8;
}

export type ShapeType =
	| "square"
	| "triangle"
	| "pentagon"
	| "hexagon"
	| "alpha"
	| "crasher"
	| "bigcrasher";

/** 消える演出のフレーム数（原作は5ティック） */
export const FADE = Math.round(5 * TICK);
/** 出てきたときの無敵（原作は374ティック、撃つかドローンを離すと切れる） */
export const SHIELD = Math.round(374 * TICK);

/** 大きさは原作（diepcustom）の size を UNIT で直したもの：四角・三角 55/√2、五角形 75/√2、大きい五角形 200/√2、突撃三角 35/√2・55/√2 */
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
	square: { sides: 4, r: 20, hp: 10, dmg: 8, xp: 10, color: "#ffd166" },
	triangle: { sides: 3, r: 20, hp: 30, dmg: 8, xp: 25, color: "#ff7b6b" },
	pentagon: { sides: 5, r: 28, hp: 100, dmg: 12, xp: 130, color: "#8f86ff" },
	// 原作wiki：体力1500・経験値1500。五角形より大きく、当たると痛い
	hexagon: { sides: 6, r: 46, hp: 1500, dmg: 16, xp: 1500, color: "#5fd8e6" },
	alpha: { sides: 5, r: 74, hp: 3000, dmg: 20, xp: 3000, color: "#8f86ff" },
	crasher: { sides: 3, r: 13, hp: 10, dmg: 8, xp: 15, color: "#ff8ad8" },
	bigcrasher: { sides: 3, r: 20, hp: 30, dmg: 8, xp: 25, color: "#ff8ad8" },
};

/** やられた画面に出す図形の名前 */
const SHAPE_NAME: Record<ShapeType, string> = {
	square: "a Square",
	triangle: "a Triangle",
	pentagon: "a Pentagon",
	hexagon: "a Hexagon",
	alpha: "an Alpha Pentagon",
	crasher: "a Crasher",
	bigcrasher: "a Crasher",
};

/** 図形の数の上限（種類, 巣のものか, 数） */
const SHAPE_CAP: [ShapeType, boolean, number][] = [
	// 原作（diepcustom）は戦場ぜんぶで1000個
	["square", false, 650],
	["triangle", false, 230],
	["pentagon", false, 63],
	["pentagon", true, 16],
	// 原作wiki：五角形50個に1つほど
	["hexagon", false, 2],
];
/** 大きい五角形は巣に1〜6個（原作wiki）。ここでは3つまで、1分おきに出る */
const ALPHAS = 3;
/** 緑の図形（原作wiki：100万分の1。体力10倍、色 #8AFF69） */
const GREEN = { chance: 1e-6, color: "#8aff69" };
const GREEN_XP: Partial<Record<ShapeType, number>> = {
	square: 1000,
	triangle: 2500,
	pentagon: 13000,
	hexagon: 150000,
};
/**
 * 突撃三角の上限。原作の濃さ（原作の単位で、巣のまわりの広さ約1500万の帯に30体）を、
 * この巣の広さ（約480万）に直したもの
 */
const CRASHERS = 10;

export class Shape extends Body {
	spin = (Math.random() - 0.5) * 0.02;
	drift = Math.random() * Math.PI * 2;
	/** 円を描いて進むときの曲がり方（原作wiki：図形は円や楕円を描いて動く） */
	turn = (Math.random() < 0.5 ? -1 : 1) * rand(0.002, 0.006);
	/** 最後に当たってからのフレーム（30秒で体力が戻りはじめる） */
	calm = 0;
	/** 突撃三角が追っている戦車（離れすぎるまで追う） */
	chase: Tank | null = null;
	/** 緑の図形 */
	readonly green = Math.random() < GREEN.chance;
	/** 出てくる演出（0→1） */
	grow = 0;
	constructor(
		readonly type: ShapeType,
		readonly nest: boolean,
	) {
		super();
		const s = SHAPE_INFO[type];
		this.r = s.r;
		this.hp = this.maxHp = s.hp * (this.green ? 10 : 1);
		this.dmg = s.dmg;
		this.angle = Math.random() * Math.PI * 2;
		// 原作：五角形は押されにくく強く押す。大きい五角形はほとんど動かない
		if (type === "pentagon" || type === "alpha") {
			this.absorb = type === "alpha" ? 0.05 : 0.5;
			this.push = 11;
		}
	}
	get xp(): number {
		const x = SHAPE_INFO[this.type].xp;
		return this.green ? (GREEN_XP[this.type] ?? x * 10) : x;
	}
	get color(): string {
		return this.green ? GREEN.color : SHAPE_INFO[this.type].color;
	}
	get crasher(): boolean {
		return this.type === "crasher" || this.type === "bigcrasher";
	}
}

export class Shot extends Body {
	life = 0;
	/** 生まれてからのフレーム */
	age = 0;
	/** 本来の速さ（1フレームのピクセル）。撃った直後はこれより速く、だんだんこれに近づく */
	speed = 0;
	/** 進む向き */
	dir = 0;
	/** 四角形のドローン（屍術車） */
	square = false;
	/** 持ち主が操れるドローンか（false は自分で敵を探す） */
	ctl = true;
	/** 出てきた砲身の番号（屍術車の四角形は -1） */
	port = -1;
	/** 出てきたときの戦車の種類（進化したら消える） */
	defId = "";
	/** 待機中に戦車のまわりを回る位置 */
	slot = Math.random() * Math.PI * 2;
	/** 子分・回転弾・ロケットの砲の装填 */
	cd = 0;
	/** 回転弾の回る速さ（1フレーム） */
	spin = 0;
	/** 撃った反動で引っこむ砲身 */
	pull = 0;
	/** 持ち主がやられた弾。だれの味方でもなく、倒しても手柄は名無し */
	orphan = false;
	constructor(
		readonly kind: ShotKind,
		readonly owner: Tank,
	) {
		super();
		this.team = owner.team;
	}
	/** ドローン・群れ・子分 */
	get droneLike(): boolean {
		return isDroneKind(this.kind);
	}
}

/**
 * 陣地を守るドローン（原作の Base Drones）。原作wiki：
 * - 4 Teams は陣地ごとに真ん中に12体、2 Teams は全部で30体を2体ずつ陣地に等間隔に置く
 * - 体力2000。当たると7ずつ、とても速い間隔で削る。やられても出なおす
 * - ブースターより速く、相手の行き先を読んで追う。範囲に入った敵の戦車だけを狙い、突撃三角は狙わない
 * 陣地そのものは敵の戦車を削らない（敵の弾は消す）。戦車を追い払うのはこのドローン
 */
export const GUARD = {
	r: 10,
	hp: 2000,
	dmg: 7,
	/** 最高速（1フレームのピクセル）。原作は弾の速さ2.7倍のドローンで、強化なしの 20×2.7 */
	speed: 20 * 2.7 * VEL,
	/** 陣地の外へ追いかける幅 */
	reach: 240,
	/** 持ち場から追いかける距離（陣地と同じく戦場の広さに合わせる。狭いと陣地の端まで届かない） */
	range: Math.round((800 * HALF) / 2600),
	/** やられてから出なおすまで */
	respawn: 10 * 60,
};

export class Guard extends Body {
	slot = Math.random() * Math.PI * 2;
	target: Tank | null = null;
	constructor(
		readonly side: number,
		/** 持ち場 */
		readonly ax: number,
		readonly ay: number,
		/** 持ち場のまわりを回る半径 */
		readonly orbit: number,
	) {
		super();
		this.team = -10 - side;
		this.r = GUARD.r;
		this.push = 4;
		this.reset();
	}
	reset(): void {
		this.hp = this.maxHp = GUARD.hp;
		this.dmg = GUARD.dmg;
		this.dead = false;
		this.deadT = 0;
		this.vx = 0;
		this.vy = 0;
		this.x = this.ax + Math.cos(this.slot) * this.orbit;
		this.y = this.ay + Math.sin(this.slot) * this.orbit;
		this.hits.clear();
		this.target = null;
	}
	get name(): string {
		return `${TEAM_NAMES[this.side]} base drones`;
	}
}

const makeGuards = (bases: Base[]): Guard[] => {
	const out: Guard[] = [];
	for (const b of bases) {
		const cx = (b.x0 + b.x1) / 2;
		if (bases.length === 2) {
			// 全部で30体：陣地ごとに15体を2体ずつ縦に並べる
			const spots = 8;
			for (let i = 0; i < 15; i++) {
				const k = Math.floor(i / 2);
				const y = b.y0 + ((k + 0.5) / spots) * (b.y1 - b.y0);
				out.push(new Guard(b.side, cx, y, 40));
			}
		} else {
			const cy = (b.y0 + b.y1) / 2;
			for (let i = 0; i < 12; i++) out.push(new Guard(b.side, cx, cy, 90));
		}
	}
	return out;
};

/** 戦車にのった自動砲台 */
export interface Turret {
	a: number;
	cd: number;
	pull: number;
	/** 狙っている相手がいる */
	on: boolean;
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
	/** 砲身をすばやく回している度合い（撃たずに回すのが合図） */
	twirl = 0;
	/** 撃っていないフレーム */
	quiet = 0;
	private lastAngle = 0;
	/** 出てきたときの無敵 */
	shield = SHIELD;
	/** 最後にダメージを受けてからのフレーム */
	calm = 0;
	kills = 0;
	bornAt = 0;
	killerName = "";
	drones = 0;
	/** 砲身ごとのドローンの数 */
	ports: number[] = [];
	/** 自動砲台 */
	turrets: Turret[] = [];
	/** 自動砲台の台座の回転（Auto 3・Auto 5） */
	ring = 0;
	/** 見えやすさ（透明になる戦車。1で見える） */
	alpha = 1;
	/** チームの番号（-1 はチームなし） */
	side = -1;
	/** ボス */
	boss = false;
	/** アリーナを閉じる戦車（倒せない） */
	closer = false;
	/** Sandbox でずるをした（名前が黄色） */
	cheat = false;
	/** Sandbox の無敵 */
	god = false;
	/** ボスが追っている相手 */
	prey: Body | null = null;
	/** ボスの動く向き（1か-1） */
	way = Math.random() < 0.5 ? 1 : -1;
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
	/** 撃たずに砲身を振ったり回したりしている（あいさつ・休戦の合図）。オートスピンは数えない */
	get waving(): boolean {
		return this.quiet > 30 && this.twirl > 12;
	}
	/** 砲身の回り具合を数える（1フレームに1回） */
	trackTwirl(fire: boolean): void {
		let d = this.angle - this.lastAngle;
		d = Math.atan2(Math.sin(d), Math.cos(d));
		this.lastAngle = this.angle;
		this.twirl = this.twirl * 0.95 + (Math.abs(d) > 0.04 ? 1 : 0);
		this.quiet = fire ? 0 : this.quiet + 1;
	}
	/** 人でない戦車（ボス・閉じる戦車） */
	get npc(): boolean {
		return this.boss || this.closer;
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
		return this.def.statCap ?? STAT_MAX;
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
		// 新しい戦車の上限を超えた強化は戻して、振りなおせるポイントにする
		// （体当たり専用になれば砲の強化は0。Shuffle で上限10の戦車から7の戦車へ移ったときも）
		for (let i = 0; i < this.stats.length; i++)
			this.stats[i] = Math.min(this.stats[i], this.statMax(i));
		this.ports = this.def.barrels.map(() => 0);
		this.turrets = [];
		this.alpha = 1;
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
		const bk = this.def.boss;
		if (bk) {
			// 原作wiki：体力3000、体当たり40
			this.r = bk.r;
			this.maxHp = 3000;
			this.hp = Math.min(this.maxHp, this.maxHp * k);
			this.dmg = 40;
		}
		if (this.cd.length !== this.def.barrels.length) {
			this.cd = this.def.barrels.map(() => 0);
			this.recoil = this.def.barrels.map(() => 0);
			this.ports = this.def.barrels.map(() => 0);
		}
		const nt = this.def.auto ?? 0;
		if (this.turrets.length !== nt)
			this.turrets = Array.from({ length: nt }, (_, i) => ({
				a: (i / nt) * Math.PI * 2,
				cd: 0,
				pull: 0,
				on: false,
			}));
	}
	/** 自動砲台の中心（i 番目） */
	turretAt(i: number): { x: number; y: number; base: number } {
		const n = this.turrets.length;
		if (n === 1) return { x: this.x, y: this.y, base: 0 };
		const base = this.ring + (i / n) * Math.PI * 2;
		return {
			x: this.x + Math.cos(base) * this.r * 0.8,
			y: this.y + Math.sin(base) * this.r * 0.8,
			base,
		};
	}
	/** 透明になる戦車がいま見えているか（ほとんど消えていたら見えない） */
	get seen(): boolean {
		return this.alpha > 0.25;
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
	/** みんなへのお知らせ */
	notice?: (text: string) => void;
	/** 戦車の体が何かにぶつかった */
	rammed?: (t: Tank, target: Body) => void;
	/** 弾・ドローン・子分が倒された */
	shotDown?: (by: Tank, s: Shot) => void;
	/** 何かがダメージを受けた（確かめ用） */
	hurt?: (a: Body, b: Body, dmg: number) => void;
}

export class World {
	frame = 0;
	tanks: Tank[] = [];
	shapes: Shape[] = [];
	shots: Shot[] = [];
	guards: Guard[] = [];
	player: Tank | null = null;
	alphaWait = 0;
	/** アリーナが閉じている（だれも入れず、閉じる戦車が全員を倒す） */
	closing = false;
	/** チーム戦で1つのチームが順位表を占めているフレーム数 */
	holdT = 0;
	/** 次にボスが出るフレーム（原作wiki：サーバーが始まって45分後。倒されたら0〜45分後） */
	bossAt = 45 * 60 * 60;
	ev: WorldEvents = {};
	/** 戦場の半分の広さ（Sandbox は狭い） */
	size = HALF;
	/** 1対1の訓練場（CPUは乱戦の立ち回りをしない） */
	duel = false;
	/** モードごとのきまり */
	readonly rules: Rules;
	readonly teams: number;
	/** 迷路の壁（CELLS×CELLS、1が壁）。迷路でなければ null */
	readonly walls: Uint8Array | null;
	readonly bases: Base[];
	private grid = new Map<number, Body[]>();
	/** 迷路の道のり（ゴールの区画 → 各区画までの歩数） */
	private flows = new Map<number, Int16Array>();

	constructor(readonly mode: Mode = "ffa") {
		const m = MODES.find((o) => o.id === mode);
		this.teams = m?.teams ?? 0;
		this.bases = makeBases(mode);
		this.walls = m?.maze ? makeMaze() : null;
		if (this.walls) this.size = MAZE_HALF;
		this.guards = makeGuards(this.bases);
		this.rules = new Rules(this);
		this.rules.setup();
		// はじめから図形を並べておく
		for (let i = 0; i < 1500; i++) this.fillShapes(true);
	}

	// ───────── 壁と陣地 ─────────

	/** 何かを倒したのでなく入る経験値（Shuffle） */
	giveXp(t: Tank, v: number): void {
		const up = t.addScore(v);
		if (up > 0) this.ev.levelUp?.(t, t.level);
	}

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
				const bx = cx * CELL - MAZE_HALF;
				const by = cy * CELL - MAZE_HALF;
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
				const bx0 = cx * CELL - MAZE_HALF;
				const by0 = cy * CELL - MAZE_HALF;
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
			const p = {
				x: (cx + 0.5) * CELL - MAZE_HALF,
				y: (cy + 0.5) * CELL - MAZE_HALF,
			};
			// 見通せるいちばん先の区画を目指す
			if (step === 0 || this.clear(x, y, p.x, p.y, r)) best = p;
			else break;
		}
		return best;
	}

	/** その場所が side の陣地のまわり（margin だけ広げた範囲）か */
	nearBase(side: number, x: number, y: number, margin: number): boolean {
		const b = this.bases.find((o) => o.side === side);
		return (
			!!b &&
			x > b.x0 - margin &&
			x < b.x1 + margin &&
			y > b.y0 - margin &&
			y < b.y1 + margin
		);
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
			const S = this.size;
			const x = rand(-S + r + 60, S - r - 60);
			const y = rand(-S + r + 60, S - r - 60);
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
		const S = this.size;
		for (let i = 0; i < 16; i++) {
			let x: number;
			let y: number;
			if (home) {
				// チーム戦は自分の陣地から
				x = rand(home.x0 + 80, home.x1 - 80);
				y = rand(home.y0 + 80, home.y1 - 80);
			} else {
				const m = Math.min(450, S * 0.3);
				x = rand(-S + m, S - m);
				y = rand(-S + m, S - m);
				if (S > 1400 && Math.hypot(x, y) < NEST + 300) continue;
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
		t.shield = SHIELD;
		if (!this.tanks.includes(t)) this.tanks.push(t);
	}

	private count(type: ShapeType, nest: boolean): number {
		let n = 0;
		for (const s of this.shapes)
			if (!s.dead && s.type === type && s.nest === nest) n++;
		return n;
	}

	/** 図形を出す場所。null は巣の中に空きがないとき */
	private shapeSpot(
		r: number,
		nest: boolean,
		instant: boolean,
	): { x: number; y: number } | null {
		// 原作：どの戦車からも1000より離す。自分からは、見ている前にいきなり出ないよう700px
		const near = (x: number, y: number) =>
			!instant &&
			this.tanks.some(
				(t) =>
					!t.dead &&
					Math.hypot(t.x - x, t.y - y) <
						(t === this.player ? 700 : 1000 * UNIT),
			);
		let x = 0;
		let y = 0;
		for (let i = 0; i < 20; i++) {
			if (nest) {
				const a = rand(0, Math.PI * 2);
				const d = Math.sqrt(Math.random()) * NEST * 0.9;
				x = Math.cos(a) * d;
				y = Math.sin(a) * d;
				if (this.hitsWall(x, y, r)) continue;
			} else {
				const p = this.openSpot(
					r + 20,
					(px, py) => !this.rules.nest || Math.hypot(px, py) >= NEST + 100,
				);
				x = p.x;
				y = p.y;
				if (this.hitsWall(x, y, r)) continue;
			}
			if (!near(x, y)) return { x, y };
		}
		return nest || this.hitsWall(x, y, r) ? null : { x, y };
	}

	/**
	 * 図形が足りなければ1つ足す。突撃三角だけは減っても足さず、ほかの図形を足すときに
	 * 3%の確率でかわりに出す。原作は倒された図形のかわりが戦場のどこかに出て、突撃三角の
	 * 場所に当たるのが3%なので、倒した突撃三角はほかの図形が倒されるうちに少しずつ戻る。
	 */
	private fillShapes(instant = false): void {
		// 迷路は原作も1300個。狭い戦場は少なめ（Sandbox は1人12.5個）
		const k = this.walls ? 1.3 : this.rules.shapeK();
		const nestOk = this.rules.nest;
		let crashers = 0;
		for (const s of this.shapes) if (!s.dead && s.crasher) crashers++;
		for (const [type, nest, max] of SHAPE_CAP) {
			if (nest && !nestOk) continue;
			if (this.count(type, nest) >= Math.floor(max * k + 0.5)) continue;
			const crash =
				nestOk && crashers < CRASHERS * k && (instant || Math.random() < 0.03);
			// 大きい突撃三角は原作と同じ2割
			const s = crash
				? new Shape(Math.random() < 0.2 ? "bigcrasher" : "crasher", true)
				: new Shape(type, nest);
			const p = this.shapeSpot(s.r, s.nest, instant);
			if (!p) return;
			s.x = p.x;
			s.y = p.y;
			s.grow = instant ? 1 : 0;
			this.shapes.push(s);
			return;
		}
		// 大きい五角形：巣に ALPHAS 個まで、1分おきに1つ出る
		if (this.alphaWait > 0) this.alphaWait--;
		else if (
			nestOk &&
			this.shapes.filter((s) => s.type === "alpha" && !s.dead).length < ALPHAS
		) {
			const s = new Shape("alpha", true);
			const lim = NEST - s.r;
			for (let i = 0; i < 20; i++) {
				const a = rand(0, Math.PI * 2);
				const d = Math.sqrt(Math.random()) * lim * 0.8;
				const x = Math.cos(a) * d;
				const y = Math.sin(a) * d;
				if (this.hitsWall(x, y, s.r)) continue;
				if (
					this.shapes.some(
						(o) =>
							o.type === "alpha" &&
							!o.dead &&
							Math.hypot(o.x - x, o.y - y) < o.r + s.r,
					)
				)
					continue;
				s.x = x;
				s.y = y;
				s.grow = instant ? 1 : 0;
				this.shapes.push(s);
				break;
			}
			this.alphaWait = instant ? 0 : 60 * 60;
		}
	}

	// ───────── 1フレーム ─────────

	step(): void {
		this.frame++;
		this.stepBosses();
		this.checkClose();
		this.rules.step();
		for (const t of this.tanks) if (t.closer && !t.dead) this.thinkCloser(t);
		for (const t of this.tanks) if (!t.dead) this.stepTank(t);
		for (const s of this.shapes) if (!s.dead) this.stepShape(s);
		for (const s of this.shots) if (!s.dead) this.stepShot(s);
		for (const g of this.guards) this.stepGuard(g);
		this.collide();
		if (this.walls) {
			for (const t of this.tanks) if (!t.dead && !t.closer) this.pushOut(t);
			// 原作：突撃三角は迷路の壁を通りぬける
			for (const s of this.shapes) if (!s.dead && !s.crasher) this.pushOut(s);
			// 原作：陣地のドローンも迷路の壁に当たると消える
			for (const g of this.guards)
				if (!g.dead && this.hitsWall(g.x, g.y, g.r)) this.kill(g, null);
			// 原作：ドローン・群れ・子分は迷路の壁に当たると消える
			for (const s of this.shots)
				if (!s.dead && s.droneLike && this.hitsWall(s.x, s.y, s.r))
					this.kill(s, null);
		}
		this.rules.after();
		// 原作：敵の弾・ドローン・罠は陣地に入ると消える（戦車は入れる。追い払うのは陣地のドローン）
		if (this.bases.length)
			for (const s of this.shots) {
				if (s.dead) continue;
				const b = this.baseAt(s.x, s.y);
				if (b >= 0 && b !== s.owner.side && !s.owner.closer) this.kill(s, null);
			}
		this.reap();
		this.fillShapes();
	}

	/** 陣地のドローン：範囲に入った敵の戦車を追い、いなければ持ち場のまわりを回る */
	private stepGuard(g: Guard): void {
		if (g.dead) {
			if (g.deadT >= GUARD.respawn) g.reset();
			return;
		}
		if (g.hitT > 0) g.hitT--;
		const inRange = (t: Tank) =>
			!t.dead &&
			t.shield <= 0 &&
			// 図形のボスと閉じる戦車は狙わない（原作wiki）
			!t.def.boss?.polygon &&
			!t.closer &&
			t.team !== g.team &&
			this.nearBase(g.side, t.x, t.y, GUARD.reach) &&
			Math.hypot(t.x - g.ax, t.y - g.ay) < GUARD.range;
		if (!g.target || !inRange(g.target)) {
			g.target = null;
			let bd = Number.POSITIVE_INFINITY;
			for (const t of this.tanks) {
				if (!inRange(t)) continue;
				const d = Math.hypot(t.x - g.x, t.y - g.y);
				if (d < bd) {
					bd = d;
					g.target = t;
				}
			}
		}
		let tx: number;
		let ty: number;
		let want = GUARD.speed;
		const t = g.target;
		if (t) {
			// 行き先を読む
			const lead = Math.min(30, Math.hypot(t.x - g.x, t.y - g.y) / GUARD.speed);
			tx = t.x + t.vx * lead;
			ty = t.y + t.vy * lead;
		} else {
			g.slot += 0.012;
			tx = g.ax + Math.cos(g.slot) * g.orbit;
			ty = g.ay + Math.sin(g.slot) * g.orbit;
			want *= Math.min(1, Math.hypot(tx - g.x, ty - g.y) / 120) * 0.5;
		}
		const a = Math.atan2(ty - g.y, tx - g.x);
		g.vx = g.vx * FRICTION + Math.cos(a) * want * (1 - FRICTION);
		g.vy = g.vy * FRICTION + Math.sin(a) * want * (1 - FRICTION);
		g.x += g.vx;
		g.y += g.vy;
		if (Math.hypot(g.vx, g.vy) > 0.4) g.angle = Math.atan2(g.vy, g.vx);
		const lim = this.size - g.r;
		g.x = Math.max(-lim, Math.min(lim, g.x));
		g.y = Math.max(-lim, Math.min(lim, g.y));
	}

	// ───────── アリーナの終わり ─────────

	/**
	 * アリーナが閉じるか調べる（原作wiki）。
	 * 迷路はサーバーが始まって5時間。チーム戦は1つのチームが順位表を長く占めたら。
	 * FFA は全員のスコアの合計が大きくなったら。どちらも数字は原作でもはっきりしないので、
	 * 原作の記録（FFA 6.16m、2 Teams 8.23m）が出せるくらい長く続くように、合計12m・10分にした。
	 */
	private checkClose(): void {
		if (this.closing || this.rules.ownClose) return;
		const alive = this.tanks.filter((t) => !t.dead && !t.npc);
		let close = false;
		if (this.walls && this.frame >= 5 * 60 * 60 * 60) close = true;
		else if (this.teams) {
			const top = [...alive].sort((a, b) => b.score - a.score).slice(0, 10);
			const one = top.length >= 4 && top.every((t) => t.side === top[0].side);
			this.holdT = one ? this.holdT + 1 : 0;
			if (this.holdT > 10 * 60 * 60) close = true;
		} else if (!this.walls) {
			const sum = alive.reduce((a, t) => a + t.score, 0);
			if (sum >= 12e6) close = true;
		}
		if (close) this.closeArena();
	}

	/** アリーナを閉じる：お知らせを出し、閉じる戦車を端から出す（16体まで） */
	closeArena(): void {
		if (this.closing) return;
		this.closing = true;
		this.ev.notice?.("Arena closed: No players can join");
		const alive = this.tanks.filter((t) => !t.dead && !t.npc).length;
		const n = Math.min(16, Math.max(4, Math.ceil(alive / 2)));
		for (let i = 0; i < n; i++) {
			const t = new Tank(CLOSER.name, "#ffe066", false);
			t.closer = true;
			t.addScore(scoreFor(MAX_LEVEL));
			t.setDef(CLOSER.id);
			t.hp = t.maxHp;
			t.shield = 0;
			const a = (i / n) * Math.PI * 2;
			const S = this.size;
			const R = S * 1.35;
			t.x = Math.max(-S, Math.min(S, Math.cos(a) * R));
			t.y = Math.max(-S, Math.min(S, Math.sin(a) * R));
			t.bornAt = this.frame;
			this.tanks.push(t);
		}
	}

	/** 閉じる戦車が残っている戦車をすべて倒したか */
	get closed(): boolean {
		return this.closing && this.tanks.every((t) => t.dead || t.npc);
	}

	/** 閉じる戦車：いちばん近い戦車を追って撃つ。いなければ回る */
	private thinkCloser(t: Tank): void {
		let best: Tank | null = null;
		let bd = Number.POSITIVE_INFINITY;
		for (const o of this.tanks) {
			if (o.dead || o.closer) continue;
			const d = Math.hypot(o.x - t.x, o.y - t.y);
			if (d < bd) {
				bd = d;
				best = o;
			}
		}
		if (!best) {
			t.firing = false;
			t.autoSpin = true;
			t.moveX = t.moveY = 0;
			return;
		}
		t.autoSpin = false;
		t.aimX = best.x;
		t.aimY = best.y;
		t.firing = bd < 900;
		const dx = best.x - t.x;
		const dy = best.y - t.y;
		const dl = Math.hypot(dx, dy) || 1;
		t.moveX = dx / dl;
		t.moveY = dy / dl;
	}

	// ───────── ボス ─────────

	/** ボスを出し、動かす。迷路には出ない（原作wiki） */
	private stepBosses(): void {
		const live = this.tanks.filter((t) => t.boss && !t.dead);
		if (!live.length && !this.walls && this.frame >= this.bossAt) {
			this.bossAt = Number.POSITIVE_INFINITY;
			this.spawnBoss();
		}
		for (const t of live) this.thinkBoss(t);
	}

	spawnBoss(id?: string): Tank {
		const ids = BOSSES.map((b) => b.id);
		const def = TANK[id ?? ids[Math.floor(Math.random() * ids.length)]];
		const t = new Tank(def.name, def.boss?.color ?? "#999", false);
		t.boss = true;
		t.addScore(scoreFor(MAX_LEVEL));
		t.setDef(def.id);
		t.hp = t.maxHp;
		const p = this.openSpot(t.r + 60, (x, y) => Math.hypot(x, y) > NEST + 400);
		t.x = p.x;
		t.y = p.y;
		t.bornAt = this.frame;
		t.shield = 0;
		this.tanks.push(t);
		this.ev.notice?.(`The ${def.name} has spawned!`);
		return t;
	}

	/**
	 * ボスの考え。Lv15以上の戦車か、手を出してきた戦車のうちいちばん近いものを、見えなくなるまで追う。
	 * 相手がいなければ決まった道を回る。体当たりのボスと灰色のボスは、戦車がいなければ図形を狙う。
	 */
	private thinkBoss(t: Tank): void {
		const bk = t.def.boss;
		if (!bk) return;
		const view = 1300;
		const provoked = t.calm < 30 * 60 ? t.lastBy : null;
		const ok = (o: Body) =>
			!o.dead &&
			Math.hypot(o.x - t.x, o.y - t.y) < view &&
			(!(o instanceof Tank) ||
				(!o.boss &&
					o.seen &&
					o.shield <= 0 &&
					(o.level >= 15 || o === provoked)));
		if (t.prey && !ok(t.prey)) t.prey = null;
		if (!t.prey || t.prey instanceof Shape) {
			let bd = view;
			for (const o of this.tanks) {
				if (o === t || !ok(o)) continue;
				const d = Math.hypot(o.x - t.x, o.y - t.y);
				if (d < bd) {
					bd = d;
					t.prey = o;
				}
			}
		}
		if (!t.prey && !bk.polygon) {
			let bd = view;
			for (const b of this.near(t.x, t.y, view))
				if (b instanceof Shape && !b.dead) {
					const d = Math.hypot(b.x - t.x, b.y - t.y);
					if (d < bd) {
						bd = d;
						t.prey = b;
					}
				}
		}
		const p = t.prey;
		let gx: number;
		let gy: number;
		if (p) {
			t.aimX = p.x;
			t.aimY = p.y;
			t.firing = true;
			const d = Math.hypot(p.x - t.x, p.y - t.y);
			// 体当たりのボスはまっすぐ突っこむ。ほかはある程度まで近づく
			const keep = bk.path === "ram" ? 0 : 380;
			gx = d > keep ? p.x : t.x;
			gy = d > keep ? p.y : t.y;
		} else {
			t.firing = false;
			const a = Math.atan2(t.y, t.x) + t.way * 0.15;
			const R =
				bk.path === "nest"
					? NEST + 260
					: bk.path === "edge"
						? this.size - 260
						: Math.hypot(t.x, t.y);
			gx = Math.cos(a) * R;
			gy = Math.sin(a) * R;
			t.aimX = gx;
			t.aimY = gy;
		}
		t.autoSpin = !!bk.spin;
		t.autoFire = !!bk.spin && !!p;
		const dx = gx - t.x;
		const dy = gy - t.y;
		const dl = Math.hypot(dx, dy);
		t.moveX = dl > 20 ? dx / dl : 0;
		t.moveY = dl > 20 ? dy / dl : 0;
	}

	private stepTank(t: Tank): void {
		const n = t.n;
		const def = t.def;
		// 移動：原作は1ティックごとに入力の向きへ加速し、速さが1割へる。だから止まるまで少しすべる
		let mx = t.moveX;
		let my = t.moveY;
		const ml = Math.hypot(mx, my);
		if (ml > 1) {
			mx /= ml;
			my /= ml;
		}
		const acc = n.speed * (def.speed ?? 1) * (1 - FRICTION);
		t.vx = t.vx * FRICTION + mx * acc;
		t.vy = t.vy * FRICTION + my * acc;
		t.x += t.vx;
		t.y += t.vy;
		// 壁（閉じる戦車は外から入ってくる）
		const lim = this.size - t.r + (t.closer ? 800 : 0);
		if (Math.abs(t.x) > lim) {
			t.x = Math.sign(t.x) * lim;
			t.vx = 0;
		}
		if (Math.abs(t.y) > lim) {
			t.y = Math.sign(t.y) * lim;
			t.vy = 0;
		}

		// 向き
		// 原作：自動回転は1秒に1ラジアン。撃つのは自動射撃だけ
		if (t.autoSpin) {
			t.angle += 1 / 60;
			// 狙う点もいっしょに回す（ドローンも回る）
			const d = Math.hypot(t.aimX - t.x, t.aimY - t.y);
			t.aimX = t.x + Math.cos(t.angle) * d;
			t.aimY = t.y + Math.sin(t.angle) * d;
		} else t.angle = Math.atan2(t.aimY - t.y, t.aimX - t.x);

		// 回復：ふだんは少しずつ、30秒当たらないと一気に（1秒に最大体力の10%）
		t.calm++;
		// ボスは1秒に0.1%（原作wiki）
		const reg = (t.boss ? 0.001 : n.regen) + (t.calm > 30 * 60 ? 0.1 : 0);
		t.hp = Math.min(t.maxHp, t.hp + (t.maxHp * reg) / 60);
		if (t.hitT > 0) t.hitT--;

		const fire = t.firing || t.autoFire;
		t.trackTwirl(fire);
		if (t.shield > 0) {
			t.shield--;
			if ((fire || t.repel) && this.frame - t.bornAt > 30) t.shield = 0;
		}

		// 透明になる戦車：撃つ・動くと見えてきて、じっとしていると消えていく（原作は1ティックごとの量）
		const inv = def.invis;
		if (inv) {
			if (fire) t.alpha += inv.shoot / TICK;
			if (ml > 0.1) t.alpha += inv.move / TICK;
			t.alpha = Math.max(0, Math.min(1, t.alpha - inv.rate / TICK));
		} else t.alpha = 1;

		// 砲
		def.barrels.forEach((b, i) => {
			t.recoil[i] *= 0.78;
			const R = n.reload * (b.reload ?? 1);
			const kind = b.kind ?? "bullet";
			// ドローンと子分は撃たなくても上限まで出し続ける。群れは撃っているときだけ
			const always = kind === "drone" || kind === "minion";
			if (b.max !== undefined && t.ports[i] >= b.max) {
				t.cd[i] = Math.max(t.cd[i] - 1, (b.delay ?? 0) * R);
				return;
			}
			// 右の砲は右クリックで撃つ（CPUはふつうに撃つときに撃つ）
			const pull =
				b.trigger === "right"
					? t.repel || (t.bot && fire)
					: b.trigger === "left"
						? fire && !(t.repel && !t.bot && !t.firing)
						: fire;
			if (pull || always) {
				t.cd[i] -= 1;
				if (t.cd[i] <= 0) {
					t.cd[i] += R;
					this.fire(t, b, i);
				}
			} else t.cd[i] = Math.max(t.cd[i] - 1, (b.delay ?? 0) * R);
		});
		if (t.turrets.length) this.stepTurrets(t, fire);
	}

	/** ドローン・子分を上限まで一度に出す（訓練場で出しきった状態から始めるため） */
	fillDrones(t: Tank): void {
		t.def.barrels.forEach((b, i) => {
			const kind = b.kind ?? "bullet";
			if ((kind !== "drone" && kind !== "minion") || b.max === undefined)
				return;
			while (t.ports[i] < b.max) this.fire(t, b, i);
			t.cd[i] = 0;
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

	/**
	 * 弾を1つ出す（原作の Barrel.shoot と Bullet）。
	 * - 向きは ±5度×ばらつき。戦車は 反動×2 だけ後ろへ押される
	 * - 速さは (20 + 3×弾の速さ) × 倍率。撃った直後は +30 で、だんだん本来の速さへ落ちる
	 * - 罠は半分の速さ+30で出て、すぐ止まる。ドローンは3分の1の速さで出る
	 */
	private fire(t: Tank, b: Barrel, i: number): void {
		const n = t.n;
		const m = this.muzzle(t, b);
		const sc = b.scatter ?? 1;
		const a = m.a + (Math.random() - 0.5) * ((Math.PI / 180) * 10 * sc);
		const kind = b.kind ?? "bullet";
		const kick = (b.recoil ?? 1) * 2 * VEL;
		t.vx -= Math.cos(a) * kick;
		t.vy -= Math.sin(a) * kick;
		t.recoil[i] = 1;

		const s = new Shot(kind, t);
		s.port = i;
		s.defId = t.defId;
		s.r = b.w * t.r * 0.5 * (b.size ?? 1);
		if (kind === "minion") s.r *= 1.2;
		s.x = m.x - Math.cos(m.a) * s.r;
		s.y = m.y - Math.sin(m.a) * s.r;
		s.hp = s.maxHp = n.bulletHp * (b.pen ?? 1);
		s.dmg = n.bulletDmg * (b.dmg ?? 1);
		s.absorb = b.abs ?? 1;
		s.push = (7 / 3 + t.stats[5]) * (b.dmg ?? 1) * s.absorb;
		s.angle = s.dir = a;
		const acc = n.bulletAcc * (b.spd ?? 1);
		s.speed = acc * VEL;
		let v0 = acc + 30 - Math.random() * sc;
		s.life = BULLET_LIFE * (b.life ?? 1);
		if (kind === "trap") {
			v0 = acc / 2 + 30 - Math.random() * sc;
			s.speed = 0;
			s.angle = Math.random() * Math.PI * 2;
		} else if (isDroneKind(kind)) {
			v0 /= 3;
			s.push = 4;
			s.ctl = b.ctl ?? true;
			s.life =
				kind === "swarm"
					? 105 * TICK * (b.life ?? 1)
					: Number.POSITIVE_INFINITY;
			t.drones++;
			t.ports[i]++;
		} else if (kind === "skimmer") {
			// 右クリック・Shift で撃つと逆に回る
			s.spin = ((t.repel ? -1 : 1) * 0.1) / TICK;
		} else if (kind === "rocket" || kind === "glider" || kind === "firework") {
			s.cd = n.reload;
		}
		s.vx = Math.cos(a) * v0 * VEL;
		s.vy = Math.sin(a) * v0 * VEL;
		this.shots.push(s);
		this.ev.shot?.(t, b);
	}

	/** 屍術車の四角形のドローン（倒した四角形がなる） */
	private makeSquare(t: Tank, r: number): Shot {
		const n = t.n;
		const d = new Shot("drone", t);
		d.r = r;
		d.square = true;
		d.defId = t.defId;
		// 原作wiki：四角のドローンは体力 4(+3)、威力 11.76(+5.04)、速さ0.76倍
		d.speed = n.bulletAcc * 0.76 * VEL;
		d.hp = d.maxHp = n.bulletHp * 2;
		d.dmg = n.bulletDmg * 1.68;
		d.push = 4;
		d.life = Number.POSITIVE_INFINITY;
		this.shots.push(d);
		t.drones++;
		return d;
	}

	/**
	 * 自動砲台（原作の AutoTurret）。いちばん近い敵か図形を、動きを読んで狙って撃つ。
	 * Auto 3・Auto 5 の小さい砲台は台座がゆっくり回り、それぞれ自分の向きから左右90度までしか狙わない。
	 * 持ち主が撃っているときは、その向きに入っていればカーソルを狙う。
	 */
	private stepTurrets(t: Tank, fire: boolean): void {
		const n = t.n;
		const mini = t.turrets.length > 1;
		// 砲のない戦車（Auto 3・Auto 5・Auto Smasher）は砲台をカーソルで操れる
		const steer = t.def.barrels.length === 0;
		// 原作wiki：Auto 3 の砲台は左右60度まで、Auto 5 は90度まで
		const arc = t.turrets.length === 3 ? 0.5 : 0;
		// 原作wiki：威力は Auto 3 が0.5、Auto 5 が0.4、Auto Smasher が0.45、ほかは0.3
		const tdmg =
			t.turrets.length === 3
				? 0.5
				: t.turrets.length === 5
					? 0.4
					: t.def.spike
						? 0.45
						: 0.3;
		// 持ち主を最近撃ってきた相手
		const foe = t.calm < 120 && t.lastBy && !t.lastBy.dead ? t.lastBy : null;
		t.ring += 0.01 / TICK;
		const range = 1700 * UNIT;
		const acc = n.bulletAcc * 1.2;
		const avg = bulletDist(acc, 40) / 40;
		t.turrets.forEach((tu, i) => {
			tu.pull *= 0.78;
			const p = t.turretAt(i);
			const inArc = (x: number, y: number) => {
				if (!mini) return true;
				const d = Math.atan2(y - p.y, x - p.x) - p.base;
				return Math.cos(d) > arc;
			};
			let ax: number | null = null;
			let ay = 0;
			if (steer && (fire || t.repel)) {
				const k = t.repel ? -1 : 1;
				const x = p.x + (t.aimX - p.x) * k;
				const y = p.y + (t.aimY - p.y) * k;
				if (inArc(x, y)) {
					ax = x;
					ay = y;
				}
			}
			if (ax === null) {
				// 原作wiki：戦車を図形より先に狙う。持ち主を撃ってきた相手がいればそれを狙う
				let best: Body | null = null;
				let bd = range;
				let tank = false;
				const look = (b: Body) => {
					if (b.dead || b.team === t.team) return;
					if (b instanceof Tank && (b.shield > 0 || !b.seen)) return;
					const isTank = b instanceof Tank;
					if (tank && !isTank) return;
					// ボスの砲台も、Lv15より下の戦車は手を出されないかぎり撃たない
					if (
						t.boss &&
						b instanceof Tank &&
						(b.boss || (b.level < 15 && b !== t.lastBy))
					)
						return;
					const d = Math.hypot(b.x - p.x, b.y - p.y);
					if (d > range || !inArc(b.x, b.y) || !this.clear(p.x, p.y, b.x, b.y))
						return;
					if ((isTank && !tank) || d < bd) {
						bd = d;
						best = b;
						tank = isTank;
					}
				};
				if (foe) look(foe);
				if (!best) {
					for (const o of this.tanks) look(o);
					if (!tank)
						for (const b of this.near(p.x, p.y, range))
							if (b instanceof Shape) look(b);
				}
				const tg = best as Body | null;
				if (tg) {
					const time = bd / avg;
					ax = tg.x + tg.vx * time;
					ay = tg.y + tg.vy * time;
				}
			}
			tu.on = ax !== null;
			if (ax === null) {
				// 狙う相手がいないときはゆっくり回る
				tu.a = mini ? p.base : tu.a + 0.01 / TICK;
				tu.cd = Math.max(0, tu.cd - 1);
				return;
			}
			tu.a = Math.atan2(ay - p.y, ax - p.x);
			tu.cd -= 1;
			if (tu.cd > 0) return;
			tu.cd += n.reload;
			tu.pull = 1;
			this.subShot(t, p.x, p.y, tu.a, TURRET.len * t.r, TURRET.w * t.r * 0.5, {
				dmg: tdmg,
				pen: 1,
				spd: 1.2,
			});
			const kick = 0.3 * 2 * VEL;
			t.vx -= Math.cos(tu.a) * kick;
			t.vy -= Math.sin(tu.a) * kick;
		});
	}

	/** 戦車以外（砲台・子分・回転弾・ロケット）から出る弾 */
	private subShot(
		t: Tank,
		x: number,
		y: number,
		a0: number,
		len: number,
		r: number,
		o: {
			dmg: number;
			pen: number;
			spd: number;
			life?: number;
			scatter?: number;
		},
	): Shot {
		const n = t.n;
		const sc = o.scatter ?? 1;
		const a = a0 + (Math.random() - 0.5) * ((Math.PI / 180) * 10 * sc);
		const s = new Shot("bullet", t);
		s.r = r;
		s.x = x + Math.cos(a0) * (len - r);
		s.y = y + Math.sin(a0) * (len - r);
		s.hp = s.maxHp = n.bulletHp * o.pen;
		s.dmg = n.bulletDmg * o.dmg;
		s.push = (7 / 3 + t.stats[5]) * o.dmg;
		s.angle = s.dir = a;
		const acc = n.bulletAcc * o.spd;
		s.speed = acc * VEL;
		const v0 = (acc + 30 - Math.random() * sc) * VEL;
		s.vx = Math.cos(a) * v0;
		s.vy = Math.sin(a) * v0;
		s.life = BULLET_LIFE * (o.life ?? 1);
		this.shots.push(s);
		return s;
	}

	private stepShape(s: Shape): void {
		if (s.grow < 1) s.grow = Math.min(1, s.grow + 0.05);
		if (s.hitT > 0) s.hitT--;
		// 30秒当たらないと、1秒に最大体力の10%ずつ戻る
		s.calm++;
		if (s.calm > 30 * 60 && s.hp < s.maxHp)
			s.hp = Math.min(s.maxHp, s.hp + (s.maxHp * 0.1) / 60);
		s.angle += s.spin;
		if (s.crasher) {
			// 突撃三角：巣のまわりで見つけた戦車を、離れすぎるか、どちらかが倒れるまで追う（巣の外へも出る）
			const c = s.chase;
			// 原作は見える範囲2000で見つけ、その√2倍より離れると追うのをやめる
			const view = 2000 * UNIT;
			if (
				c &&
				(c.dead ||
					!this.tanks.includes(c) ||
					Math.hypot(c.x - s.x, c.y - s.y) > view * Math.SQRT2)
			)
				s.chase = null;
			if (!s.chase) {
				let bd = view;
				for (const t of this.tanks) {
					if (t.dead || !t.seen || t.shield > 0) continue;
					const d = Math.hypot(t.x - s.x, t.y - s.y);
					if (d < bd) {
						bd = d;
						s.chase = t;
					}
				}
			}
			const tgt = s.chase;
			// 原作は1ティックに 2.602（大きいのは 2.64）ずつ加速し、最高速はその10倍
			const top = (10 * (s.type === "crasher" ? 2.602 : 2.64) * VEL) / FRICTION;
			if (tgt) {
				const a = Math.atan2(tgt.y - s.y, tgt.x - s.x);
				s.vx += Math.cos(a) * top * (1 - FRICTION);
				s.vy += Math.sin(a) * top * (1 - FRICTION);
				s.angle = a;
				s.spin = 0;
			} else {
				// 何もいなければ巣のまわりを回る。離れていたら巣へ戻る
				const d = Math.hypot(s.x, s.y);
				if (d > NEST) s.drift = Math.atan2(-s.y, -s.x);
				else s.drift += s.turn * 4;
				s.vx += Math.cos(s.drift) * 0.6 * (1 - FRICTION);
				s.vy += Math.sin(s.drift) * 0.6 * (1 - FRICTION);
				if (!s.spin) s.spin = 0.01;
			}
		} else {
			s.drift += s.turn;
			s.vx += Math.cos(s.drift) * 0.08 * (1 - FRICTION);
			s.vy += Math.sin(s.drift) * 0.08 * (1 - FRICTION);
		}
		s.vx *= FRICTION;
		s.vy *= FRICTION;
		s.x += s.vx;
		s.y += s.vy;
		if (s.crasher) {
			const lim = this.size - s.r;
			s.x = Math.max(-lim, Math.min(lim, s.x));
			s.y = Math.max(-lim, Math.min(lim, s.y));
		} else if (s.nest) {
			// 巣の図形は巣から出ない
			const d = Math.hypot(s.x, s.y);
			const lim = NEST - s.r * (s.type === "alpha" ? 1 : 0.2);
			if (d > lim) {
				s.x *= lim / d;
				s.y *= lim / d;
				s.drift = Math.atan2(-s.y, -s.x);
			}
		} else {
			const lim = this.size - s.r;
			s.x = Math.max(-lim, Math.min(lim, s.x));
			s.y = Math.max(-lim, Math.min(lim, s.y));
			// 巣には入らない
			const d = Math.hypot(s.x, s.y);
			if (this.rules.nest && d < NEST + s.r) {
				s.x *= (NEST + s.r) / d;
				s.y *= (NEST + s.r) / d;
			}
		}
	}

	private stepShot(s: Shot): void {
		if (s.hitT > 0) s.hitT--;
		s.age++;
		s.pull *= 0.78;
		const o = s.owner;
		// 進化したら、前の砲身から出たドローンは消える
		if (s.droneLike && s.defId !== o.defId && !(s.square && o.def.convert)) {
			this.kill(s, null);
			return;
		}
		if (s.droneLike) {
			this.stepDrone(s);
			s.life--;
			if (s.life <= 0) this.kill(s, null);
			return;
		}
		// 弾・罠・回転弾・ロケット：本来の速さへ戻りながら進む（罠は止まる）
		s.vx = s.vx * FRICTION + Math.cos(s.dir) * s.speed * (1 - FRICTION);
		s.vy = s.vy * FRICTION + Math.sin(s.dir) * s.speed * (1 - FRICTION);
		s.x += s.vx;
		s.y += s.vy;
		s.life--;
		if (s.kind === "skimmer") this.stepSkimmer(s);
		else if (s.kind === "rocket") this.stepRocket(s);
		else if (s.kind === "glider") this.stepGlider(s);
		else if (s.kind === "firework") this.stepFirework(s);
		if (
			s.life <= 0 ||
			Math.abs(s.x) > this.size + 200 ||
			Math.abs(s.y) > this.size + 200 ||
			(!s.owner.closer && this.hitsWall(s.x, s.y, s.r * 0.6))
		)
			this.kill(s, null);
	}

	/** 回転弾（Skimmer）：回りながら左右の砲から弾をまく */
	private stepSkimmer(s: Shot): void {
		s.angle += s.spin;
		s.cd -= 1;
		if (s.cd > 0) return;
		const o = s.owner;
		// 原作wiki：6ティックごと、耐久0.4
		s.cd += o.n.reload * 0.4;
		s.pull = 1;
		for (const a of [s.angle, s.angle + Math.PI])
			this.subShot(o, s.x, s.y, a, s.r * 1.4, 21 * UNIT, {
				dmg: 0.6,
				pen: 0.4,
				spd: 1.1,
				life: 0.25,
			});
	}

	/** ロケット（Rocketeer）：少ししてから後ろの砲を連射し、その反動で前へ加速する */
	private stepRocket(s: Shot): void {
		s.angle = s.dir;
		s.cd -= 1;
		if (s.cd > 0) return;
		const o = s.owner;
		// 原作wiki：3ティックごと
		s.cd += o.n.reload * 0.2;
		s.pull = 1;
		const back = s.dir + Math.PI;
		const b = this.subShot(o, s.x, s.y, back, s.r * 1.4, 18 * UNIT, {
			dmg: 0.6,
			pen: 0.3,
			spd: 1.5,
			life: 0.1,
			scatter: 5,
		});
		const kick = 3.3 * 2 * VEL;
		s.vx -= Math.cos(b.dir) * kick;
		s.vy -= Math.sin(b.dir) * kick;
	}

	/** Glider の弾：少ししてから後ろの2本（35度ひらく）を撃ち、その反動で進む */
	private stepGlider(s: Shot): void {
		s.angle = s.dir;
		s.cd -= 1;
		if (s.cd > 0) return;
		const o = s.owner;
		// 原作wiki：11ティックごと、速さ0.5・耐久0.6・威力0.6
		s.cd += o.n.reload * (11 / 15);
		s.pull = 1;
		for (const k of [-1, 1]) {
			const back = s.dir + Math.PI + k * ((17.5 * Math.PI) / 180);
			const b = this.subShot(o, s.x, s.y, back, s.r * 1.4, 18 * UNIT, {
				dmg: 0.6,
				pen: 0.6,
				spd: 0.5,
				life: 0.3,
			});
			const kick = 1.5 * 2 * VEL;
			s.vx -= Math.cos(b.dir) * kick;
			s.vy -= Math.sin(b.dir) * kick;
		}
	}

	/** Firework の弾：後ろの砲で進み、持ち主が右クリックすると24個に割れる */
	private stepFirework(s: Shot): void {
		s.angle += 0.02;
		const o = s.owner;
		let burst = o.repel && !o.dead;
		// CPUは敵の戦車の近くで割る
		if (o.bot && !burst)
			burst = this.tanks.some(
				(t) =>
					!t.dead &&
					t.team !== o.team &&
					Math.hypot(t.x - s.x, t.y - s.y) < 220,
			);
		if (burst && s.age > 20) {
			// 原作wiki：4重の輪（速さ0.2・0.4・0.6・0.8倍）に6個ずつ
			for (let ring = 0; ring < 4; ring++)
				for (let i = 0; i < 6; i++) {
					const a = s.angle + ((i + ring / 2) / 6) * Math.PI * 2;
					this.subShot(o, s.x, s.y, a, s.r * 0.5, s.r * 0.35, {
						dmg: 0.5,
						pen: 0.5,
						spd: 0.2 * (ring + 1),
						life: 0.5,
						scatter: 0,
					});
				}
			this.kill(s, null);
			return;
		}
		s.cd -= 1;
		if (s.cd > 0) return;
		s.cd += o.n.reload * 0.3;
		s.pull = 1;
		const b = this.subShot(o, s.x, s.y, s.dir + Math.PI, s.r * 1.4, 18 * UNIT, {
			dmg: 0.3,
			pen: 0.3,
			spd: 0.5,
			life: 0.1,
			scatter: 3,
		});
		const kick = 1.2 * 2 * VEL;
		s.vx -= Math.cos(b.dir) * kick;
		s.vy -= Math.sin(b.dir) * kick;
	}

	/**
	 * ドローンの動き（原作の Drone）。いつも狙う方へ全力で加速し、慣性で行き過ぎては戻る。
	 * - 撃っている間（クリック・自動射撃）：カーソルへ向かい、そのまわりに群がる
	 * - 離す（右クリック・Shift）：カーソルから遠ざかる
	 * - 何もしていない・自分で動くドローン：戦車の近くの敵や図形を襲う。いなければ戦車のまわりを回る
	 * 子分（Factory）はカーソルに近づきすぎず、まわりを回りながら撃つ。離すと外を向いて外へ撃つ。
	 */
	private stepDrone(s: Shot): void {
		const o = s.owner;
		let tx: number;
		let ty: number;
		let mode: "go" | "away" | "hunt" | "orbit";
		const held = s.ctl && (o.firing || o.autoFire || o.repel);
		if (held && o.repel) {
			tx = o.aimX;
			ty = o.aimY;
			mode = "away";
		} else if (held) {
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
				// 子分は少し離れて回る（原作wiki）
				const rr = o.r * (s.kind === "minion" ? 5 : 3.2);
				tx = o.x + Math.cos(s.slot) * rr;
				ty = o.y + Math.sin(s.slot) * rr;
				mode = "orbit";
			}
		}
		const toA = Math.atan2(ty - s.y, tx - s.x);
		const dl = Math.hypot(tx - s.x, ty - s.y);
		let move = toA;
		let want = s.speed;
		if (mode === "away") move = toA + Math.PI;
		else if (mode === "orbit") want *= Math.min(1, dl / 90) * 0.5;
		// 子分の向き。原作では離す（右クリック）とカーソルと逆を向き、外へ撃つ
		const face = s.kind === "minion" && mode === "away" ? toA + Math.PI : toA;
		if (s.kind === "minion" && mode !== "orbit") {
			// 原作：向きへ進むが、カーソルとの距離が 800 より近ければ横へ回り、その 1/√7 より近ければ向きと逆へ動く
			const F = 800 * UNIT;
			move = face;
			if (dl < F / Math.sqrt(7)) move = face + Math.PI;
			else if (dl < F) move = face + Math.PI / 2;
		}
		s.vx = s.vx * FRICTION + Math.cos(move) * want * (1 - FRICTION);
		s.vy = s.vy * FRICTION + Math.sin(move) * want * (1 - FRICTION);
		s.x += s.vx;
		s.y += s.vy;
		if (s.kind === "minion") {
			s.angle = face;
			if (mode !== "orbit") this.minionFire(s);
		} else if (Math.hypot(s.vx, s.vy) > 0.4) s.angle = Math.atan2(s.vy, s.vx);
		const lim = this.size - s.r;
		s.x = Math.max(-lim, Math.min(lim, s.x));
		s.y = Math.max(-lim, Math.min(lim, s.y));
	}

	/** 子分の砲（原作の Minion：威力0.4・耐久0.4・速さ0.8、装填は持ち主と同じ） */
	private minionFire(s: Shot): void {
		s.cd -= 1;
		if (s.cd > 0) return;
		const o = s.owner;
		s.cd += o.n.reload;
		s.pull = 1;
		this.subShot(o, s.x, s.y, s.angle, s.r * 1.7, s.r * 0.504, {
			dmg: 0.4,
			pen: 0.4,
			spd: 0.8,
		});
		const kick = 2 * VEL;
		s.vx -= Math.cos(s.angle) * kick;
		s.vy -= Math.sin(s.angle) * kick;
	}

	/** 自分で動くドローンが襲う相手：戦車の近くにいる、いちばん近い敵か図形 */
	private idleTarget(s: Shot): Body | null {
		const o = s.owner;
		// 原作：ドローンは戦車から 900、群れは 2000 まで
		const R = (s.kind === "swarm" ? 2000 : 900) * UNIT;
		let best: Body | null = null;
		let bd = Number.POSITIVE_INFINITY;
		const look = (b: Body) => {
			if (b.dead || b.team === o.team) return;
			if (b instanceof Tank && (b.shield > 0 || !b.seen)) return;
			// ボスのドローンは Lv15 以上か手を出してきた戦車だけを襲う
			if (
				o.boss &&
				b instanceof Tank &&
				(b.boss || (b.level < 15 && b !== o.lastBy))
			)
				return;
			if (o.boss && b instanceof Shape && o.def.boss?.polygon) return;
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
		for (const s of this.guards) add(s);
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
		const aShot = a instanceof Shot ? a : null;
		const bShot = b instanceof Shot ? b : null;

		if (a.team === b.team) {
			// 陣地のドローンは味方をすり抜ける（ドローンどうしは押しあう）
			const ga = a instanceof Guard;
			const gb = b instanceof Guard;
			if (ga !== gb) return;
			// 味方どうしはダメージなし。押しあうのは図形どうし・戦車どうし・
			// 同じ持ち主のドローンどうし・出たばかりの同じ持ち主の罠どうし（原作も同じ）
			if (aShot && bShot) {
				if (aShot.owner !== bShot.owner) return;
				const both = (f: (x: Shot) => boolean) => f(aShot) && f(bShot);
				// 出たばかりの罠は、同じ持ち主の弾にも押される（原作wiki）
				const trapBullet =
					(aShot.kind === "trap" &&
						aShot.age < 75 * TICK &&
						bShot.kind === "bullet") ||
					(bShot.kind === "trap" &&
						bShot.age < 75 * TICK &&
						aShot.kind === "bullet");
				if (
					!both((x) => x.droneLike) &&
					!both((x) => x.kind === "trap" && x.age < 75 * TICK) &&
					!trapBullet
				)
					return;
			} else if (aShot || bShot) return;
			this.bump(a, b, dx, dy);
			return;
		}
		this.bump(a, b, dx, dy);

		// ダメージ（原作の LivingEntity.handleCollision）
		// 同じ相手には1ティックに1回だけ。もう倒れているものは何もしない
		const tick = Math.floor((this.frame * TICKS) / 60);
		const last = a.hits.get(b.id);
		if (last !== undefined && last >= tick) return;
		a.hits.set(b.id, tick);
		if (a.hits.size > 40)
			for (const [k, f] of a.hits) if (tick - f > 4) a.hits.delete(k);
		if (a.hp <= 0 || b.hp <= 0) return;
		let da = this.damage(a, b);
		let db = this.damage(b, a);
		// どちらかがこのティックで倒れるなら、倒れるまでのぶんだけ当たる（原作の ratio）。
		// だから耐久の高い弾（巨砲など）は、小さな弾をいくつも消しながら進む
		const ra = 1 - a.hp / da;
		const rb = 1 - b.hp / db;
		const ratio = Math.max(ra, rb);
		if (ratio > 0) {
			da *= 1 - ratio;
			db *= 1 - ratio;
		}
		if (da > 0) this.hurt(a, b, da);
		if (db > 0) this.hurt(b, a, db);
		// 倒れる側は、計算の端数で体力がわずかに残らないよう0にする（残るといつまでも倒れない）
		if (ratio > 0) {
			if (ra >= rb) a.hp = 0;
			if (rb >= ra) b.hp = 0;
		}
	}

	/**
	 * 押しあい（原作の receiveKnockback）。重なっている間ずっと、
	 * 「自分の押されやすさ × 相手の押す力」だけ相手の中心から離れる向きに速さが足される。
	 * 戦車・図形は8、ドローンは4、弾は (7/3 + 弾の威力の段階) × 威力の倍率 で押す。
	 * 弾も押し返されるので、図形や戦車に当たった弾ははね返る。
	 */
	private bump(a: Body, b: Body, dx: number, dy: number): void {
		const d = Math.hypot(dx, dy);
		let nx: number;
		let ny: number;
		if (d > 1e-6) {
			nx = dx / d;
			ny = dy / d;
		} else {
			const r = Math.random() * Math.PI * 2;
			nx = Math.cos(r);
			ny = Math.sin(r);
		}
		const ka = a.absorb * b.push * KB;
		const kb = b.absorb * a.push * KB;
		a.vx -= nx * ka;
		a.vy -= ny * ka;
		b.vx += nx * kb;
		b.vy += ny * kb;
		if (a instanceof Shot && b instanceof Shape) this.impact(a, b, nx, ny);
		else if (b instanceof Shot && a instanceof Shape)
			this.impact(b, a, -nx, -ny);
	}

	/**
	 * 弾が図形に当たったときの作用・反作用（原作にもある）。
	 * 図形は弾の勢いを大きさの比に応じて受けとり、弾は当たった面に沿ってそれて少し遅くなる。
	 * (nx, ny) は弾から図形へ向かう向き。
	 */
	private impact(s: Shot, p: Shape, nx: number, ny: number): void {
		if (s.droneLike) return;
		const m = Math.min(0.5, (s.r / p.r) ** 2 * 1.5) * p.absorb;
		p.vx += s.vx * m * 0.25;
		p.vy += s.vy * m * 0.25;
		// 図形へめりこむ向きの速さをけずり、そのぶん面に沿って進む向きへ変える。
		// 貫通が高い（弾の体力が多い）ほど、押し返されにくい（素の弾で1、貫通7で約0.3）
		const vn = s.vx * nx + s.vy * ny;
		if (vn <= 0) return;
		const g = s.absorb * Math.min(1, 4 / (2 + s.maxHp));
		s.vx -= nx * vn * 0.5 * g;
		s.vy -= ny * vn * 0.5 * g;
		if (s.kind !== "trap") s.dir = Math.atan2(s.vy, s.vx);
		s.speed *= 1 - 0.03 * g;
	}

	/**
	 * a が b から1ティックに受けるダメージ。原作は damagePerTick に、2つの min/maxDamageMultiplier
	 * から決まる倍率（max(minA,minB) × min(maxA,maxB)）をかける。戦車は min1・max6、図形は min1・max4、
	 * 弾は min0.25・max1、ドローンは min1・max1。なので
	 * 戦車→図形4・戦車→戦車6・戦車→弾とドローン1・図形→戦車4・図形→弾とドローン1・弾どうし1/4・ほかは1。
	 * この戦場の dmg は、戦車は図形への値（×4）、図形は戦車への値（×4）で持っている。
	 */
	private damage(a: Body, b: Body): number {
		// 出たばかりの無敵の戦車は受けないが、体当たりのダメージは与える（原作wiki）
		if (a instanceof Tank && (a.shield > 0 || a.closer || a.god)) return 0;
		let dmg = b.dmg;
		// 陣地のドローンは、受けるときはドローンと同じ
		// 屍術車の四角のドローンは図形と同じに受ける（原作wiki）
		const shapeLike = a instanceof Shot && a.square;
		if (b instanceof Tank) {
			if (a instanceof Tank) dmg *= 1.5;
			else if ((a instanceof Shot && !shapeLike) || a instanceof Guard)
				dmg *= 0.25;
		} else if (b instanceof Shape) {
			if (a instanceof Shot || a instanceof Guard) dmg *= 0.25;
		} else if (
			b instanceof Shot &&
			a instanceof Shot &&
			!a.droneLike &&
			!b.droneLike
		)
			dmg *= 0.25;
		return dmg;
	}

	/** a が b から dmg のダメージを受ける */
	private hurt(a: Body, b: Body, dmg: number): void {
		a.hp -= dmg;
		this.ev.hurt?.(a, b, dmg);
		if (!(a instanceof Shot && a.kind === "bullet")) a.hitT = 6;
		if (a instanceof Shape) a.calm = 0;
		const by =
			b instanceof Tank ? b : b instanceof Shot && !b.orphan ? b.owner : null;
		a.lastShape = b instanceof Shape;
		if (by) {
			a.lastBy = by;
			a.lastName = "";
		} else if (b instanceof Shape) {
			// lastBy は NPC の仕返しに使うので残し、名前だけ図形にする
			a.lastName = SHAPE_NAME[b.type];
		} else if (b instanceof Shot && b.orphan) {
			a.lastBy = null;
			a.lastName = "an unnamed tank";
		} else if (b instanceof Guard) {
			// 陣地のドローンに倒されたら、それまでに当てた戦車の手柄にはならない
			a.lastBy = null;
			a.lastName = b.name;
		}
		if (b instanceof Tank && (a instanceof Shape || a instanceof Tank))
			this.ev.rammed?.(b, a);
		if (a instanceof Tank) {
			a.calm = 0;
			// 透明の戦車も、当たると見えてくる（原作：1ティックに0.2）
			if (a.def.invis) a.alpha = Math.min(1, a.alpha + 0.2);
		}
	}

	// ───────── 倒れたもの ─────────

	private reap(): void {
		for (const t of this.tanks)
			if (!t.dead && t.hp <= 0) this.kill(t, t.lastShape ? null : t.lastBy);
		for (const s of this.shapes)
			if (!s.dead && s.hp <= 0) this.kill(s, s.lastBy);
		for (const s of this.shots)
			if (!s.dead && s.hp <= 0) this.kill(s, s.lastBy);
		for (const g of this.guards) {
			if (!g.dead && g.hp <= 0) this.kill(g, null);
			if (g.dead) g.deadT++;
		}
		for (const t of this.tanks) if (t.dead) t.deadT++;
		for (const s of this.shapes) if (s.dead) s.deadT++;
		for (const s of this.shots) if (s.dead) s.deadT++;
		// 原作：消えるときは5ティックかけて、薄くなりながら1ティックに1.1倍ずつ大きくなる（破片は出ない）
		this.shapes = this.shapes.filter((s) => !s.dead || s.deadT < FADE);
		this.shots = this.shots.filter((s) => !s.dead || s.deadT < FADE);
		this.tanks = this.tanks.filter(
			(t) => !t.dead || t.deadT < FADE || t === this.player,
		);
	}

	kill(b: Body, by: Tank | null): void {
		if (b.dead) return;
		b.dead = true;
		b.deadT = 0;
		if (b instanceof Guard) return;
		if (b instanceof Shot) {
			if (by && by !== b.owner) this.ev.shotDown?.(by, b);
			// 屍術車の四角のドローンを倒すと10（緑なら1000）
			if (b.square && by && !by.dead && by.team !== b.team)
				this.reward(by, b, 10);
			if (b.droneLike) {
				b.owner.drones--;
				if (b.port >= 0 && b.owner.ports[b.port] > 0) b.owner.ports[b.port]--;
			}
			return;
		}
		if (b instanceof Shape) {
			if (by && !by.dead) {
				// 屍術車：倒した四角形がドローンになる。そのときは経験値は入らない（原作wiki）
				if (
					by.def.convert &&
					b.type === "square" &&
					by.drones < by.maxDrones()
				) {
					const d = this.makeSquare(by, b.r * 0.9);
					d.x = b.x;
					d.y = b.y;
					d.angle = b.angle;
				} else this.reward(by, b, b.xp * this.rules.xpMul);
			}
			return;
		}
		if (b instanceof Tank) {
			for (const s of this.shots) {
				if (s.owner !== b) continue;
				if (s.droneLike) this.kill(s, null);
				else {
					// 残った弾・罠はだれの味方でもなくなる（原作wiki）
					s.orphan = true;
					s.team = s.id;
				}
			}
			b.killerName = by ? by.name || "an unnamed tank" : b.lastName;
			if (b.boss) {
				this.ev.notice?.(
					`The ${b.name} has been defeated by ${by ? by.name || "an unnamed tank" : b.lastName || "an unnamed tank"}!`,
				);
				// 次のボスは0〜45分後
				this.bossAt = this.frame + Math.random() * 45 * 60 * 60;
			}
			if (by && !by.dead && by !== b) {
				by.kills++;
				// 原作：倒した相手のスコアがそのまま入る（Lv45になるぶんまで）。ボスは30000
				this.reward(
					by,
					b,
					b.boss
						? 30000 * this.rules.xpMul
						: Math.max(20, Math.round(Math.min(b.score, scoreFor(MAX_LEVEL)))),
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
}
