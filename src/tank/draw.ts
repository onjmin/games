// 描画。座標はワールド（1単位＝ズーム1のときの1px）で描き、カメラで拡大する。

import { fmt } from "./hud";
import { TICK, UNIT } from "./stats";
import type { Barrel, TankDef } from "./tanks";
import {
	CELL,
	CELLS,
	FADE,
	type Guard,
	MAZE_HALF,
	NEST,
	SHAPE_INFO,
	type Shape,
	type Shot,
	type Tank,
	TEAM_COLORS,
	type World,
} from "./world";

export interface Camera {
	x: number;
	y: number;
	zoom: number;
	/** 画面の大きさ（CSS px） */
	w: number;
	h: number;
	dpr: number;
}

const BG_OUT = "#0d111b";
const BG_IN = "#182031";
const GRID = "#ffffff0d";
const BARREL = "#9ba6b9";
const BARREL_LINE = "#566174";
const LINE_W = 3.6;
/** 自動砲台の大きさ（車体の半径が1。原作の AutoTurret） */
const TURRET_R = 0.5;
const TURRET_LEN = 1.1;
const TURRET_W = 0.588;

// 色を暗く・白くする（よく使うので覚えておく）
const cache = new Map<string, string>();
export const mix = (hex: string, to: "#000" | "#fff", k: number): string => {
	const key = `${hex}${to}${k.toFixed(2)}`;
	const c = cache.get(key);
	if (c) return c;
	const n = Number.parseInt(hex.slice(1, 7), 16);
	const t = to === "#fff" ? 255 : 0;
	const ch = (v: number) => Math.round(v + (t - v) * k);
	const r = ch((n >> 16) & 255);
	const g = ch((n >> 8) & 255);
	const b = ch(n & 255);
	const out = `rgb(${r},${g},${b})`;
	cache.set(key, out);
	return out;
};
const dark = (hex: string) => mix(hex, "#000", 0.38);

/** 砲身1本（車体の中心が原点、向きは描く側で回す） */
const barrelPath = (
	c: CanvasRenderingContext2D,
	b: Barrel,
	r: number,
	pull: number,
) => {
	const len = b.len * r - pull * r * 0.18;
	const y = (b.y ?? 0) * r;
	const w0 = (b.w * r) / 2;
	const w1 = w0 * (b.tip ?? 1);
	c.beginPath();
	c.moveTo(0, y - w0);
	c.lineTo(len, y - w1);
	c.lineTo(len, y + w1);
	c.lineTo(0, y + w0);
	c.closePath();
};

const poly = (c: CanvasRenderingContext2D, n: number, r: number, a: number) => {
	c.beginPath();
	for (let i = 0; i < n; i++) {
		const t = a + (i / n) * Math.PI * 2;
		const x = Math.cos(t) * r;
		const y = Math.sin(t) * r;
		if (i) c.lineTo(x, y);
		else c.moveTo(x, y);
	}
	c.closePath();
};

const star = (
	c: CanvasRenderingContext2D,
	n: number,
	ro: number,
	ri: number,
	a: number,
) => {
	c.beginPath();
	for (let i = 0; i < n * 2; i++) {
		const t = a + (i / (n * 2)) * Math.PI * 2;
		const rr = i % 2 ? ri : ro;
		if (i) c.lineTo(Math.cos(t) * rr, Math.sin(t) * rr);
		else c.moveTo(Math.cos(t) * rr, Math.sin(t) * rr);
	}
	c.closePath();
};

/** 罠の砲の先の台形（原作の TrapLauncher：長さは太さの 20/42、先が広がる） */
const launcherPath = (c: CanvasRenderingContext2D, b: Barrel, r: number) => {
	const x0 = b.len * r;
	const y = (b.y ?? 0) * r;
	const w0 = (b.w * r) / 2;
	const x1 = x0 + b.w * r * (20 / 42);
	c.beginPath();
	c.moveTo(x0, y - w0);
	c.lineTo(x1, y - w0 * 1.7);
	c.lineTo(x1, y + w0 * 1.7);
	c.lineTo(x0, y + w0);
	c.closePath();
};

