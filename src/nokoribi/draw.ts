// 描画：地面・資源・建てもの・動物・人・夜の暗さ。アイテムの小さな絵もここ。

import { BUILDS, type BuildKind, ITEMS, type ItemId } from "./items";
import {
	type Animal,
	type Build,
	CELL,
	CELLS,
	HALF,
	NODES,
	type Node,
	type Surv,
	WARM_R,
	type World,
} from "./world";

export interface Camera {
	x: number;
	y: number;
	zoom: number;
	w: number;
	h: number;
	dpr: number;
}

type C2 = CanvasRenderingContext2D;

const GROUND = ["#78a85c", "#5a8a4c", "#8e948a", "#5f8f78", "#e2ebf0"];
const GROUND2 = ["#75a55a", "#57874a", "#8b9187", "#5c8c75", "#dde7ed"];
const LINE = "#22302a";

const circle = (c: C2, x: number, y: number, r: number) => {
	c.beginPath();
	c.arc(x, y, r, 0, 6.2832);
};

const shade = (hex: string, k: number): string => {
	const n = Number.parseInt(hex.slice(1, 7), 16);
	const f = (v: number) =>
		Math.max(
			0,
			Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)),
		);
	return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

// ───────── アイテムの絵（中心が原点、大きさ s。道具は右向き） ─────────

const stick = (c: C2, s: number, col = "#9a6b3f") => {
	c.strokeStyle = LINE;
	c.lineWidth = s * 0.2;
	c.lineCap = "round";
	c.beginPath();
	c.moveTo(-s * 0.42, 0);
	c.lineTo(s * 0.36, 0);
	c.stroke();
	c.strokeStyle = col;
	c.lineWidth = s * 0.11;
	c.stroke();
};

const fillLine = (c: C2, col: string, s: number) => {
	c.fillStyle = col;
	c.fill();
	c.strokeStyle = LINE;
	c.lineWidth = Math.max(1, s * 0.05);
	c.lineJoin = "round";
	c.stroke();
};

