// 持ちものと、作れるもの。

/** 自分で置けるもの */
export type PlaceKind =
	| "fire"
	| "bench"
	| "furnace"
	| "wall"
	| "swall"
	| "door"
	| "spike"
	| "bed";

/** 世界にある建てもの（箱は廃墟に落ちているだけで、作れない） */
export type BuildKind = PlaceKind | "crate";

export type ItemId =
	| "wood"
	| "stone"
	| "fiber"
	| "ore"
	| "iron"
	| "sulfur"
	| "powder"
	| "parts"
	| "berry"
	| "meat"
	| "steak"
	| "can"
	| "hide"
	| "bandage"
	| "pills"
	| "arrow"
	| "ammo"
	| "axe"
	| "pick"
	| "spear"
	| "bow"
	| "iaxe"
	| "ipick"
	| "sword"
	| "pistol"
	| "shotgun"
	| "rifle"
	| "coat"
	| "pack"
	| PlaceKind;

export interface Tool {
	/** 人や動物へのダメージ */
	dmg: number;
	/** とどく長さ */
	reach: number;
	/** 次に振れるまでのフレーム */
	cd: number;
	/** 1回たたいて取れる数 */
	wood: number;
	stone: number;
	ore: number;
}

export interface Gun {
	dmg: number;
	cd: number;
	speed: number;
	/** ばらつき（ラジアン） */
	spread: number;
	pellets: number;
	/** 弾が飛ぶフレーム */
	life: number;
	ammo: ItemId;
	/** マガジンに入る数 */
	mag: number;
	/** 装填にかかるフレーム */
	reload: number;
	/** 撃ったときに後ろへ押される強さ */
	kick: number;
}

export interface ItemDef {
	name: string;
	stack: number;
	color: string;
	tool?: Tool;
	gun?: Gun;
	/** 食べると戻る空腹 */
	food?: number;
	/** 使うと戻る体力 */
	heal?: number;
	/** 使うと減る放射線 */
	cure?: number;
	place?: PlaceKind;
	wear?: boolean;
	/** 背負うと持ちものの枠が増える */
	pack?: boolean;
}

export const HAND: Tool = {
	dmg: 5,
	reach: 34,
	cd: 24,
	wood: 1,
	stone: 1,
	ore: 0,
};

const tool = (
	dmg: number,
	reach: number,
	cd: number,
	wood: number,
	stone: number,
	ore: number,
): Tool => ({ dmg, reach, cd, wood, stone, ore });

