// 戦車の種類と進化の道。砲身の数・向き・性能をデータで持つ。
// 砲ごとの数値（威力・耐久・弾の速さ・装填・反動・ばらつき・弾の寿命・押されにくさ）は
// 原作の戦車データ（diepcustom の TankDefinitions.json）と同じにしている。
// 長さ・太さ・横のずれは原作の値を戦車の半径（50）で割ったもの。

/**
 * 砲から出るもの。
 * bullet：弾 / trap：罠（すぐ止まり長く残る） / drone：ドローン / swarm：寿命のある群れのドローン /
 * minion：撃ちかえす子分 / skimmer：回りながら弾をまく弾 / rocket：後ろへ撃って加速する弾 /
 * glider：後ろの2本の砲で加速する弾 / firework：後ろの砲で進み、右クリックで24個に割れる弾
 */
export type ShotKind =
	| "bullet"
	| "trap"
	| "drone"
	| "swarm"
	| "minion"
	| "skimmer"
	| "rocket"
	| "glider"
	| "firework";

/** 砲身1本。長さ・太さ・横のずれは車体の半径を1とした大きさ。 */
export interface Barrel {
	/** 向き（ラジアン。0が前） */
	a: number;
	/** 横へのずれ */
	y?: number;
	len: number;
	w: number;
	/** 先が広がる砲身（機関砲など）は先端の太さ */
	tip?: number;
	/** 撃つ順番（0〜1。装填時間のどこで撃つか） */
	delay?: number;
	/** 装填時間の倍率（大きいほど遅い） */
	reload?: number;
	/** 弾の威力の倍率 */
	dmg?: number;
	/** 弾の耐久（貫通）の倍率 */
	pen?: number;
	/** 弾の速さの倍率 */
	spd?: number;
	/** 弾の大きさの倍率（砲身の太さが基準） */
	size?: number;
	/** ばらつき（1で±5度。速さも少しばらつく） */
	scatter?: number;
	/** 弾の寿命の倍率（1で3秒） */
	life?: number;
	/** 弾の押されやすさ（1がふつう。小さいと押されず、相手もあまり押さない） */
	abs?: number;
	/** 撃ったときの反動 */
	recoil?: number;
	/** 出すもの（ふつうは弾） */
	kind?: ShotKind;
	/** この砲から出せるドローンの数 */
	max?: number;
	/** false：出したドローンは操れず、自分で敵を探す */
	ctl?: boolean;
	/** どのボタンで撃つか（Dual-Barrel 系：左の砲は左クリック、右の砲は右クリック） */
	trigger?: "left" | "right";
}

export interface TankDef {
	id: string;
	name: string;
	/** 0：はじめ、1：Lv15、2：Lv30、3：Lv45 */
	tier: number;
	/** どの戦車から進化できるか */
	from: string[];
	desc: string;
	barrels: Barrel[];
	/** 視野の倍率（原作の fieldFactor の逆数） */
	fov?: number;
	/** 体当たりの強化に足す段数（トゲ車など） */
	body?: number;
	/** 最大ドローン数 */
	drones?: number;
	/** 倒した四角形を自分のドローンにする（最大数は装填で増える） */
	convert?: boolean;
	/** 体当たり専用（トゲの車体） */
	spike?: boolean;
	/** 体当たり専用は砲の強化ができない */
	noGun?: boolean;
	/** 強化の上限（ふつうは7。Auto Smasher は10） */
	statCap?: number;
	/** 自動砲台の数（1は真ん中に大きいの、3・5はまわりに小さいの） */
	auto?: number;
	/** 透明になる（1ティックに消える量・撃つと見える量・動くと見える量） */
	invis?: { rate: number; shoot: number; move: number };
	/** 右クリック・Shift で、向いている方の遠くを見る */
	zoom?: boolean;
	/** 四角い車体 */
	boxy?: boolean;
	/** 体当たり専用の車体の飾り（hex：六角形、hex2：六角形2枚、spike：トゲ） */
	guard?: "hex" | "hex2" | "spike";
	/** 移動の速さの倍率（原作wiki：Landmine・Spike・Auto Smasher は1.1倍） */
	speed?: number;
	/** 三角の車体（ボス） */
	tri?: boolean;
	/** 大きな特別の戦車（Dominator・Mothership）。半径・体力・体当たり */
	big?: { r: number; hp: number; dmg: number; regen: number };
	/** 黒い六角形の台座（Dominator） */
	hexBase?: boolean;
	/** ボス */
	boss?: {
		/** 動き方。nest：巣のまわりを回る / edge：戦場の端を回る / ram：体当たりで追う / free：うろつく */
		path: "nest" | "edge" | "ram" | "free";
		/** 図形のボス（陣地のドローンに狙われない） */
		polygon: boolean;
		r: number;
		color: string;
		/** いつも回っている */
		spin?: boolean;
	};
}