const fillBarrel = (c: CanvasRenderingContext2D) => {
	c.fillStyle = BARREL;
	c.strokeStyle = BARREL_LINE;
	c.fill();
	c.stroke();
};

/** 体当たり専用の車体の飾り（spin はフレーム数） */
const drawGuard = (
	c: CanvasRenderingContext2D,
	def: TankDef,
	r: number,
	frame: number,
) => {
	c.save();
	c.fillStyle = "#6b7385";
	c.strokeStyle = "#3a3f4c";
	// 回る速さは原作の1ティックあたりの量をフレームに直したもの
	const turn = (perTick: number) => (frame * perTick) / TICK;
	if (def.guard === "spike") {
		for (const off of [0, Math.PI / 3, Math.PI / 6, Math.PI / 2]) {
			poly(c, 3, r * 1.3, off + turn(0.17));
			c.fill();
			c.stroke();
		}
	} else {
		poly(c, 6, r * 1.15, turn(0.1));
		c.fill();
		c.stroke();
		if (def.guard === "hex2") {
			poly(c, 6, r * 1.15, turn(0.05));
			c.fill();
			c.stroke();
		}
	}
	c.restore();
};

/** 自動砲台を1つ（x,y は車体の中心から） */
const drawTurret = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	r: number,
	a: number,
	pull: number,
) => {
	c.save();
	c.translate(x, y);
	c.rotate(a);
	const w = (TURRET_W * r) / 2;
	c.beginPath();
	c.rect(0, -w, TURRET_LEN * r - pull * r * 0.15, w * 2);
	fillBarrel(c);
	c.beginPath();
	c.arc(0, 0, TURRET_R * r, 0, Math.PI * 2);
	fillBarrel(c);
	c.restore();
};

/** 戦車の形（進化の選択肢のアイコンにも使う） */
export const drawTankShape = (
	c: CanvasRenderingContext2D,
	def: TankDef,
	x: number,
	y: number,
	r: number,
	angle: number,
	color: string,
	opts: {
		recoil?: number[];
		frame?: number;
		lw?: number;
		/** 自動砲台の向き（ワールドの向き）と台座の回転 */
		turrets?: { a: number; pull: number }[];
		ring?: number;
	} = {},
): void => {
	const lw = opts.lw ?? LINE_W;
	c.save();
	c.translate(x, y);
	c.lineJoin = "round";
	c.lineWidth = lw;
	if (def.guard) drawGuard(c, def, r, opts.frame ?? 0);
	// Auto 3・Auto 5 の小さい砲台は車体の下（原作は showsAboveParent を外している）
	const n = def.auto ?? 0;
	if (n > 1)
		for (let i = 0; i < n; i++) {
			const t = opts.turrets?.[i];
			const base = (opts.ring ?? 0) + (i / n) * Math.PI * 2;
			drawTurret(
				c,
				Math.cos(base) * r * 0.8,
				Math.sin(base) * r * 0.8,
				r,
				t?.a ?? base,
				t?.pull ?? 0,
			);
		}
	c.save();
	c.rotate(angle);
	def.barrels.forEach((b, i) => {
		c.save();
		c.rotate(b.a);
		const pull = opts.recoil?.[i] ?? 0;
		// 回転弾・ロケットの砲は、下に細長い発射台がある
		if (
			b.kind === "skimmer" ||
			b.kind === "rocket" ||
			b.kind === "glider" ||
			b.kind === "firework"
		) {
			const w = r * 0.336;
			c.beginPath();
			c.rect(0, -w, r * 1.853 - pull * r * 0.18, w * 2);
			fillBarrel(c);
		}
		barrelPath(c, b, r, pull);
		fillBarrel(c);
		if (b.kind === "trap") {
			launcherPath(c, b, r);
			fillBarrel(c);
		}
		c.restore();
	});
	c.fillStyle = color;
	c.strokeStyle = dark(color);
	c.beginPath();
	if (def.boxy) c.rect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8);
	else if (def.tri)
		for (let i = 0; i < 3; i++) {
			const a = (i / 3) * Math.PI * 2;
			if (i) c.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2);
			else c.moveTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2);
		}
	else c.arc(0, 0, r, 0, Math.PI * 2);
	c.fill();
	c.stroke();
	// つや
	c.save();
	c.globalAlpha *= 0.18;
	c.fillStyle = "#fff";
	c.beginPath();
	c.ellipse(-r * 0.25, -r * 0.3, r * 0.45, r * 0.3, -0.5, 0, Math.PI * 2);
	c.fill();
	c.restore();
	c.restore();
	// 真ん中の大きい自動砲台は車体の上（原作の AutoTurretAddon は showsAboveParent）
	if (def.auto === 1) {
		const t = opts.turrets?.[0];
		drawTurret(c, 0, 0, r, t?.a ?? angle, t?.pull ?? 0);
	}
	c.restore();
};

