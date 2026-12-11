// Areno の本編：見下ろしのサバイバル。数字はここにまとめ、遊び方のページ（index.html）と合わせる。

import { startLoop } from "../shared/loop";

export type Item =
	| "wood"
	| "stone"
	| "iron"
	| "cloth"
	| "berry"
	| "can"
	| "bandage"
	| "fire"
	| "wall"
	| "trap"
	| "bag"
	| "pick"
	| "spear";

export const ITEM_NAME: Record<Item, string> = {
	wood: "Wood",
	stone: "Stone",
	iron: "Scrap iron",
	cloth: "Cloth",
	berry: "Berries",
	can: "Canned food",
	bandage: "Bandage",
	fire: "Campfire",
	wall: "Wood wall",
	trap: "Spike trap",
	bag: "Sleeping bag",
	pick: "Pickaxe",
	spear: "Spear",
};

export interface Recipe {
	id: Item;
	cost: Partial<Record<Item, number>>;
	note: string;
}

export const RECIPES: Recipe[] = [
	{
		id: "pick",
		cost: { wood: 10, stone: 5 },
		note: "3 per hit, mines scrap iron",
	},
	{ id: "spear", cost: { wood: 15, stone: 8 }, note: "22 damage per hit" },
	{
		id: "fire",
		cost: { wood: 20, stone: 5 },
		note: "Warmth and light for 90 s",
	},
	{ id: "bandage", cost: { cloth: 2 }, note: "Heals 35 health" },
	{ id: "wall", cost: { wood: 20 }, note: "150 hp, blocks ghouls" },
	{ id: "trap", cost: { wood: 15, iron: 5 }, note: "20 damage per bite" },
	{ id: "bag", cost: { cloth: 6, wood: 10 }, note: "One respawn" },
];

/** 数字キー 1〜7 で使うもの */
const HOTBAR: Item[] = [
	"berry",
	"can",
	"bandage",
	"fire",
	"wall",
	"trap",
	"bag",
];
const PLACEABLE = new Set<Item>(["fire", "wall", "trap", "bag"]);
/** 寝袋で起きたときに半分になるもの */
const STACKS: Item[] = ["wood", "stone", "iron", "cloth", "berry", "can"];

export interface Skin {
	id: string;
	name: string;
	cost: number;
	body: string;
	hat: string;
	style: "none" | "helmet" | "hood" | "visor";
}

export const SKINS: Skin[] = [
	{
		id: "drifter",
		name: "Drifter",
		cost: 0,
		body: "#c9a57a",
		hat: "",
		style: "none",
	},
	{
		id: "rust",
		name: "Rust Helmet",
		cost: 30,
		body: "#c9a57a",
		hat: "#a8632f",
		style: "helmet",
	},
	{
		id: "hazmat",
		name: "Hazmat Hood",
		cost: 60,
		body: "#d9c94a",
		hat: "#6f6a22",
		style: "hood",
	},
	{
		id: "moss",
		name: "Moss Ranger",
		cost: 90,
		body: "#7d9a5a",
		hat: "#3d5a2c",
		style: "helmet",
	},
	{
		id: "visor",
		name: "Gold Visor",
		cost: 150,
		body: "#8a8f94",
		hat: "#bcb33e",
		style: "visor",
	},
];

export interface RunResult {
	score: number;
	days: number;
	kills: number;
	caps: number;
	karma: number;
	cause: string;
}

export interface RunOpts {
	name: string;
	skin: string;
	onEnd: (r: RunResult) => void;
}

// ───────── 世界の数字 ─────────

const W = 3000;
const C = W / 2;
const RAD_R = 430;
/** 1日 = 180秒（昼120秒・夜60秒） */
const DAY = 180 * 60;
const NIGHT_AT = 120 * 60;
const DUSK = 10 * 60;
const SEC = 1 / 60;

interface Node {
	x: number;
	y: number;
	r: number;
	type: "tree" | "stone" | "iron" | "bush" | "crate";
	stock: number;
	max: number;
	/** 0 でなければ、この時刻に生えなおす */
	back: number;
}

interface Build {
	x: number;
	y: number;
	type: "fire" | "wall" | "trap" | "bag";
	hp: number;
	fuel: number;
	cd: number;
}

interface Mob {
	x: number;
	y: number;
	hp: number;
	max: number;
	type: "ghoul" | "scav";
	ang: number;
	cd: number;
	/** 汚染地帯に住みつくグール */
	zone: boolean;
	tx: number;
	ty: number;
	flee: number;
	gift: number;
	hit: number;
}

interface Run {
	opts: RunOpts;
	t: number;
	over: boolean;
	x: number;
	y: number;
	ang: number;
	hp: number;
	food: number;
	warm: number;
	rad: number;
	stam: number;
	inv: Record<Item, number>;
	swing: number;
	cd: number;
	hurt: number;
	karma: number;
	caps: number;
	kills: number;
	nodes: Node[];
	builds: Build[];
	mobs: Mob[];
	scavBack: number;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const ri = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist = (ax: number, ay: number, bx: number, by: number) =>
	Math.hypot(ax - bx, ay - by);

const byId = <T extends HTMLElement>(id: string): T => {
	const e = document.getElementById(id);
	if (!e) throw new Error(`#${id} がありません`);
	return e as T;
};

export const icon = (id: string): string =>
	`<svg class="ic" aria-hidden="true"><use href="#i-${id}"/></svg>`;

// ───────── 入力 ─────────

const keys = new Set<string>();
const mouse = { x: 0, y: 0, down: false, aimed: false };
const stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };

let g: Run | null = null;
let cv: HTMLCanvasElement;
let c: CanvasRenderingContext2D;
let dark: HTMLCanvasElement;
let dc: CanvasRenderingContext2D;
let ready = false;

