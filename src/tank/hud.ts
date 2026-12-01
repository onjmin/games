// 画面の部品（DOM）：強化・進化・ランキング・スコア・お知らせ。

import { drawTankShape } from "./draw";
import { levelOf, MAX_LEVEL, STATS, scoreFor } from "./stats";
import { TANK, type TankDef, TIER_LEVEL, upgradesFor } from "./tanks";
import type { Tank, World } from "./world";

const $ = <T extends HTMLElement>(sel: string) =>
	document.querySelector(sel) as T;
const el = (tag: string, cls = "", text = "") => {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text) e.textContent = text;
	return e;
};

export const fmt = (n: number) => Math.floor(n).toLocaleString("en-US");

/** 戦車のアイコン（canvas） */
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
		...def.barrels.map((b) => b.len),
		def.spike ? 1.45 : 0,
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
	onStat: (i: number) => void = () => {};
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
				el("span", "pips"),
				el("span", "plus", "+"),
			);
			row.addEventListener("pointerdown", (e) => {
				e.stopPropagation();
				this.onStat(i);
			});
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
		const sig = `${me.points}|${me.stats.join(",")}|${me.defId}`;
		if (sig === this.statSig) return;
		this.statSig = sig;
		const box = $("#stats");
		box.classList.toggle("has", me.points > 0);
		$("#stats .pts").textContent =
			me.points > 0
				? `${me.points} point${me.points > 1 ? "s" : ""} to spend`
				: "Stats";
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
			el("p", "head", `Upgrade · Lv ${TIER_LEVEL[me.def.tier + 1]}`),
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
		$("#status .lv span").textContent = `Lv ${lv} ${me.def.name}`;
		($("#status .score i") as HTMLElement).style.width =
			`${Math.min(1, me.score / Math.max(1, top)) * 100}%`;
		$("#status .score span").textContent = `Score ${fmt(me.score)}`;
	}

	private updateBoard(w: World): void {
		const list = w.tanks
			.filter((t) => !t.dead)
			.sort((a, b) => b.score - a.score)
			.slice(0, 10);
		const ol = $("#board ol");
		ol.innerHTML = "";
		const top = Math.max(1, list[0]?.score ?? 1);
		list.forEach((t) => {
			const li = el("li", t === w.player ? "me" : "");
			li.style.setProperty("--c", t.color);
			li.style.setProperty("--k", String(Math.max(0.05, t.score / top)));
			li.append(el("span", "n", t.name), el("span", "s", fmt(t.score)));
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

	/** やられた画面 */
	showDeath(me: Tank, frames: number): void {
		$("#dead .by").textContent = me.killerName
			? `Destroyed by ${me.killerName}`
			: "You were destroyed";
		const dl = $("#dead dl");
		dl.innerHTML = "";
		const sec = Math.floor(frames / 60);
		const rows: [string, string][] = [
			["Score", fmt(me.score)],
			["Level", `${levelOf(me.score)}`],
			["Tank", me.def.name],
			["Kills", `${me.kills}`],
			["Time alive", `${Math.floor(sec / 60)}m ${sec % 60}s`],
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