const B = (a: number, o: Partial<Barrel> = {}): Barrel => ({
	a,
	len: 1.9,
	w: 0.84,
	...o,
});
const PI = Math.PI;
/** 原作の長さ・太さ（戦車の半径50が基準）をこちらの倍率に */
const u = (v: number) => v / 50;
/** 横に並んで交互に撃つ2本 */
const pair = (a: number, o: Partial<Barrel> = {}): Barrel[] => [
	B(a, { y: -u(26), ...o }),
	B(a, { y: u(26), delay: 0.5, ...o }),
];
/** 戦車を押し進める後ろの砲 */
const thrust = (
	a: number,
	len: number,
	delay: number,
	recoil: number,
	dmg = 0.2,
) => B(PI + a, { len: u(len), dmg, life: 0.5, delay, recoil });
const HUNT: Partial<Barrel> = {
	reload: 2.5,
	dmg: 0.75,
	spd: 1.4,
	size: 0.7,
	scatter: 0.3,
	recoil: 0.3,
};
const DRONE: Partial<Barrel> = {
	len: 1.4,
	w: 0.9,
	tip: 1.6,
	kind: "drone",
	reload: 6,
	dmg: 0.7,
	pen: 2,
	spd: 0.8,
};
/** 自分で敵を探すドローン（Hybrid・Overtrapper） */
const AI_DRONE: Partial<Barrel> = { ...DRONE, ctl: false, pen: 2, spd: 1 };
/** 罠の砲（先に台形の発射口がつく） */
const TRAP: Partial<Barrel> = {
	len: u(60),
	kind: "trap",
	reload: 1.5,
	// 原作wiki：耐久1.5、威力1.2
	pen: 1.5,
	dmg: 1.2,
	spd: 2,
	size: 0.8,
	life: 8,
};
/** 4本の細い砲（Gunner。原作wiki：耐久は Gunner 0.5、Auto Gunner 0.45） */
const gunner = (pen: number) =>
	[
		[-32, 65, 0.5],
		[32, 65, 0.75],
		[-17, 85, 0],
		[17, 85, 0.25],
	].map(([y, len, delay]) =>
		B(0, {
			y: u(y),
			len: u(len),
			w: u(25.2),
			delay,
			dmg: 0.5,
			pen,
			spd: 1.1,
			recoil: 0.2,
		}),
	);
const DESTROYER: Partial<Barrel> = {
	w: u(71.4),
	reload: 4,
	dmg: 3,
	pen: 2,
	spd: 0.7,
	recoil: 15,
	abs: 0.1,
};
/** 原作wiki：Stalker は約2.2秒で消える */
const INVIS = { rate: 0.018, shoot: 0.23, move: 0.08 };
const TRIO: Partial<Barrel> = { dmg: 0.6, pen: 0.7, recoil: 0.5 };

/** 散弾（3つの組に分かれ、組ごとに速さとばらつきが違う） */
const pellets = (
	n: number,
	spds: number[],
	o: Partial<Barrel>,
	a = 0,
): Barrel[] =>
	spds.flatMap((spd, g) =>
		Array.from({ length: n }, () =>
			B(a, { tip: 1.3, w: u(60), spd, scatter: 1.5 + g, recoil: 0.15, ...o }),
		),
	);

