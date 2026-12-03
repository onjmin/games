// 描画：地面・資源・廃墟・建てもの・動物・人・夜の暗さ。アイテムの小さな絵もここ。

import { BUILDS, type BuildKind, ITEMS, type ItemId } from "./items";
import {
	type Animal,
	type Build,
	CELL,
	CELLS,
	HALF,
	NODES,
	type Node,
	ROAD_W,
	type Ruin,
	SNAP,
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

// 乾いた土・枯れた林・がれき・汚染地帯・灰の原
const GROUND = ["#a8996c", "#7f8556", "#8d8a82", "#6e7040", "#c4c2bc"];
const GROUND2 = ["#a49568", "#7b8153", "#89867e", "#6a6c3d", "#bfbdb7"];
const LINE = "#262420";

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

// ───────── アイテムの絵（中心が原点、大きさ s。道具と銃は右向き） ─────────

const stick = (c: C2, s: number, col = "#8a643c") => {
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

const poly = (c: C2, s: number, pts: number[]) => {
	c.beginPath();
	for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i] * s, pts[i + 1] * s);
	c.closePath();
};

/** 右向きに描くもの（手に持たせるとき、絵を斜めにするとき用） */
export const POINTED = new Set<ItemId>([
	"axe",
	"iaxe",
	"pick",
	"ipick",
	"spear",
	"sword",
	"bow",
	"arrow",
	"pistol",
	"shotgun",
	"rifle",
]);