const hpBar = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	k: number,
) => {
	if (k >= 0.999) return;
	const h = 6;
	c.fillStyle = "#0a0d14cc";
	c.beginPath();
	c.roundRect(x - w / 2 - 2, y - 2, w + 4, h + 4, 5);
	c.fill();
	// 原作の体力バーは減っても色が変わらない（いつも緑）
	c.fillStyle = "#7ee081";
	c.beginPath();
	c.roundRect(x - w / 2, y, Math.max(2, w * k), h, 3);
	c.fill();
};

/** 頭の上の合図（ふきだし）。出はじめにふくらみ、終わりぎわに消える */
const bubble = (c: CanvasRenderingContext2D, t: Tank) => {
	const k = Math.min(1, (100 - t.emoteT) / 8, t.emoteT / 15);
	const x = t.x + t.r * 0.9;
	const y = t.y - t.r * (t.def.spike ? 1.5 : 1.2) - 46;
	const r = 17 * (0.6 + 0.4 * k);
	const a = c.globalAlpha;
	c.globalAlpha = a * k;
	c.fillStyle = "#fff";
	c.strokeStyle = "#0b0e16";
	c.lineWidth = 3;
	c.beginPath();
	c.arc(x, y, r, 0, Math.PI * 2);
	c.moveTo(x - r * 0.5, y + r * 0.8);
	c.lineTo(x - r * 0.9, y + r * 1.5);
	c.lineTo(x - r * 0.05, y + r * 0.95);
	c.stroke();
	c.fill();
	c.fillStyle =
		t.emote === "!" ? "#e5484d" : t.emote === "♥" ? "#e05a8a" : "#333";
	c.font = `bold ${Math.round(r * 1.2)}px system-ui, sans-serif`;
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.fillText(t.emote, x, y + 1);
	c.textBaseline = "alphabetic";
	c.globalAlpha = a;
};