/** 道具は右向きに描く（手に持たせるとき用）。ほかは正面 */
export const drawItem = (c: C2, id: ItemId, s: number): void => {
	const col = ITEMS[id].color;
	switch (id) {
		case "axe":
		case "iaxe":
			stick(c, s);
			c.beginPath();
			c.moveTo(s * 0.1, -s * 0.04);
			c.lineTo(s * 0.42, -s * 0.34);
			c.quadraticCurveTo(s * 0.52, -s * 0.12, s * 0.42, s * 0.06);
			c.lineTo(s * 0.1, s * 0.06);
			c.closePath();
			fillLine(c, col, s);
			break;
		case "pick":
		case "ipick":
			stick(c, s);
			c.beginPath();
			c.moveTo(s * 0.2, -s * 0.42);
			c.quadraticCurveTo(s * 0.5, 0, s * 0.2, s * 0.42);
			c.quadraticCurveTo(s * 0.36, 0, s * 0.2, -s * 0.42);
			fillLine(c, col, s);
			break;
		case "spear":
			stick(c, s * 1.15);
			c.beginPath();
			c.moveTo(s * 0.36, -s * 0.1);
			c.lineTo(s * 0.66, 0);
			c.lineTo(s * 0.36, s * 0.1);
			c.closePath();
			fillLine(c, col, s);
			break;
		case "sword":
			c.beginPath();
			c.moveTo(-s * 0.2, -s * 0.07);
			c.lineTo(s * 0.44, -s * 0.07);
			c.lineTo(s * 0.56, 0);
			c.lineTo(s * 0.44, s * 0.07);
			c.lineTo(-s * 0.2, s * 0.07);
			c.closePath();
			fillLine(c, col, s);
			c.beginPath();
			c.rect(-s * 0.26, -s * 0.18, s * 0.08, s * 0.36);
			fillLine(c, "#c9a35a", s);
			c.beginPath();
			c.rect(-s * 0.44, -s * 0.05, s * 0.2, s * 0.1);
			fillLine(c, "#9a6b3f", s);
			break;
		case "bow":
			c.strokeStyle = LINE;
			c.lineWidth = s * 0.16;
			c.lineCap = "round";
			c.beginPath();
			c.arc(-s * 0.1, 0, s * 0.42, -1.25, 1.25);
			c.stroke();
			c.strokeStyle = col;
			c.lineWidth = s * 0.08;
			c.stroke();
			c.strokeStyle = "#eee";
			c.lineWidth = Math.max(1, s * 0.03);
			c.beginPath();
			c.moveTo(
				-s * 0.1 + Math.cos(1.25) * s * 0.42,
				-Math.sin(1.25) * s * 0.42,
			);
			c.lineTo(-s * 0.1 + Math.cos(1.25) * s * 0.42, Math.sin(1.25) * s * 0.42);
			c.stroke();
			break;
		case "arrow":
			stick(c, s * 0.9, col);
			c.beginPath();
			c.moveTo(s * 0.28, -s * 0.1);
			c.lineTo(s * 0.48, 0);
			c.lineTo(s * 0.28, s * 0.1);
			c.closePath();
			fillLine(c, "#a3acb8", s);
			break;
		case "wood":
			c.save();
			c.rotate(-0.5);
			c.beginPath();
			c.roundRect(-s * 0.4, -s * 0.16, s * 0.8, s * 0.32, s * 0.12);
			fillLine(c, col, s);
			c.beginPath();
			c.ellipse(s * 0.3, 0, s * 0.07, s * 0.12, 0, 0, 6.2832);
			fillLine(c, "#e2bd8a", s);
			c.restore();
			break;
		case "stone":
		case "ore":
			c.beginPath();
			c.moveTo(-s * 0.36, s * 0.1);
			c.lineTo(-s * 0.2, -s * 0.26);
			c.lineTo(s * 0.16, -s * 0.32);
			c.lineTo(s * 0.4, 0);
			c.lineTo(s * 0.22, s * 0.3);
			c.lineTo(-s * 0.2, s * 0.3);
			c.closePath();
			fillLine(c, id === "ore" ? "#8f96a0" : col, s);
			if (id === "ore") {
				c.fillStyle = col;
				for (const [x, y] of [
					[-0.1, -0.05],
					[0.14, 0.08],
					[0.05, -0.18],
				]) {
					circle(c, s * x, s * y, s * 0.07);
					c.fill();
				}
			}
			break;
		case "iron":
			c.beginPath();
			c.moveTo(-s * 0.4, s * 0.16);
			c.lineTo(-s * 0.26, -s * 0.16);
			c.lineTo(s * 0.4, -s * 0.16);
			c.lineTo(s * 0.26, s * 0.16);
			c.closePath();
			fillLine(c, col, s);
			break;
		case "fiber":
			c.lineCap = "round";
			for (const [k, w] of [
				[LINE, 0.14],
				[col, 0.07],
			] as const) {
				c.strokeStyle = k;
				c.lineWidth = s * w;
				for (const dx of [-0.2, 0, 0.2]) {
					c.beginPath();
					c.moveTo(s * dx * 0.5, s * 0.36);
					c.quadraticCurveTo(s * dx, 0, s * dx * 1.6, -s * 0.36);
					c.stroke();
				}
			}
			break;
		case "berry":
			for (const [x, y] of [
				[-0.16, 0.1],
				[0.16, 0.12],
				[0, -0.14],
			]) {
				circle(c, s * x, s * y, s * 0.17);
				fillLine(c, col, s);
			}
			break;
		case "meat":
		case "steak":
			c.strokeStyle = LINE;
			c.lineWidth = s * 0.16;
			c.lineCap = "round";
			c.beginPath();
			c.moveTo(s * 0.1, s * 0.1);
			c.lineTo(s * 0.38, s * 0.38);
			c.stroke();
			c.strokeStyle = "#f3ede0";
			c.lineWidth = s * 0.08;
			c.stroke();
			c.beginPath();
			c.ellipse(-s * 0.06, -s * 0.06, s * 0.32, s * 0.24, 0.7, 0, 6.2832);
			fillLine(c, col, s);
			break;
		case "hide":
			c.beginPath();
			c.moveTo(-s * 0.36, -s * 0.3);
			c.lineTo(-s * 0.1, -s * 0.2);
			c.lineTo(s * 0.1, -s * 0.2);
			c.lineTo(s * 0.36, -s * 0.3);
			c.lineTo(s * 0.26, 0);
			c.lineTo(s * 0.36, s * 0.32);
			c.lineTo(0, s * 0.22);
			c.lineTo(-s * 0.36, s * 0.32);
			c.lineTo(-s * 0.26, 0);
			c.closePath();
			fillLine(c, col, s);
			break;
		case "bandage":
			c.beginPath();
			c.roundRect(-s * 0.32, -s * 0.24, s * 0.64, s * 0.48, s * 0.1);
			fillLine(c, col, s);
			c.fillStyle = "#e0564f";
			c.fillRect(-s * 0.05, -s * 0.16, s * 0.1, s * 0.32);
			c.fillRect(-s * 0.16, -s * 0.05, s * 0.32, s * 0.1);
			break;
		case "coat":
			c.beginPath();
			c.moveTo(-s * 0.16, -s * 0.34);
			c.lineTo(s * 0.16, -s * 0.34);
			c.lineTo(s * 0.44, -s * 0.12);
			c.lineTo(s * 0.32, s * 0.06);
			c.lineTo(s * 0.22, -s * 0.02);
			c.lineTo(s * 0.22, s * 0.36);
			c.lineTo(-s * 0.22, s * 0.36);
			c.lineTo(-s * 0.22, -s * 0.02);
			c.lineTo(-s * 0.32, s * 0.06);
			c.lineTo(-s * 0.44, -s * 0.12);
			c.closePath();
			fillLine(c, col, s);
			break;
		default: {
			const k = s / 84;
			c.save();
			c.scale(k, k);
			drawBuildShape(c, id as BuildKind, 0, 1);
			c.restore();
		}
	}
};

