// 持ちものと、作れるもの。

export type BuildKind =
	| "fire"
	| "bench"
	| "furnace"
	| "wall"
	| "swall"
	| "door"
	| "spike"
	| "bed";

export type ItemId =
	| "wood"
	| "stone"
	| "fiber"
	| "ore"
	| "iron"
	| "berry"
	| "meat"
	| "steak"
	| "hide"
	| "bandage"
	| "arrow"
	| "axe"
	| "pick"
	| "spear"
	| "bow"
	| "iaxe"
	| "ipick"
	| "sword"
	| "coat"
	| BuildKind;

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

export interface ItemDef {
	name: string;
	stack: number;
	color: string;
	tool?: Tool;
	/** 食べると戻る空腹 */
	food?: number;
	/** 使うと戻る体力 */
	heal?: number;
	/** 置けるもの */
	place?: BuildKind;
	bow?: boolean;
	wear?: boolean;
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
	wood: { name: "Wood", stack: 99, color: "#b98652" },
	stone: { name: "Stone", stack: 99, color: "#a3acb8" },
	fiber: { name: "Reed", stack: 99, color: "#b7c66a" },
	ore: { name: "Ore", stack: 99, color: "#c7774f" },
	iron: { name: "Iron", stack: 99, color: "#dfe6ee" },
	berry: { name: "Berries", stack: 99, color: "#d2477a", food: 9 },
	meat: { name: "Raw Meat", stack: 99, color: "#e0736b", food: 10 },
	steak: { name: "Roast Meat", stack: 99, color: "#9c5a34", food: 38 },
	hide: { name: "Hide", stack: 99, color: "#8d6b4a" },
	bandage: { name: "Bandage", stack: 20, color: "#f1e9d8", heal: 30 },
	arrow: { name: "Arrows", stack: 99, color: "#d9c9a3" },
	axe: {
		name: "Stone Axe",
		stack: 1,
		color: "#a3acb8",
		tool: tool(10, 38, 24, 3, 1, 0),
	},
	pick: {
		name: "Stone Pick",
		stack: 1,
		color: "#a3acb8",
		tool: tool(8, 38, 24, 1, 3, 1),
	},
	spear: {
		name: "Spear",
		stack: 1,
		color: "#a3acb8",
		tool: tool(22, 62, 30, 1, 1, 0),
	},
	bow: { name: "Bow", stack: 1, color: "#b98652", bow: true },
	iaxe: {
		name: "Iron Axe",
		stack: 1,
		color: "#dfe6ee",
		tool: tool(16, 40, 22, 5, 1, 0),
	},
	ipick: {
		name: "Iron Pick",
		stack: 1,
		color: "#dfe6ee",
		tool: tool(12, 40, 22, 1, 5, 2),
	},
	sword: {
		name: "Iron Blade",
		stack: 1,
		color: "#dfe6ee",
		tool: tool(32, 50, 26, 1, 1, 0),
	},
	coat: { name: "Hide Coat", stack: 1, color: "#8d6b4a", wear: true },
	fire: { name: "Campfire", stack: 10, color: "#ff9a3c", place: "fire" },
	bench: { name: "Workbench", stack: 5, color: "#b98652", place: "bench" },
	furnace: { name: "Furnace", stack: 5, color: "#7d8794", place: "furnace" },
	wall: { name: "Wood Wall", stack: 40, color: "#b98652", place: "wall" },
	swall: { name: "Stone Wall", stack: 40, color: "#a3acb8", place: "swall" },
	door: { name: "Door", stack: 10, color: "#d1a06a", place: "door" },
	spike: { name: "Spikes", stack: 20, color: "#c9b28a", place: "spike" },
	bed: { name: "Bedroll", stack: 2, color: "#6fa3d8", place: "bed" },
};

export type Cost = Partial<Record<ItemId, number>>;

export interface Recipe {
	id: ItemId;
	n: number;
	cost: Cost;
	/** そばに要るもの */
	near?: "bench" | "fire" | "furnace";
	score: number;
}

export const RECIPES: Recipe[] = [
	{ id: "axe", n: 1, cost: { wood: 10, stone: 5 }, score: 20 },
	{ id: "pick", n: 1, cost: { wood: 10, stone: 8 }, score: 20 },
	{ id: "fire", n: 1, cost: { wood: 15, stone: 5 }, score: 15 },
	{ id: "bench", n: 1, cost: { wood: 30, stone: 10 }, score: 40 },
	{ id: "bandage", n: 1, cost: { fiber: 6 }, score: 5 },
	{ id: "steak", n: 1, cost: { meat: 1 }, near: "fire", score: 4 },
	{
		id: "spear",
		n: 1,
		cost: { wood: 15, stone: 8, fiber: 4 },
		near: "bench",
		score: 40,
	},
	{
		id: "coat",
		n: 1,
		cost: { hide: 5, fiber: 10 },
		near: "bench",
		score: 60,
	},
	{ id: "bow", n: 1, cost: { wood: 25, fiber: 12 }, near: "bench", score: 50 },
	{ id: "arrow", n: 5, cost: { wood: 5, stone: 3 }, near: "bench", score: 5 },
	{ id: "wall", n: 1, cost: { wood: 12 }, near: "bench", score: 6 },
	{ id: "door", n: 1, cost: { wood: 20 }, near: "bench", score: 10 },
	{
		id: "spike",
		n: 1,
		cost: { wood: 20, stone: 10 },
		near: "bench",
		score: 12,
	},
	{
		id: "bed",
		n: 1,
		cost: { wood: 30, fiber: 15, hide: 2 },
		near: "bench",
		score: 60,
	},
	{
		id: "furnace",
		n: 1,
		cost: { stone: 40, wood: 15 },
		near: "bench",
		score: 80,
	},
	{ id: "swall", n: 1, cost: { stone: 15 }, near: "bench", score: 10 },
	{ id: "iron", n: 1, cost: { ore: 2, wood: 1 }, near: "furnace", score: 8 },
	{ id: "iaxe", n: 1, cost: { wood: 15, iron: 6 }, near: "bench", score: 90 },
	{ id: "ipick", n: 1, cost: { wood: 15, iron: 6 }, near: "bench", score: 90 },
	{
		id: "sword",
		n: 1,
		cost: { wood: 10, iron: 10 },
		near: "bench",
		score: 140,
	},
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
};

/** 武器としての強さ（CPUが相手とくらべる） */
export const power = (id: ItemId | null): number =>
	id === "bow" ? 20 : ((id && ITEMS[id].tool?.dmg) ?? HAND.dmg);