export const drawWorld = (
	c: CanvasRenderingContext2D,
	w: World,
	cam: Camera,
): void => {
	const { dpr, zoom } = cam;
	c.setTransform(1, 0, 0, 1, 0, 0);
	c.fillStyle = BG_OUT;
	c.fillRect(0, 0, c.canvas.width, c.canvas.height);
	c.setTransform(
		dpr * zoom,
		0,
		0,
		dpr * zoom,
		dpr * (cam.w / 2 - cam.x * zoom),
		dpr * (cam.h / 2 - cam.y * zoom),
	);
	const vw = cam.w / zoom / 2 + 120;
	const vh = cam.h / zoom / 2 + 120;
	const x0 = cam.x - vw;
	const x1 = cam.x + vw;
	const y0 = cam.y - vh;
	const y1 = cam.y + vh;
	const vis = (x: number, y: number, r: number) =>
		x + r > x0 && x - r < x1 && y + r > y0 && y - r < y1;

	// 地面と格子（戦場の広さはモードで変わり、縮むこともある）
	const S = w.size;
	c.fillStyle = BG_IN;
	c.fillRect(-S, -S, S * 2, S * 2);
	if (w.rules.nest) {
		const nest = c.createRadialGradient(0, 0, NEST * 0.2, 0, 0, NEST + 60);
		nest.addColorStop(0, "#2a2350");
		nest.addColorStop(1, "#2a235000");
		c.fillStyle = nest;
		c.beginPath();
		c.arc(0, 0, NEST + 60, 0, Math.PI * 2);
		c.fill();
	}
	c.strokeStyle = GRID;
	c.lineWidth = 1.5;
	c.beginPath();
	const step = 50;
	for (
		let x = Math.max(-S, Math.ceil(x0 / step) * step);
		x <= Math.min(S, x1);
		x += step
	) {
		c.moveTo(x, Math.max(-S, y0));
		c.lineTo(x, Math.min(S, y1));
	}
	for (
		let y = Math.max(-S, Math.ceil(y0 / step) * step);
		y <= Math.min(S, y1);
		y += step
	) {
		c.moveTo(Math.max(-S, x0), y);
		c.lineTo(Math.min(S, x1), y);
	}
	c.stroke();
	c.strokeStyle = "#ffffff22";
	c.lineWidth = 4;
	c.strokeRect(-S, -S, S * 2, S * 2);

	// 陣地
	for (const b of w.bases) {
		const col = TEAM_COLORS[b.side];
		c.fillStyle = `${col}1c`;
		c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
		c.strokeStyle = `${col}66`;
		c.lineWidth = 4;
		c.setLineDash([22, 14]);
		c.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
		c.setLineDash([]);
	}
	if (w.walls) drawWalls(c, w, x0, y0, x1, y1);

	// 図形
	for (const s of w.shapes) {
		if (!vis(s.x, s.y, s.r * 1.6)) continue;
		drawShape(c, s);
	}
	// 弾・ドローン
	for (const s of w.shots) {
		if (!vis(s.x, s.y, s.r * 1.6)) continue;
		drawShot(c, s);
	}
	// 陣地のドローン
	for (const g of w.guards) {
		if (g.dead && g.deadT >= FADE) continue;
		if (!vis(g.x, g.y, g.r * 1.6)) continue;
		drawGuardDrone(c, g);
	}
	// 戦車
	for (const t of w.tanks) {
		if (!vis(t.x, t.y, t.r * 4)) continue;
		drawTank(c, t, w.frame, t === w.player);
	}

	// 体力と名前（いちばん上に）
	for (const s of w.shapes)
		if (!s.dead && vis(s.x, s.y, s.r))
			hpBar(c, s.x, s.y + s.r + 10, s.r * 2, s.hp / s.maxHp);
	for (const t of w.tanks) {
		if (t.dead || !vis(t.x, t.y, t.r * 3)) continue;
		// 透明の戦車は体力と名前も消える
		if (t !== w.player && t.alpha < 0.99) c.globalAlpha = t.alpha;
		if (c.globalAlpha < 0.02) {
			c.globalAlpha = 1;
			continue;
		}
		hpBar(c, t.x, t.y + t.r + 12, t.r * 2.2, t.hp / t.maxHp);
		// 原作は戦車の上に名前、そのすぐ下に小さくスコア（名前のない戦車もスコアは出る）
		if (t !== w.player && (t.name || !t.npc)) {
			c.textAlign = "center";
			c.lineWidth = 4;
			c.strokeStyle = "#0b0e16";
			c.fillStyle = "#fff";
			let sy = t.y - t.r * (t.def.spike ? 1.5 : 1.2) - 8;
			if (t.npc) sy += 16;
			else {
				const score = fmt(t.score);
				c.font = "bold 12px system-ui, sans-serif";
				c.strokeText(score, t.x, sy);
				c.fillText(score, t.x, sy);
			}
			if (t.name) {
				c.font = "bold 17px system-ui, sans-serif";
				// Sandbox でずるをした人は名前が黄色（原作wiki）
				c.fillStyle = t.cheat ? "#ffe066" : "#fff";
				c.strokeText(t.name, t.x, sy - 16);
				c.fillText(t.name, t.x, sy - 16);
			}
		}
		if (t.emoteT > 0) bubble(c, t);
		c.globalAlpha = 1;
	}
	drawOverlay(c, w, cam);
};