export const ITEMS: Record<ItemId, ItemDef> = {
	wood: { name: "Wood", stack: 99, color: "#a67c52" },
	stone: { name: "Stone", stack: 99, color: "#a3a7a8" },
	fiber: { name: "Cloth", stack: 99, color: "#c9c2a8" },
	ore: { name: "Scrap", stack: 99, color: "#b0623c" },
	iron: { name: "Metal", stack: 99, color: "#cfd6dc" },
	sulfur: { name: "Sulfur", stack: 99, color: "#d8c63c" },
	powder: { name: "Gunpowder", stack: 99, color: "#4a4a4a" },
	parts: { name: "Gun Parts", stack: 99, color: "#8f99a3" },
	berry: { name: "Berries", stack: 99, color: "#b8447a", food: 9 },
	meat: { name: "Raw Meat", stack: 99, color: "#d9736b", food: 10 },
	steak: { name: "Roast Meat", stack: 99, color: "#8f5230", food: 38 },
	can: { name: "Canned Food", stack: 20, color: "#c94f3c", food: 32 },
	hide: { name: "Hide", stack: 99, color: "#8d6b4a" },
	bandage: { name: "Bandage", stack: 20, color: "#f1e9d8", heal: 30 },
	pills: { name: "Rad Pills", stack: 20, color: "#7fd86a", cure: 45 },
	arrow: { name: "Arrows", stack: 99, color: "#d9c9a3" },
	ammo: { name: "Bullets", stack: 99, color: "#d8a63c" },
	axe: {
		name: "Stone Hatchet",
		stack: 1,
		color: "#a3a7a8",
		tool: tool(10, 38, 24, 3, 1, 0),
	},
	pick: {
		name: "Stone Pick",
		stack: 1,
		color: "#a3a7a8",
		tool: tool(8, 38, 24, 1, 3, 1),
	},
	spear: {
		name: "Spear",
		stack: 1,
		color: "#a3a7a8",
		tool: tool(22, 62, 30, 1, 1, 0),
	},
	bow: {
		name: "Bow",
		stack: 1,
		color: "#a67c52",
		gun: {
			dmg: 26,
			cd: 48,
			speed: 15,
			spread: 0,
			pellets: 1,
			life: 46,
			ammo: "arrow",
			mag: 1,
			reload: 34,
			kick: 0,
		},
	},
	iaxe: {
		name: "Metal Hatchet",
		stack: 1,
		color: "#cfd6dc",
		tool: tool(16, 40, 22, 5, 1, 0),
	},
	ipick: {
		name: "Metal Pick",
		stack: 1,
		color: "#cfd6dc",
		tool: tool(12, 40, 22, 1, 5, 2),
	},
	sword: {
		name: "Machete",
		stack: 1,
		color: "#cfd6dc",
		tool: tool(32, 50, 26, 1, 1, 0),
	},
	pistol: {
		name: "Pistol",
		stack: 1,
		color: "#59616b",
		gun: {
			dmg: 18,
			cd: 20,
			speed: 26,
			spread: 0.05,
			pellets: 1,
			life: 22,
			ammo: "ammo",
			mag: 8,
			reload: 75,
			kick: 0.8,
		},
	},
	shotgun: {
		name: "Shotgun",
		stack: 1,
		color: "#6b5a48",
		gun: {
			dmg: 11,
			cd: 55,
			speed: 24,
			spread: 0.2,
			pellets: 6,
			life: 13,
			ammo: "ammo",
			mag: 2,
			reload: 100,
			kick: 3,
		},
	},
	rifle: {
		name: "Rifle",
		stack: 1,
		color: "#4f5a4a",
		gun: {
			dmg: 38,
			cd: 50,
			speed: 34,
			spread: 0.015,
			pellets: 1,
			life: 26,
			ammo: "ammo",
			mag: 5,
			reload: 140,
			kick: 1.8,
		},
	},
	coat: { name: "Padded Jacket", stack: 1, color: "#6f7a5a", wear: true },
	pack: { name: "Backpack", stack: 1, color: "#6b6248", pack: true },
	fire: { name: "Campfire", stack: 10, color: "#ff9a3c", place: "fire" },
	bench: { name: "Workbench", stack: 5, color: "#a67c52", place: "bench" },
	furnace: { name: "Smelter", stack: 5, color: "#7d8794", place: "furnace" },
	wall: { name: "Plank Wall", stack: 40, color: "#a67c52", place: "wall" },
	swall: { name: "Stone Wall", stack: 40, color: "#a3a7a8", place: "swall" },
	door: { name: "Door", stack: 10, color: "#c49a66", place: "door" },
	spike: { name: "Spike Trap", stack: 20, color: "#c9b28a", place: "spike" },
	bed: { name: "Sleeping Bag", stack: 2, color: "#5f8fb8", place: "bed" },
};

export type Cost = Partial<Record<ItemId, number>>;

export interface Recipe {
	id: ItemId;
	n: number;
	cost: Cost;
	/** そばに要るもの */
	near?: "bench" | "fire" | "furnace";
	score: number;
	/** 作るのにかかるフレーム */
	time: number;
	/** 覚えるのに要るポイント（0ははじめから作れる） */
	sp: number;
}

type Near = Recipe["near"];
const rc = (
	id: ItemId,
	n: number,
	cost: Cost,
	near: Near,
	score: number,
	sec: number,
	sp: number,
): Recipe => ({ id, n, cost, near, score, time: Math.round(sec * 60), sp });