/** アイテムの絵を画像にする（HUD用） */
const iconCache = new Map<ItemId, string>();
export const itemIcon = (id: ItemId): string => {
	let u = iconCache.get(id);
	if (!u) {
		const cv = document.createElement("canvas");
		cv.width = cv.height = 72;
		const c = cv.getContext("2d") as C2;
		c.translate(36, 36);
		if (ITEMS[id].tool || id === "bow" || id === "arrow") c.rotate(-0.8);
		drawItem(c, id, 60);
		u = cv.toDataURL();
		iconCache.set(id, u);
	}
	return u;
};

// ───────── 建てもの ─────────

const drawBuildShape = (c: C2, kind: BuildKind, f: number, fuel: number) => {
	c.lineJoin = "round";
	c.lineWidth = 3;
	c.strokeStyle = LINE;
	switch (kind) {
		case "wall":
		case "door":
		case "swall": {
			const col =
				kind === "swall" ? "#a3acb8" : kind === "door" ? "#d1a06a" : "#b98652";
			c.beginPath();
			c.roundRect(-31, -31, 62, 62, 9);
			c.fillStyle = col;
			c.fill();
			c.stroke();
			c.strokeStyle = shade(col, -0.25);
			c.lineWidth = 2;
			c.beginPath();
			if (kind === "swall") {
				c.moveTo(-28, -10);
				c.lineTo(28, -10);
				c.moveTo(-28, 10);
				c.lineTo(28, 10);
				c.moveTo(0, -28);
				c.lineTo(0, -10);
				c.moveTo(-12, -10);
				c.lineTo(-12, 10);
				c.moveTo(12, 10);
				c.lineTo(12, 28);
			} else {
				c.moveTo(-10, -27);
				c.lineTo(-10, 27);
				c.moveTo(10, -27);
				c.lineTo(10, 27);
			}
			c.stroke();
			if (kind === "door") {
				circle(c, 18, 0, 4.5);
				c.fillStyle = "#5b4630";
				c.fill();
			}
			break;
		}
		case "bench":
			c.beginPath();
			c.roundRect(-27, -22, 54, 44, 6);
			c.fillStyle = "#b98652";
			c.fill();
			c.stroke();
			c.beginPath();
			c.roundRect(-20, -15, 40, 30, 3);
			c.fillStyle = "#d3a676";
			c.fill();
			c.save();
			c.translate(-2, 0);
			c.rotate(-0.6);
			drawItem(c, "axe", 30);
			c.restore();
			break;
		case "furnace":
			circle(c, 0, 0, 29);
			c.fillStyle = "#7d8794";
			c.fill();
			c.stroke();
			circle(c, 0, 0, 16);
			c.fillStyle = "#2a2622";
			c.fill();
			circle(c, 0, 0, 10 + Math.sin(f / 9) * 1.5);
			c.fillStyle = "#ff8a3c";
			c.fill();
			circle(c, 0, 0, 5);
			c.fillStyle = "#ffd98a";
			c.fill();
			break;
		case "spike":
			for (let i = 0; i < 6; i++) {
				const a = (i / 6) * 6.2832 + 0.3;
				c.beginPath();
				c.moveTo(Math.cos(a) * 30, Math.sin(a) * 30);
				c.lineTo(Math.cos(a + 1.3) * 9, Math.sin(a + 1.3) * 9);
				c.lineTo(Math.cos(a - 1.3) * 9, Math.sin(a - 1.3) * 9);
				c.closePath();
				c.fillStyle = "#c9b28a";
				c.fill();
				c.stroke();
			}
			circle(c, 0, 0, 10);
			c.fillStyle = "#8d6b4a";
			c.fill();
			c.stroke();
			break;
		case "bed":
			c.beginPath();
			c.roundRect(-16, -26, 32, 52, 8);
			c.fillStyle = "#6fa3d8";
			c.fill();
			c.stroke();
			c.beginPath();
			c.roundRect(-12, -22, 24, 13, 5);
			c.fillStyle = "#f1e9d8";
			c.fill();
			c.stroke();
			break;
		case "fire": {
			for (let i = 0; i < 7; i++) {
				const a = (i / 7) * 6.2832;
				circle(c, Math.cos(a) * 17, Math.sin(a) * 17, 6);
				c.fillStyle = "#8e948a";
				c.fill();
				c.stroke();
			}
			c.lineWidth = 7;
			c.lineCap = "round";
			c.strokeStyle = "#6b4a2c";
			c.beginPath();
			c.moveTo(-9, -8);
			c.lineTo(9, 8);
			c.moveTo(9, -8);
			c.lineTo(-9, 8);
			c.stroke();
			const k = 0.55 + Math.min(1, fuel) * 0.45;
			const fl = 1 + Math.sin(f / 5) * 0.12 + Math.sin(f / 3.1) * 0.08;
			circle(c, 0, 0, 12 * k * fl);
			c.fillStyle = "#ff7a2c";
			c.fill();
			circle(c, Math.sin(f / 7) * 2, 0, 7.5 * k * fl);
			c.fillStyle = "#ffc24a";
			c.fill();
			circle(c, 0, 0, 3.5 * k);
			c.fillStyle = "#fff3c0";
			c.fill();
			break;
		}
	}
};