/** 画面の外にあるものの向きを矢印で示す */
const edgeArrow = (
	c: CanvasRenderingContext2D,
	cam: Camera,
	x: number,
	y: number,
	color: string,
): void => {
	const dx = (x - cam.x) * cam.zoom;
	const dy = (y - cam.y) * cam.zoom;
	const hw = cam.w / 2 - 30;
	const hh = cam.h / 2 - 30;
	if (Math.abs(dx) < hw && Math.abs(dy) < hh) return;
	// 端は順位表などに隠れるので、画面のまん中のまわりの輪の上に出す
	const a = Math.atan2(dy, dx);
	const R = Math.min(hw, hh) * 0.82;
	c.save();
	c.translate(cam.w / 2 + Math.cos(a) * R, cam.h / 2 + Math.sin(a) * R);
	c.rotate(a);
	c.fillStyle = color;
	c.strokeStyle = "#fff";
	c.lineWidth = 3;
	c.lineJoin = "round";
	c.beginPath();
	c.moveTo(14, 0);
	c.lineTo(-10, 11);
	c.lineTo(-10, -11);
	c.closePath();
	c.fill();
	c.stroke();
	c.restore();
};

/** 画面に重ねるもの：モードの状況、母艦の体力と向き */
const drawOverlay = (
	c: CanvasRenderingContext2D,
	w: World,
	cam: Camera,
): void => {
	c.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
	// 左上：モードの状況（上のまん中はお知らせが出るので避ける）
	const txt = w.rules.status();
	let y = 24;
	c.textAlign = "left";
	c.font = "bold 14px system-ui, sans-serif";
	c.lineWidth = 4;
	c.strokeStyle = "#0b0e16";
	c.fillStyle = "#fff";
	if (txt) {
		c.strokeText(txt, 14, y);
		c.fillText(txt, 14, y);
		y += 12;
	}
	// 原作wiki：1位の向きを矢印で（1位本人とチーム戦には出ない）
	const me = w.player;
	if (me && !me.dead && !w.teams) {
		let lead: Tank | null = null;
		for (const t of w.tanks)
			if (!t.dead && !t.npc && (!lead || t.score > lead.score)) lead = t;
		if (lead && lead !== me) edgeArrow(c, cam, lead.x, lead.y, "#c8ced8");
	}
};

/** 迷路の壁。外に面した辺だけ縁どる */
const drawWalls = (
	c: CanvasRenderingContext2D,
	w: World,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
): void => {
	const cx0 = Math.max(0, Math.floor((x0 + MAZE_HALF) / CELL));
	const cx1 = Math.min(CELLS - 1, Math.floor((x1 + MAZE_HALF) / CELL));
	const cy0 = Math.max(0, Math.floor((y0 + MAZE_HALF) / CELL));
	const cy1 = Math.min(CELLS - 1, Math.floor((y1 + MAZE_HALF) / CELL));
	c.fillStyle = "#2b3448";
	for (let cy = cy0; cy <= cy1; cy++)
		for (let cx = cx0; cx <= cx1; cx++)
			if (w.wallCell(cx, cy))
				c.fillRect(cx * CELL - MAZE_HALF, cy * CELL - MAZE_HALF, CELL, CELL);
	c.strokeStyle = "#47536e";
	c.lineWidth = 5;
	c.lineCap = "square";
	c.beginPath();
	for (let cy = cy0; cy <= cy1; cy++)
		for (let cx = cx0; cx <= cx1; cx++) {
			if (!w.wallCell(cx, cy)) continue;
			const x = cx * CELL - MAZE_HALF;
			const y = cy * CELL - MAZE_HALF;
			const edge = (nx: number, ny: number) =>
				nx >= 0 && ny >= 0 && nx < CELLS && ny < CELLS && !w.wallCell(nx, ny);
			if (edge(cx, cy - 1)) {
				c.moveTo(x, y);
				c.lineTo(x + CELL, y);
			}
			if (edge(cx, cy + 1)) {
				c.moveTo(x, y + CELL);
				c.lineTo(x + CELL, y + CELL);
			}
			if (edge(cx - 1, cy)) {
				c.moveTo(x, y);
				c.lineTo(x, y + CELL);
			}
			if (edge(cx + 1, cy)) {
				c.moveTo(x + CELL, y);
				c.lineTo(x + CELL, y + CELL);
			}
		}
	c.stroke();
	c.lineCap = "butt";
};

