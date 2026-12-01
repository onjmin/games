// 戦車の種類と進化の道。砲身の数・向き・性能をデータで持つ。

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
	dmg?: number;
	/** 弾の耐久（貫通）の倍率 */
	pen?: number;
	spd?: number;
	/** 弾の大きさの倍率（砲身の太さが基準） */
	size?: number;
	/** ばらつき（ラジアン） */
	spread?: number;
	/** 撃ったときの反動 */
	recoil?: number;
	/** drone は弾の代わりにドローンを出す */
	kind?: "bullet" | "drone";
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
	/** 視野の倍率 */
	fov?: number;
	/** 移動の速さの倍率 */
	speed?: number;
	/** 体当たりの倍率 */
	body?: number;
	/** 最大ドローン数 */
	drones?: number;
	/** 倒した四角形を自分のドローンにする（最大数は装填で増える） */
	convert?: boolean;
	/** 体当たり専用（トゲの車体） */
	spike?: boolean;
	/** 体当たり専用は砲の強化ができない */
	noGun?: boolean;
}

const B = (a: number, o: Partial<Barrel> = {}): Barrel => ({
	a,
	len: 1.9,
	w: 0.84,
	...o,
});
const PI = Math.PI;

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
		barrels: [
			B(0, { y: -0.5, w: 0.75, dmg: 0.65, pen: 0.9 }),
			B(0, { y: 0.5, w: 0.75, dmg: 0.65, pen: 0.9, delay: 0.5 }),
		],
	},
	{
		id: "sniper",
		name: "Marksman",
		tier: 1,
		from: ["basic"],
		desc: "Sees farther and fires fast bullets",
		fov: 1.18,
		barrels: [B(0, { len: 2.4, reload: 1.5, spd: 1.5, dmg: 1.5 })],
	},
	{
		id: "machine",
		name: "Chaingun",
		tier: 1,
		from: ["basic"],
		desc: "Fast fire, but the bullets scatter",
		barrels: [
			B(0, { len: 1.7, tip: 1.5, reload: 0.5, dmg: 0.7, spread: 0.18 }),
		],
	},
	{
		id: "flank",
		name: "Rearguard",
		tier: 1,
		from: ["basic"],
		desc: "A second cannon covers your back",
		barrels: [B(0), B(PI, { len: 1.6 })],
	},
	{
		id: "smasher",
		name: "Rammer",
		tier: 1,
		from: ["basic"],
		desc: "Drops the cannon and fights by ramming",
		barrels: [],
		spike: true,
		noGun: true,
		body: 1.4,
		speed: 1.1,
	},
	// ───────── Lv30 ─────────
	{
		id: "triple",
		name: "Trident",
		tier: 2,
		from: ["twin"],
		desc: "Fires in three directions at once",
		barrels: [
			B(-0.7, { dmg: 0.7, pen: 0.9 }),
			B(0.7, { dmg: 0.7, pen: 0.9 }),
			B(0, { len: 2.05, dmg: 0.7, pen: 0.9 }),
		],
	},
	{
		id: "quad",
		name: "Cross",
		tier: 2,
		from: ["flank"],
		desc: "Fires forward, back and to both sides",
		barrels: [0, 1, 2, 3].map((i) => B((i * PI) / 2, { delay: (i % 2) / 2 })),
	},
	{
		id: "twinflank",
		name: "Double Back",
		tier: 2,
		from: ["twin", "flank"],
		desc: "Double cannons in front and behind",
		barrels: [0, PI].flatMap((a) => [
			B(a, { y: -0.5, w: 0.75, dmg: 0.65 }),
			B(a, { y: 0.5, w: 0.75, dmg: 0.65, delay: 0.5 }),
		]),
	},
	{
		id: "assassin",
		name: "Longshot",
		tier: 2,
		from: ["sniper"],
		desc: "Sees even farther, with one heavy shot",
		fov: 1.35,
		barrels: [B(0, { len: 2.8, reload: 1.9, spd: 1.75, dmg: 2.1, pen: 1.3 })],
	},
	{
		id: "hunter",
		name: "Chaser",
		tier: 2,
		from: ["sniper"],
		desc: "Stacked cannons fire a big and a small shot",
		fov: 1.2,
		barrels: [
			B(0, { len: 2.5, w: 0.6, reload: 1.6, spd: 1.5, dmg: 1, delay: 0.1 }),
			B(0, { len: 2.15, w: 0.9, reload: 1.6, spd: 1.5, dmg: 1.3 }),
		],
	},
	{
		id: "overseer",
		name: "Commander",
		tier: 2,
		from: ["sniper"],
		desc: "Controls drones that fly toward the cursor",
		fov: 1.12,
		drones: 8,
		barrels: [
			B(PI / 2, { len: 1.4, w: 0.9, tip: 1.6, kind: "drone", reload: 2.4 }),
			B(-PI / 2, { len: 1.4, w: 0.9, tip: 1.6, kind: "drone", reload: 2.4 }),
		],
	},
	{
		id: "destroyer",
		name: "Cannon",
		tier: 2,
		from: ["machine"],
		desc: "Huge bullets that crush everything",
		barrels: [
			B(0, {
				w: 1.4,
				reload: 3.4,
				dmg: 3.4,
				pen: 2.6,
				spd: 0.75,
				recoil: 6,
				size: 0.85,
			}),
		],
	},
	{
		id: "gunner",
		name: "Sprayer",
		tier: 2,
		from: ["machine"],
		desc: "Four thin cannons spray bullets",
		barrels: [
			B(0, {
				y: -0.5,
				len: 1.65,
				w: 0.36,
				reload: 0.75,
				dmg: 0.5,
				delay: 0.25,
			}),
			B(0, { y: 0.5, len: 1.65, w: 0.36, reload: 0.75, dmg: 0.5, delay: 0.75 }),
			B(0, { y: -0.25, len: 1.95, w: 0.36, reload: 0.75, dmg: 0.5 }),
			B(0, { y: 0.25, len: 1.95, w: 0.36, reload: 0.75, dmg: 0.5, delay: 0.5 }),
		],
	},
	{
		id: "triangle",
		name: "Thruster",
		tier: 2,
		from: ["flank"],
		desc: "Firing the two rear cannons pushes you forward",
		speed: 1.05,
		barrels: [
			B(0, { recoil: 2 }),
			B(PI - 0.5, { len: 1.6, dmg: 0.25, recoil: 3, delay: 0.5, pen: 0.5 }),
			B(PI + 0.5, { len: 1.6, dmg: 0.25, recoil: 3, delay: 0.5, pen: 0.5 }),
		],
	},
	{
		id: "spiker",
		name: "Thorn",
		tier: 2,
		from: ["smasher"],
		desc: "More spikes, harder hits",
		barrels: [],
		spike: true,
		noGun: true,
		body: 1.75,
		speed: 1.05,
	},
	// ───────── Lv45 ─────────
	{
		id: "penta",
		name: "Fan",
		tier: 3,
		from: ["triple"],
		desc: "A fan of five cannons",
		barrels: [-0.8, 0.8, -0.4, 0.4, 0].map((a, i) =>
			B(a, {
				len: 1.6 + (i >> 1) * 0.25,
				dmg: 0.6,
				pen: 0.9,
				delay: i < 2 ? 0.66 : i < 4 ? 0.33 : 0,
			}),
		),
	},
	{
		id: "spread",
		name: "Scatter",
		tier: 3,
		from: ["triple"],
		desc: "Spreads small bullets in a wide arc",
		barrels: [
			...[-1.2, -0.9, -0.6, -0.3, 0.3, 0.6, 0.9, 1.2].map((a) =>
				B(a, {
					len: 1.3 + (1.2 - Math.abs(a)) * 0.35,
					w: 0.5,
					dmg: 0.4,
					pen: 0.7,
					spd: 0.8,
					delay: ((Math.abs(a) / 0.3) * 0.2) % 1,
				}),
			),
			B(0, { len: 2, dmg: 0.9 }),
		],
	},
	{
		id: "octo",
		name: "Compass",
		tier: 3,
		from: ["quad", "twinflank"],
		desc: "Fires in eight directions",
		barrels: [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
			B((i * PI) / 4, { len: 1.7, delay: (i % 2) / 2, dmg: 0.85 }),
		),
	},
	{
		id: "triplet",
		name: "Triad",
		tier: 3,
		from: ["twinflank"],
		desc: "Double cannons in three directions",
		barrels: [0, (2 * PI) / 3, (-2 * PI) / 3].flatMap((a) => [
			B(a, { y: -0.5, w: 0.75, dmg: 0.6 }),
			B(a, { y: 0.5, w: 0.75, dmg: 0.6, delay: 0.5 }),
		]),
	},
	{
		id: "ranger",
		name: "Farsight",
		tier: 3,
		from: ["assassin"],
		desc: "Hits targets beyond the edge of the screen",
		fov: 1.6,
		barrels: [B(0, { len: 2.9, reload: 1.9, spd: 1.8, dmg: 2.3, pen: 1.4 })],
	},
	{
		id: "stream",
		name: "Meteor",
		tier: 3,
		from: ["hunter"],
		desc: "Five stacked cannons pour out bullets",
		fov: 1.15,
		barrels: [0, 1, 2, 3, 4].map((i) =>
			B(0, { len: 2.6 - i * 0.2, w: 0.7, reload: 1.1, dmg: 0.4, delay: i / 5 }),
		),
	},
	{
		id: "overlord",
		name: "Warlord",
		tier: 3,
		from: ["overseer"],
		desc: "Four drone ports that refill quickly",
		fov: 1.15,
		drones: 8,
		barrels: [0, 1, 2, 3].map((i) =>
			B((i * PI) / 2, {
				len: 1.4,
				w: 0.9,
				tip: 1.6,
				kind: "drone",
				reload: 2.4,
			}),
		),
	},
	{
		id: "necro",
		name: "Gravekeeper",
		tier: 3,
		from: ["overseer"],
		desc: "Squares you destroy become your drones",
		fov: 1.15,
		drones: 20,
		convert: true,
		barrels: [],
	},
	{
		id: "annihilator",
		name: "Siege",
		tier: 3,
		from: ["destroyer"],
		desc: "Fires even bigger bullets",
		barrels: [
			B(0, {
				w: 1.9,
				reload: 3.6,
				dmg: 4.6,
				pen: 3.4,
				spd: 0.7,
				recoil: 9,
				size: 0.8,
			}),
		],
	},
	{
		id: "booster",
		name: "Rocket",
		tier: 3,
		from: ["triangle"],
		desc: "Four rear cannons for a sudden charge",
		speed: 1.1,
		barrels: [
			B(0, { recoil: 2 }),
			B(PI - 0.45, { len: 1.6, dmg: 0.2, recoil: 3, delay: 0.5, pen: 0.5 }),
			B(PI + 0.45, { len: 1.6, dmg: 0.2, recoil: 3, delay: 0.5, pen: 0.5 }),
			B(PI - 0.85, { len: 1.4, dmg: 0.2, recoil: 2.5, pen: 0.5 }),
			B(PI + 0.85, { len: 1.4, dmg: 0.2, recoil: 2.5, pen: 0.5 }),
		],
	},
	{
		id: "crusher",
		name: "Wrecker",
		tier: 3,
		from: ["spiker"],
		desc: "Heavy and tough, with the hardest ramming",
		barrels: [],
		spike: true,
		noGun: true,
		body: 2.1,
		speed: 1,
	},
];

export const TANK = Object.fromEntries(TANKS.map((t) => [t.id, t])) as Record<
	string,
	TankDef
>;

/** 進化できるレベル */
export const TIER_LEVEL = [1, 15, 30, 45];

/** 今の戦車とレベルから選べる進化先 */
export const upgradesFor = (id: string, level: number): TankDef[] => {
	const cur = TANK[id];
	if (!cur) return [];
	const next = cur.tier + 1;
	if (next >= TIER_LEVEL.length || level < TIER_LEVEL[next]) return [];
	return TANKS.filter((t) => t.tier === next && t.from.includes(id));
};