export const RECIPES: Recipe[] = [
	rc("axe", 1, { wood: 10, stone: 5 }, undefined, 20, 3, 0),
	rc("pick", 1, { wood: 10, stone: 8 }, undefined, 20, 3, 0),
	rc("fire", 1, { wood: 15, stone: 5 }, undefined, 15, 3, 0),
	rc("bench", 1, { wood: 30, stone: 10 }, undefined, 40, 5, 0),
	rc("bandage", 1, { fiber: 4 }, undefined, 5, 2, 0),
	rc("steak", 1, { meat: 1 }, "fire", 4, 2, 0),
	rc("spear", 1, { wood: 15, stone: 8, fiber: 3 }, "bench", 40, 5, 1),
	rc("wall", 1, { wood: 12 }, "bench", 6, 2, 1),
	rc("door", 1, { wood: 20 }, "bench", 10, 3, 0),
	rc("bed", 1, { wood: 20, fiber: 10, hide: 2 }, "bench", 60, 6, 1),
	rc("coat", 1, { hide: 4, fiber: 8 }, "bench", 60, 6, 1),
	rc("pack", 1, { hide: 3, fiber: 12 }, "bench", 60, 6, 1),
	rc("spike", 1, { wood: 20, stone: 10 }, "bench", 12, 3, 1),
	rc("bow", 1, { wood: 25, fiber: 8 }, "bench", 50, 5, 1),
	rc("arrow", 5, { wood: 5, stone: 3 }, "bench", 5, 2, 0),
	rc("furnace", 1, { stone: 40, wood: 15 }, "bench", 80, 8, 2),
	rc("swall", 1, { stone: 15 }, "bench", 10, 2, 1),
	rc("iron", 1, { ore: 2, wood: 1 }, "furnace", 8, 2, 0),
	rc("ipick", 1, { wood: 15, iron: 6 }, "bench", 90, 6, 1),
	rc("iaxe", 1, { wood: 15, iron: 6 }, "bench", 90, 6, 1),
	rc("sword", 1, { wood: 10, iron: 10 }, "bench", 140, 8, 2),
	rc("powder", 2, { sulfur: 2, wood: 1 }, "furnace", 8, 2, 1),
	rc("ammo", 6, { iron: 1, powder: 2 }, "bench", 10, 3, 0),
	rc("pistol", 1, { iron: 12, parts: 4 }, "bench", 200, 10, 3),
	rc("shotgun", 1, { iron: 18, parts: 6, wood: 10 }, "bench", 300, 12, 3),
	rc("rifle", 1, { iron: 25, parts: 10 }, "bench", 400, 15, 4),
];

export const RECIPE = Object.fromEntries(RECIPES.map((r) => [r.id, r])) as {
	[K in ItemId]?: Recipe;
};

export interface BuildDef {
	hp: number;
	r: number;
	/** 通れない */
	solid: boolean;
	/** 石でできている（つるはしに弱い。そうでなければ斧に弱い） */
	stone?: boolean;
}

export const BUILDS: Record<BuildKind, BuildDef> = {
	fire: { hp: 60, r: 16, solid: true },
	bench: { hp: 250, r: 28, solid: true },
	furnace: { hp: 500, r: 30, solid: true, stone: true },
	wall: { hp: 300, r: 32, solid: true },
	swall: { hp: 900, r: 32, solid: true, stone: true },
	door: { hp: 250, r: 32, solid: true },
	spike: { hp: 150, r: 28, solid: false },
	bed: { hp: 80, r: 24, solid: false },
	crate: { hp: 30, r: 24, solid: true },
};

/** 箱から出るもの：[もの, 少ない数, 多い数, 出やすさ] */
export const LOOT: [ItemId, number, number, number][] = [
	["ore", 3, 7, 5],
	["fiber", 3, 6, 5],
	["can", 1, 2, 4],
	["parts", 1, 2, 4],
	["ammo", 4, 9, 3],
	["pills", 1, 2, 3],
	["bandage", 1, 2, 2],
	["powder", 2, 5, 2],
	["iron", 2, 4, 2],
	["pistol", 1, 1, 0.3],
	["pack", 1, 1, 0.4],
];

/** レベルL になるのに要るスコア */
export const levelNeed = (lv: number): number => 25 * lv * (lv - 1);
export const levelOf = (score: number): number =>
	Math.floor((1 + Math.sqrt(1 + (4 * score) / 25)) / 2);

/** 武器としての強さ（CPUが相手とくらべる） */
export const power = (id: ItemId | null): number => {
	if (!id) return HAND.dmg;
	const d = ITEMS[id];
	if (d.gun) return d.gun.ammo === "arrow" ? 20 : 26 + d.gun.dmg * 0.5;
	return d.tool?.dmg ?? HAND.dmg;
};
