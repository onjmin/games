// Nokoribi：荒廃した世界で、廃墟をあさり、道具と銃と拠点を作って生きのびる。画面の文字は英語。
// 世界は world.ts、CPUは bot.ts、部屋とサーバーは room.ts、描画は draw.ts。

import "./style.css";
import { noise, tone, unlockAudio } from "../shared/audio";
import { startLoop } from "../shared/loop";
import { Control } from "../tank/control";
import {
	type Camera,
	drawMinimap,
	drawWorld,
	type Ghost,
	itemIcon,
} from "./draw";
import { ITEMS, type ItemId, levelNeed, RECIPES } from "./items";
import { Room, SERVERS } from "./room";
import { CYCLE, DAY, HOT, Surv, TOXIC, type World } from "./world";

const ME_COLOR = "#c9853c";
const SAVE_KEY = "games:nokoribi:save";

interface Save {
	name: string;
	server: string;
	best: number;
}

const load = (): Save => {
	const d: Save = { name: "", server: SERVERS[0].name, best: 0 };
	try {
		const s = { ...d, ...JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}") };
		if (!SERVERS.some((v) => v.name === s.server)) s.server = d.server;
		return s;
	} catch {
		return d;
	}
};
const save = load();
const store = () => {
	try {
		localStorage.setItem(SAVE_KEY, JSON.stringify(save));
	} catch {
		// 保存できなくても遊べる
	}
};

const $ = <T extends HTMLElement>(sel: string) =>
	document.querySelector(sel) as T;
const view = $<HTMLCanvasElement>("#view");
const ctx = view.getContext("2d") as CanvasRenderingContext2D;
const mini = $<HTMLCanvasElement>("#mini");
const mctx = mini.getContext("2d") as CanvasRenderingContext2D;
const ctl = new Control(view);

const serverOf = () =>
	SERVERS.find((v) => v.name === save.server) ?? SERVERS[0];

/**
 * 地域ごとのいまのCPUの数。設定の数を中心に、半分から1.5倍のあいだをゆっくり上下する
 */
const pops = new Map(
	SERVERS.map((v) => [
		v.name,
		Math.max(1, Math.round(v.bots * (0.75 + Math.random() * 0.5))),
	]),
);
/**
 * さっきまでいた部屋のCPUの名前。その人たちはまだ向こうで遊んでいるので、
 * しばらくは別の部屋に同じ名前を出さない
 */
const away = new Map<string, { room: string; until: number }>();
const AWAY_MS = 10 * 60 * 1000;

let room: Room;
let world: World;
let state: "title" | "play" | "dead" = "title";
let me: Surv | null = null;
/** タイトルで映すCPU */
let watch: Surv | null = null;
/** 短いクリックや、持ちものをもう一度タップしたときに1回使う */
let tapUse = false;
const cam: Camera = {
	x: 0,
	y: 0,
	zoom: 1,
	w: innerWidth,
	h: innerHeight,
	dpr: 1,
};

const feed = $("#feed");
const say = (text: string) => {
	const p = document.createElement("p");
	p.textContent = text;
	feed.prepend(p);
	while (feed.children.length > 4) feed.lastChild?.remove();
	setTimeout(() => p.remove(), 6000);
};

const CAUSE: Record<string, string> = {
	cold: "Froze in the cold",
	hunger: "Starved",
	radiation: "Radiation sickness",
	wolf: "Torn apart by feral dogs",
	boar: "Gored by a boar",
	husk: "Dragged down by a husk",
	spikes: "Fell on a spike trap",
	player: "Killed",
};

const newRoom = () => {
	const now = Date.now();
	if (room)
		for (const t of room.bots)
			away.set(t.name, { room: room.server.name, until: now + AWAY_MS });
	const sv = serverOf();
	room = new Room(sv, pops.get(sv.name) ?? sv.bots, () =>
		[...away]
			.filter(([, a]) => a.until > now && a.room !== sv.name)
			.map(([n]) => n),
	);
	world = room.world;
	me = null;
	watch = null;
	world.ev.sfx = sfx;
	room.onDeath = (t, by, cause) => {
		const near = Math.hypot(t.x - cam.x, t.y - cam.y) < 1300;
		if (t === me) die(by, cause);
		else if (by === me) say(`You killed ${t.name}`);
		else if (near && by) say(`${by.name} killed ${t.name}`);
		else if (near) say(`${t.name}: ${(CAUSE[cause] ?? cause).toLowerCase()}`);
	};
};