/** 消える演出（原作：1ティックごとに不透明度が1/6へり、1.1倍に大きくなる） */
const fade = (c: CanvasRenderingContext2D, deadT: number): number => {
	const tk = deadT / TICK;
	c.globalAlpha *= Math.max(0, 1 - (tk + 1) / 6);
	return 1.1 ** tk;
};

const drawShape = (c: CanvasRenderingContext2D, s: Shape): void => {
	const info = SHAPE_INFO[s.type];
	let k = s.dead ? fade(c, s.deadT) : 1;
	k *= s.grow < 1 ? 0.3 + 0.7 * easeOut(s.grow) : 1;
	if (!s.dead && s.grow < 1) c.globalAlpha = s.grow;
	const base = s.color;
	const col = s.hitT > 0 ? mix(base, "#fff", 0.45) : base;
	c.save();
	c.translate(s.x, s.y);
	c.fillStyle = col;
	c.strokeStyle = dark(base);
	c.lineWidth = s.type === "alpha" || s.type === "hexagon" ? 6 : LINE_W;
	c.lineJoin = "round";
	const r = s.r * k;
	poly(c, info.sides, info.sides === 4 ? r : r, s.angle);
	c.fill();
	c.stroke();
	c.restore();
	c.globalAlpha = 1;
};

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** 陣地のドローン：チームの色を暗くした小さな三角 */
const drawGuardDrone = (c: CanvasRenderingContext2D, g: Guard): void => {
	const k = g.dead ? fade(c, g.deadT) : 1;
	const col = mix(TEAM_COLORS[g.side], "#000", 0.25);
	c.lineWidth = LINE_W * 0.85;
	c.lineJoin = "round";
	c.save();
	c.translate(g.x, g.y);
	c.fillStyle = g.hitT > 0 ? mix(col, "#fff", 0.4) : col;
	c.strokeStyle = dark(col);
	poly(c, 3, g.r * k, g.angle);
	c.fill();
	c.stroke();
	c.restore();
	c.globalAlpha = 1;
};

const drawShot = (c: CanvasRenderingContext2D, s: Shot): void => {
	const k = s.dead ? fade(c, s.deadT) : 1;
	const col = s.owner.color;
	const r = s.r * k;
	c.lineWidth = LINE_W * 0.85;
	c.lineJoin = "round";
	c.save();
	c.translate(s.x, s.y);
	// 子分・回転弾・ロケットの砲
	const gun = (a: number, len: number, w: number, tip = 1) => {
		c.save();
		c.rotate(a);
		const l = len - s.pull * s.r * 0.2;
		c.beginPath();
		c.moveTo(0, -w / 2);
		c.lineTo(l, (-w / 2) * tip);
		c.lineTo(l, (w / 2) * tip);
		c.lineTo(0, w / 2);
		c.closePath();
		fillBarrel(c);
		c.restore();
	};
	if (s.kind === "minion") gun(s.angle, s.r * 1.7, s.r * 1.008);
	else if (s.kind === "skimmer") {
		gun(s.angle, s.r * 1.4, 42 * UNIT);
		gun(s.angle + Math.PI, s.r * 1.4, 42 * UNIT);
	} else if (s.kind === "rocket" || s.kind === "firework")
		gun(s.dir + Math.PI, s.r * 1.4, 36 * UNIT, 1.4);
	else if (s.kind === "glider")
		for (const k of [-1, 1])
			gun(s.dir + Math.PI + k * ((17.5 * Math.PI) / 180), s.r * 1.4, 30 * UNIT);
	c.fillStyle = s.hitT > 0 ? mix(col, "#fff", 0.4) : col;
	c.strokeStyle = dark(col);
	if (s.kind === "trap") star(c, 3, r * 1.3, r * 0.55, s.angle);
	else if (s.kind === "firework") poly(c, 6, r * 1.1, s.angle);
	// 原作の多角形は頂点までが当たりの半径（size）
	else if (s.square) poly(c, 4, r, s.angle + Math.PI / 4);
	else if (s.kind === "drone" || s.kind === "swarm") poly(c, 3, r, s.angle);
	else {
		c.beginPath();
		c.arc(0, 0, r, 0, Math.PI * 2);
	}
	c.fill();
	c.stroke();
	c.restore();
	c.globalAlpha = 1;
};