const get2d = (el: HTMLCanvasElement): CanvasRenderingContext2D => {
	const x = el.getContext("2d");
	if (!x) throw new Error("canvas 2d が使えません");
	return x;
};

const say = (text: string): void => {
	const feed = byId("feed");
	const p = document.createElement("p");
	p.textContent = text;
	feed.appendChild(p);
	while (feed.children.length > 5) feed.firstElementChild?.remove();
	setTimeout(() => p.remove(), 4500);
};

const init = (): void => {
	ready = true;
	cv = byId<HTMLCanvasElement>("view");
	c = get2d(cv);
	dark = document.createElement("canvas");
	dc = get2d(dark);

	const hot = byId("hotbar");
	HOTBAR.forEach((it, i) => {
		const b = document.createElement("button");
		b.type = "button";
		b.dataset.item = it;
		b.title = ITEM_NAME[it];
		b.innerHTML = `<kbd>${i + 1}</kbd>${icon(it)}<b>0</b>`;
		b.addEventListener("click", () => g && useItem(g, it));
		hot.appendChild(b);
	});

	const craft = byId("craft-list");
	for (const r of RECIPES) {
		const b = document.createElement("button");
		b.type = "button";
		b.dataset.item = r.id;
		const cost = Object.entries(r.cost)
			.map(([k, n]) => `${n} ${ITEM_NAME[k as Item].toLowerCase()}`)
			.join(", ");
		b.innerHTML = `${icon(r.id)}<span><b>${ITEM_NAME[r.id]}</b><i>${cost}</i></span>`;
		b.addEventListener("click", () => g && craftItem(g, r));
		craft.appendChild(b);
	}
	byId("craft-toggle").addEventListener("click", () =>
		byId("craft").classList.toggle("open"),
	);
	byId("quit").addEventListener(
		"click",
		() => g && finish(g, "Left the wasteland"),
	);

	addEventListener("keydown", (e) => {
		if (!g || g.over) return;
		if (
			e.code.startsWith("Key") ||
			e.code.startsWith("Digit") ||
			e.code.startsWith("Arrow") ||
			e.code.startsWith("Shift") ||
			e.code === "Space" ||
			e.code === "Escape"
		)
			e.preventDefault();
		if (e.repeat) return;
		keys.add(e.code);
		if (e.code.startsWith("Digit")) {
			const it = HOTBAR[Number(e.code.slice(5)) - 1];
			if (it) useItem(g, it);
		}
		if (e.code === "KeyE") feedFire(g);
		if (e.code === "KeyC") byId("craft").classList.toggle("open");
		if (e.code === "Escape") finish(g, "Left the wasteland");
	});
	addEventListener("keyup", (e) => keys.delete(e.code));
	addEventListener("blur", () => {
		keys.clear();
		mouse.down = false;
		stick.id = -1;
	});

	cv.addEventListener("pointerdown", (e) => {
		e.preventDefault();
		cv.setPointerCapture(e.pointerId);
		if (e.pointerType === "touch" && e.clientX < innerWidth * 0.4) {
			stick.id = e.pointerId;
			stick.ox = e.clientX;
			stick.oy = e.clientY;
			stick.x = stick.y = 0;
			return;
		}
		mouse.x = e.clientX;
		mouse.y = e.clientY;
		mouse.down = true;
		mouse.aimed = true;
	});
	cv.addEventListener("pointermove", (e) => {
		if (e.pointerId === stick.id) {
			const dx = (e.clientX - stick.ox) / 50;
			const dy = (e.clientY - stick.oy) / 50;
			const l = Math.max(1, Math.hypot(dx, dy));
			stick.x = dx / l;
			stick.y = dy / l;
			return;
		}
		if (e.pointerType === "touch" && !mouse.down) return;
		mouse.x = e.clientX;
		mouse.y = e.clientY;
		mouse.aimed = true;
	});
	const up = (e: PointerEvent) => {
		if (e.pointerId === stick.id) {
			stick.id = -1;
			stick.x = stick.y = 0;
			return;
		}
		mouse.down = false;
		if (e.pointerType === "touch") mouse.aimed = false;
	};
	cv.addEventListener("pointerup", up);
	cv.addEventListener("pointercancel", up);
	cv.addEventListener("contextmenu", (e) => e.preventDefault());

	startLoop(step, draw);
};

// ───────── 世界を作る ─────────

const makeNodes = (): Node[] => {
	const nodes: Node[] = [];
	const put = (
		type: Node["type"],
		n: number,
		r: number,
		stock: number,
		where: () => [number, number],
	) => {
		for (let i = 0; i < n; i++) {
			for (let tries = 0; tries < 30; tries++) {
				const [x, y] = where();
				if (dist(x, y, C - 800, C) < 120) continue;
				if (nodes.some((o) => dist(x, y, o.x, o.y) < o.r + r + 26)) continue;
				nodes.push({ x, y, r, type, stock, max: stock, back: 0 });
				break;
			}
		}
	};
	const outside = (): [number, number] => {
		for (;;) {
			const x = rnd(80, W - 80);
			const y = rnd(80, W - 80);
			if (dist(x, y, C, C) > RAD_R + 60) return [x, y];
		}
	};
	const ring = (a: number, b: number) => (): [number, number] => {
		const t = rnd(0, Math.PI * 2);
		const d = rnd(a, b);
		return [C + Math.cos(t) * d, C + Math.sin(t) * d];
	};
	put("crate", 14, 20, 3, ring(60, RAD_R - 50));
	put("iron", 8, 24, 12, ring(RAD_R - 120, RAD_R + 160));
	put("iron", 12, 24, 12, outside);
	put("tree", 95, 34, 20, outside);
	put("stone", 48, 26, 16, outside);
	put("bush", 42, 18, 3, outside);
	return nodes;
};