const drawBuild = (c: C2, b: Build, f: number, me: Surv | null) => {
	c.save();
	c.translate(b.x, b.y);
	if (b.kind === "door" && b.owner === me) c.globalAlpha = 0.6;
	drawBuildShape(c, b.kind, f + b.x, b.fuel / (60 * 60 * 2));
	if (b.hurtT > 0) {
		c.globalAlpha = 0.4;
		circle(c, 0, 0, b.r);
		c.fillStyle = "#fff";
		c.fill();
	}
	c.restore();
	const max = BUILDS[b.kind].hp;
	if (b.hp < max) bar(c, b.x, b.y + b.r + 8, 40, b.hp / max, "#ffd166");
};

const bar = (
	c: C2,
	x: number,
	y: number,
	w: number,
	k: number,
	col: string,
) => {
	c.fillStyle = "#00000080";
	c.beginPath();
	c.roundRect(x - w / 2 - 1.5, y - 1.5, w + 3, 8, 4);
	c.fill();
	c.fillStyle = col;
	c.beginPath();
	c.roundRect(x - w / 2, y, Math.max(2, w * Math.max(0, k)), 5, 2.5);
	c.fill();
};

// ───────── 資源 ─────────

const drawNodeLow = (c: C2, n: Node, f: number) => {
	const k = n.stock ? 1 : 0.72;
	const sx = n.shake > 0 ? Math.sin(f * 1.7) * 2.5 : 0;
	c.save();
	c.translate(n.x + sx, n.y);
	c.lineJoin = "round";
	c.strokeStyle = LINE;
	c.lineWidth = 3;
	if (n.kind === "rock" || n.kind === "ore") {
		c.beginPath();
		for (let i = 0; i < 7; i++) {
			const a = (i / 7) * 6.2832 + n.seed * 6;
			const r = n.r * k * (0.92 + ((n.seed * (i + 3) * 7.3) % 1) * 0.22);
			c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
		}
		c.closePath();
		c.fillStyle = n.kind === "ore" ? "#858c96" : "#a3aab2";
		c.fill();
		c.stroke();
		c.beginPath();
		c.moveTo(-n.r * 0.4 * k, -n.r * 0.1);
		c.lineTo(0, -n.r * 0.45 * k);
		c.lineTo(n.r * 0.35 * k, -n.r * 0.2);
		c.strokeStyle = "#ffffff50";
		c.lineWidth = 3;
		c.stroke();
		if (n.kind === "ore") {
			c.fillStyle = "#d9824f";
			const dots = Math.ceil((n.stock / NODES.ore.max) * 5);
			for (let i = 0; i < dots; i++) {
				const a = i * 2.4 + n.seed * 6;
				circle(c, Math.cos(a) * n.r * 0.45, Math.sin(a) * n.r * 0.45, 5);
				c.fill();
			}
		}
	} else if (n.kind === "bush") {
		for (const [x, y, r] of [
			[-9, 4, 15],
			[9, 5, 14],
			[0, -7, 16],
		]) {
			circle(c, x, y, r * k);
			c.fillStyle = "#3f7a3c";
			c.fill();
			c.stroke();
		}
		for (const [x, y, r] of [
			[-9, 4, 13],
			[9, 5, 12],
			[0, -7, 14],
		]) {
			circle(c, x, y, r * k);
			c.fillStyle = "#4c8f45";
			c.fill();
		}
		c.fillStyle = "#d2477a";
		for (let i = 0; i < n.stock; i++) {
			const a = i * 2.1 + n.seed * 6;
			circle(c, Math.cos(a) * 11, Math.sin(a) * 9, 4);
			c.fill();
		}
	} else if (n.kind === "reed") {
		c.lineCap = "round";
		const m = 3 + Math.ceil((n.stock / NODES.reed.max) * 4);
		for (const [col, w] of [
			[LINE, 6],
			["#b7c66a", 3],
		] as const) {
			c.strokeStyle = col;
			c.lineWidth = w;
			for (let i = 0; i < m; i++) {
				const a = i * 0.9 + n.seed * 6;
				const sw = Math.sin(f / 40 + i + n.seed * 9) * 2;
				c.beginPath();
				c.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
				c.lineTo(Math.cos(a) * 20 + sw, Math.sin(a) * 20);
				c.stroke();
			}
		}
	}
	c.restore();
};