export const TANKS: TankDef[] = [
	{
		id: "basic",
		name: "Single",
		tier: 0,
		from: [],
		desc: "The starting tank with one cannon",
		barrels: [B(0)],
	},
	// ───────── Lv15 ─────────
	{
		id: "twin",
		name: "Double",
		tier: 1,
		from: ["basic"],
		desc: "Two cannons that fire in turn",
		barrels: pair(0, { dmg: 0.65, pen: 0.9, recoil: 0.75 }),
	},
	{
		id: "sniper",
		name: "Marksman",
		tier: 1,
		from: ["basic"],
		desc: "Sees farther and fires fast bullets",
		fov: 1 / 0.9,
		barrels: [
			B(0, { len: u(110), reload: 1.5, spd: 1.4, recoil: 3, scatter: 0.3 }),
		],
	},
	{
		id: "machine",
		name: "Chaingun",
		tier: 1,
		from: ["basic"],
		desc: "Fast fire, but the bullets scatter",
		barrels: [B(0, { tip: 1.5, reload: 0.5, dmg: 0.7, scatter: 3 })],
	},
	{
		id: "flank",
		name: "Rearguard",
		tier: 1,
		from: ["basic"],
		desc: "A second cannon covers your back",
		barrels: [B(0), B(PI, { len: u(80) })],
	},
	// ───────── Lv30 ─────────
	{
		id: "smasher",
		name: "Rammer",
		tier: 2,
		from: ["basic"],
		desc: "Drops the cannon and fights by ramming",
		fov: 1 / 0.9,
		barrels: [],
		spike: true,
		noGun: true,
		guard: "hex",
	},
	{
		id: "trapper",
		name: "Snare",
		tier: 2,
		from: ["sniper"],
		desc: "Lays traps that stay put and block the way",
		fov: 1 / 0.9,
		barrels: [B(0, TRAP)],
	},
	{
		id: "auto3",
		name: "Sentry",
		tier: 2,
		from: ["flank"],
		desc: "Three turrets that aim by themselves",
		barrels: [],
		auto: 3,
	},
	{
		id: "triple",
		name: "Trident",
		tier: 2,
		from: ["twin"],
		desc: "Fires in three directions at once",
		barrels: [-PI / 4, PI / 4, 0].map((a) => B(a, { dmg: 0.7 })),
	},
	{
		id: "quad",
		name: "Cross",
		tier: 2,
		from: ["flank", "twin"],
		desc: "Fires forward, back and to both sides",
		barrels: [0, 1, 2, 3].map((i) => B((i * PI) / 2, { dmg: 0.75 })),
	},
	{
		id: "twinflank",
		name: "Double Back",
		tier: 2,
		from: ["twin", "flank"],
		desc: "Double cannons in front and behind",
		barrels: [0, PI].flatMap((a) => pair(a, { dmg: 0.6, pen: 0.9 })),
	},
	{
		id: "assassin",
		name: "Longshot",
		tier: 2,
		from: ["sniper"],
		desc: "Sees even farther, with one heavy shot",
		fov: 1 / 0.8,
		barrels: [
			B(0, { len: u(120), reload: 2, spd: 1.5, recoil: 3, scatter: 0.3 }),
		],
	},
	{
		id: "hunter",
		name: "Chaser",
		tier: 2,
		from: ["sniper"],
		desc: "Stacked cannons fire a big and a small shot",
		fov: 1 / 0.85,
		barrels: [
			B(0, { len: u(110), ...HUNT }),
			B(0, { w: u(56.7), ...HUNT, delay: 0.2 }),
		],
	},
	{
		id: "overseer",
		name: "Commander",
		tier: 2,
		from: ["sniper"],
		desc: "Controls drones that fly toward the cursor",
		fov: 1 / 0.9,
		drones: 8,
		barrels: [PI / 2, -PI / 2].map((a) => B(a, { ...DRONE, max: 4 })),
	},
	{
		id: "destroyer",
		name: "Cannon",
		tier: 2,
		from: ["machine"],
		desc: "Huge bullets that crush everything",
		barrels: [B(0, DESTROYER)],
	},
	{
		id: "gunner",
		name: "Sprayer",
		tier: 2,
		from: ["machine"],
		desc: "Four thin cannons spray bullets",
		barrels: gunner(0.5),
	},
	{
		id: "triangle",
		name: "Thruster",
		tier: 2,
		from: ["flank"],
		desc: "Firing the two rear cannons pushes you forward",
		barrels: [
			B(0, { recoil: 0.2 }),
			thrust(-PI / 6, 80, 0.5, 2.5),
			thrust(PI / 6, 80, 0.5, 2.5),
		],
	},
	// ───────── Lv45 ─────────
	{
		id: "penta",
		name: "Fan",
		tier: 3,
		from: ["triple"],
		desc: "A fan of five cannons",
		barrels: [
			[-PI / 4, 80, 0.66],
			[PI / 4, 80, 0.66],
			[-PI / 8, 95, 0.33],
			[PI / 8, 95, 0.33],
			[0, 110, 0],
		].map(([a, len, delay]) =>
			B(a, { len: u(len), delay, dmg: 0.5, recoil: 0.7 }),
		),
	},
	{
		id: "spread",
		name: "Scatter",
		tier: 3,
		from: ["triple"],
		desc: "Spreads small bullets in a wide arc",
		barrels: [
			...[5, 4, 3, 2, 1].flatMap((k) =>
				[-1, 1].map((side) =>
					B((side * k * PI) / 12, {
						len: u(95 - 6 * k),
						w: u(29.4),
						delay: k / 6,
						reload: 2,
						dmg: 0.55,
						recoil: 0.1,
					}),
				),
			),
			B(0, { reload: 2, recoil: 0.1 }),
		],
	},
	{
		id: "octo",
		name: "Compass",
		tier: 3,
		from: ["quad"],
		desc: "Fires in eight directions",
		barrels: [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
			B((i * PI) / 4, { delay: (i % 2) / 2, dmg: 0.65 }),
		),
	},
	{
		id: "triplet",
		name: "Volley",
		tier: 3,
		from: ["triple"],
		desc: "Three stacked cannons pour bullets forward",
		barrels: [
			B(0, { y: -u(26), len: u(80), delay: 0.5, ...TRIO }),
			B(0, { y: u(26), len: u(80), delay: 0.5, ...TRIO }),
			B(0, TRIO),
		],
	},
	{
		id: "tripletwin",
		name: "Triad",
		tier: 3,
		from: ["twinflank"],
		desc: "Double cannons in three directions",
		barrels: [0, (2 * PI) / 3, (-2 * PI) / 3].flatMap((a) =>
			pair(a, { dmg: 0.6, pen: 0.9 }),
		),
	},
	{
		id: "ranger",
		name: "Farsight",
		tier: 3,
		from: ["assassin"],
		desc: "Hits targets beyond the edge of the screen",
		fov: 1 / 0.7,
		barrels: [
			B(0, { len: u(120), reload: 2, spd: 1.5, recoil: 3, scatter: 0.3 }),
		],
	},
	{
		id: "stream",
		name: "Meteor",
		tier: 3,
		from: ["hunter", "gunner"],
		desc: "Five stacked cannons pour out bullets",
		fov: 1 / 0.85,
		barrels: [0, 1, 2, 3, 4].map((i) =>
			B(0, {
				len: u(110 - 10 * i),
				delay: i / 5,
				dmg: 0.2,
				spd: 1.25,
				size: 0.7,
				scatter: 0.3,
				life: 0.8,
				recoil: 0.2,
			}),
		),
	},
	{
		id: "overlord",
		name: "Warlord",
		tier: 3,
		from: ["overseer"],
		desc: "Four drone ports that refill quickly",
		fov: 1 / 0.9,
		drones: 8,
		barrels: [0, 1, 2, 3].map((i) => B((i * PI) / 2, { ...DRONE, max: 2 })),
	},
	{
		id: "necro",
		name: "Gravekeeper",
		tier: 3,
		from: ["overseer"],
		desc: "Squares you destroy become your drones",
		fov: 1 / 0.9,
		drones: 22,
		convert: true,
		boxy: true,
		barrels: [],
	},
	{
		id: "annihilator",
		name: "Siege",
		tier: 3,
		from: ["destroyer"],
		desc: "Fires even bigger bullets",
		barrels: [
			B(0, { ...DESTROYER, w: u(96.6), pen: 2.4, recoil: 17, abs: 0.05 }),
		],
	},
	{
		id: "booster",
		name: "Rocket",
		tier: 3,
		from: ["triangle"],
		desc: "Four rear cannons for a sudden charge",
		barrels: [
			B(0, { recoil: 0.2 }),
			thrust(-PI / 4, 70, 0.66, 0.2, 0.3),
			thrust(PI / 4, 70, 0.66, 0.2, 0.3),
			thrust(-PI / 6, 80, 0.33, 2.5, 0.3),
			thrust(PI / 6, 80, 0.33, 2.5, 0.3),
		],
	},
	{
		id: "auto5",
		name: "Garrison",
		tier: 3,
		from: ["quad", "auto3"],
		desc: "Five turrets guard every side",
		barrels: [],
		auto: 5,
	},
	{
		id: "battleship",
		name: "Carrier",
		tier: 3,
		from: ["twinflank", "overseer"],
		desc: "Launches swarms of short-lived drones to both sides",
		fov: 1 / 0.9,
		drones: 99,
		barrels: [PI / 2, -PI / 2].flatMap((a) =>
			[-1, 1].map((k) =>
				B(a, {
					y: u(20) * k,
					len: u(75),
					w: u(29.4),
					tip: 1.5,
					kind: "swarm",
					dmg: 0.15,
					spd: 1.2,
					size: 0.7,
					ctl: k > 0,
				}),
			),
		),
	},
	{
		id: "stalker",
		name: "Phantom",
		tier: 3,
		from: ["assassin"],
		desc: "Turns invisible while standing still",
		fov: 1 / 0.8,
		invis: INVIS,
		barrels: [
			B(0, {
				len: u(120),
				tip: 1.35,
				reload: 2,
				spd: 1.5,
				recoil: 3,
				scatter: 0.3,
			}),
		],
	},
	{
		id: "manager",
		name: "Warden",
		tier: 3,
		from: ["overseer"],
		desc: "Eight drones from one port, and fades out of sight",
		fov: 1 / 0.9,
		drones: 8,
		// 原作wiki：約2.35秒で消える
		invis: { rate: 0.017, shoot: 0, move: 0.08 },
		barrels: [B(0, { ...DRONE, reload: 3, max: 8 })],
	},
	{
		id: "overtrapper",
		name: "Keeper",
		tier: 3,
		from: ["overseer", "trapper"],
		desc: "Traps in front, with two drones you steer and two that guard",
		fov: 1 / 0.9,
		drones: 4,
		// 原作wiki：ドローンは4体（操れる2体と自分で動く2体）。体力4、速さ1倍
		barrels: [
			B((2 * PI) / 3, { ...AI_DRONE, max: 1 }),
			B((-2 * PI) / 3, { ...AI_DRONE, max: 1 }),
			B((2 * PI) / 3, { ...DRONE, pen: 2, spd: 1, max: 1 }),
			B((-2 * PI) / 3, { ...DRONE, pen: 2, spd: 1, max: 1 }),
			B(0, TRAP),
		],
	},
	{
		id: "factory",
		name: "Foundry",
		tier: 3,
		from: ["overseer"],
		desc: "Builds little tanks that circle the cursor and shoot",
		fov: 1 / 0.9,
		drones: 6,
		boxy: true,
		barrels: [
			B(0, {
				...DRONE,
				kind: "minion",
				reload: 3,
				max: 6,
				pen: 4,
				spd: 0.56,
			}),
		],
	},
	{
		id: "predator",
		name: "Raptor",
		tier: 3,
		from: ["hunter"],
		desc: "Three stacked cannons. Right click to look far ahead",
		fov: 1 / 0.85,
		zoom: true,
		barrels: [
			B(0, { len: u(110), ...HUNT, reload: 3 }),
			B(0, { w: u(56.7), ...HUNT, reload: 3, delay: 0.2 }),
			B(0, { len: u(80), w: u(71.4), ...HUNT, reload: 3, delay: 0.4 }),
		],
	},
	{
		id: "tritrapper",
		name: "Minefield",
		tier: 3,
		from: ["trapper"],
		desc: "Lays traps in three directions",
		fov: 1 / 0.9,
		barrels: [0, (2 * PI) / 3, (-2 * PI) / 3].map((a) =>
			B(a, { ...TRAP, dmg: 0.96, life: 3.2 }),
		),
	},
	{
		id: "gunnertrapper",
		name: "Guardian",
		tier: 3,
		from: ["trapper", "gunner"],
		desc: "Two small guns in front and a big trap behind",
		fov: 1 / 0.9,
		barrels: [
			B(0, { y: -u(16), len: u(75), w: u(21), delay: 0.66, dmg: 0.5 }),
			B(0, { y: u(16), len: u(75), w: u(21), delay: 0.33, dmg: 0.5 }),
			B(PI, { ...TRAP, w: u(54.6), reload: 3, pen: 1.8 }),
		],
	},
	{
		id: "megatrapper",
		name: "Bastion",
		tier: 3,
		from: ["trapper"],
		desc: "Lays huge, tough traps",
		fov: 1 / 0.9,
		barrels: [
			B(0, {
				...TRAP,
				w: u(54.6),
				reload: 3.3,
				dmg: 1.8,
				pen: 2.25,
				spd: 2.5,
				size: 1.28,
			}),
		],
	},
	{
		id: "autotrapper",
		name: "Outpost",
		tier: 3,
		from: ["trapper"],
		desc: "Traps, plus a turret that aims by itself",
		fov: 1 / 0.9,
		auto: 1,
		barrels: [B(0, TRAP)],
	},
	{
		id: "hybrid",
		name: "Ironclad",
		tier: 3,
		from: ["destroyer"],
		desc: "A huge cannon, with guard drones behind",
		// 原作wiki：主砲の耐久2.4。ドローンは威力0.4で、Overseer よりかなり遅く出る
		barrels: [
			B(0, { ...DESTROYER, pen: 2.4 }),
			B(PI, { ...AI_DRONE, dmg: 0.4, reload: 12, max: 2 }),
		],
	},
	{
		id: "skimmer",
		name: "Whirl",
		tier: 3,
		from: ["destroyer"],
		desc: "Fires spinning shells that spray bullets both ways",
		fov: 1 / 0.9,
		barrels: [
			B(0, {
				len: u(80),
				w: u(71.4),
				kind: "skimmer",
				reload: 4,
				dmg: 1,
				pen: 4,
				spd: 0.55,
				life: 5 / 3,
				abs: 0.1,
				recoil: 3,
			}),
		],
	},
	{
		id: "rocketeer",
		name: "Missile",
		tier: 3,
		from: ["destroyer"],
		desc: "Fires rockets that speed up as they fly",
		fov: 1 / 0.9,
		barrels: [
			B(0, {
				len: u(80),
				w: u(52.5),
				tip: 1.3,
				kind: "rocket",
				reload: 4,
				dmg: 1,
				pen: 5,
				spd: 0.3,
				life: 4 / 3,
				abs: 0.1,
				recoil: 3,
			}),
		],
	},
	{
		id: "autogunner",
		name: "Gatling",
		tier: 3,
		from: ["gunner", "auto3"],
		desc: "Four thin cannons and a turret on top",
		auto: 1,
		barrels: gunner(0.45),
	},
	{
		id: "sprayer",
		name: "Torrent",
		tier: 3,
		from: ["machine"],
		desc: "A rapid gun with a fine spray on top",
		barrels: [
			B(0, { len: u(110), delay: 0.5, dmg: 0.1, size: 0.7, recoil: 0 }),
			B(0, { tip: 1.5, reload: 0.5, dmg: 0.7, scatter: 3 }),
		],
	},
	{
		id: "fighter",
		name: "Jet",
		tier: 3,
		from: ["triangle"],
		desc: "Side guns and rear thrusters",
		barrels: [
			B(0, { recoil: 0.2 }),
			B(PI / 2, { len: u(80), dmg: 0.6 }),
			B(-PI / 2, { len: u(80), dmg: 0.6 }),
			thrust(-PI / 6, 80, 0.5, 2.5),
			thrust(PI / 6, 80, 0.5, 2.5),
		],
	},
	{
		id: "landmine",
		name: "Mine",
		tier: 3,
		from: ["smasher"],
		desc: "Rams, and vanishes when it stops",
		fov: 1 / 0.9,
		barrels: [],
		spike: true,
		noGun: true,
		guard: "hex2",
		invis: { rate: 0.003, shoot: 0, move: 0.16 },
		speed: 1.1,
	},
	{
		id: "autosmasher",
		name: "Bulldozer",
		tier: 3,
		from: ["smasher"],
		desc: "Rams, with a turret that aims by itself",
		fov: 1 / 0.9,
		barrels: [],
		spike: true,
		guard: "hex",
		auto: 1,
		statCap: 10,
		speed: 1.1,
	},
	{
		id: "spiker",
		name: "Thorn",
		tier: 3,
		from: ["smasher"],
		desc: "Covered in spikes for the hardest ramming",
		fov: 1 / 0.9,
		barrels: [],
		spike: true,
		noGun: true,
		body: 2,
		guard: "spike",
		speed: 1.1,
	},

	// ───────── wiki にある新しい戦車（名前はこのゲームのもの） ─────────
	{
		id: "autotank",
		name: "Overwatch",
		tier: 3,
		from: ["basic"],
		desc: "One cannon, with a turret on top that aims by itself",
		auto: 1,
		barrels: [B(0)],
	},
	{
		id: "shotgun",
		name: "Blaster",
		tier: 2,
		from: ["machine"],
		desc: "Fires a burst of twelve pellets",
		// 原作wiki：12発を3組（速さ1.1・1.0・0.9倍）。耐久0.6、威力0.5、装填60ティック
		barrels: pellets(4, [1.1, 1, 0.9], { reload: 4, dmg: 0.5, pen: 0.6 }),
	},
	{
		id: "pelletshot",
		name: "Hailstorm",
		tier: 3,
		from: ["shotgun"],
		desc: "Thirty pellets in one blast, and sees farther",
		fov: 1 / 0.9,
		// 原作wiki：30発を3組（速さ1.2・1.1・1.0倍）。耐久0.2、威力0.65
		barrels: pellets(10, [1.2, 1.1, 1], {
			reload: 4,
			dmg: 0.65,
			pen: 0.2,
			recoil: 0.06,
		}),
	},
	{
		id: "dualbarrel",
		name: "Twinblast",
		tier: 3,
		from: ["shotgun"],
		desc: "Left click fires the left gun, right click the right",
		// 原作wiki：左右それぞれ12発。耐久0.6、威力0.5、装填90ティック
		barrels: [
			...pellets(4, [1.1, 1, 0.9], {
				y: -u(30),
				w: u(50),
				reload: 6,
				dmg: 0.5,
				pen: 0.6,
				trigger: "left",
			}),
			...pellets(4, [1.1, 1, 0.9], {
				y: u(30),
				w: u(50),
				reload: 6,
				dmg: 0.5,
				pen: 0.6,
				trigger: "right",
			}),
		],
	},
	{
		id: "glider",
		name: "Comet",
		tier: 3,
		from: ["destroyer"],
		desc: "Fires a shell pushed along by two rear guns",
		fov: 1 / 0.9,
		// 原作wiki：弾の速さ0.3、耐久3、威力1。後ろの2本（35度ひらく）の弾は速さ0.5・耐久0.6・威力0.6
		barrels: [
			B(0, {
				len: u(80),
				w: u(52.5),
				tip: 1.3,
				kind: "glider",
				reload: 4,
				dmg: 1,
				pen: 3,
				spd: 0.3,
				life: 4 / 3,
				abs: 0.1,
				recoil: 3,
			}),
		],
	},
	{
		id: "firework",
		name: "Starburst",
		tier: 3,
		from: ["destroyer"],
		desc: "A slow shell that bursts into 24 pieces on right click",
		fov: 1 / 0.9,
		// 原作wiki：速さ0.25、耐久4倍。右クリックで4重の輪（速さ0.2〜0.8）24個に割れる
		barrels: [
			B(0, {
				len: u(80),
				w: u(71.4),
				kind: "firework",
				reload: 4,
				dmg: 1,
				pen: 4,
				spd: 0.25,
				life: 2,
				abs: 0.1,
				recoil: 3,
			}),
		],
	},
];