export const drawItem = (c: C2, id: ItemId, s: number): void => {
	const col = ITEMS[id].color;
	switch (id) {
		case "axe":
		case "iaxe":
			stick(c, s);
			poly(c, s, [0.1, -0.04, 0.42, -0.34, 0.5, -0.12, 0.42, 0.06, 0.1, 0.06]);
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
			poly(c, s, [0.36, -0.1, 0.66, 0, 0.36, 0.1]);
			fillLine(c, col, s);
			break;
		case "sword":
			poly(c, s, [-0.2, -0.09, 0.4, -0.09, 0.54, 0.02, 0.4, 0.08, -0.2, 0.08]);
			fillLine(c, col, s);
			c.beginPath();
			c.rect(-s * 0.44, -s * 0.06, s * 0.24, s * 0.12);
			fillLine(c, "#5b4630", s);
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
			c.moveTo(s * 0.03, -s * 0.4);
			c.lineTo(s * 0.03, s * 0.4);
			c.stroke();
			break;
		case "arrow":
			stick(c, s * 0.9, col);
			poly(c, s, [0.28, -0.1, 0.48, 0, 0.28, 0.1]);
			fillLine(c, "#a3a7a8", s);
			break;
		case "pistol":
			poly(
				c,
				s,
				[
					-0.3, -0.12, 0.34, -0.12, 0.34, 0.02, -0.08, 0.02, -0.14, 0.3, -0.32,
					0.3,
				],
			);
			fillLine(c, col, s);
			break;
		case "shotgun":
			poly(
				c,
				s,
				[
					-0.5, 0, -0.2, -0.1, 0.5, -0.1, 0.5, 0.02, -0.12, 0.04, -0.34, 0.2,
					-0.5, 0.18,
				],
			);
			fillLine(c, col, s);
			c.beginPath();
			c.rect(s * 0.02, -s * 0.03, s * 0.24, s * 0.1);
			fillLine(c, "#3a3632", s);
			break;
		case "rifle":
			poly(
				c,
				s,
				[
					-0.52, -0.02, -0.24, -0.1, 0.56, -0.08, 0.56, 0, 0.1, 0.02, 0.04, 0.2,
					-0.08, 0.2, -0.1, 0.04, -0.32, 0.16, -0.52, 0.16,
				],
			);
			fillLine(c, col, s);
			c.beginPath();
			c.rect(-s * 0.06, -s * 0.2, s * 0.26, s * 0.08);
			fillLine(c, "#2e2c2a", s);
			break;
		case "ammo":
			for (const dx of [-0.2, 0, 0.2]) {
				c.beginPath();
				c.roundRect(s * (dx - 0.07), -s * 0.26, s * 0.14, s * 0.52, s * 0.06);
				fillLine(c, col, s);
				c.beginPath();
				c.rect(s * (dx - 0.07), -s * 0.26, s * 0.14, s * 0.16);
				fillLine(c, "#b0623c", s);
			}
			break;
		case "wood":
			c.save();
			c.rotate(-0.5);
			c.beginPath();
			c.roundRect(-s * 0.4, -s * 0.16, s * 0.8, s * 0.32, s * 0.12);
			fillLine(c, col, s);
			c.beginPath();
			c.ellipse(s * 0.3, 0, s * 0.07, s * 0.12, 0, 0, 6.2832);
			fillLine(c, "#d8b488", s);
			c.restore();
			break;
		case "stone":
		case "sulfur":
			poly(
				c,
				s,
				[-0.36, 0.1, -0.2, -0.26, 0.16, -0.32, 0.4, 0, 0.22, 0.3, -0.2, 0.3],
			);
			fillLine(c, col, s);
			break;
		case "ore":
			// くず鉄：曲がった板と歯車
			poly(c, s, [-0.4, 0.26, -0.3, -0.2, 0.1, -0.3, 0.2, 0.0, -0.06, 0.3]);
			fillLine(c, col, s);
			circle(c, s * 0.2, s * 0.14, s * 0.2);
			fillLine(c, "#8a8f94", s);
			circle(c, s * 0.2, s * 0.14, s * 0.07);
			fillLine(c, "#3a3632", s);
			break;
		case "iron":
			poly(c, s, [-0.4, 0.16, -0.26, -0.16, 0.4, -0.16, 0.26, 0.16]);
			fillLine(c, col, s);
			break;
		case "powder":
			poly(
				c,
				s,
				[-0.34, 0.3, -0.24, -0.1, -0.1, -0.3, 0.1, -0.3, 0.24, -0.1, 0.34, 0.3],
			);
			fillLine(c, "#b8a888", s);
			circle(c, 0, s * 0.08, s * 0.13);
			c.fillStyle = col;
			c.fill();
			break;
		case "parts":
			circle(c, -s * 0.1, 0, s * 0.3);
			fillLine(c, col, s);
			circle(c, -s * 0.1, 0, s * 0.12);
			fillLine(c, "#3a3632", s);
			c.beginPath();
			c.rect(s * 0.14, -s * 0.34, s * 0.14, s * 0.68);
			fillLine(c, "#b0b8c0", s);
			break;
		case "fiber":
			c.save();
			c.rotate(-0.3);
			c.beginPath();
			c.roundRect(-s * 0.36, -s * 0.22, s * 0.72, s * 0.44, s * 0.06);
			fillLine(c, col, s);
			c.strokeStyle = shade(col, -0.25);
			c.lineWidth = Math.max(1, s * 0.04);
			c.beginPath();
			c.moveTo(-s * 0.36, 0);
			c.lineTo(s * 0.36, 0);
			c.stroke();
			c.restore();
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
		case "can":
			c.beginPath();
			c.roundRect(-s * 0.24, -s * 0.32, s * 0.48, s * 0.64, s * 0.06);
			fillLine(c, "#b0b8c0", s);
			c.beginPath();
			c.rect(-s * 0.24, -s * 0.14, s * 0.48, s * 0.3);
			fillLine(c, col, s);
			break;
		case "pills":
			c.save();
			c.rotate(-0.6);
			c.beginPath();
			c.roundRect(-s * 0.36, -s * 0.15, s * 0.72, s * 0.3, s * 0.15);
			fillLine(c, "#f1e9d8", s);
			c.beginPath();
			c.roundRect(-s * 0.36, -s * 0.15, s * 0.36, s * 0.3, [
				s * 0.15,
				0,
				0,
				s * 0.15,
			]);
			fillLine(c, col, s);
			c.restore();
			break;
		case "hide":
			poly(
				c,
				s,
				[
					-0.36, -0.3, -0.1, -0.2, 0.1, -0.2, 0.36, -0.3, 0.26, 0, 0.36, 0.32,
					0, 0.22, -0.36, 0.32, -0.26, 0,
				],
			);
			fillLine(c, col, s);
			break;
		case "bandage":
			c.beginPath();
			c.roundRect(-s * 0.32, -s * 0.24, s * 0.64, s * 0.48, s * 0.1);
			fillLine(c, col, s);
			c.fillStyle = "#c9443c";
			c.fillRect(-s * 0.05, -s * 0.16, s * 0.1, s * 0.32);
			c.fillRect(-s * 0.16, -s * 0.05, s * 0.32, s * 0.1);
			break;
		case "pack":
			c.beginPath();
			c.roundRect(-s * 0.3, -s * 0.34, s * 0.6, s * 0.7, s * 0.14);
			fillLine(c, col, s);
			c.beginPath();
			c.roundRect(-s * 0.2, s * 0.02, s * 0.4, s * 0.24, s * 0.06);
			fillLine(c, shade(col, -0.2), s);
			c.beginPath();
			c.roundRect(-s * 0.3, -s * 0.34, s * 0.6, s * 0.2, s * 0.1);
			fillLine(c, shade(col, 0.15), s);
			break;
		case "coat":
			poly(
				c,
				s,
				[
					-0.16, -0.34, 0.16, -0.34, 0.44, -0.12, 0.32, 0.06, 0.22, -0.02, 0.22,
					0.36, -0.22, 0.36, -0.22, -0.02, -0.32, 0.06, -0.44, -0.12,
				],
			);
			fillLine(c, col, s);
			break;
		default: {
			const k = s / 84;
			c.save();
			c.scale(k, k);
			drawBuildShape(c, id as BuildKind, 0, 1, false);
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
		if (POINTED.has(id)) c.rotate(ITEMS[id].gun && id !== "bow" ? -0.4 : -0.8);
		drawItem(c, id, 60);
		u = cv.toDataURL();
		iconCache.set(id, u);
	}
	return u;
};

// ───────── 建てもの ─────────

const drawBuildShape = (
	c: C2,
	kind: BuildKind,
	f: number,
	fuel: number,
	ruin: boolean,
) => {
	c.lineJoin = "round";
	c.lineWidth = 3;
	c.strokeStyle = LINE;
	switch (kind) {
		case "wall":
		case "door":
		case "swall": {
			const col = ruin
				? "#6e6c68"
				: kind === "swall"
					? "#a3a7a8"
					: kind === "door"
						? "#c49a66"
						: "#a67c52";
			c.beginPath();
			c.roundRect(-32, -32, 64, 64, ruin ? 3 : 8);
			c.fillStyle = col;
			c.fill();
			c.stroke();
			c.strokeStyle = shade(col, -0.25);
			c.lineWidth = 2;
			c.beginPath();
			if (ruin) {
				// ひび
				c.moveTo(-20, -28);
				c.lineTo(-8, -6);
				c.lineTo(-18, 10);
				c.moveTo(-8, -6);
				c.lineTo(14, 4);
				c.lineTo(22, 26);
			} else if (kind === "swall") {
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
		case "crate":
			c.beginPath();
			c.roundRect(-23, -23, 46, 46, 4);
			c.fillStyle = "#9a7a4c";
			c.fill();
			c.stroke();
			c.strokeStyle = "#6b5232";
			c.lineWidth = 5;
			c.beginPath();
			c.moveTo(-17, -17);
			c.lineTo(17, 17);
			c.moveTo(17, -17);
			c.lineTo(-17, 17);
			c.stroke();
			c.strokeStyle = LINE;
			c.lineWidth = 2.5;
			c.strokeRect(-17, -17, 34, 34);
			break;
		case "bench":
			c.beginPath();
			c.roundRect(-27, -22, 54, 44, 6);
			c.fillStyle = "#a67c52";
			c.fill();
			c.stroke();
			c.beginPath();
			c.roundRect(-20, -15, 40, 30, 3);
			c.fillStyle = "#c49a66";
			c.fill();
			c.save();
			c.translate(-2, 0);
			c.rotate(-0.6);
			drawItem(c, "axe", 30);
			c.restore();
			break;
		case "furnace":
			c.beginPath();
			c.roundRect(-28, -28, 56, 56, 10);
			c.fillStyle = "#6f7780";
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
				c.fillStyle = "#b0b8c0";
				c.fill();
				c.stroke();
			}
			circle(c, 0, 0, 10);
			c.fillStyle = "#6b5a48";
			c.fill();
			c.stroke();
			break;
		case "bed":
			c.beginPath();
			c.roundRect(-16, -26, 32, 52, 8);
			c.fillStyle = "#5f8fb8";
			c.fill();
			c.stroke();
			c.beginPath();
			c.roundRect(-12, -22, 24, 13, 5);
			c.fillStyle = "#d8d2c0";
			c.fill();
			c.stroke();
			break;
		case "fire": {
			for (let i = 0; i < 7; i++) {
				const a = (i / 7) * 6.2832;
				circle(c, Math.cos(a) * 17, Math.sin(a) * 17, 6);
				c.fillStyle = "#8d8a82";
				c.fill();
				c.stroke();
			}
			c.lineWidth = 7;
			c.lineCap = "round";
			c.strokeStyle = "#5b4028";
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

const drawBuild = (c: C2, b: Build, f: number, me: Surv | null) => {
	c.save();
	c.translate(b.x, b.y);
	if (b.kind === "door" && b.owner === me) c.globalAlpha = 0.6;
	drawBuildShape(c, b.kind, f + b.x, b.fuel / (60 * 60 * 2), b.ruin);
	if (b.hurtT > 0) {
		c.globalAlpha = 0.4;
		circle(c, 0, 0, b.r);
		c.fillStyle = "#fff";
		c.fill();
	}
	c.restore();
	if (b.hp < b.max && b.kind !== "crate")
		bar(c, b.x, b.y + b.r + 8, 40, b.hp / b.max, "#ffd166");
};

/** 廃墟の床 */
const drawFloor = (c: C2, r: Ruin) => {
	c.fillStyle = "#77736c";
	c.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
	c.strokeStyle = "#6a665f";
	c.lineWidth = 2;
	c.beginPath();
	for (let x = r.x0 + SNAP; x < r.x1; x += SNAP) {
		c.moveTo(x, r.y0);
		c.lineTo(x, r.y1);
	}
	for (let y = r.y0 + SNAP; y < r.y1; y += SNAP) {
		c.moveTo(r.x0, y);
		c.lineTo(r.x1, y);
	}
	c.stroke();
};

/** 廃墟の屋根。中にいないと中は見えない */
const drawRoof = (c: C2, r: Ruin) => {
	const w = r.x1 - r.x0;
	const h = r.y1 - r.y0;
	c.fillStyle = "#4d5257";
	c.strokeStyle = LINE;
	c.lineWidth = 4;
	c.beginPath();
	c.rect(r.x0 - 6, r.y0 - 6, w + 12, h + 12);
	c.fill();
	c.stroke();
	// トタンの波
	c.strokeStyle = "#444a4f";
	c.lineWidth = 3;
	c.beginPath();
	for (let x = r.x0 + 10; x < r.x1; x += 22) {
		c.moveTo(x, r.y0 - 2);
		c.lineTo(x, r.y1 + 2);
	}
	c.stroke();
	// さび
	c.fillStyle = "#6b4a34";
	for (let i = 0; i < 5; i++) {
		const a = (r.seed * (i + 1) * 7.13) % 1;
		const b = (r.seed * (i + 3) * 3.77) % 1;
		c.globalAlpha = 0.5;
		c.beginPath();
		c.ellipse(
			r.x0 + a * w,
			r.y0 + b * h,
			22 + a * 20,
			10 + b * 12,
			a * 3,
			0,
			6.2832,
		);
		c.fill();
	}
	c.globalAlpha = 1;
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
	if (n.kind === "rock" || n.kind === "sulfur") {
		c.beginPath();
		for (let i = 0; i < 7; i++) {
			const a = (i / 7) * 6.2832 + n.seed * 6;
			const r = n.r * k * (0.92 + ((n.seed * (i + 3) * 7.3) % 1) * 0.22);
			c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
		}
		c.closePath();
		c.fillStyle = n.kind === "sulfur" ? "#9c9684" : "#a09d96";
		c.fill();
		c.stroke();
		c.beginPath();
		c.moveTo(-n.r * 0.4 * k, -n.r * 0.1);
		c.lineTo(0, -n.r * 0.45 * k);
		c.lineTo(n.r * 0.35 * k, -n.r * 0.2);
		c.strokeStyle = "#ffffff40";
		c.stroke();
		if (n.kind === "sulfur") {
			c.strokeStyle = LINE;
			c.lineWidth = 2;
			c.fillStyle = "#e0cf3a";
			const dots = Math.ceil((n.stock / NODES.sulfur.max) * 5);
			for (let i = 0; i < dots; i++) {
				const a = i * 2.4 + n.seed * 6;
				c.save();
				c.translate(Math.cos(a) * n.r * 0.42, Math.sin(a) * n.r * 0.42);
				c.rotate(a);
				c.beginPath();
				c.rect(-5, -5, 10, 10);
				c.fill();
				c.stroke();
				c.restore();
			}
		}
	} else if (n.kind === "ore") {
		// 車の残骸
		c.rotate(n.seed * 6.2832);
		c.beginPath();
		c.roundRect(-38 * k, -22 * k, 76 * k, 44 * k, 12 * k);
		c.fillStyle = n.stock ? "#9a5a3a" : "#6e5a4e";
		c.fill();
		c.stroke();
		c.beginPath();
		c.roundRect(-16 * k, -17 * k, 30 * k, 34 * k, 6 * k);
		c.fillStyle = "#4a4640";
		c.fill();
		c.stroke();
		c.fillStyle = "#7a4630";
		c.beginPath();
		c.ellipse(24 * k, -6 * k, 9 * k, 6 * k, 0.4, 0, 6.2832);
		c.fill();
		c.fillStyle = "#2e2c2a";
		for (const [x, y] of [
			[-24, -24],
			[-24, 24],
			[24, -24],
			[24, 24],
		]) {
			c.beginPath();
			c.roundRect((x - 7) * k, (y - 3) * k, 14 * k, 6 * k, 2);
			c.fill();
		}
	} else if (n.kind === "bush") {
		for (const [x, y, r] of [
			[-9, 4, 15],
			[9, 5, 14],
			[0, -7, 16],
		]) {
			circle(c, x, y, r * k);
			c.fillStyle = "#5a6a38";
			c.fill();
			c.stroke();
		}
		for (const [x, y, r] of [
			[-9, 4, 13],
			[9, 5, 12],
			[0, -7, 14],
		]) {
			circle(c, x, y, r * k);
			c.fillStyle = "#6b7c42";
			c.fill();
		}
		c.fillStyle = "#b8447a";
		for (let i = 0; i < n.stock; i++) {
			const a = i * 2.1 + n.seed * 6;
			circle(c, Math.cos(a) * 11, Math.sin(a) * 9, 4);
			c.fill();
		}
	} else if (n.kind === "reed") {
		// ぼろ布の山
		c.rotate(n.seed * 6.2832);
		const m = 1 + Math.ceil((n.stock / NODES.reed.max) * 3);
		for (let i = 0; i < m; i++) {
			c.save();
			c.rotate(i * 1.3);
			c.beginPath();
			c.roundRect(-18, -8, 30, 15, 4);
			c.fillStyle = i % 2 ? "#c9c2a8" : "#a8a08a";
			c.fill();
			c.stroke();
			c.restore();
		}
	}
	c.restore();
};

/** 木の枝葉は人の上に描く。見ている人が下にいたら透かす */
const drawTree = (c: C2, n: Node, f: number, me: Surv | null) => {
	const k = 0.6 + (n.stock / NODES.tree.max) * 0.4;
	const sx = n.shake > 0 ? Math.sin(f * 1.7) * 3 : 0;
	const under = me && !me.dead && Math.hypot(me.x - n.x, me.y - n.y) < 58;
	c.save();
	c.translate(n.x + sx, n.y);
	c.lineJoin = "round";
	c.lineCap = "round";
	// 枯れた枝
	c.globalAlpha = under ? 0.45 : 1;
	for (const [col, lw] of [
		[LINE, 9],
		[n.kind === "pine" ? "#4a4038" : "#6b5236", 5],
	] as const) {
		c.strokeStyle = col;
		c.lineWidth = lw;
		c.beginPath();
		for (let i = 0; i < 5; i++) {
			const a = (i / 5) * 6.2832 + n.seed * 6;
			const r = 44 * k * (0.75 + ((n.seed * (i + 2) * 5.1) % 1) * 0.4);
			c.moveTo(0, 0);
			c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
			c.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
			c.lineTo(Math.cos(a + 0.7) * r * 0.9, Math.sin(a + 0.7) * r * 0.9);
		}
		c.stroke();
	}
	// まばらな葉
	c.globalAlpha = under ? 0.3 : 0.85;
	c.fillStyle =
		n.kind === "pine" ? "#5d6660" : n.seed < 0.5 ? "#6f7a3e" : "#8a7a3c";
	for (let i = 0; i < 5; i++) {
		const a = (i / 5) * 6.2832 + n.seed * 6 + 0.35;
		circle(c, Math.cos(a) * 30 * k, Math.sin(a) * 30 * k, 15 * k);
		c.fill();
	}
	c.globalAlpha = 1;
	c.strokeStyle = LINE;
	c.lineWidth = 3;
	circle(c, 0, 0, 12);
	c.fillStyle = n.kind === "pine" ? "#4a4038" : "#6b5236";
	c.fill();
	c.stroke();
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
		c.fillStyle = col ?? "#c9bfae";
		c.fill();
		c.stroke();
		c.beginPath();
		c.ellipse(0, 0, 13, 10, 0, 0, 6.2832);
		c.fill();
		c.stroke();
	} else if (a.kind === "boar") {
		c.beginPath();
		c.ellipse(0, 0, 23, 17, 0, 0, 6.2832);
		c.fillStyle = col ?? "#6b5040";
		c.fill();
		c.stroke();
		c.beginPath();
		c.ellipse(19, 0, 9, 10, 0, 0, 6.2832);
		c.fillStyle = col ?? "#7d6050";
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
	} else if (a.kind === "husk") {
		// なれの果て：前かがみで腕をのばした人影
		const sway = Math.sin(a.id + a.x * 0.05) * 3;
		c.fillStyle = col ?? "#7c8a5c";
		for (const sy of [-1, 1]) {
			c.beginPath();
			c.ellipse(16, sy * (12 + sway * sy * 0.3), 9, 4, sy * 0.25, 0, 6.2832);
			c.fill();
			c.stroke();
		}
		c.beginPath();
		c.ellipse(-2, 0, 15, 19, 0, 0, 6.2832);
		c.fillStyle = col ?? "#5d6848";
		c.fill();
		c.stroke();
		circle(c, 6, 0, 10);
		c.fillStyle = col ?? "#94a070";
		c.fill();
		c.stroke();
		c.fillStyle = "#d8ff6a";
		circle(c, 11, -4, 2);
		c.fill();
		circle(c, 11, 4, 2);
		c.fill();
	} else {
		// 野犬
		c.beginPath();
		c.ellipse(-4, 0, 19, 12, 0, 0, 6.2832);
		c.fillStyle = col ?? "#5e5850";
		c.fill();
		c.stroke();
		c.beginPath();
		c.moveTo(8, -10);
		c.lineTo(12, -17);
		c.lineTo(17, -8);
		c.lineTo(30, -3);
		c.lineTo(30, 3);
		c.lineTo(17, 8);
		c.lineTo(12, 17);
		c.lineTo(8, 10);
		c.closePath();
		c.fillStyle = col ?? "#75695c";
		c.fill();
		c.stroke();
		c.fillStyle = dark > 0.4 ? "#b8ff5a" : "#20252c";
		circle(c, 17, -4.5, 2.2);
		c.fill();
		circle(c, 17, 4.5, 2.2);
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
	const skin = "#d8b48c";
	const held = t.held;
	const def = held ? ITEMS[held] : null;
	const gun = !!def?.gun && held !== "bow";
	const sw = t.swing > 0 && !gun ? Math.sin((t.swing / 12) * Math.PI) : 0;
	const kick = t.swing > 0 && gun ? t.swing : 0;
	// 背中：背負い袋か、丸めた寝ござ
	c.beginPath();
	if (t.pack) c.roundRect(-30, -15, 17, 30, 6);
	else c.roundRect(-24, -10, 9, 20, 4);
	c.fillStyle = t.pack ? "#6b6248" : "#8a7d62";
	c.fill();
	c.stroke();
	if (gun && held) {
		// 銃は両手で前に構える
		c.save();
		c.translate(20 - kick, 6);
		drawItem(c, held, held === "pistol" ? 30 : 56);
		c.restore();
		circle(c, 16 - kick, 9, 6.5);
		c.fillStyle = skin;
		c.fill();
		c.stroke();
		circle(c, (held === "pistol" ? 20 : 32) - kick, 3, 6.5);
		c.fill();
		c.stroke();
	} else {
		circle(c, 13, -17, 6.5);
		c.fillStyle = skin;
		c.fill();
		c.stroke();
		c.save();
		c.rotate(-sw * 1.1 + (t.swing > 0 ? 0.5 : 0));
		c.translate(14 + sw * 8, 17);
		if (held && def) {
			c.save();
			if (POINTED.has(held)) {
				c.translate(12, 0);
				c.rotate(held === "bow" ? -0.6 : -0.35);
				drawItem(c, held, held === "spear" ? 58 : 44);
			} else {
				c.translate(9, 0);
				drawItem(c, held, 22);
			}
			c.restore();
		}
		c.strokeStyle = LINE;
		c.lineWidth = 3;
		circle(c, 0, 0, 6.5);
		c.fillStyle = skin;
		c.fill();
		c.stroke();
		c.restore();
	}
	// 体（上着）
	c.beginPath();
	c.ellipse(-2, 0, t.r - 3, t.r + 1, 0, 0, 6.2832);
	c.fillStyle = body;
	c.fill();
	c.stroke();
	if (t.coat) {
		c.beginPath();
		c.ellipse(-2, 0, t.r - 8, t.r - 4, 0, 0, 6.2832);
		c.strokeStyle = "#4f5a40";
		c.lineWidth = 5;
		c.stroke();
		c.strokeStyle = LINE;
		c.lineWidth = 3;
	}
	// 頭（帽子）
	circle(c, 2, 0, 11.5);
	c.fillStyle = shade(t.color, -0.35);
	c.fill();
	c.stroke();
	c.beginPath();
	c.arc(2, 0, 11.5, -1.0, 1.0);
	c.lineTo(2, 0);
	c.closePath();
	c.fillStyle = skin;
	c.fill();
	c.stroke();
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
	if (t.hp < 100 && t !== me) bar(c, 0, t.r + 8, 36, t.hp / 100, "#9ad06a");
	// 装填中：まわりに輪がたまっていく
	const g = held && ITEMS[held].gun;
	if (t.reloadT > 0 && g) {
		const k = 1 - t.reloadT / g.reload;
		c.lineCap = "round";
		c.lineWidth = 4;
		c.strokeStyle = "#00000070";
		c.beginPath();
		c.arc(0, 0, t.r + 14, 0, 6.2832);
		c.stroke();
		c.strokeStyle = "#ffe9a8";
		c.beginPath();
		c.arc(0, 0, t.r + 14, -Math.PI / 2, -Math.PI / 2 + k * 6.2832);
		c.stroke();
	}
	c.restore();
};

/** 道路：ひび割れたアスファルトと、消えかけた白線 */
const drawRoads = (
	c: C2,
	w: World,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
) => {
	const h = ROAD_W / 2;
	for (const r of w.roads)
		for (let i = 1; i < r.length; i++) {
			const a = r[i - 1];
			const b = r[i];
			const rx0 = Math.min(a.x, b.x) - h;
			const ry0 = Math.min(a.y, b.y) - h;
			const rx1 = Math.max(a.x, b.x) + h;
			const ry1 = Math.max(a.y, b.y) + h;
			if (rx1 < x0 || rx0 > x1 || ry1 < y0 || ry0 > y1) continue;
			c.fillStyle = "#5a5852";
			c.fillRect(rx0, ry0, rx1 - rx0, ry1 - ry0);
		}
	c.strokeStyle = "#d8d2b866";
	c.lineWidth = 4;
	c.setLineDash([36, 44]);
	for (const r of w.roads) {
		c.beginPath();
		c.moveTo(r[0].x, r[0].y);
		for (const p of r) c.lineTo(p.x, p.y);
		c.stroke();
	}
	c.setLineDash([]);
	// ひび
	c.strokeStyle = "#3e3d3a";
	c.lineWidth = 2;
	for (const r of w.roads)
		for (let i = 1; i < r.length; i++) {
			const a = r[i - 1];
			const b = r[i];
			const len = Math.hypot(b.x - a.x, b.y - a.y);
			for (let u = 60; u < len; u += 170) {
				const k = u / len;
				const x = a.x + (b.x - a.x) * k;
				const y = a.y + (b.y - a.y) * k;
				if (x < x0 - 60 || x > x1 + 60 || y < y0 - 60 || y > y1 + 60) continue;
				const q = ((x * 31 + y * 17) % 97) / 97;
				const off = (q - 0.5) * ROAD_W * 0.7;
				const px = a.y === b.y ? x : x + off;
				const py = a.y === b.y ? y + off : y;
				c.beginPath();
				c.moveTo(px - 14, py - 6 * q);
				c.lineTo(px - 2, py + 5);
				c.lineTo(px + 12 * q, py - 4);
				c.lineTo(px + 18, py + 3 * q);
				c.stroke();
			}
		}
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
	c.fillStyle = "#3a3a36";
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
			if (b === 3) {
				// 汚染地帯のよどみ
				const h = ((cx * 7919 + cy * 104729) % 97) / 97;
				c.fillStyle = "#b4d83a66";
				c.beginPath();
				c.ellipse(
					cx * CELL - HALF + 20 + h * 60,
					cy * CELL - HALF + 20 + ((h * 7) % 1) * 60,
					14 + h * 16,
					8 + h * 8,
					h * 3,
					0,
					6.2832,
				);
				c.fill();
			}
		}
	c.strokeStyle = "#262420";
	c.lineWidth = 8;
	c.strokeRect(-HALF, -HALF, HALF * 2, HALF * 2);
	drawRoads(c, w, x0, y0, x1, y1);

	const ruins = w.ruins.filter(
		(r) => r.x1 > x0 - 20 && r.x0 < x1 + 20 && r.y1 > y0 - 20 && r.y0 < y1 + 20,
	);
	for (const r of ruins) drawFloor(c, r);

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
		c.beginPath();
		c.roundRect(-12, -9, 24, 20, 6);
		c.fillStyle = "#7a7458";
		c.fill();
		c.stroke();
		c.beginPath();
		c.roundRect(-8, -13, 16, 8, 3);
		c.fillStyle = "#5f5a44";
		c.fill();
		c.stroke();
		if (me && !me.dead && !me.autoPick && w.bagNear(me) === g) {
			c.font = "800 13px 'M PLUS Rounded 1c', system-ui, sans-serif";
			c.textAlign = "center";
			c.lineWidth = 3.5;
			c.strokeStyle = "#000000b0";
			c.strokeText("E  pick up", 0, -22);
			c.fillStyle = "#ffe9a8";
			c.fillText("E  pick up", 0, -22);
		}
		c.restore();
	}
	if (ghost) {
		c.save();
		c.translate(ghost.x, ghost.y);
		c.globalAlpha = 0.55;
		drawBuildShape(c, ghost.kind, f, 1, false);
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
	for (const a of w.shots) {
		if (a.bullet) {
			c.strokeStyle = "#fff2b0";
			c.lineWidth = 3;
			c.beginPath();
			c.moveTo(a.x - a.vx * 1.4, a.y - a.vy * 1.4);
			c.lineTo(a.x, a.y);
			c.stroke();
			continue;
		}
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
	// 屋根：自分が中にいる建物だけ、屋根を外して中を見せる
	const inside = me && !me.dead ? w.ruinAt(me.x, me.y) : null;
	for (const r of ruins) if (r !== inside) drawRoof(c, r);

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
		n.fillStyle = `rgba(8,8,18,${dark * 0.82})`;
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

	// 放射線：たまるほど画面のふちが緑にかすむ
	if (me && !me.dead && me.rad > 5) {
		c.setTransform(1, 0, 0, 1, 0, 0);
		const W = c.canvas.width;
		const H = c.canvas.height;
		const g = c.createRadialGradient(
			W / 2,
			H / 2,
			H * 0.3,
			W / 2,
			H / 2,
			H * 0.8,
		);
		g.addColorStop(0, "rgba(150,220,60,0)");
		g.addColorStop(1, `rgba(150,220,60,${(me.rad / 100) * 0.5})`);
		c.fillStyle = g;
		c.fillRect(0, 0, W, H);
	}
};

// ───────── 地図 ─────────

let mapCv: HTMLCanvasElement | null = null;
let mapOf: World | null = null;

export const drawMinimap = (c: C2, w: World, me: Surv | null): void => {
	const s = c.canvas.width;
	if (!mapCv || mapOf !== w) {
		mapCv = document.createElement("canvas");
		mapCv.width = mapCv.height = CELLS * 2;
		const m = mapCv.getContext("2d") as C2;
		for (let y = 0; y < CELLS; y++)
			for (let x = 0; x < CELLS; x++) {
				m.fillStyle = GROUND[w.biome[y * CELLS + x]];
				m.fillRect(x * 2, y * 2, 2, 2);
			}
		const k = (CELLS * 2) / (HALF * 2);
		// 道路
		m.strokeStyle = "#55534e";
		m.lineWidth = Math.max(2, ROAD_W * k);
		for (const r of w.roads) {
			m.beginPath();
			for (const p of r) m.lineTo((p.x + HALF) * k, (p.y + HALF) * k);
			m.stroke();
		}
		// 廃墟
		m.fillStyle = "#3e4246";
		for (const r of w.ruins)
			m.fillRect(
				(r.x0 + HALF) * k,
				(r.y0 + HALF) * k,
				Math.max(3, (r.x1 - r.x0) * k),
				Math.max(3, (r.y1 - r.y0) * k),
			);
		mapOf = w;
	}
	c.imageSmoothingEnabled = false;
	c.drawImage(mapCv, 0, 0, s, s);
	const dark = w.dark();
	if (dark > 0) {
		c.fillStyle = `rgba(8,8,18,${dark * 0.55})`;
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