/** 木の葉は人の上に描く。見ている人が下にいたら透かす */
const drawTree = (c: C2, n: Node, f: number, me: Surv | null) => {
	const k = 0.6 + (n.stock / NODES.tree.max) * 0.4;
	const sx = n.shake > 0 ? Math.sin(f * 1.7) * 3 : 0;
	const under = me && !me.dead && Math.hypot(me.x - n.x, me.y - n.y) < 62;
	c.save();
	c.translate(n.x + sx, n.y);
	c.lineJoin = "round";
	c.strokeStyle = LINE;
	c.lineWidth = 3;
	circle(c, 0, 0, 13);
	c.fillStyle = "#7a5636";
	c.fill();
	c.stroke();
	c.globalAlpha = under ? 0.4 : 0.94;
	if (n.kind === "pine") {
		for (const [r, col] of [
			[52, "#2f5f4a"],
			[36, "#3a7058"],
			[20, "#e8f1f4"],
		] as const) {
			c.beginPath();
			for (let i = 0; i < 16; i++) {
				const a = (i / 16) * 6.2832 + n.seed * 3;
				const rr = r * k * (i % 2 ? 0.7 : 1);
				c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
			}
			c.closePath();
			c.fillStyle = col;
			c.fill();
			c.stroke();
		}
	} else {
		const g = n.seed < 0.5 ? "#3d7a3a" : "#4a8540";
		c.beginPath();
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * 6.2832 + n.seed * 6;
			const cx = Math.cos(a) * 24 * k;
			const cy = Math.sin(a) * 24 * k;
			c.moveTo(cx + 26 * k, cy);
			c.arc(cx, cy, 26 * k, 0, 6.2832);
		}
		c.fillStyle = g;
		c.stroke();
		c.fill();
		circle(c, -6 * k, -8 * k, 24 * k);
		c.fillStyle = shade(g, 0.12);
		c.fill();
	}
	c.restore();
};

// ───────── 生きもの ─────────

const drawAnimal = (c: C2, a: Animal, dark: number) => {
	c.save();
	c.translate(a.x, a.y);
	c.rotate(a.ang);
	c.lineJoin = "round";
	c.strokeStyle = LINE;
	c.lineWidth = 3;
	const col = a.hurtT > 0 ? "#fff" : null;
	if (a.kind === "rabbit") {
		c.beginPath();
		c.ellipse(-3, -5, 9, 3.5, 0.3, 0, 6.2832);
		c.ellipse(-3, 5, 9, 3.5, -0.3, 0, 6.2832);
		c.fillStyle = col ?? "#e9e2d6";
		c.fill();
		c.stroke();
		c.beginPath();
		c.ellipse(0, 0, 13, 10, 0, 0, 6.2832);
		c.fill();
		c.stroke();
		circle(c, -13, 0, 4);
		c.fillStyle = "#fff";
		c.fill();
		c.stroke();
	} else if (a.kind === "boar") {
		c.beginPath();
		c.ellipse(0, 0, 23, 17, 0, 0, 6.2832);
		c.fillStyle = col ?? "#7a5a44";
		c.fill();
		c.stroke();
		c.beginPath();
		c.ellipse(19, 0, 9, 10, 0, 0, 6.2832);
		c.fillStyle = col ?? "#8d6b52";
		c.fill();
		c.stroke();
		c.strokeStyle = "#f3ede0";
		c.lineWidth = 3.5;
		c.lineCap = "round";
		c.beginPath();
		c.moveTo(24, -8);
		c.lineTo(31, -11);
		c.moveTo(24, 8);
		c.lineTo(31, 11);
		c.stroke();
		c.fillStyle = a.angryT > 0 ? "#ff5a4a" : LINE;
		circle(c, 20, -5, 2);
		c.fill();
		circle(c, 20, 5, 2);
		c.fill();
	} else {
		c.beginPath();
		c.ellipse(-4, 0, 19, 13, 0, 0, 6.2832);
		c.fillStyle = col ?? "#6f7682";
		c.fill();
		c.stroke();
		c.beginPath();
		c.moveTo(8, -11);
		c.lineTo(13, -18);
		c.lineTo(17, -9);
		c.lineTo(29, 0);
		c.lineTo(17, 9);
		c.lineTo(13, 18);
		c.lineTo(8, 11);
		c.closePath();
		c.fillStyle = col ?? "#8a919d";
		c.fill();
		c.stroke();
		c.fillStyle = dark > 0.4 ? "#ffe066" : "#20252c";
		circle(c, 16, -5, 2.2);
		c.fill();
		circle(c, 16, 5, 2.2);
		c.fill();
	}
	c.restore();
};