const newMob = (type: Mob["type"], x: number, y: number, zone = false): Mob => {
	const max = type === "ghoul" ? 40 : 60;
	return {
		x,
		y,
		hp: max,
		max,
		type,
		ang: 0,
		cd: 0,
		zone,
		tx: x,
		ty: y,
		flee: 0,
		gift: 0,
		hit: 0,
	};
};

const spawnScav = (s: Run): void => {
	for (let i = 0; i < 20; i++) {
		const x = rnd(100, W - 100);
		const y = rnd(100, W - 100);
		if (dist(x, y, C, C) < RAD_R + 200 || dist(x, y, s.x, s.y) < 500) continue;
		s.mobs.push(newMob("scav", x, y));
		return;
	}
};

export const startRun = (opts: RunOpts): void => {
	if (!ready) init();
	const inv = Object.fromEntries(
		Object.keys(ITEM_NAME).map((k) => [k, 0]),
	) as Record<Item, number>;
	inv.berry = 3;
	const s: Run = {
		opts,
		t: 0,
		over: false,
		x: C - 800,
		y: C,
		ang: 0,
		hp: 100,
		food: 100,
		warm: 100,
		rad: 0,
		stam: 100,
		inv,
		swing: 0,
		cd: 0,
		hurt: 0,
		karma: 0,
		caps: 0,
		kills: 0,
		nodes: makeNodes(),
		builds: [],
		mobs: [],
		scavBack: 0,
	};
	for (let i = 0; i < 6; i++) {
		const t = rnd(0, Math.PI * 2);
		const d = rnd(60, RAD_R - 60);
		s.mobs.push(
			newMob("ghoul", C + Math.cos(t) * d, C + Math.sin(t) * d, true),
		);
	}
	for (let i = 0; i < 4; i++) spawnScav(s);
	keys.clear();
	mouse.down = false;
	mouse.aimed = false;
	stick.id = -1;
	stick.x = stick.y = 0;
	byId("feed").textContent = "";
	byId("craft").classList.toggle("open", innerWidth > 760);
	g = s;
	say("Day 1. Gather wood and stone before dark.");
	hud(s);
};

// ───────── 時刻 ─────────

const nightness = (t: number): number => {
	const td = t % DAY;
	if (td < NIGHT_AT - DUSK) return 0;
	if (td < NIGHT_AT) return (td - (NIGHT_AT - DUSK)) / DUSK;
	if (td < DAY - DUSK) return 1;
	return (DAY - td) / DUSK;
};

const clock = (t: number): string => {
	const td = t % DAY;
	const h =
		td < NIGHT_AT
			? 6 + (td / NIGHT_AT) * 16
			: (22 + ((td - NIGHT_AT) / (DAY - NIGHT_AT)) * 8) % 24;
	const hh = Math.floor(h);
	const mm = Math.floor((h - hh) * 6) * 10;
	return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
};

const dayOf = (t: number): number => Math.floor(t / DAY) + 1;
const scoreOf = (s: Run): number => Math.floor(s.t / 60) + s.kills * 20;

// ───────── 行動 ─────────

const craftItem = (s: Run, r: Recipe): void => {
	if ((r.id === "pick" || r.id === "spear") && s.inv[r.id] > 0) return;
	for (const [k, n] of Object.entries(r.cost) as [Item, number][])
		if (s.inv[k] < n) {
			say(`Need ${n} ${ITEM_NAME[k].toLowerCase()}`);
			return;
		}
	for (const [k, n] of Object.entries(r.cost) as [Item, number][])
		s.inv[k] -= n;
	s.inv[r.id]++;
	say(`Crafted ${ITEM_NAME[r.id]}`);
	hud(s);
};

const useItem = (s: Run, it: Item): void => {
	if (s.over || s.inv[it] <= 0) return;
	if (PLACEABLE.has(it)) {
		const x = clamp(s.x + Math.cos(s.ang) * 46, 20, W - 20);
		const y = clamp(s.y + Math.sin(s.ang) * 46, 20, W - 20);
		const blocked =
			s.nodes.some((n) => !n.back && dist(x, y, n.x, n.y) < n.r + 16) ||
			s.builds.some((b) => dist(x, y, b.x, b.y) < 34);
		if (blocked) {
			say("No room here");
			return;
		}
		if (it === "bag") s.builds = s.builds.filter((b) => b.type !== "bag");
		s.builds.push({
			x,
			y,
			type: it as Build["type"],
			hp: it === "wall" ? 150 : 100,
			fuel: it === "fire" ? 90 * 60 : 0,
			cd: 0,
		});
		if (it === "bag") say("Respawn point set");
	} else if (it === "berry") s.food = Math.min(100, s.food + 8);
	else if (it === "can") s.food = Math.min(100, s.food + 30);
	else if (it === "bandage") s.hp = Math.min(100, s.hp + 35);
	s.inv[it]--;
	hud(s);
};

const feedFire = (s: Run): void => {
	const f = s.builds.find(
		(b) => b.type === "fire" && dist(s.x, s.y, b.x, b.y) < 80,
	);
	if (!f) return;
	if (s.inv.wood < 5) {
		say("Need 5 wood to feed the fire");
		return;
	}
	s.inv.wood -= 5;
	f.fuel = Math.min(180 * 60, f.fuel + 45 * 60);
	say("Fire fed (+45 s)");
};