// ───────── 音 ─────────

const sfx = (name: string, x: number, y: number) => {
	const d = Math.hypot(x - cam.x, y - cam.y);
	const far = name === "gun" || name === "shotgun" ? 1800 : 800;
	if (d > far) return;
	const v = 1 - d / far;
	switch (name) {
		case "chop":
			noise({ dur: 0.07, freq: 700, q: 2, vol: 0.25 * v });
			tone({ freq: 160, to: 90, dur: 0.06, type: "triangle", vol: 0.2 * v });
			break;
		case "rock":
			noise({ dur: 0.05, freq: 2600, q: 3, vol: 0.22 * v });
			tone({ freq: 900, to: 500, dur: 0.04, type: "square", vol: 0.06 * v });
			break;
		case "rustle":
			noise({ dur: 0.09, freq: 3500, q: 0.8, vol: 0.12 * v });
			break;
		case "swing":
			noise({ dur: 0.07, freq: 500, to: 1200, q: 1, vol: 0.06 * v });
			break;
		case "hit":
			tone({ freq: 190, to: 80, dur: 0.1, type: "sawtooth", vol: 0.16 * v });
			noise({ dur: 0.06, freq: 900, vol: 0.14 * v });
			break;
		case "hurt":
			tone({ freq: 320, to: 110, dur: 0.16, type: "sawtooth", vol: 0.2 });
			break;
		case "bite":
			noise({ dur: 0.12, freq: 400, q: 2, vol: 0.25 });
			break;
		case "eat":
			tone({ freq: 420, to: 640, dur: 0.07, type: "triangle", vol: 0.14 * v });
			break;
		case "craft":
			tone({ freq: 660, dur: 0.07, type: "triangle", vol: 0.14 * v });
			tone({ freq: 880, dur: 0.1, type: "triangle", vol: 0.14 * v, at: 0.07 });
			break;
		case "place":
			noise({ dur: 0.08, freq: 300, q: 1.5, vol: 0.2 * v });
			break;
		case "bow":
			tone({ freq: 700, to: 260, dur: 0.09, type: "triangle", vol: 0.12 * v });
			break;
		case "gun":
			noise({ dur: 0.14, freq: 1400, to: 300, q: 0.6, vol: 0.4 * v });
			tone({ freq: 220, to: 60, dur: 0.1, type: "square", vol: 0.14 * v });
			break;
		case "shotgun":
			noise({ dur: 0.28, freq: 900, to: 150, q: 0.5, vol: 0.5 * v });
			tone({ freq: 140, to: 40, dur: 0.18, type: "square", vol: 0.18 * v });
			break;
		case "break":
			noise({ dur: 0.25, freq: 350, to: 120, q: 1, vol: 0.3 * v });
			break;
		case "reload":
			tone({ freq: 300, to: 220, dur: 0.05, type: "square", vol: 0.08 * v });
			noise({ dur: 0.04, freq: 2200, q: 3, vol: 0.12 * v });
			break;
		case "loaded":
			noise({ dur: 0.03, freq: 3200, q: 4, vol: 0.18 * v });
			tone({ freq: 520, dur: 0.04, type: "square", vol: 0.08 * v, at: 0.05 });
			break;
		case "empty":
			tone({ freq: 1400, dur: 0.02, type: "square", vol: 0.08 });
			break;
		case "tick":
			noise({ dur: 0.012, freq: 5000, q: 4, vol: 0.2 });
			break;
	}
};

// ───────── 画面の部品 ─────────

const resize = () => {
	cam.dpr = Math.min(2, devicePixelRatio || 1);
	cam.w = innerWidth;
	cam.h = innerHeight;
	cam.zoom = Math.max(cam.w / 1500, cam.h / 900);
	view.width = Math.round(cam.w * cam.dpr);
	view.height = Math.round(cam.h * cam.dpr);
	const ms = mini.getBoundingClientRect().width || 140;
	mini.width = mini.height = Math.round(ms * cam.dpr);
};
addEventListener("resize", resize);