const drawSurv = (c: C2, t: Surv, f: number, me: Surv | null) => {
	c.save();
	c.translate(t.x, t.y);
	if (t.safe > 0) c.globalAlpha = 0.5 + Math.sin(f / 4) * 0.2;
	c.save();
	c.rotate(t.ang);
	c.lineJoin = "round";
	c.strokeStyle = LINE;
	c.lineWidth = 3;
	const body = t.hurtT > 0 ? "#ffffff" : t.color;
	// 振りかぶり
	const sw = t.swing > 0 ? Math.sin((t.swing / 12) * Math.PI) : 0;
	const held = t.held;
	const def = held ? ITEMS[held] : null;
	// かばん
	c.beginPath();
	c.roundRect(-25, -11, 12, 22, 5);
	c.fillStyle = "#6b5a48";
	c.fill();
	c.stroke();
	// 左手
	circle(c, 13, -17, 7);
	c.fillStyle = shade(t.color, 0.25);
	c.fill();
	c.stroke();
	// 右手と道具
	c.save();
	c.rotate(-sw * 1.1 + (t.swing > 0 ? 0.5 : 0));
	c.translate(14 + sw * 8, 17);
	if (held && def) {
		c.save();
		if (def.tool || def.bow) {
			c.translate(12, 0);
			c.rotate(def.bow ? -0.6 : -0.35);
			drawItem(c, held, held === "spear" ? 58 : 44);
		} else {
			c.translate(9, 0);
			drawItem(c, held, 22);
		}
		c.restore();
	}
	c.strokeStyle = LINE;
	c.lineWidth = 3;
	circle(c, 0, 0, 7);
	c.fillStyle = shade(t.color, 0.25);
	c.fill();
	c.stroke();
	c.restore();
	// 体
	circle(c, 0, 0, t.r);
	c.fillStyle = body;
	c.fill();
	c.stroke();
	if (t.coat) {
		c.beginPath();
		c.arc(0, 0, t.r - 4, 2.0, 4.28);
		c.strokeStyle = "#8d6b4a";
		c.lineWidth = 6;
		c.stroke();
	}
	// 頭巾
	c.beginPath();
	c.arc(0, 0, t.r - 6, -1.2, 1.2);
	c.strokeStyle = shade(t.color, -0.3);
	c.lineWidth = 4;
	c.stroke();
	c.fillStyle = LINE;
	circle(c, 9, -6, 2.4);
	c.fill();
	circle(c, 9, 6, 2.4);
	c.fill();
	c.restore();
	c.globalAlpha = 1;
	// 名前
	c.font = "800 13px 'M PLUS Rounded 1c', system-ui, sans-serif";
	c.textAlign = "center";
	c.lineWidth = 3.5;
	c.strokeStyle = "#000000a0";
	c.strokeText(t.name, 0, -t.r - 12);
	c.fillStyle = t === me ? "#ffe9a8" : "#fff";
	c.fillText(t.name, 0, -t.r - 12);
	if (t.hp < 100 && t !== me) bar(c, 0, t.r + 8, 36, t.hp / 100, "#7be07b");
	c.restore();
};

// ───────── 全体 ─────────

let nightCv: HTMLCanvasElement | null = null;

export interface Ghost {
	kind: BuildKind;
	x: number;
	y: number;
	ok: boolean;
}