const killMob = (s: Run, m: Mob, credit: boolean): void => {
	s.mobs.splice(s.mobs.indexOf(m), 1);
	if (!credit) return;
	if (m.type === "ghoul") {
		s.kills++;
		s.karma = Math.min(100, s.karma + 1);
		const caps = ri(1, 3);
		s.caps += caps;
		if (Math.random() < 0.5) s.inv.cloth++;
		say(`Ghoul down. +${caps} caps`);
	} else {
		if (m.flee >= 0) {
			s.karma -= 25;
			say("You killed a survivor. Karma −25");
		} else say("Raider down");
		s.inv.wood += 10;
		s.inv.can += 2;
		s.caps += 5;
		s.scavBack = s.t + 60 * 60;
	}
};

const swingAt = (s: Run): void => {
	const tired = s.stam < 5;
	s.cd = tired ? 44 : 24;
	s.stam = Math.max(0, s.stam - 5);
	s.swing = 10;
	const inArc = (x: number, y: number, r: number): boolean => {
		const d = dist(s.x, s.y, x, y);
		if (d > 46 + r) return false;
		let a = Math.atan2(y - s.y, x - s.x) - s.ang;
		a = Math.atan2(Math.sin(a), Math.cos(a));
		return Math.abs(a) < 1 || d < r + 8;
	};
	const dmg = s.inv.spear ? 22 : 8;
	let hitMob = false;
	for (const m of [...s.mobs]) {
		if (!inArc(m.x, m.y, 15)) continue;
		hitMob = true;
		m.hp -= dmg;
		m.hit = 8;
		const a = Math.atan2(m.y - s.y, m.x - s.x);
		m.x += Math.cos(a) * 10;
		m.y += Math.sin(a) * 10;
		if (m.type === "scav" && m.flee >= 0) m.flee = 300;
		if (m.hp <= 0) killMob(s, m, true);
	}
	if (hitMob) return;

	let best: Node | null = null;
	let bd = 1e9;
	for (const n of s.nodes) {
		if (n.back || !inArc(n.x, n.y, n.r)) continue;
		const d = dist(s.x, s.y, n.x, n.y) - n.r;
		if (d < bd) {
			bd = d;
			best = n;
		}
	}
	if (best) {
		const n = best;
		const per = s.inv.pick ? 3 : 1;
		if (n.type === "iron" && !s.inv.pick) {
			say("Scrap iron needs a pickaxe");
			return;
		}
		if (n.type === "tree") s.inv.wood += Math.min(per, n.stock);
		else if (n.type === "stone") s.inv.stone += Math.min(per, n.stock);
		else if (n.type === "iron") s.inv.iron += Math.min(2, n.stock);
		else if (n.type === "bush") s.inv.berry++;
		n.stock -=
			n.type === "bush" || n.type === "crate" ? 1 : n.type === "iron" ? 2 : per;
		if (n.stock <= 0) {
			n.stock = 0;
			if (n.type === "crate") {
				const caps = ri(3, 8);
				const can = ri(0, 2);
				const cloth = ri(0, 2);
				const iron = ri(0, 3);
				s.caps += caps;
				s.inv.can += can;
				s.inv.cloth += cloth;
				s.inv.iron += iron;
				say(
					`Crate: +${caps} caps${can ? `, ${can} cans` : ""}${cloth ? `, ${cloth} cloth` : ""}${iron ? `, ${iron} iron` : ""}`,
				);
			}
			n.back =
				s.t + (n.type === "bush" ? 40 : n.type === "crate" ? 90 : 120) * 60;
		}
		return;
	}
	for (const b of [...s.builds]) {
		if (!inArc(b.x, b.y, 18)) continue;
		b.hp -= 25;
		if (b.hp <= 0) s.builds.splice(s.builds.indexOf(b), 1);
		return;
	}
};

const finish = (s: Run, cause: string): void => {
	if (s.over) return;
	s.over = true;
	s.opts.onEnd({
		score: scoreOf(s),
		days: dayOf(s.t),
		kills: s.kills,
		caps: s.caps,
		karma: s.karma,
		cause,
	});
};

const die = (s: Run, cause: string): void => {
	const bag = s.builds.find((b) => b.type === "bag");
	if (!bag) {
		finish(s, cause);
		return;
	}
	s.builds.splice(s.builds.indexOf(bag), 1);
	s.x = bag.x;
	s.y = bag.y;
	s.hp = 60;
	s.food = Math.max(s.food, 50);
	s.warm = Math.max(s.warm, 60);
	s.rad = 0;
	s.stam = 100;
	for (const k of STACKS) s.inv[k] = Math.floor(s.inv[k] / 2);
	say(`${cause}. You wake in your sleeping bag with half your pack.`);
};

/** 木・岩・壁から押し出す。押されたら true */
const pushOut = (
	s: Run,
	o: { x: number; y: number },
	r: number,
): Build | boolean => {
	let hit: Build | boolean = false;
	for (const n of s.nodes) {
		if (n.back || n.type === "bush") continue;
		const min = n.r * 0.72 + r;
		const d = dist(o.x, o.y, n.x, n.y);
		if (d < min && d > 0.01) {
			o.x = n.x + ((o.x - n.x) / d) * min;
			o.y = n.y + ((o.y - n.y) / d) * min;
			hit = hit || true;
		}
	}
	for (const b of s.builds) {
		if (b.type !== "wall") continue;
		const min = 20 + r;
		const d = dist(o.x, o.y, b.x, b.y);
		if (d < min && d > 0.01) {
			o.x = b.x + ((o.x - b.x) / d) * min;
			o.y = b.y + ((o.y - b.y) / d) * min;
			hit = b;
		}
	}
	o.x = clamp(o.x, 16, W - 16);
	o.y = clamp(o.y, 16, W - 16);
	return hit;
};

// ───────── 1ステップ ─────────