/**
 * ボス（原作wiki）。体力3000、体当たり40、倒すと経験値30000。動きはとても遅い（Fallen Booster だけ速い）。
 * Lv15より下の戦車は、こちらから手を出さないかぎり狙わない。名前と見た目はこのゲームのもの。
 */
/** ボスのドローン：原作wikiの体力25・威力3.92・速さ16.35タイル毎秒・寿命10秒 */
const MINI: Partial<Barrel> = {
	len: 1.3,
	w: 0.5,
	tip: 1.5,
	kind: "swarm",
	ctl: false,
	reload: 0.21,
	dmg: 0.56,
	pen: 12.5,
	spd: 1.45,
	size: 0.6,
	life: 10 / 4.2,
};
export const BOSSES: TankDef[] = [
	{
		id: "boss-hive",
		name: "Hivemind",
		tier: 9,
		from: [],
		desc: "Circles the nest and releases swarms of tiny crashers",
		tri: true,
		speed: 0.35,
		boss: { path: "nest", polygon: true, r: 72, color: "#ff8ad8" },
		// 原作wiki：後ろの砲から1秒に8体、24体まで
		barrels: [B(PI, { ...MINI, max: 24 })],
	},
	{
		id: "boss-brood",
		name: "Broodmother",
		tier: 9,
		from: [],
		desc: "Roams the edge of the arena with four drone ports",
		boxy: true,
		speed: 0.35,
		boss: { path: "edge", polygon: true, r: 62, color: "#ffd166", spin: true },
		// 原作wiki：4つの砲から1秒に8体ずつ、7体ずつまで
		barrels: [0, 1, 2, 3].map((i) =>
			B((i * PI) / 2, { ...MINI, kind: "drone", life: undefined, max: 7 }),
		),
	},
	{
		id: "boss-bulwark",
		name: "Bulwark",
		tier: 9,
		from: [],
		desc: "Always spinning, laying traps with turrets on its corners",
		tri: true,
		speed: 0.3,
		auto: 3,
		boss: { path: "edge", polygon: true, r: 72, color: "#ff7b6b", spin: true },
		// 原作wiki：3方向に罠（装填が速く、耐久と威力が高い）と、角に自動砲台
		barrels: [0, (2 * PI) / 3, (-2 * PI) / 3].map((a) =>
			B(a, { ...TRAP, reload: 1, pen: 4, dmg: 2.5, life: 3 }),
		),
	},
	{
		id: "boss-ravager",
		name: "Ravager",
		tier: 9,
		from: [],
		desc: "A fast wreck that rams with its thrusters",
		speed: 1,
		boss: { path: "ram", polygon: false, r: 60, color: "#9aa0a8" },
		// 原作wiki：前の1本と後ろの4本。前は威力が低く、後ろはもっと低い。耐久は高い
		barrels: [
			B(0, { dmg: 0.4, pen: 3, recoil: 0.2 }),
			thrust(-PI / 4, 70, 0.66, 0.2, 0.15),
			thrust(PI / 4, 70, 0.66, 0.2, 0.15),
			thrust(-PI / 6, 80, 0.33, 2.5, 0.15),
			thrust(PI / 6, 80, 0.33, 2.5, 0.15),
		],
	},
	{
		id: "boss-overmind",
		name: "Overmind",
		tier: 9,
		from: [],
		desc: "A grey drone carrier whose drones hit hard",
		speed: 0.35,
		boss: { path: "free", polygon: false, r: 62, color: "#9aa0a8" },
		// 原作wiki：4つの砲から約12秒ごとに4体、12体まで。ドローンは痛い
		barrels: [0, 1, 2, 3].map((i) =>
			B((i * PI) / 2, {
				...DRONE,
				ctl: false,
				reload: 20,
				dmg: 2,
				pen: 4,
				max: 3,
			}),
		),
	},
];