const hotbar = $("#hotbar");
const bagEl = $("#bag");
const bagGrid = bagEl.querySelector(".grid") as HTMLElement;
const hotName = document.createElement("div");
hotName.id = "hotbar-name";
$("#hud").appendChild(hotName);
const slots: HTMLButtonElement[] = [];
for (let i = 0; i < HOT; i++) {
	const b = document.createElement("button");
	b.type = "button";
	b.addEventListener("click", () => {
		if (!me || state !== "play") return;
		if (me.sel === i) tapUse = true;
		me.sel = i;
		b.blur();
	});
	hotbar.appendChild(b);
	slots.push(b);
}
const bagBtn = document.createElement("button");
bagBtn.type = "button";
bagBtn.className = "bag-btn";
bagBtn.addEventListener("click", () => {
	toggleBag();
	bagBtn.blur();
});
hotbar.appendChild(bagBtn);
const toggleBag = (open = !bagEl.classList.contains("open")) => {
	bagEl.classList.toggle("open", open);
	hotSig = "";
};
/** 袋の中身：押すと、手もとの選んでいる枠と入れかえる */
const bagSlots: HTMLButtonElement[] = [];
const bagSlot = (i: number): HTMLButtonElement => {
	if (bagSlots[i]) return bagSlots[i];
	const b = document.createElement("button");
	b.type = "button";
	b.addEventListener("click", () => {
		if (!me || state !== "play") return;
		const j = HOT + i;
		if (j >= me.inv.length) return;
		[me.inv[me.sel], me.inv[j]] = [me.inv[j], me.inv[me.sel]];
		me.reloadT = 0;
		b.blur();
	});
	bagGrid.appendChild(b);
	bagSlots[i] = b;
	return b;
};
const fillSlot = (b: HTMLButtonElement, s: Surv["inv"][number], key = "") => {
	b.innerHTML = key ? `<span class="k">${key}</span>` : "";
	if (!s) return;
	const img = document.createElement("img");
	img.src = itemIcon(s.id);
	img.alt = ITEMS[s.id].name;
	b.appendChild(img);
	const g = ITEMS[s.id].gun;
	if (ITEMS[s.id].stack > 1 || g) {
		const n = document.createElement("span");
		n.className = "n";
		n.textContent = g ? `${s.mag ?? 0}/${g.mag}` : String(s.n);
		b.appendChild(n);
	}
};
const invSig = (t: Surv) =>
	t.inv.map((s) => (s ? `${s.id}${s.n}.${s.mag ?? ""}` : "")).join(",");
let hotSig = "";
const renderHotbar = () => {
	if (!me) return;
	const open = bagEl.classList.contains("open");
	const sig = `${me.sel}|${me.reloadT > 0}|${open}|${invSig(me)}`;
	if (sig === hotSig) return;
	hotSig = sig;
	// 背負い袋
	const extra = me.inv.length - HOT;
	bagBtn.textContent = extra
		? `Bag ${me.inv.slice(HOT).filter((s) => s).length}/${extra}`
		: "Bag";
	bagBtn.classList.toggle("on", open);
	bagBtn.classList.toggle("none", !extra);
	bagEl.classList.toggle("none", !extra);
	for (let i = 0; i < Math.max(extra, bagSlots.length); i++) {
		const b = bagSlot(i);
		b.hidden = i >= extra;
		if (i < extra) fillSlot(b, me.inv[HOT + i]);
	}
	for (let i = 0; i < HOT; i++) {
		const b = slots[i];
		const s = me.inv[i];
		b.className = i === me.sel ? "on" : "";
		fillSlot(b, s, String(i + 1));
		if (!s) continue;
	}
	const h = me.held;
	const d = h ? ITEMS[h] : null;
	const hint = !d
		? ""
		: d.food
			? "click to eat"
			: d.place
				? "click to place"
				: d.gun
					? me.reloadT > 0
						? "reloading…"
						: `${me.inv[me.sel]?.mag ?? 0}/${d.gun.mag} · ${me.count(d.gun.ammo)} ${ITEMS[d.gun.ammo].name.toLowerCase()} left${ctl.touch ? "" : " · R reload"}`
					: d.heal || d.wear || d.cure || d.pack
						? "click to use"
						: "";
	hotName.textContent = d ? d.name + (hint ? ` — ${hint}` : "") : "";
};