const step = (): void => {
	const s = g;
	if (!s || s.over) return;
	s.t++;
	const night = nightness(s.t);

	// 移動
	let mx = stick.x;
	let my = stick.y;
	if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
	if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;
	if (keys.has("KeyW") || keys.has("ArrowUp")) my -= 1;
	if (keys.has("KeyS") || keys.has("ArrowDown")) my += 1;
	const len = Math.hypot(mx, my);
	const moving = len > 0.15;
	const wantSprint =
		keys.has("ShiftLeft") ||
		keys.has("ShiftRight") ||
		(stick.id >= 0 && len > 0.95);
	const sprint = moving && wantSprint && s.stam > 1;
	if (moving) {
		const sp = sprint ? 3.6 : 2.4;
		s.x += (mx / len) * sp;
		s.y += (my / len) * sp;
	}
	pushOut(s, s, 14);
	if (mouse.aimed)
		s.ang = Math.atan2(mouse.y - innerHeight / 2, mouse.x - innerWidth / 2);
	else if (moving) s.ang = Math.atan2(my, mx);

	// 体の数字
	s.food = Math.max(0, s.food - (sprint ? 0.9 : 0.45) * SEC);
	if (sprint) s.stam = Math.max(0, s.stam - 18 * SEC);
	else s.stam = Math.min(100, s.stam + (s.food < 20 ? 6 : 12) * SEC);
	const nearFire = s.builds.some(
		(b) => b.type === "fire" && b.fuel > 0 && dist(s.x, s.y, b.x, b.y) < 150,
	);
	if (nearFire) s.warm = Math.min(100, s.warm + 6 * SEC);
	else if (night > 0.5) s.warm = Math.max(0, s.warm - 1.2 * SEC);
	else s.warm = Math.min(100, s.warm + 2 * SEC);
	const inZone = dist(s.x, s.y, C, C) < RAD_R;
	s.rad = clamp(s.rad + (inZone ? 2.5 : -1) * SEC, 0, 100);
	if (s.food <= 0) s.hp -= 2 * SEC;
	if (s.warm <= 0) s.hp -= 2 * SEC;
	if (s.rad >= 100) s.hp -= 4 * SEC;
	if (s.food > 40 && s.warm > 40 && s.rad < 50)
		s.hp = Math.min(100, s.hp + 1 * SEC);

	// 殴る
	if (s.cd > 0) s.cd--;
	if (s.swing > 0) s.swing--;
	if (s.hurt > 0) s.hurt--;
	if ((mouse.down || keys.has("Space")) && s.cd <= 0) swingAt(s);

	// 建てたもの
	for (const b of [...s.builds]) {
		if (b.cd > 0) b.cd--;
		if (b.type === "fire" && b.fuel > 0) b.fuel--;
		if (b.hp <= 0) s.builds.splice(s.builds.indexOf(b), 1);
	}

	// 生えなおし
	for (const n of s.nodes)
		if (n.back && s.t >= n.back) {
			n.back = 0;
			n.stock = n.max;
		}

	// わく
	if (s.t % 120 === 0) {
		const day = dayOf(s.t);
		const wild = s.mobs.filter((m) => m.type === "ghoul" && !m.zone).length;
		if (night > 0.5 && wild < Math.min(3 + day * 2, 16)) {
			const a = rnd(0, Math.PI * 2);
			const d = rnd(620, 760);
			s.mobs.push(
				newMob(
					"ghoul",
					clamp(s.x + Math.cos(a) * d, 30, W - 30),
					clamp(s.y + Math.sin(a) * d, 30, W - 30),
				),
			);
		}
		if (s.mobs.filter((m) => m.zone).length < 6) {
			const a = rnd(0, Math.PI * 2);
			const d = rnd(60, RAD_R - 60);
			const x = C + Math.cos(a) * d;
			const y = C + Math.sin(a) * d;
			if (dist(x, y, s.x, s.y) > 500) s.mobs.push(newMob("ghoul", x, y, true));
		}
		if (s.scavBack && s.t >= s.scavBack) {
			s.scavBack = 0;
			spawnScav(s);
		}
	}

	// 敵と生存者
	for (const m of [...s.mobs]) {
		if (m.cd > 0) m.cd--;
		if (m.hit > 0) m.hit--;
		const d = dist(m.x, m.y, s.x, s.y);
		let sp = 0;
		let chase = false;
		if (m.type === "ghoul") {
			if (!m.zone && night < 0.5) {
				m.hp -= 0.15;
				if (m.hp <= 0) {
					killMob(s, m, false);
					continue;
				}
			}
			const sight = m.zone ? 380 : 800;
			chase = d < sight && (!m.zone || dist(s.x, s.y, C, C) < RAD_R + 220);
			sp = chase ? 1.5 : 0.6;
		} else {
			if (m.flee > 0) m.flee--;
			const raider = s.karma <= -25;
			if (raider) m.flee = -1;
			else if (m.flee < 0) m.flee = 0;
			chase = raider && d < 360;
			sp = chase ? 1.9 : m.flee > 0 ? 2.1 : 0.7;
			if (!raider && s.karma >= 20 && d < 40 && m.gift !== dayOf(s.t)) {
				m.gift = dayOf(s.t);
				s.inv.can++;
				say("A survivor hands you a can.");
			}
		}
		if (chase) {
			m.tx = s.x;
			m.ty = s.y;
		} else if (m.type === "scav" && m.flee > 0) {
			m.tx = m.x + (m.x - s.x);
			m.ty = m.y + (m.y - s.y);
		} else if (dist(m.x, m.y, m.tx, m.ty) < 20 || Math.random() < 0.003) {
			if (m.zone) {
				const a = rnd(0, Math.PI * 2);
				const r = rnd(40, RAD_R - 40);
				m.tx = C + Math.cos(a) * r;
				m.ty = C + Math.sin(a) * r;
			} else {
				m.tx = clamp(m.x + rnd(-300, 300), 40, W - 40);
				m.ty = clamp(m.y + rnd(-300, 300), 40, W - 40);
				if (m.type === "scav" && dist(m.tx, m.ty, C, C) < RAD_R + 80)
					m.tx = m.x;
			}
		}
		const td = dist(m.x, m.y, m.tx, m.ty);
		if (td > 2) {
			m.ang = Math.atan2(m.ty - m.y, m.tx - m.x);
			if (!chase || d > 26) {
				m.x += Math.cos(m.ang) * sp;
				m.y += Math.sin(m.ang) * sp;
			}
		}
		const wall = pushOut(s, m, 13);
		if (chase && typeof wall === "object" && m.cd <= 0) {
			wall.hp -= 10;
			m.cd = 48;
		}
		if (m.type === "ghoul" || chase)
			for (const b of s.builds) {
				if (b.type !== "trap" || b.cd > 0 || dist(m.x, m.y, b.x, b.y) > 26)
					continue;
				m.hp -= 20;
				m.hit = 8;
				b.hp -= 10;
				b.cd = 30;
			}
		if (m.hp <= 0) {
			killMob(s, m, true);
			continue;
		}
		if (chase && d < 32 && m.cd <= 0) {
			m.cd = 48;
			s.hp -= m.type === "ghoul" ? 10 : 8;
			s.hurt = 12;
			if (s.hp <= 0) {
				die(s, m.type === "ghoul" ? "Eaten by a ghoul" : "Killed by a raider");
				break;
			}
		}
	}

	if (!s.over && s.hp <= 0)
		die(
			s,
			s.rad >= 100
				? "Radiation sickness"
				: s.food <= 0
					? "Starved"
					: s.warm <= 0
						? "Froze in the night"
						: "Died of wounds",
		);

	if (s.t % DAY === NIGHT_AT - DUSK)
		say("Dusk. Ghouls come out at night. Light a fire.");
	if (s.t % DAY === 0) say(`Day ${dayOf(s.t)}. The ghouls burn in the sun.`);
	if (s.t % 6 === 0) hud(s);
};