const drawTank = (
	c: CanvasRenderingContext2D,
	t: Tank,
	frame: number,
	self: boolean,
): void => {
	const k = t.dead ? fade(c, t.deadT) : 1;
	// 透明になる戦車。自分のは見失わないよう少しだけ残す
	let alpha = t.dead ? c.globalAlpha : self ? Math.max(0.25, t.alpha) : t.alpha;
	if (!t.dead && t.shield > 0) alpha *= 0.55 + 0.35 * Math.sin(frame * 0.4);
	if (alpha <= 0.01) return;
	c.globalAlpha = alpha;
	const col = t.hitT > 0 ? mix(t.color, "#fff", 0.5) : t.color;
	drawTankShape(c, t.def, t.x, t.y, t.r * k, t.angle, col, {
		recoil: t.recoil,
		frame,
		turrets: t.turrets,
		ring: t.ring,
	});
	c.globalAlpha = 1;
};

/** 小さな全体図 */
export const drawMinimap = (
	c: CanvasRenderingContext2D,
	w: World,
	size: number,
	dpr: number,
): void => {
	c.setTransform(dpr, 0, 0, dpr, 0, 0);
	c.clearRect(0, 0, size, size);
	c.fillStyle = "#0d111bcc";
	c.strokeStyle = "#ffffff40";
	c.lineWidth = 1.5;
	c.beginPath();
	c.roundRect(0.75, 0.75, size - 1.5, size - 1.5, 6);
	c.fill();
	c.stroke();
	const S = w.size;
	const k = (size - 12) / (S * 2);
	const m = (x: number) => 6 + (x + S) * k;
	if (w.rules.nest) {
		c.fillStyle = "#3a2f7055";
		c.beginPath();
		c.arc(m(0), m(0), NEST * k, 0, Math.PI * 2);
		c.fill();
	}
	for (const b of w.bases) {
		c.fillStyle = `${TEAM_COLORS[b.side]}55`;
		c.fillRect(m(b.x0), m(b.y0), (b.x1 - b.x0) * k, (b.y1 - b.y0) * k);
	}
	if (w.walls) {
		c.fillStyle = "#6a7592aa";
		for (let cy = 0; cy < CELLS; cy++)
			for (let cx = 0; cx < CELLS; cx++)
				if (w.wallCell(cx, cy))
					c.fillRect(
						m(cx * CELL - MAZE_HALF),
						m(cy * CELL - MAZE_HALF),
						CELL * k + 0.3,
						CELL * k + 0.3,
					);
	}
	// 味方
	const p0 = w.player;
	if (p0 && p0.side >= 0)
		for (const t of w.tanks)
			if (t !== p0 && !t.dead && t.team === p0.team) {
				c.fillStyle = t.color;
				c.beginPath();
				c.arc(m(t.x), m(t.y), 2, 0, Math.PI * 2);
				c.fill();
			}
	// 大きい五角形
	for (const s of w.shapes)
		if (s.type === "alpha" && !s.dead) {
			c.fillStyle = "#8f86ff";
			c.beginPath();
			c.arc(m(s.x), m(s.y), 2.5, 0, Math.PI * 2);
			c.fill();
		}
	// 1位
	const top = w.tanks
		.filter((t) => !t.dead)
		.sort((a, b) => b.score - a.score)[0];
	if (top && top !== w.player) {
		c.fillStyle = "#ffd166";
		c.beginPath();
		c.arc(m(top.x), m(top.y), 2.5, 0, Math.PI * 2);
		c.fill();
	}
	const p = w.player;
	if (p && !p.dead) {
		c.save();
		c.translate(m(p.x), m(p.y));
		c.rotate(p.angle);
		c.fillStyle = "#fff";
		c.beginPath();
		c.moveTo(6, 0);
		c.lineTo(-4, 4);
		c.lineTo(-2, 0);
		c.lineTo(-4, -4);
		c.closePath();
		c.fill();
		c.restore();
	}
};