const craftEl = $("#craft");
const craftList = craftEl.querySelector("ul") as HTMLUListElement;
const lvEl = $("#level");
const queueEl = $("#queue");
const NEAR = { bench: "Workbench", fire: "Campfire", furnace: "Smelter" };
const rows = RECIPES.map((r) => {
	const li = document.createElement("li");
	const img = document.createElement("img");
	img.src = itemIcon(r.id);
	img.alt = "";
	const b = document.createElement("b");
	const cost = document.createElement("span");
	li.append(img, b, cost);
	li.addEventListener("click", () => {
		if (!me || state !== "play") return;
		if (me.knows(r)) world.craft(me, r);
		else world.learn(me, r);
		craftSig = "";
	});
	craftList.appendChild(li);
	return { r, li, b, cost };
});
craftEl.querySelector(".toggle")?.addEventListener("click", () => {
	craftEl.classList.toggle("open");
});
let craftSig = "";
const renderCraft = () => {
	if (!me) return;
	const t = me;
	const near = (["bench", "fire", "furnace"] as const).map(
		(k) => !!world.nearBuild(t.x, t.y, k),
	);
	const q = t.queue[0];
	queueEl.textContent = q
		? `Crafting ${ITEMS[q.r.id].name} · ${Math.ceil(q.left / 60)}s${t.queue.length > 1 ? ` (+${t.queue.length - 1})` : ""}`
		: "";
	const sig = `${near}|${t.level}|${t.points}|${t.known.size}|${t.queue.length}|${invSig(t)}`;
	if (sig === craftSig) return;
	craftSig = sig;
	const lv = t.level;
	const k = (t.score - levelNeed(lv)) / (levelNeed(lv + 1) - levelNeed(lv));
	lvEl.innerHTML = `<b>Lv ${lv}</b><i><u style="width:${Math.round(k * 100)}%"></u></i><span class="${t.points ? "has" : ""}">${t.points} pt</span>`;
	for (const { r, li, b, cost } of rows) {
		const known = t.knows(r);
		const at = !r.near || near[["bench", "fire", "furnace"].indexOf(r.near)];
		b.textContent = ITEMS[r.id].name + (r.n > 1 ? ` ×${r.n}` : "");
		cost.textContent = "";
		if (!known) {
			li.className = t.points >= r.sp ? "lock can" : "lock";
			cost.textContent =
				t.points >= r.sp ? `Learn · ${r.sp} pt` : `Locked · ${r.sp} pt`;
			continue;
		}
		li.className = world.canCraft(t, r) ? "ok" : "";
		if (r.near && !at) {
			const em = document.createElement("em");
			em.textContent = `at ${NEAR[r.near]}`;
			b.appendChild(em);
		}
		Object.entries(r.cost).forEach(([id, n], i) => {
			if (i) cost.append(" · ");
			const txt = `${n} ${ITEMS[id as ItemId].name}`;
			if (t.count(id as ItemId) >= (n ?? 0)) cost.append(txt);
			else {
				const s = document.createElement("s");
				s.textContent = txt;
				cost.appendChild(s);
			}
		});
	}
};

const bars = {
	hp: $("#bars .hp"),
	food: $("#bars .food"),
	warm: $("#bars .warm"),
	rad: $("#bars .rad"),
	stam: $("#bars .stam"),
};
const clock = $("#clock");
const tip = $("#tip");
const board = $("#board ol");