// ───────── HUD ─────────

const hud = (s: Run): void => {
	const bar = (id: string, v: number) => {
		const e = byId(id);
		e.style.setProperty("--v", `${clamp(v, 0, 100)}%`);
		e.classList.toggle("low", id === "bar-rad" ? v > 75 : v < 25);
	};
	bar("bar-hp", s.hp);
	bar("bar-food", s.food);
	bar("bar-warm", s.warm);
	bar("bar-rad", s.rad);
	bar("bar-stam", s.stam);
	byId("t-day").textContent = `Day ${dayOf(s.t)} · ${clock(s.t)}`;
	byId("t-caps").textContent = String(s.caps);
	byId("t-karma").textContent = String(s.karma);
	byId("t-score").textContent = String(scoreOf(s));
	const res: Item[] = ["wood", "stone", "iron", "cloth"];
	for (const k of res) byId(`r-${k}`).textContent = String(s.inv[k]);
	for (const b of byId("hotbar").querySelectorAll<HTMLButtonElement>(
		"button",
	)) {
		const n = s.inv[b.dataset.item as Item];
		const cnt = b.querySelector("b");
		if (cnt) cnt.textContent = String(n);
		b.classList.toggle("none", n <= 0);
	}
	for (const b of byId("craft-list").querySelectorAll<HTMLButtonElement>(
		"button",
	)) {
		const id = b.dataset.item as Item;
		const r = RECIPES.find((x) => x.id === id);
		if (!r) continue;
		const owned = (id === "pick" || id === "spear") && s.inv[id] > 0;
		const can = (Object.entries(r.cost) as [Item, number][]).every(
			([k, n]) => s.inv[k] >= n,
		);
		b.classList.toggle("owned", owned);
		b.classList.toggle("none", !can && !owned);
	}
};

// ───────── 絵 ─────────

/** 生存者（プレイヤー・ほかの生存者・スキンの見本） */
export const drawSurvivor = (
	x: CanvasRenderingContext2D,
	px: number,
	py: number,
	ang: number,
	skin: Skin,
	swing = 0,
	tool: "none" | "pick" | "spear" = "none",
): void => {
	x.save();
	x.translate(px, py);
	x.rotate(ang);
	const k = swing / 10;
	x.lineWidth = 3;
	x.strokeStyle = "#1f2a22";
	if (tool !== "none") {
		x.save();
		x.rotate(-0.5 + k * 1.2);
		x.strokeStyle = "#6b4a2b";
		x.lineWidth = 4;
		x.beginPath();
		x.moveTo(8, 12);
		x.lineTo(tool === "spear" ? 46 : 32, 12);
		x.stroke();
		x.fillStyle = "#b9bdb6";
		x.beginPath();
		if (tool === "spear") {
			x.moveTo(52, 12);
			x.lineTo(42, 7);
			x.lineTo(42, 17);
		} else {
			x.moveTo(30, 2);
			x.lineTo(36, 12);
			x.lineTo(30, 22);
			x.lineTo(27, 12);
		}
		x.fill();
		x.restore();
		x.strokeStyle = "#1f2a22";
		x.lineWidth = 3;
	}
	x.fillStyle = skin.body;
	for (const side of [-1, 1]) {
		const reach = side === 1 ? 13 + k * 12 : 13;
		x.beginPath();
		x.arc(reach, side * 12, 6, 0, Math.PI * 2);
		x.fill();
		x.stroke();
	}
	x.beginPath();
	x.arc(0, 0, 15, 0, Math.PI * 2);
	x.fill();
	x.stroke();
	if (skin.style === "helmet") {
		x.fillStyle = skin.hat;
		x.beginPath();
		x.arc(-2, 0, 11, 0, Math.PI * 2);
		x.fill();
		x.stroke();
	} else if (skin.style === "hood") {
		x.strokeStyle = skin.hat;
		x.lineWidth = 6;
		x.beginPath();
		x.arc(0, 0, 10, 0.6, Math.PI * 2 - 0.6);
		x.stroke();
		x.fillStyle = "#1f2a22";
		x.fillRect(7, -5, 5, 10);
	} else if (skin.style === "visor") {
		x.fillStyle = skin.hat;
		x.fillRect(4, -10, 7, 20);
		x.strokeRect(4, -10, 7, 20);
	}
	x.restore();
};