/**
 * アリーナを閉じる戦車（原作の Arena Closer）。倒せず、巨大な弾は Destroyer の約2.33倍の威力。
 * 迷路の壁も通りぬける
 */
export const CLOSER: TankDef = {
	id: "closer",
	name: "Arena Sweeper",
	tier: 9,
	from: [],
	desc: "Closes the arena",
	speed: 1.8,
	fov: 2,
	barrels: [
		B(0, {
			w: u(96.6),
			len: 1.6,
			reload: 2,
			dmg: 7,
			pen: 200,
			spd: 1.1,
			recoil: 0,
		}),
	],
};

/**
 * Domination の陣（原作の Dominator）。動かず反動もない。体力6000。名前は原作と同じ種類名にしない
 * 原作wiki：Destroyer は威力×10・耐久×100、Gunner は3本で耐久×5、Trapper は8方向の罠（耐久×15・威力×3.6）
 */
const DOM = { r: 78, hp: 6000, dmg: 40, regen: 0.0015 };
export const DOMS: TankDef[] = [
	{
		id: "dom-cannon",
		name: "Cannon Tower",
		tier: 9,
		from: [],
		desc: "A capturable tower with one huge cannon",
		fov: 1.3,
		speed: 0,
		hexBase: true,
		big: DOM,
		barrels: [
			B(0, {
				w: u(60),
				len: 1.5,
				reload: 3,
				dmg: 10,
				pen: 100,
				spd: 0.6,
				recoil: 0,
			}),
		],
	},
	{
		id: "dom-gunner",
		name: "Gatling Tower",
		tier: 9,
		from: [],
		desc: "A capturable tower with three cannons",
		fov: 1.4,
		speed: 0,
		hexBase: true,
		big: DOM,
		barrels: [
			B(0, { y: -u(22), len: 1.3, w: u(22), reload: 0.5, pen: 5, recoil: 0 }),
			B(0, {
				y: u(22),
				len: 1.3,
				w: u(22),
				reload: 0.5,
				pen: 5,
				recoil: 0,
				delay: 0.5,
			}),
			B(0, { len: 1.5, w: u(30), reload: 0.5, pen: 5, recoil: 0, delay: 0.25 }),
		],
	},
	{
		id: "dom-trapper",
		name: "Snare Tower",
		tier: 9,
		from: [],
		desc: "A capturable tower ringed with trap launchers",
		fov: 1.4,
		speed: 0,
		hexBase: true,
		big: DOM,
		barrels: [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
			B((i * PI) / 4, {
				...TRAP,
				len: 1.05,
				w: 0.42,
				reload: 1,
				pen: 15,
				dmg: 3.6,
				spd: 2.5,
				recoil: 0,
			}),
		),
	},
];

