// 画面の部品（DOM）：強化・進化・ランキング・スコア・お知らせ。

import { drawTankShape } from "./draw";
import { levelOf, MAX_LEVEL, STATS, scoreFor } from "./stats";
import { TANK, TANKS, type TankDef, TIER_LEVEL, upgradesFor } from "./tanks";
import type { Tank, World } from "./world";

const $ = <T extends HTMLElement>(sel: string) =>
	document.querySelector(sel) as T;
const el = (tag: string, cls = "", text = "") => {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text) e.textContent = text;
	return e;
};

/** 原作のスコアの書き方：1000以上は 12.3k、100万以上は 1.2m */
export const fmt = (n: number): string => {
	const v = Math.floor(n);
	if (v >= 1e6) return `${(v / 1e6).toFixed(1)}m`;
	if (v >= 1e3) return `${(v / 1e3).toFixed(1)}k`;
	return String(v);
};

/** 1,234,567 の書き方 */
const commas = (n: number): string => Math.floor(n).toLocaleString("en-US");

/** 順位表の小さなアイコン（戦車と色ごとに作りおき） */
const icons = new Map<string, string>();
const iconUrl = (def: TankDef, color: string): string => {
	const k = `${def.id}|${color}`;
	let u = icons.get(k);
	if (!u) {
		u = tankIcon(def, 28, color).toDataURL();
		icons.set(k, u);
	}
	return u;
};

export const tankIcon = (
	def: TankDef,
	size: number,
	color: string,
): HTMLCanvasElement => {
	const cv = document.createElement("canvas");
	const dpr = devicePixelRatio || 1;
	cv.width = cv.height = size * dpr;
	cv.style.width = cv.style.height = `${size}px`;
	const c = cv.getContext("2d");
	if (!c) return cv;
	c.scale(dpr, dpr);
	const longest = Math.max(
		1.2,
		...def.barrels.map((b) => b.len + (b.kind === "trap" ? b.w * 0.48 : 0)),
		def.guard ? 1.32 : 0,
		def.auto === 1 ? 1.1 : def.auto ? 1.75 : 0,
	);
	const r = (size / 2 - 4) / longest;
	drawTankShape(c, def, size / 2, size / 2, r, -Math.PI / 4, color, {
		lw: Math.max(1.5, r * 0.12),
	});
	return cv;
};

export class Hud {
	private statSig = "";
	private upSig = "";
	private boardT = 0;
	private feedEl = $("#feed");
	private treeId: string | null = null;
	/** M+数字で自動に振るステータスと、U+数字で予約したステータス */
	auto: number[] = [];
	queued: number[] = [];
	onStat: (i: number) => void = () => {};
	onUnstat: (i: number) => void = () => {};
	onEvolve: (id: string) => void = () => {};
	onSkip: () => void = () => {};

	constructor() {
		const rows = $("#stats .rows");
		STATS.forEach((s, i) => {
			const row = el("button", "stat");
			row.style.setProperty("--c", s.color);
			row.dataset.i = String(i);
			row.append(
				el("span", "key", String(i + 1)),
				el("span", "name", s.name),
				el("span", "rsv"),
				el("span", "pips"),
				el("span", "plus", "+"),
			);
			row.addEventListener("pointerdown", (e) => {
				e.stopPropagation();
				if (e.button === 2) this.onUnstat(i);
				else this.onStat(i);
			});
			row.addEventListener("contextmenu", (e) => e.preventDefault());
			rows.appendChild(row);
		});
		$("#stats .toggle").addEventListener("click", () =>
			$("#stats").classList.toggle("open"),
		);
	}

	/** 毎フレーム呼ぶ（中で間引く） */
	update(w: World, me: Tank | null, top: number): void {
		if (me) {
			this.updateStats(me);
			this.updateUpgrades(me);
			this.updateStatus(me, top);
		}
		if (--this.boardT <= 0) {
			this.boardT = 20;
			this.updateBoard(w);
		}
	}

	private updateStats(me: Tank): void {
		const sig = `${me.points}|${me.stats.join(",")}|${me.defId}|${this.auto}|${this.queued}`;
		if (sig === this.statSig) return;
		this.statSig = sig;
		const box = $("#stats");
		box.classList.toggle("has", me.points > 0);
		$("#stats .pts").textContent =
			me.points > 0
				? `${me.points} point${me.points > 1 ? "s" : ""} to spend`
				: "Stats";
		$("#stats .xn").textContent = me.points > 0 ? `x${me.points}` : "";
		$("#stats .toggle").textContent =
			me.points > 0 ? `Stats ×${me.points}` : "Stats";
		box.querySelectorAll<HTMLElement>(".stat").forEach((row, i) => {
			const max = me.statMax(i);
			const pips = row.querySelector(".pips") as HTMLElement;
			pips.innerHTML = "";
			for (let k = 0; k < Math.max(max, 1); k++)
				pips.appendChild(el("i", k < me.stats[i] ? "on" : ""));
			row.classList.toggle("off", max === 0);
			row.classList.toggle("full", max > 0 && me.stats[i] >= max);
			row.classList.toggle("can", me.points > 0 && me.stats[i] < max);
			row.classList.toggle("auto", this.auto.includes(i));
			const q = this.queued.filter((x) => x === i).length;
			(row.querySelector(".rsv") as HTMLElement).textContent = q ? `+${q}` : "";
		});
	}