const tipFor = (t: Surv): [string, boolean] => {
	const has = (...ids: ItemId[]) => ids.some((i) => t.count(i) > 0);
	const fire = world.warmAt(t.x, t.y);
	if (t.rad > 60)
		return [
			has("pills")
				? "Radiation is high! Leave the toxic zone or take Rad Pills"
				: "Radiation is high! Leave the toxic zone",
			true,
		];
	if (t.warm < 35 && !fire)
		return ["You are freezing! Stand by a campfire", true];
	if (t.food < 30)
		return [
			has("berry", "steak", "meat", "can")
				? "You are starving! Hold food and click to eat"
				: "You are starving! Find berries or loot crates",
			true,
		];
	const late = world.frame % CYCLE > DAY * 0.7;
	if (late && !fire)
		return [
			has("fire")
				? "Night is cold — place your Campfire and stay close"
				: "Night is coming — craft a Campfire",
			false,
		];
	if (!has("axe", "iaxe") && !t.pending("axe"))
		return ["Hit dead trees and rocks, then craft a Stone Hatchet", false];
	if (!has("pick", "ipick") && !t.pending("pick"))
		return ["Craft a Stone Pick to salvage wrecks", false];
	if (
		!has("bench") &&
		!t.pending("bench") &&
		!world.builds.some((b) => b.kind === "bench" && b.owner === t)
	)
		return ["Craft a Workbench — it unlocks weapons and walls", false];
	if (t.points > 0) return ["You have points — learn a new recipe", false];
	if (world.biomeAt(t.x, t.y) === TOXIC)
		return ["Toxic zone: rich loot, but radiation builds up", false];
	if (!has("pistol", "shotgun", "rifle"))
		return ["Break crates in ruins for gun parts and bullets", false];
	return ["", false];
};

const renderHud = () => {
	if (!me) return;
	for (const k of ["hp", "food", "warm", "rad", "stam"] as const) {
		const v = me[k];
		(bars[k].firstElementChild as HTMLElement).style.width = `${v}%`;
		bars[k].classList.toggle(
			"low",
			k === "rad" ? v > 70 : k !== "stam" && v < 30,
		);
	}
	const t = world.frame % CYCLE;
	const night = t >= DAY;
	clock.classList.toggle("night", night);
	(clock.querySelector("b") as HTMLElement).textContent =
		`Day ${world.day} · ${night ? "Night" : t > DAY * 0.8 ? "Dusk" : "Day"}`;
	(clock.querySelector("u") as HTMLElement).style.width =
		`${(night ? 1 - (t - DAY) / (CYCLE - DAY) : 1 - t / DAY) * 100}%`;
	const [text, warn] = tipFor(me);
	tip.textContent = text;
	tip.classList.toggle("warn", warn);
};

const fmt = (n: number) => Math.floor(n).toLocaleString("en-US");

const renderBoard = () => {
	const all = world.survs
		.filter((t) => !t.dead)
		.sort((a, b) => b.score - a.score);
	const top = all.slice(0, 8);
	if (me && !me.dead && !top.includes(me)) top.push(me);
	board.innerHTML = "";
	for (const t of top) {
		const li = document.createElement("li");
		if (t === me) li.className = "me";
		const a = document.createElement("span");
		a.textContent = `${all.indexOf(t) + 1}. ${t.name}`;
		const b = document.createElement("span");
		b.textContent = fmt(t.score);
		li.append(a, b);
		board.appendChild(li);
	}
};

// ───────── 流れ ─────────

const setBody = () => {
	document.body.classList.toggle("title", state === "title");
	document.body.classList.toggle("dead", state === "dead");
	document.body.classList.toggle("touch", ctl.touch);
	ctl.active = state === "play";
};

const show = (id: string | null) => {
	for (const s of document.querySelectorAll(".screen"))
		s.classList.toggle("show", s.id === id);
	setBody();
};

const nameInput = $<HTMLInputElement>("#name");
nameInput.value = save.name;
const bestEl = $(".best");
const showTitle = () => {
	state = "title";
	bestEl.textContent = save.best ? `Best score: ${fmt(save.best)}` : "";
	show("title");
};

const start = () => {
	unlockAudio();
	save.name = nameInput.value.trim();
	store();
	if (!me) {
		me = new Surv(save.name || "Survivor", ME_COLOR, false);
		world.me = me;
	}
	me.name = save.name || "Survivor";
	me.score = 0;
	me.kills = 0;
	me.sel = 0;
	toggleBag(false);
	world.spawn(me);
	cam.x = me.x;
	cam.y = me.y;
	state = "play";
	hotSig = craftSig = "";
	show(null);
	renderBoard();
};