/**
 * Mothership モードの母艦。原作wiki：体力7000、16の砲からドローン32体（半分は自分で動く）。
 * とても遅く、回復は速い
 */
export const MOTHERSHIP: TankDef = {
	id: "mothership",
	name: "Mothership",
	tier: 9,
	from: [],
	desc: "A huge carrier with sixteen drone ports",
	fov: 1.3,
	speed: 0.3,
	drones: 32,
	big: { r: 140, hp: 7000, dmg: 40, regen: 0.01 },
	barrels: Array.from({ length: 16 }, (_, i) =>
		B((i * PI) / 8, {
			...(i % 2 ? AI_DRONE : DRONE),
			len: 1.12,
			w: 0.22,
			tip: 1.3,
			reload: 2,
			size: 1.6,
			max: 2,
		}),
	),
};

export const TANK = Object.fromEntries(
	[...TANKS, ...BOSSES, CLOSER, ...DOMS, MOTHERSHIP].map((t) => [t.id, t]),
) as Record<string, TankDef>;

/** 進化できるレベル */
export const TIER_LEVEL = [1, 15, 30, 45];

/**
 * 今の戦車とレベルから選べる進化先。
 * 進化を後回しにしていれば、前の段の進化先も残る（原作：Tank のまま Lv30 になると Smasher も選べる）。
 */
export const upgradesFor = (id: string, level: number): TankDef[] => {
	const cur = TANK[id];
	if (!cur) return [];
	return TANKS.filter(
		(t) =>
			t.from.includes(id) && t.tier > cur.tier && level >= TIER_LEVEL[t.tier],
	);
};
