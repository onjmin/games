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
		name: "単砲",
		tier: 0,
		from: [],
		desc: "砲が1本の、はじめの戦車",
		barrels: [B(0)],
	},
	// ───────── Lv15 ─────────
	{
		id: "twin",
		name: "二連砲",
		tier: 1,
		from: ["basic"],
		desc: "2本の砲で交互に撃つ",
		barrels: [
			B(0, { y: -0.5, w: 0.75, dmg: 0.65, pen: 0.9 }),
			B(0, { y: 0.5, w: 0.75, dmg: 0.65, pen: 0.9, delay: 0.5 }),
		],
	},
	{
		id: "sniper",
		name: "狙撃砲",
		tier: 1,
		from: ["basic"],
		desc: "遠くまで見えて、速い弾を撃つ",
		fov: 1.18,
		barrels: [B(0, { len: 2.4, reload: 1.5, spd: 1.5, dmg: 1.5 })],
	},
	{
		id: "machine",
		name: "機関砲",
		tier: 1,
		from: ["basic"],
		desc: "弾はばらつくが、連射が速い",
		barrels: [
			B(0, { len: 1.7, tip: 1.5, reload: 0.5, dmg: 0.7, spread: 0.18 }),
		],
	},
	{
		id: "flank",
		name: "前後砲",
		tier: 1,
		from: ["basic"],
		desc: "後ろにも砲があり、追っ手を撃てる",
		barrels: [B(0), B(PI, { len: 1.6 })],
	},
	{
		id: "smasher",
		name: "体当たり車",
		tier: 1,
		from: ["basic"],
		desc: "砲を捨てて、ぶつかって戦う",
		barrels: [],
		spike: true,
		noGun: true,
		body: 1.4,
		speed: 1.1,
	},
	// ───────── Lv30 ─────────
	{
		id: "triple",
		name: "三連砲",
		tier: 2,
		from: ["twin"],
		desc: "3方向へ撃ち、面で押す",
		barrels: [
			B(-0.7, { dmg: 0.7, pen: 0.9 }),
			B(0.7, { dmg: 0.7, pen: 0.9 }),
			B(0, { len: 2.05, dmg: 0.7, pen: 0.9 }),
		],
	},
	{
		id: "quad",
		name: "四方砲",
		tier: 2,
		from: ["flank"],
		desc: "前後左右の4方向へ撃つ",
		barrels: [0, 1, 2, 3].map((i) => B((i * PI) / 2, { delay: (i % 2) / 2 })),
	},
	{
		id: "twinflank",
		name: "二連前後砲",
		tier: 2,
		from: ["twin", "flank"],
		desc: "前と後ろに二連砲",
		barrels: [0, PI].flatMap((a) => [
			B(a, { y: -0.5, w: 0.75, dmg: 0.65 }),
			B(a, { y: 0.5, w: 0.75, dmg: 0.65, delay: 0.5 }),
		]),
	},
	{
		id: "assassin",
		name: "長距離砲",
		tier: 2,
		from: ["sniper"],
		desc: "さらに遠くを見て、重い一発を撃つ",
		fov: 1.35,
		barrels: [B(0, { len: 2.8, reload: 1.9, spd: 1.75, dmg: 2.1, pen: 1.3 })],
	},
	{
		id: "hunter",
		name: "追撃砲",
		tier: 2,
		from: ["sniper"],
		desc: "重ねた砲で、大小2発を続けて撃つ",
		fov: 1.2,
		barrels: [
			B(0, { len: 2.5, w: 0.6, reload: 1.6, spd: 1.5, dmg: 1, delay: 0.1 }),
			B(0, { len: 2.15, w: 0.9, reload: 1.6, spd: 1.5, dmg: 1.3 }),
		],
	},
	{
		id: "overseer",
		name: "指揮車",
		tier: 2,
		from: ["sniper"],
		desc: "ドローンを操る。マウスの方へ飛んでいく",
		fov: 1.12,
		drones: 8,
		barrels: [
			B(PI / 2, { len: 1.4, w: 0.9, tip: 1.6, kind: "drone", reload: 2.4 }),
			B(-PI / 2, { len: 1.4, w: 0.9, tip: 1.6, kind: "drone", reload: 2.4 }),
		],
	},
	{
		id: "destroyer",
		name: "大砲",
		tier: 2,
		from: ["machine"],
		desc: "大きな弾で、なんでも押しつぶす",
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
		name: "連射砲",
		tier: 2,
		from: ["machine"],
		desc: "細い砲4本で弾をばらまく",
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
		name: "推進砲",
		tier: 2,
		from: ["flank"],
		desc: "後ろの2本を撃つと前へ加速する",
		speed: 1.05,
		barrels: [
			B(0, { recoil: 2 }),
			B(PI - 0.5, { len: 1.6, dmg: 0.25, recoil: 3, delay: 0.5, pen: 0.5 }),
			B(PI + 0.5, { len: 1.6, dmg: 0.25, recoil: 3, delay: 0.5, pen: 0.5 }),
		],
	},
	{
		id: "spiker",
		name: "トゲ車",
		tier: 2,
		from: ["smasher"],
		desc: "トゲを増やし、体当たりがさらに痛い",
		barrels: [],
		spike: true,
		noGun: true,
		body: 1.75,
		speed: 1.05,
	},
	// ───────── Lv45 ─────────
	{
		id: "penta",
		name: "五連砲",
		tier: 3,
		from: ["triple"],
		desc: "5方向へ撃つ扇の砲",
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
		name: "拡散砲",
		tier: 3,
		from: ["triple"],
		desc: "細かい弾を扇形に広げる",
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
		name: "八方砲",
		tier: 3,
		from: ["quad", "twinflank"],
		desc: "8方向へ撃つ",
		barrels: [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
			B((i * PI) / 4, { len: 1.7, delay: (i % 2) / 2, dmg: 0.85 }),
		),
	},
	{
		id: "triplet",
		name: "三方二連砲",
		tier: 3,
		from: ["twinflank"],
		desc: "3方向に二連砲",
		barrels: [0, (2 * PI) / 3, (-2 * PI) / 3].flatMap((a) => [
			B(a, { y: -0.5, w: 0.75, dmg: 0.6 }),
			B(a, { y: 0.5, w: 0.75, dmg: 0.6, delay: 0.5 }),
		]),
	},
	{
		id: "ranger",
		name: "遠見砲",
		tier: 3,
		from: ["assassin"],
		desc: "画面の外の相手まで撃ち抜く",
		fov: 1.6,
		barrels: [B(0, { len: 2.9, reload: 1.9, spd: 1.8, dmg: 2.3, pen: 1.4 })],
	},
	{
		id: "stream",
		name: "流星砲",
		tier: 3,
		from: ["hunter"],
		desc: "重ねた5本の砲で弾を流しこむ",
		fov: 1.15,
		barrels: [0, 1, 2, 3, 4].map((i) =>
			B(0, { len: 2.6 - i * 0.2, w: 0.7, reload: 1.1, dmg: 0.4, delay: i / 5 }),
		),
	},
	{
		id: "overlord",
		name: "大指揮車",
		tier: 3,
		from: ["overseer"],
		desc: "4つの口からドローンを出す。出るのが速い",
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
		name: "屍術車",
		tier: 3,
		from: ["overseer"],
		desc: "倒した四角形が自分のドローンになる",
		fov: 1.15,
		drones: 20,
		convert: true,
		barrels: [],
	},
	{
		id: "annihilator",
		name: "破城砲",
		tier: 3,
		from: ["destroyer"],
		desc: "さらに大きな弾を撃つ",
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
		name: "突撃砲",
		tier: 3,
		from: ["triangle"],
		desc: "後ろの4本で一気に突っこむ",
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
		name: "鉄球車",
		tier: 3,
		from: ["spiker"],
		desc: "重くて硬い。体当たりが最も痛い",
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