export const drawWorld = (
	c: C2,
	w: World,
	cam: Camera,
	me: Surv | null,
	ghost: Ghost | null,
): void => {
	const z = cam.zoom * cam.dpr;
	const f = w.frame;
	c.setTransform(1, 0, 0, 1, 0, 0);
	c.fillStyle = "#274456";
	c.fillRect(0, 0, c.canvas.width, c.canvas.height);
	c.setTransform(
		z,
		0,
		0,
		z,
		c.canvas.width / 2 - cam.x * z,
		c.canvas.height / 2 - cam.y * z,
	);
	const hw = cam.w / cam.zoom / 2;
	const hh = cam.h / cam.zoom / 2;
	const x0 = cam.x - hw;
	const x1 = cam.x + hw;
	const y0 = cam.y - hh;
	const y1 = cam.y + hh;
	const seen = (e: { x: number; y: number }, m = 90) =>
		e.x > x0 - m && e.x < x1 + m && e.y > y0 - m && e.y < y1 + m;

	// 地面
	const cx0 = Math.max(0, Math.floor((x0 + HALF) / CELL));
	const cx1 = Math.min(CELLS - 1, Math.floor((x1 + HALF) / CELL));
	const cy0 = Math.max(0, Math.floor((y0 + HALF) / CELL));
	const cy1 = Math.min(CELLS - 1, Math.floor((y1 + HALF) / CELL));
	for (let cy = cy0; cy <= cy1; cy++)
		for (let cx = cx0; cx <= cx1; cx++) {
			const b = w.biome[cy * CELLS + cx];
			c.fillStyle = (cx + cy) % 2 ? GROUND[b] : GROUND2[b];
			c.fillRect(cx * CELL - HALF, cy * CELL - HALF, CELL + 0.6, CELL + 0.6);
		}
	c.strokeStyle = "#1b3140";
	c.lineWidth = 8;
	c.strokeRect(-HALF, -HALF, HALF * 2, HALF * 2);

	const nodes = w
		.nodesNear(cam.x, cam.y, Math.hypot(hw, hh) + 100)
		.filter((n) => seen(n));
	const builds = w.builds.filter((b) => !b.dead && seen(b));

	for (const n of nodes)
		if (n.kind !== "tree" && n.kind !== "pine") drawNodeLow(c, n, f);
	for (const b of builds)
		if (!BUILDS[b.kind].solid || b.kind === "fire") drawBuild(c, b, f, me);
	for (const g of w.bags) {
		if (!seen(g)) continue;
		c.save();
		c.translate(g.x, g.y);
		c.lineWidth = 3;
		c.strokeStyle = LINE;
		circle(c, 0, 2, 12);
		c.fillStyle = "#b08a5a";
		c.fill();
		c.stroke();
		circle(c, 0, -9, 5);
		c.fillStyle = "#8d6b4a";
		c.fill();
		c.stroke();
		c.restore();
	}
	if (ghost) {
		c.save();
		c.translate(ghost.x, ghost.y);
		c.globalAlpha = 0.55;
		drawBuildShape(c, ghost.kind, f, 1);
		c.globalAlpha = 0.35;
		circle(c, 0, 0, 34);
		c.fillStyle = ghost.ok ? "#7be07b" : "#ff6b5a";
		c.fill();
		c.restore();
	}
	const dark = w.dark();
	for (const a of w.animals) if (seen(a)) drawAnimal(c, a, dark);
	for (const t of w.survs) if (!t.dead && seen(t)) drawSurv(c, t, f, me);
	c.lineCap = "round";
	for (const a of w.arrows) {
		c.strokeStyle = LINE;
		c.lineWidth = 5;
		c.beginPath();
		c.moveTo(a.x - a.vx * 1.6, a.y - a.vy * 1.6);
		c.lineTo(a.x, a.y);
		c.stroke();
		c.strokeStyle = "#e9dcb8";
		c.lineWidth = 2.5;
		c.stroke();
	}
	for (const b of builds)
		if (BUILDS[b.kind].solid && b.kind !== "fire") drawBuild(c, b, f, me);
	for (const n of nodes)
		if (n.kind === "tree" || n.kind === "pine") drawTree(c, n, f, me);

	// 夜：暗くして、焚き火のまわりだけ明るい
	if (dark > 0.01) {
		if (!nightCv) nightCv = document.createElement("canvas");
		const q = 4;
		const nw = Math.ceil(c.canvas.width / q);
		const nh = Math.ceil(c.canvas.height / q);
		if (nightCv.width !== nw || nightCv.height !== nh) {
			nightCv.width = nw;
			nightCv.height = nh;
		}
		const n = nightCv.getContext("2d") as C2;
		n.setTransform(1, 0, 0, 1, 0, 0);
		n.globalCompositeOperation = "source-over";
		n.clearRect(0, 0, nw, nh);
		n.fillStyle = `rgba(6,10,28,${dark * 0.8})`;
		n.fillRect(0, 0, nw, nh);
		n.globalCompositeOperation = "destination-out";
		const zq = z / q;
		const hole = (x: number, y: number, r: number, a: number) => {
			const sx = nw / 2 + (x - cam.x) * zq;
			const sy = nh / 2 + (y - cam.y) * zq;
			const g = n.createRadialGradient(sx, sy, 0, sx, sy, r * zq);
			g.addColorStop(0, `rgba(0,0,0,${a})`);
			g.addColorStop(0.6, `rgba(0,0,0,${a * 0.7})`);
			g.addColorStop(1, "rgba(0,0,0,0)");
			n.fillStyle = g;
			n.fillRect(sx - r * zq, sy - r * zq, r * 2 * zq, r * 2 * zq);
		};
		for (const b of w.builds)
			if (b.kind === "fire" && !b.dead && seen(b, 320))
				hole(
					b.x,
					b.y,
					(WARM_R + 90) * (1 + Math.sin(f / 6 + b.x) * 0.03),
					0.95,
				);
			else if (b.kind === "furnace" && !b.dead && seen(b, 120))
				hole(b.x, b.y, 110, 0.6);
		if (me && !me.dead) hole(me.x, me.y, 170, 0.5);
		c.save();
		c.setTransform(1, 0, 0, 1, 0, 0);
		c.imageSmoothingEnabled = true;
		c.drawImage(nightCv, 0, 0, c.canvas.width, c.canvas.height);
		c.restore();
		// 火のあたたかい色
		c.globalCompositeOperation = "lighter";
		for (const b of builds)
			if (b.kind === "fire") {
				const g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, WARM_R);
				g.addColorStop(0, `rgba(255,150,60,${0.22 * dark})`);
				g.addColorStop(1, "rgba(255,150,60,0)");
				c.fillStyle = g;
				c.fillRect(b.x - WARM_R, b.y - WARM_R, WARM_R * 2, WARM_R * 2);
			}
		c.globalCompositeOperation = "source-over";
	}

	// 取れたものなどの文字
	c.font = "800 15px 'M PLUS Rounded 1c', system-ui, sans-serif";
	c.textAlign = "center";
	for (const x of w.fx) {
		c.globalAlpha = Math.min(1, (50 - x.t) / 15);
		c.lineWidth = 3.5;
		c.strokeStyle = "#000000b0";
		c.strokeText(x.text, x.x, x.y - x.t * 0.7);
		c.fillStyle = x.color;
		c.fillText(x.text, x.x, x.y - x.t * 0.7);
	}
	c.globalAlpha = 1;
};