const SCAV: Skin = {
	id: "scav",
	name: "",
	cost: 0,
	body: "#9aa39a",
	hat: "#4a5560",
	style: "helmet",
};
const RAIDER: Skin = { ...SCAV, body: "#b0705c", hat: "#6e2f26" };

const draw = (): void => {
	const s = g;
	if (!s) return;
	const dpr = devicePixelRatio || 1;
	const w = Math.round(innerWidth * dpr);
	const h = Math.round(innerHeight * dpr);
	if (cv.width !== w || cv.height !== h) {
		cv.width = dark.width = w;
		cv.height = dark.height = h;
	}
	const z = clamp(Math.min(innerWidth, innerHeight) / 620, 0.6, 1.5) * dpr;
	const ox = w / 2 - s.x * z;
	const oy = h / 2 - s.y * z;
	const vw = w / z / 2 + 80;
	const vh = h / z / 2 + 80;
	const seen = (x: number, y: number) =>
		Math.abs(x - s.x) < vw && Math.abs(y - s.y) < vh;

	c.setTransform(1, 0, 0, 1, 0, 0);
	c.fillStyle = "#262f24";
	c.fillRect(0, 0, w, h);
	c.setTransform(z, 0, 0, z, ox, oy);
	c.fillStyle = "#56623f";
	c.fillRect(0, 0, W, W);
	c.strokeStyle = "#4e5a3a";
	c.lineWidth = 2;
	c.beginPath();
	for (let i = 0; i <= W; i += 100) {
		c.moveTo(i, 0);
		c.lineTo(i, W);
		c.moveTo(0, i);
		c.lineTo(W, i);
	}
	c.stroke();

	// 汚染地帯
	c.fillStyle = "#6a6a3466";
	c.beginPath();
	c.arc(C, C, RAD_R, 0, Math.PI * 2);
	c.fill();
	c.setLineDash([14, 10]);
	c.strokeStyle = "#bcb33e";
	c.lineWidth = 3;
	c.stroke();
	c.setLineDash([]);

	c.lineJoin = "round";
	for (const b of s.builds) {
		if (!seen(b.x, b.y)) continue;
		c.lineWidth = 3;
		c.strokeStyle = "#1f2a22";
		if (b.type === "bag") {
			c.fillStyle = "#7a5a3a";
			c.beginPath();
			c.roundRect(b.x - 22, b.y - 12, 44, 24, 8);
			c.fill();
			c.stroke();
			c.fillStyle = "#b9a37a";
			c.fillRect(b.x - 18, b.y - 8, 10, 16);
		} else if (b.type === "trap") {
			c.fillStyle = "#5a4630";
			c.fillRect(b.x - 18, b.y - 18, 36, 36);
			c.strokeRect(b.x - 18, b.y - 18, 36, 36);
			c.fillStyle = "#c9cdc6";
			for (let i = -1; i <= 1; i++)
				for (let j = -1; j <= 1; j++) {
					c.beginPath();
					c.moveTo(b.x + i * 11, b.y + j * 11 - 5);
					c.lineTo(b.x + i * 11 + 4, b.y + j * 11 + 4);
					c.lineTo(b.x + i * 11 - 4, b.y + j * 11 + 4);
					c.fill();
				}
		}
	}

	for (const n of s.nodes) {
		if (!seen(n.x, n.y)) continue;
		c.globalAlpha = n.back ? 0.3 : 1;
		c.lineWidth = 3;
		c.strokeStyle = "#1f2a22";
		if (n.type === "tree") {
			c.fillStyle = "#2f5a35";
			c.beginPath();
			c.arc(n.x, n.y, n.r, 0, Math.PI * 2);
			c.fill();
			c.stroke();
			c.fillStyle = "#3f7343";
			c.beginPath();
			c.arc(n.x - 5, n.y - 5, n.r * 0.55, 0, Math.PI * 2);
			c.fill();
		} else if (n.type === "stone" || n.type === "iron") {
			c.fillStyle = n.type === "stone" ? "#8b908a" : "#6d7378";
			c.beginPath();
			for (let i = 0; i < 7; i++) {
				const a = (i / 7) * Math.PI * 2;
				const r = n.r * (i % 2 ? 0.82 : 1);
				c.lineTo(n.x + Math.cos(a) * r, n.y + Math.sin(a) * r);
			}
			c.closePath();
			c.fill();
			c.stroke();
			if (n.type === "iron") {
				c.fillStyle = "#b5672f";
				for (const [dx, dy] of [
					[-8, -4],
					[6, 6],
					[5, -9],
				])
					c.fillRect(n.x + dx - 3, n.y + dy - 3, 7, 6);
			}
		} else if (n.type === "bush") {
			c.fillStyle = "#4b7d3c";
			c.beginPath();
			c.arc(n.x, n.y, n.r, 0, Math.PI * 2);
			c.fill();
			c.stroke();
			c.fillStyle = "#c0392b";
			for (let i = 0; i < n.stock; i++) {
				c.beginPath();
				c.arc(
					n.x + Math.cos(i * 2.1) * 8,
					n.y + Math.sin(i * 2.1) * 8,
					4,
					0,
					Math.PI * 2,
				);
				c.fill();
			}
		} else {
			c.fillStyle = "#8a6a3c";
			c.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
			c.strokeRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
			c.beginPath();
			c.moveTo(n.x - n.r, n.y - n.r);
			c.lineTo(n.x + n.r, n.y + n.r);
			c.moveTo(n.x + n.r, n.y - n.r);
			c.lineTo(n.x - n.r, n.y + n.r);
			c.stroke();
		}
	}
	c.globalAlpha = 1;

	for (const b of s.builds) {
		if (!seen(b.x, b.y)) continue;
		c.lineWidth = 3;
		c.strokeStyle = "#1f2a22";
		if (b.type === "wall") {
			c.fillStyle = "#7a5a34";
			c.beginPath();
			c.roundRect(b.x - 20, b.y - 20, 40, 40, 5);
			c.fill();
			c.stroke();
			c.beginPath();
			c.moveTo(b.x - 20, b.y - 6);
			c.lineTo(b.x + 20, b.y - 6);
			c.moveTo(b.x - 20, b.y + 8);
			c.lineTo(b.x + 20, b.y + 8);
			c.stroke();
			if (b.hp < 150) {
				c.fillStyle = "#1f2a22";
				c.fillRect(b.x - 18, b.y - 30, 36, 5);
				c.fillStyle = "#48b941";
				c.fillRect(b.x - 18, b.y - 30, (36 * b.hp) / 150, 5);
			}
		} else if (b.type === "fire") {
			c.fillStyle = "#6d7378";
			c.beginPath();
			c.arc(b.x, b.y, 16, 0, Math.PI * 2);
			c.fill();
			c.stroke();
			c.fillStyle = b.fuel > 0 ? "#e08a2c" : "#2a2a28";
			c.beginPath();
			c.arc(
				b.x,
				b.y,
				9 + (b.fuel > 0 ? Math.sin(s.t / 5) * 1.5 : 0),
				0,
				Math.PI * 2,
			);
			c.fill();
			if (b.fuel > 0) {
				c.fillStyle = "#f3d35a";
				c.beginPath();
				c.arc(b.x, b.y, 4, 0, Math.PI * 2);
				c.fill();
			}
		}
	}

	for (const m of s.mobs) {
		if (!seen(m.x, m.y)) continue;
		if (m.type === "ghoul") {
			c.save();
			c.translate(m.x, m.y);
			c.rotate(m.ang);
			c.lineWidth = 3;
			c.strokeStyle = "#1f2a22";
			c.fillStyle = m.hit ? "#e8e8d0" : m.zone ? "#a9b86a" : "#93a88a";
			for (const side of [-1, 1]) {
				c.beginPath();
				c.arc(16, side * 9, 5, 0, Math.PI * 2);
				c.fill();
				c.stroke();
			}
			c.beginPath();
			c.arc(0, 0, 15, 0, Math.PI * 2);
			c.fill();
			c.stroke();
			c.fillStyle = "#1f2a22";
			c.fillRect(5, -7, 4, 4);
			c.fillRect(5, 3, 4, 4);
			c.restore();
		} else drawSurvivor(c, m.x, m.y, m.ang, m.flee < 0 ? RAIDER : SCAV);
		if (m.hp < m.max) {
			c.fillStyle = "#1f2a22";
			c.fillRect(m.x - 16, m.y - 28, 32, 5);
			c.fillStyle = "#c0392b";
			c.fillRect(m.x - 16, m.y - 28, (32 * Math.max(0, m.hp)) / m.max, 5);
		}
	}

	const skin = SKINS.find((k) => k.id === s.opts.skin) ?? SKINS[0];
	if (skin)
		drawSurvivor(
			c,
			s.x,
			s.y,
			s.ang,
			skin,
			s.swing,
			s.inv.spear ? "spear" : s.inv.pick ? "pick" : "none",
		);
	c.font = "13px Viga, sans-serif";
	c.textAlign = "center";
	c.lineWidth = 3;
	c.strokeStyle = "#1f2a22";
	c.strokeText(s.opts.name, s.x, s.y - 26);
	c.fillStyle = "#e8e4c4";
	c.fillText(s.opts.name, s.x, s.y - 26);

	// 夜：暗くして、自分とたき火のまわりだけ抜く
	const night = nightness(s.t);
	if (night > 0) {
		dc.setTransform(1, 0, 0, 1, 0, 0);
		dc.globalCompositeOperation = "source-over";
		dc.clearRect(0, 0, w, h);
		dc.fillStyle = `rgba(8,13,20,${night * 0.78})`;
		dc.fillRect(0, 0, w, h);
		dc.globalCompositeOperation = "destination-out";
		const hole = (x: number, y: number, r: number) => {
			const sx = x * z + ox;
			const sy = y * z + oy;
			const gr = dc.createRadialGradient(sx, sy, r * z * 0.2, sx, sy, r * z);
			gr.addColorStop(0, "rgba(0,0,0,0.95)");
			gr.addColorStop(1, "rgba(0,0,0,0)");
			dc.fillStyle = gr;
			dc.beginPath();
			dc.arc(sx, sy, r * z, 0, Math.PI * 2);
			dc.fill();
		};
		hole(s.x, s.y, 130);
		for (const b of s.builds)
			if (b.type === "fire" && b.fuel > 0) hole(b.x, b.y, 210);
		c.setTransform(1, 0, 0, 1, 0, 0);
		c.drawImage(dark, 0, 0);
	}
	if (s.hurt > 0) {
		c.setTransform(1, 0, 0, 1, 0, 0);
		c.fillStyle = `rgba(160,30,20,${s.hurt / 40})`;
		c.fillRect(0, 0, w, h);
	}
};