	private updateUpgrades(me: Tank): void {
		const ups = me.level < me.skipLv ? [] : upgradesFor(me.defId, me.level);
		const sig = `${me.defId}|${ups.map((u) => u.id).join(",")}`;
		if (sig === this.upSig) return;
		this.upSig = sig;
		const box = $("#upgrades");
		box.innerHTML = "";
		box.classList.toggle("show", ups.length > 0);
		if (!ups.length) return;
		box.appendChild(
			el(
				"p",
				"head",
				`Upgrade · Lv ${Math.max(...ups.map((u) => TIER_LEVEL[u.tier]))}`,
			),
		);
		const grid = el("div", "grid");
		for (const u of ups) {
			const b = el("button", "up");
			b.title = u.desc;
			const small = innerWidth < 760 || innerHeight < 520;
			b.append(tankIcon(u, small ? 40 : 58, me.color), el("span", "", u.name));
			b.addEventListener("pointerdown", (e) => {
				e.stopPropagation();
				this.onEvolve(u.id);
			});
			grid.appendChild(b);
		}
		box.appendChild(grid);
		const skip = el("button", "skip", "Later");
		skip.addEventListener("pointerdown", (e) => {
			e.stopPropagation();
			this.onSkip();
		});
		box.appendChild(skip);
	}

	private updateStatus(me: Tank, top: number): void {
		$("#status .pname").textContent = me.name;
		const lv = me.level;
		const a = scoreFor(lv);
		const b = scoreFor(Math.min(MAX_LEVEL, lv + 1));
		const k = lv >= MAX_LEVEL ? 1 : (me.score - a) / (b - a);
		($("#status .lv i") as HTMLElement).style.width = `${k * 100}%`;
		// 原作の下の帯：「Lvl 15 戦車名」「Score: 12,345」（帯はカンマ区切りの数字）
		$("#status .lv span").textContent = `Lvl ${lv} ${me.def.name}`;
		($("#status .score i") as HTMLElement).style.width =
			`${Math.min(1, me.score / Math.max(1, top)) * 100}%`;
		$("#status .score span").textContent = `Score: ${commas(me.score)}`;
	}

	private updateBoard(w: World): void {
		const list = w.tanks
			.filter((t) => !t.dead && !t.npc)
			.sort((a, b) => b.score - a.score)
			.slice(0, 10);
		const ol = $("#board ol");
		ol.innerHTML = "";
		const top = Math.max(1, list[0]?.score ?? 1);
		list.forEach((t) => {
			const li = el("li", t === w.player ? "me" : "");
			li.style.setProperty("--c", t.color);
			li.style.setProperty("--k", String(Math.max(0.05, t.score / top)));
			// 原作wiki：順位表に戦車の種類のアイコン
			const ic = document.createElement("img");
			ic.className = "ic";
			ic.alt = "";
			ic.src = iconUrl(t.def, t.color);
			li.append(ic, el("span", "n", t.name), el("span", "s", fmt(t.score)));
			ol.appendChild(li);
		});
	}

	/** 上に流れるお知らせ */
	notice(text: string, cls = ""): void {
		const p = el("p", cls, text);
		this.feedEl.appendChild(p);
		while (this.feedEl.children.length > 4)
			this.feedEl.firstElementChild?.remove();
		setTimeout(() => p.classList.add("out"), 2800);
		setTimeout(() => p.remove(), 3400);
	}

	/** Yを押しているあいだ：進化の道。今の戦車と、ここから行ける戦車を明るく */
	showTree(me: Tank | null): void {
		const box = $("#tree");
		const id = me ? me.defId : null;
		box.classList.toggle("show", !!me);
		if (!me || id === this.treeId) return;
		this.treeId = id;
		box.innerHTML = "";
		const reach = new Set([me.defId]);
		for (const t of TANKS)
			if (t.from.some((f) => reach.has(f))) reach.add(t.id);
		const past = new Set<string>();
		const walk = (d: string) => {
			past.add(d);
			for (const f of TANK[d].from) if (!past.has(f)) walk(f);
		};
		walk(me.defId);
		for (let tier = 0; tier <= 3; tier++) {
			const row = el("div", "row");
			row.appendChild(el("span", "lv", `Lv ${TIER_LEVEL[tier]}`));
			for (const t of TANKS.filter((x) => x.tier === tier)) {
				const c = el(
					"div",
					t.id === me.defId
						? "t me"
						: reach.has(t.id) || past.has(t.id)
							? "t"
							: "t dim",
				);
				c.append(tankIcon(t, 40, me.color), el("span", "", t.name));
				row.appendChild(c);
			}
			box.appendChild(row);
		}
	}

	/** やられた画面 */
	showDeath(me: Tank, frames: number): void {
		// 原作：「You were killed by:」の下に倒した相手の名前
		$("#dead .by").textContent = "You were killed by:";
		$("#dead .killer").textContent = me.killerName || "an unnamed tank";
		const dl = $("#dead dl");
		dl.innerHTML = "";
		const sec = Math.floor(frames / 60);
		const h = Math.floor(sec / 3600);
		const m = Math.floor(sec / 60) % 60;
		const alive = h ? `${h}h ${m}m ${sec % 60}s` : `${m}m ${sec % 60}s`;
		const rows: [string, string][] = [
			["Score", commas(me.score)],
			["Level", `${levelOf(me.score)}`],
			["Tank", me.def.name],
			["Kills", `${me.kills}`],
			["Time alive", alive],
		];
		for (const [k, v] of rows) dl.append(el("dt", "", k), el("dd", "", v));
		const ic = $("#dead .icon");
		ic.innerHTML = "";
		ic.appendChild(tankIcon(TANK[me.defId], 96, me.color));
		$("#dead").classList.add("show");
	}
	hideDeath(): void {
		$("#dead").classList.remove("show");
	}
}