// ───────── 地図 ─────────

let mapCv: HTMLCanvasElement | null = null;
let mapOf: World | null = null;

export const drawMinimap = (c: C2, w: World, me: Surv | null): void => {
	const s = c.canvas.width;
	if (!mapCv || mapOf !== w) {
		mapCv = document.createElement("canvas");
		mapCv.width = mapCv.height = CELLS;
		const m = mapCv.getContext("2d") as C2;
		for (let y = 0; y < CELLS; y++)
			for (let x = 0; x < CELLS; x++) {
				m.fillStyle = GROUND[w.biome[y * CELLS + x]];
				m.fillRect(x, y, 1, 1);
			}
		mapOf = w;
	}
	c.imageSmoothingEnabled = false;
	c.drawImage(mapCv, 0, 0, s, s);
	const dark = w.dark();
	if (dark > 0) {
		c.fillStyle = `rgba(6,10,28,${dark * 0.55})`;
		c.fillRect(0, 0, s, s);
	}
	const p = (v: number) => ((v + HALF) / (HALF * 2)) * s;
	for (const b of w.builds) {
		if (b.dead) continue;
		if (b.kind === "fire") {
			c.fillStyle = "#ffb04a";
			c.fillRect(p(b.x) - 1.5, p(b.y) - 1.5, 3, 3);
		} else if (b.owner === me && (b.kind === "bed" || b.kind === "bench")) {
			c.fillStyle = b.kind === "bed" ? "#9fd0ff" : "#fff";
			c.fillRect(p(b.x) - 2.5, p(b.y) - 2.5, 5, 5);
		}
	}
	if (me && !me.dead) {
		circle(c, p(me.x), p(me.y), Math.max(3, s / 45));
		c.fillStyle = "#ffe066";
		c.fill();
		c.strokeStyle = "#000";
		c.lineWidth = 1.5;
		c.stroke();
	}
};