const die = (by: Surv | null, cause: string) => {
	if (!me) return;
	state = "dead";
	const alive = (world.frame - me.bornAt) / 60;
	if (me.score > save.best) {
		save.best = me.score;
		store();
	}
	$("#dead .cause").textContent = by
		? `Killed by ${by.name}`
		: (CAUSE[cause] ?? cause);
	const dl = $("#dead dl");
	dl.innerHTML = "";
	for (const [k, v] of [
		["Score", fmt(me.score)],
		["Level", String(me.level)],
		["Survived", `${Math.floor(alive / 60)}m ${Math.floor(alive % 60)}s`],
		["Kills", String(me.kills)],
		["Best", fmt(save.best)],
	]) {
		const dt = document.createElement("dt");
		dt.textContent = k;
		const dd = document.createElement("dd");
		dd.textContent = v;
		dl.append(dt, dd);
	}
	renderBoard();
	setTimeout(() => state === "dead" && show("dead"), 900);
	setBody();
};

$("#start").addEventListener("click", start);
$("#again").addEventListener("click", start);
$("#to-title").addEventListener("click", showTitle);
nameInput.addEventListener("keydown", (e) => {
	if (e.key === "Enter") start();
});
addEventListener("pointerdown", unlockAudio, { once: true });

// サーバーを選ぶ欄
const pickEl = $("#pick-server");
const pickBtn = pickEl.querySelector("button") as HTMLButtonElement;
const pickUl = pickEl.querySelector("ul") as HTMLUListElement;
const renderServers = () => {
	pickBtn.textContent = `Server: ${serverOf().name}`;
	pickUl.innerHTML = "";
	for (const v of SERVERS) {
		const li = document.createElement("li");
		if (v === serverOf()) li.className = "on";
		const n = document.createElement("span");
		n.className = "n";
		n.textContent = `${(pops.get(v.name) ?? v.bots) + 1} players`;
		li.append(v.name, n);
		li.addEventListener("click", (e) => {
			e.stopPropagation();
			pickEl.classList.remove("open");
			if (v === serverOf()) return;
			save.server = v.name;
			store();
			newRoom();
			renderServers();
		});
		pickUl.appendChild(li);
	}
};
pickBtn.addEventListener("click", (e) => {
	e.stopPropagation();
	pickEl.classList.toggle("open");
});
addEventListener("click", () => pickEl.classList.remove("open"));

const driftPops = () => {
	for (const v of SERVERS) {
		const p = pops.get(v.name) ?? v.bots;
		const lo = Math.max(1, Math.round(v.bots * 0.5));
		const hi = Math.max(lo + 1, Math.round(v.bots * 1.5));
		// 設定の数から離れるほど、戻る向きに動きやすい
		const up = 0.5 + ((v.bots - p) / v.bots) * 0.6;
		pops.set(
			v.name,
			Math.max(lo, Math.min(hi, p + (Math.random() < up ? 1 : -1))),
		);
	}
	room.setPop(pops.get(serverOf().name) ?? serverOf().bots);
	if (!pickEl.classList.contains("open")) renderServers();
};
setInterval(driftPops, 15000);

// 短いクリックでも1回は使う
view.addEventListener("pointerdown", (e) => {
	if (e.pointerType !== "touch" && e.button === 0 && state === "play")
		tapUse = true;
});
view.addEventListener(
	"wheel",
	(e) => {
		if (!me || state !== "play") return;
		me.sel = (me.sel + (e.deltaY > 0 ? 1 : HOT - 1)) % HOT;
	},
	{ passive: true },
);

// ───────── 毎フレーム ─────────

const CODES = [
	"Digit1",
	"Digit2",
	"Digit3",
	"Digit4",
	"Digit5",
	"Digit6",
	"Digit7",
	"Digit8",
];

// Tab で袋を開く（ブラウザのフォーカス移動はさせない）
addEventListener("keydown", (e) => {
	if (state === "play" && e.code === "Tab") e.preventDefault();
});

const input = () => {
	const t = me;
	const hits = ctl.takeHits();
	if (!t || state !== "play" || t.dead) {
		if (t) {
			t.mx = t.my = 0;
			t.use = t.run = false;
		}
		return;
	}
	for (const h of hits) {
		const i = CODES.indexOf(h);
		if (i >= 0) t.sel = i;
		else if (h === "KeyQ") world.drop(t);
		else if (h === "KeyR") t.wantReload = true;
		else if (h === "Tab") toggleBag();
		else if (h === "KeyC") craftEl.classList.toggle("hide");
		else if (h === "KeyE") {
			// そばに袋があれば拾う。なければ食べる
			if (world.pickUp(t)) continue;
			const f = (["steak", "can", "berry", "meat"] as const).find(
				(id) => t.slotOf(id) >= 0 && t.slotOf(id) < HOT,
			);
			if (f) {
				t.sel = t.slotOf(f);
				tapUse = true;
			}
		}
	}
	t.autoPick = ctl.touch;
	[t.mx, t.my] = ctl.moveVec();
	const aim = ctl.aimVec();
	if (ctl.touch) {
		if (aim) t.ang = Math.atan2(aim.y, aim.x);
		else if (t.mx || t.my) t.ang = Math.atan2(t.my, t.mx);
		// スティックをいっぱいに倒すと走る
		t.run = Math.hypot(t.mx, t.my) > 0.97;
	} else {
		t.ang = Math.atan2(ctl.my - cam.h / 2, ctl.mx - cam.w / 2);
		t.run = ctl.down("ShiftLeft", "ShiftRight");
	}
	t.use = ctl.firing() || tapUse;
	// 持ちかえ中や振ったあとのクリックは、使えるようになるまで覚えておく
	if (t.cd === 0 && t.equipT === 0) tapUse = false;
};

const step = () => {
	input();
	room.step();
	const f = world.frame;
	if (state === "play" && me) {
		cam.x = me.x;
		cam.y = me.y;
		if (f % 6 === 0) renderHud();
		if (f % 4 === 0) {
			renderHotbar();
			renderCraft();
		}
		if (f % 30 === 0) renderBoard();
		// 放射線の計器の音：たまるほど細かく鳴る
		if (
			world.biomeAt(me.x, me.y) === TOXIC &&
			Math.random() < 0.03 + me.rad / 400
		)
			sfx("tick", me.x, me.y);
	} else if (state === "title") {
		// 上位のCPUを映す
		if (!watch || watch.dead || watch.gone || f % 1500 === 0) {
			const c = world.survs.filter((t) => t.bot && !t.dead);
			watch =
				c.sort((a, b) => b.score - a.score)[Math.floor(Math.random() * 5)] ??
				null;
		}
		if (watch) {
			const far = Math.hypot(watch.x - cam.x, watch.y - cam.y) > 1500;
			cam.x += (watch.x - cam.x) * (far ? 1 : 0.04);
			cam.y += (watch.y - cam.y) * (far ? 1 : 0.04);
		}
	}
};

const draw = () => {
	let ghost: Ghost | null = null;
	const held = me && state === "play" ? me.held : null;
	const kind = held ? ITEMS[held].place : undefined;
	if (me && kind) {
		const p = world.placeSpot(me);
		ghost = { kind, ...p, ok: world.canPlace(kind, p.x, p.y) };
	}
	drawWorld(ctx, world, cam, state === "title" ? null : me, ghost);
	if (state === "play") {
		drawMinimap(mctx, world, me);
		// スマホのスティック
		ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
		for (const { s, r } of ctl.sticks()) {
			ctx.beginPath();
			ctx.arc(s.ox, s.oy, r, 0, 6.2832);
			ctx.fillStyle = "#ffffff18";
			ctx.fill();
			ctx.strokeStyle = "#ffffff50";
			ctx.lineWidth = 2;
			ctx.stroke();
			const dx = s.x - s.ox;
			const dy = s.y - s.oy;
			const d = Math.max(1, Math.hypot(dx, dy) / r);
			ctx.beginPath();
			ctx.arc(s.ox + dx / d, s.oy + dy / d, r * 0.45, 0, 6.2832);
			ctx.fillStyle = "#ffffff50";
			ctx.fill();
		}
	}
};

newRoom();
resize();
renderServers();
showTitle();
startLoop(step, draw);

// 確かめ用
Object.assign(window, {
	__nokoribi: {
		get world() {
			return world;
		},
		get me() {
			return me;
		},
		get room() {
			return room;
		},
		ctl,
	},
});
