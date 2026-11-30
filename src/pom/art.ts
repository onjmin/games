// ドット絵（ぜんぶ コードで 描く。画像ファイルは 使わない）。
//
// 主人公の ポムは ミント色の まんまるに 若葉の 芽が 生えた オリジナルの キャラ。
// コピー能力を 持つと 頭の 芽が かわる（ほのお＝火・ブーメラン＝はちまきと 刃・でんき＝電球）。
// 敵・ボス・道具・マス・背景も ここで 描く。色の 表を かえれば 塗りかえられる。
// 作った 絵は 1回だけ 作って 覚えておく（pomSprite など）。

import { Pix, type Sprite, sprite, starPoints } from "../shared/pixel";
import type { Ability } from "./consts";
import { H, T, W } from "./consts";

// ───────────────── ポム ─────────────────

const POM = {
	ol: "#1d3b35",
	body: "#8ff0cf",
	sh: "#5cc9a7",
	hi: "#e2fff4",
	foot: "#2d3a6b",
	eye: "#1c2440",
	blush: "#ff9ec4",
	mouth: "#6a1f3a",
	tongue: "#ff6f8e",
	leaf: "#6fd36a",
	leafHi: "#b6f0a0",
	stem: "#3e9c4a",
};

export type PomPose =
	| "stand"
	| "walk1"
	| "walk2"
	| "run1"
	| "run2"
	| "duck"
	| "slide"
	| "jump"
	| "fall"
	| "land"
	| "puff1"
	| "puff2"
	| "inhale"
	| "full"
	| "full1"
	| "full2"
	| "swallow"
	| "hurt"
	| "spit"
	| "attack"
	| "dead";

/** ポムの 絵の 大きさと 足もと（いちばん 下の 足の 行＝27、ふち＝28） */
const PW = 30;
const PH = 30;
const PCX = 15;
const BASE = 27;

type Face = "normal" | "closed" | "squint" | "hurt" | "dead";
type Mouth = "dot" | "o" | "big" | "line" | "none";

interface PomShape {
	rx: number;
	ry: number;
	/** 足の 位置：[後ろ足 x, 後ろ足 y, 前足 x, 前足 y]（cx・BASE からの ずれ） */
	feet: [number, number, number, number];
	footR?: [number, number];
	face: Face;
	mouth: Mouth;
	/** 前に ふくらむ ほっぺ（ほおばり） */
	cheek?: boolean;
	lift?: number;
}

const SHAPES: Record<PomPose, PomShape> = {
	stand: {
		rx: 6.6,
		ry: 6,
		feet: [-3.5, 0, 3, 0],
		face: "normal",
		mouth: "dot",
	},
	walk1: {
		rx: 6.6,
		ry: 6,
		feet: [-4.5, -0.8, 4, 0],
		face: "normal",
		mouth: "dot",
	},
	walk2: {
		rx: 6.6,
		ry: 6,
		feet: [-2.5, 0, 2, -0.8],
		face: "normal",
		mouth: "dot",
	},
	run1: {
		rx: 7,
		ry: 5.6,
		feet: [-6, -1, 5, 0],
		face: "normal",
		mouth: "o",
	},
	run2: {
		rx: 7,
		ry: 5.8,
		feet: [-2, 0, 1.5, -1],
		face: "normal",
		mouth: "o",
	},
	duck: { rx: 8, ry: 4.4, feet: [-4.5, 0, 4, 0], face: "normal", mouth: "dot" },
	slide: {
		rx: 8.4,
		ry: 4.4,
		feet: [-6, 0, 6, -0.4],
		face: "squint",
		mouth: "dot",
	},
	jump: {
		rx: 6.2,
		ry: 6.4,
		feet: [-2.5, -0.6, 2.5, -0.6],
		footR: [2.2, 1.4],
		face: "normal",
		mouth: "dot",
		lift: 0.8,
	},
	fall: {
		rx: 6.8,
		ry: 5.8,
		feet: [-4.6, 0, 4.4, 0],
		face: "normal",
		mouth: "o",
	},
	land: { rx: 7.8, ry: 5, feet: [-4.5, 0, 4, 0], face: "closed", mouth: "dot" },
	puff1: {
		rx: 9.6,
		ry: 9.2,
		feet: [-4, 0, 4, 0],
		footR: [2, 1.3],
		face: "normal",
		mouth: "o",
	},
	puff2: {
		rx: 10.2,
		ry: 8.6,
		feet: [-4.5, 0, 4.5, 0],
		footR: [2, 1.3],
		face: "closed",
		mouth: "o",
	},
	inhale: {
		rx: 7.8,
		ry: 6.4,
		feet: [-4, 0, 3.5, 0],
		face: "squint",
		mouth: "big",
	},
	full: {
		rx: 8.4,
		ry: 7.2,
		feet: [-4.5, 0, 3.5, 0],
		face: "normal",
		mouth: "line",
		cheek: true,
	},
	full1: {
		rx: 8.4,
		ry: 7.2,
		feet: [-5.5, -0.8, 4.5, 0],
		face: "normal",
		mouth: "line",
		cheek: true,
	},
	full2: {
		rx: 8.4,
		ry: 7.2,
		feet: [-3.5, 0, 2.5, -0.8],
		face: "normal",
		mouth: "line",
		cheek: true,
	},
	swallow: {
		rx: 7.2,
		ry: 6.4,
		feet: [-3.5, 0, 3, 0],
		face: "closed",
		mouth: "line",
	},
	hurt: { rx: 6.8, ry: 6, feet: [-4, -0.6, 3.5, 0], face: "hurt", mouth: "o" },
	spit: { rx: 7.2, ry: 5.8, feet: [-4, 0, 3.5, 0], face: "normal", mouth: "o" },
	attack: { rx: 6.8, ry: 6, feet: [-4, 0, 3.5, 0], face: "squint", mouth: "o" },
	dead: { rx: 6.8, ry: 6.4, feet: [-4, 0, 4, 0], face: "dead", mouth: "o" },
};

/** 体の 塗り：左上から 光が 当たる 陰影 */
const bodyShade =
	(body: string, sh: string, hi: string) =>
	(nx: number, ny: number): string => {
		if (nx * 0.55 + ny * 0.85 > 0.6) return sh;
		if ((nx + 0.42) ** 2 + (ny + 0.5) ** 2 < 0.05) return hi;
		return body;
	};

const makePom = (pose: PomPose, ability: Ability, flick: number): Sprite => {
	const s = SHAPES[pose];
	const p = new Pix(PW, PH);
	const cx = PCX;
	const cy = BASE - s.ry + 0.6 - (s.lift ?? 0);
	const [frx, fry] = s.footR ?? [2.8, 1.6];
	// 足（体の 後ろ）
	const footY = BASE - fry + 0.9;
	p.ellipse(cx + s.feet[0], footY + s.feet[1], frx, fry, POM.foot);
	p.ellipse(cx + s.feet[2], footY + s.feet[3], frx, fry, POM.foot);
	// 体
	const shade = bodyShade(POM.body, POM.sh, POM.hi);
	p.ellipse(cx, cy, s.rx, s.ry, shade);
	if (s.cheek) p.ellipse(cx + s.rx - 3.2, cy + 1.6, 4, 4.2, shade);

	// 顔（右向きで 描く。左向きは 反転）
	const big = s.rx > 9;
	const ex1 = cx + (big ? 3 : s.cheek ? 1 : 1);
	const ex2 = ex1 + 3;
	const ey = Math.round(cy - (big ? 4 : 3.6));
	switch (s.face) {
		case "normal":
			for (const x of [ex1, ex2]) p.rect(x, ey, 1, 3, POM.eye);
			break;
		case "closed":
			for (const x of [ex1, ex2]) p.rect(x - 1, ey + 2, 2, 1, POM.eye);
			break;
		case "squint":
			p.set(ex1, ey, POM.eye)
				.set(ex1 + 1, ey + 1, POM.eye)
				.set(ex1, ey + 2, POM.eye);
			p.set(ex2 + 1, ey, POM.eye)
				.set(ex2, ey + 1, POM.eye)
				.set(ex2 + 1, ey + 2, POM.eye);
			break;
		case "hurt":
			p.set(ex1 - 1, ey, POM.eye)
				.set(ex1, ey + 1, POM.eye)
				.set(ex1 - 1, ey + 2, POM.eye);
			p.set(ex2 + 1, ey, POM.eye)
				.set(ex2, ey + 1, POM.eye)
				.set(ex2 + 1, ey + 2, POM.eye);
			break;
		case "dead":
			for (const x of [ex1, ex2]) {
				p.set(x - 1, ey, POM.eye)
					.set(x + 1, ey, POM.eye)
					.set(x, ey + 1, POM.eye);
				p.set(x - 1, ey + 2, POM.eye).set(x + 1, ey + 2, POM.eye);
			}
			break;
	}
	// ほっぺ
	if (s.face !== "dead") {
		p.rect(ex1 - 2, ey + 3, 2, 1, POM.blush);
		p.set(ex2 + 2, ey + 3, POM.blush);
	}
	// 口
	const mx = ex1 + 2;
	const my = ey + 3;
	switch (s.mouth) {
		case "dot":
			p.set(mx, my, POM.mouth);
			break;
		case "o":
			p.rect(big ? ex2 + 1 : mx, my + 1, 2, 2, POM.mouth);
			break;
		case "line":
			p.rect(ex2 + 2, my + 1, 2, 1, POM.mouth);
			break;
		case "big":
			p.ellipse(cx + s.rx - 2.6, cy + 0.8, 2.8, 3.6, POM.mouth);
			p.set(Math.round(cx + s.rx - 2.6), Math.round(cy + 3), POM.tongue);
			p.set(Math.round(cx + s.rx - 3.6), Math.round(cy + 3), POM.tongue);
			break;
		case "none":
			break;
	}

	// 頭の 芽（能力で かわる）
	const top = p.topOf(cx);
	drawHeadgear(p, cx, top, ability, flick);

	p.outline(POM.ol);
	return sprite(p, PCX, BASE + 2);
};

const FIRE = { r: "#e8402a", o: "#ff8a2a", y: "#ffe14d" };

const drawHeadgear = (
	p: Pix,
	cx: number,
	top: number,
	ability: Ability,
	flick: number,
): void => {
	switch (ability) {
		case "none":
			// 若葉の 芽
			p.set(cx, top - 1, POM.stem).set(cx, top - 2, POM.stem);
			p.set(cx - 1, top - 2, POM.leaf).set(cx - 2, top - 2, POM.leaf);
			p.set(cx - 2, top - 3, POM.leafHi);
			p.set(cx + 1, top - 3, POM.leaf).set(cx + 2, top - 3, POM.leaf);
			p.set(cx + 2, top - 4, POM.leafHi).set(cx + 3, top - 4, POM.leaf);
			break;
		case "fire": {
			const rows =
				flick % 2 === 0
					? ["..r..", ".ror.", ".roor", "royor", "royyr", ".ryr."]
					: [".r...", ".rr.r", "rorr.", "royor", "ryyor", ".ryr."];
			p.pattern(rows, FIRE, cx - 2, top - 6);
			break;
		}
		case "cutter": {
			// はちまき：体の 2行を 青く
			for (let y = top + 2; y <= top + 3; y++)
				for (let x = 0; x < p.w; x++)
					if (p.is(x, y, POM.body) || p.is(x, y, POM.sh) || p.is(x, y, POM.hi))
						p.set(x, y, y === top + 2 ? "#6aa8ff" : "#3f7fd9");
			// 結び目の はし（後ろへ なびく）
			const back = Math.min(
				...[...Array(p.w).keys()].filter((x) => p.get(x, top + 2)),
			);
			p.set(back - 1, top + 2, "#3f7fd9").set(back - 2, top + 3, "#3f7fd9");
			p.set(back - 3, top + 3 + (flick % 2), "#6aa8ff");
			// 刃
			p.pattern(
				["..sw", ".ssw", "ssw.", "sw.."],
				{ s: "#c9d3e3", w: "#ffffff" },
				cx - 4,
				top - 3,
			);
			break;
		}
		case "spark": {
			p.set(cx, top - 1, POM.stem).set(cx, top - 2, POM.stem);
			p.ellipse(
				cx + 0.5,
				top - 3.5,
				2.2,
				2.2,
				flick % 2 ? "#fff6c0" : "#ffd84a",
			);
			p.set(cx, top - 4, "#ffffff");
			if (flick % 2) {
				p.set(cx - 3, top - 5, "#ffd84a").set(cx + 4, top - 6, "#ffd84a");
				p.set(cx + 4, top - 2, "#ff9a2a");
			}
			break;
		}
	}
};

const pomCache = new Map<string, Sprite>();
export const pomSprite = (
	pose: PomPose,
	ability: Ability,
	flick = 0,
): Sprite => {
	const f =
		ability === "fire" || ability === "spark" || ability === "cutter"
			? flick % 2
			: 0;
	const key = `${pose}:${ability}:${f}`;
	let s = pomCache.get(key);
	if (!s) {
		s = makePom(pose, ability, f);
		pomCache.set(key, s);
	}
	return s;
};

// ───────────────── 敵 ─────────────────

export type EnemyKind = "acorn" | "ember" | "bird" | "zap" | "burr";

const EW = 18;
const EH = 18;

const feet2 = (p: Pix, frame: number, c: string, y = 14.6) => {
	const a = frame % 2 === 0 ? 0 : 1;
	p.ellipse(5.8 - a, y - a * 0.6, 2.2, 1.4, c);
	p.ellipse(11.8 + a, y - (1 - a) * 0.6, 2.2, 1.4, c);
};

const makeEnemy = (kind: EnemyKind, frame: number): Sprite => {
	const p = new Pix(EW, EH);
	switch (kind) {
		case "acorn": {
			// ドングリン：どんぐりの 帽子を かぶった ころころ
			feet2(p, frame, "#6b3c1c");
			p.ellipse(9, 10.6, 5.6, 4.8, bodyShade("#e0a868", "#c48848", "#f8d8a8"));
			p.ellipse(9, 7.2, 6.6, 3.6, (_nx, ny) =>
				ny > 0.25 ? null : ny > 0.05 ? "#5e3820" : "#7b4a2a",
			);
			for (let y = 4; y <= 7; y++)
				for (let x = 3; x <= 15; x++)
					if ((x + y) % 2 === 0 && p.is(x, y, "#7b4a2a"))
						p.set(x, y, "#94603a");
			p.set(9, 3, "#5e3820").set(9, 2, "#5e3820").set(10, 2, "#5e3820");
			p.rect(11, 10, 1, 2, "#2a1a10").rect(13, 10, 1, 2, "#2a1a10");
			p.outline("#3b2414");
			break;
		}
		case "ember": {
			// ヒノコ：頭が 燃えている 赤い まる
			feet2(p, frame, "#8a2416");
			p.ellipse(9, 11, 5.5, 4.8, bodyShade("#f0553a", "#c83a28", "#ffa08a"));
			const rows =
				frame % 2 === 0
					? ["...r...", "..ror..", ".royor.", ".ryyor."]
					: ["..r....", "..orr..", ".royor.", ".royyr."];
			p.pattern(rows, FIRE, 6, 3);
			p.rect(11, 10, 1, 2, "#3a0a05").rect(13, 10, 1, 2, "#3a0a05");
			p.set(12, 13, "#3a0a05");
			p.outline("#5c1a10");
			break;
		}
		case "bird": {
			// キリハ：とさかが 刃に なっている 青い 鳥
			p.pattern(["b.", "bb", "b."], { b: "#2f7fd8" }, 2, 8);
			p.ellipse(9, 10, 5.8, 4.4, (nx, ny) =>
				ny > 0.15 && nx > -0.3
					? "#bfe0ff"
					: nx * 0.5 + ny * 0.8 > 0.6
						? "#2f7fd8"
						: "#4fa3ff",
			);
			if (frame % 2 === 0) p.ellipse(7, 6.2, 3.6, 2.2, "#2f7fd8");
			else p.ellipse(7, 12.2, 3.6, 2, "#2f7fd8");
			p.set(15, 10, "#ffcf3a").set(16, 10, "#ffcf3a").set(15, 11, "#e0a020");
			p.rect(13, 8, 1, 2, "#10203a");
			p.pattern(["..w", ".sw", "ss."], { s: "#c9d3e3", w: "#ffffff" }, 9, 3);
			p.outline("#1b3a66");
			break;
		}
		case "zap": {
			// ピリリ：触角の 先から でんきを 出す 黄色い まる
			const charge = frame === 2;
			feet2(p, frame, "#c08a10");
			p.line(7, 7, 5, 3, "#6b5210").line(11, 7, 13, 3, "#6b5210");
			p.ellipse(
				9,
				11,
				5.4,
				4.8,
				charge
					? bodyShade("#fffbe0", "#ffe98a", "#ffffff")
					: bodyShade("#ffd84a", "#e0a820", "#fff3a8"),
			);
			const tip = frame % 2 === 0 ? "#5ab0ff" : "#ffffff";
			p.ellipse(5, 2.6, 1.4, 1.4, tip).ellipse(13, 2.6, 1.4, 1.4, tip);
			p.rect(11, 10, 1, 2, "#3a2a05").rect(13, 10, 1, 2, "#3a2a05");
			p.outline("#6b5210");
			break;
		}
		case "burr": {
			// イガグリ：とげとげの いが。すいこめない
			for (let i = 0; i < 8; i++) {
				const a = (i * Math.PI) / 4 + (frame % 2) * 0.2;
				p.line(
					9 + Math.cos(a) * 5,
					9 + Math.sin(a) * 5,
					9 + Math.cos(a) * 8,
					9 + Math.sin(a) * 8,
					"#e8c48a",
				);
			}
			p.ellipse(9, 9, 5.2, 5.2, bodyShade("#a0622d", "#7a4520", "#c98848"));
			p.rect(10, 8, 1, 2, "#1e0f05").rect(13, 8, 1, 2, "#1e0f05");
			p.line(9, 6, 10, 7, "#1e0f05").line(14, 6, 13, 7, "#1e0f05");
			p.outline("#3b2010");
			return sprite(p, 9, 9);
		}
	}
	return sprite(p, 9, 17);
};

const enemyCache = new Map<string, Sprite>();
export const enemySprite = (kind: EnemyKind, frame: number): Sprite => {
	const key = `${kind}:${frame}`;
	let s = enemyCache.get(key);
	if (!s) {
		s = makeEnemy(kind, frame);
		enemyCache.set(key, s);
	}
	return s;
};

// ───────────────── ボス：ゴロンガ（こけむした 岩の 大男） ─────────────────

export type BossFace = "normal" | "angry" | "dizzy";

const makeBoss = (face: BossFace, white: boolean): Sprite => {
	const p = new Pix(54, 50);
	const cx = 27;
	p.ellipse(18, 44, 6.6, 3, "#5b6075").ellipse(36, 44, 6.6, 3, "#5b6075");
	const rock = (nx: number, ny: number): string => {
		if (ny < -0.62)
			return ny < -0.85 || (nx * 7) % 2 < 1 ? "#9be06a" : "#6fbf4a";
		if (ny < -0.5)
			return Math.abs(Math.sin(nx * 9)) > 0.5 ? "#4f9a38" : "#8d93a6";
		if (nx * 0.5 + ny * 0.8 > 0.55) return "#6b7086";
		if ((nx + 0.4) ** 2 + (ny + 0.3) ** 2 < 0.06) return "#c3c8d6";
		return "#8d93a6";
	};
	p.ellipse(cx, 26, 20.5, 17.6, rock);
	// ひび
	p.line(13, 30, 16, 34, "#6b7086").line(16, 34, 15, 37, "#6b7086");
	p.line(38, 14, 41, 18, "#6b7086");
	p.line(33, 37, 37, 36, "#6b7086");
	// うで
	p.ellipse(6.5, 31, 4.6, 5.2, bodyShade("#8d93a6", "#6b7086", "#c3c8d6"));
	p.ellipse(47.5, 31, 4.6, 5.2, bodyShade("#8d93a6", "#6b7086", "#c3c8d6"));
	// 目
	p.ellipse(21, 24, 4.2, 3.6, "#ffffff").ellipse(34, 24, 4.2, 3.6, "#ffffff");
	if (face === "dizzy") {
		for (const x of [21, 34]) {
			p.set(x - 1, 23, "#2a2d3a")
				.set(x + 1, 23, "#2a2d3a")
				.set(x, 24, "#2a2d3a");
			p.set(x - 1, 25, "#2a2d3a").set(x + 1, 25, "#2a2d3a");
		}
	} else {
		const pc = face === "angry" ? "#e8402a" : "#2a2d3a";
		p.rect(22, 23, 2, 3, pc).rect(35, 23, 2, 3, pc);
	}
	// まゆ
	const brow = face === "dizzy" ? 0 : 1;
	p.line(16, 18 - brow, 23, 20 + brow, "#2a2d3a").line(
		16,
		19 - brow,
		23,
		21 + brow,
		"#2a2d3a",
	);
	p.line(39, 18 - brow, 32, 20 + brow, "#2a2d3a").line(
		39,
		19 - brow,
		32,
		21 + brow,
		"#2a2d3a",
	);
	// 口
	if (face === "dizzy") {
		for (let x = 21; x <= 33; x++)
			p.set(x, 32 + (Math.floor(x / 2) % 2), "#2a2d3a");
	} else {
		p.rect(21, 31, 13, 3, "#2a2d3a");
		for (let x = 22; x <= 32; x += 2) p.set(x, 31, "#ffffff");
		p.set(20, 32, "#2a2d3a").set(34, 32, "#2a2d3a");
	}
	p.outline("#2a2d3a");
	return sprite(white ? p.silhouette("#ffffff") : p, cx, 48);
};

const bossCache = new Map<string, Sprite>();
export const bossSprite = (face: BossFace, white = false): Sprite => {
	const key = `${face}:${white}`;
	let s = bossCache.get(key);
	if (!s) {
		s = makeBoss(face, white);
		bossCache.set(key, s);
	}
	return s;
};

// ───────────────── 道具・弾 ─────────────────

const star = (size: number, fill: string, core: string, ol: string): Sprite => {
	const p = new Pix(size, size);
	const c = size / 2;
	p.poly(starPoints(c, c + 0.4, c - 1.2, (c - 1.2) * 0.46), fill);
	p.ellipse(c, c + 0.6, size * 0.11, size * 0.11, core);
	p.outline(ol);
	return sprite(p, c, c);
};

const rot90 = (s: Sprite): Sprite => {
	const src = s.img;
	const cv = document.createElement("canvas");
	cv.width = src.height;
	cv.height = src.width;
	const c = cv.getContext("2d");
	if (c) {
		c.translate(cv.width, 0);
		c.rotate(Math.PI / 2);
		c.drawImage(src, 0, 0);
	}
	return { img: cv, ax: cv.width - s.ay, ay: s.ax };
};

const makeApple = (): Sprite => {
	const p = new Pix(14, 15);
	p.ellipse(7, 9.5, 5.2, 4.8, bodyShade("#ff5a5a", "#d03a3a", "#ffc0c0"));
	p.set(7, 4, "#6b4a2a").set(7, 3, "#6b4a2a");
	p.set(8, 3, "#6fd36a")
		.set(9, 3, "#6fd36a")
		.set(9, 2, "#6fd36a")
		.set(10, 2, "#b6f0a0");
	p.outline("#6a1a1a");
	return sprite(p, 7, 15);
};

const makePuff = (): Sprite => {
	const p = new Pix(14, 12);
	p.ellipse(5.5, 6.5, 4, 3.6, "#f2fbff").ellipse(9, 5.5, 3.6, 3.4, "#f2fbff");
	p.set(9, 4, "#ffffff").set(5, 5, "#ffffff");
	p.outline("#9ab6d8");
	return sprite(p, 7, 6);
};

const makeFlame = (r: number): Sprite => {
	const n = Math.ceil(r * 2 + 2);
	const p = new Pix(n, n);
	const c = n / 2;
	p.ellipse(c, c, r, r, (nx, ny) => {
		const d = nx * nx + ny * ny;
		if (r <= 2) return "#e8402a";
		return d < 0.3 ? "#fff3a8" : d < 0.6 ? "#ffcf3a" : "#ff8a2a";
	});
	return sprite(p, c, c);
};

const makeBoomerang = (): Sprite => {
	const p = new Pix(16, 16);
	p.ellipse(8, 8, 6.5, 6.5, (nx, ny) => {
		if ((nx - 0.45) ** 2 + (ny + 0.45) ** 2 < 0.75) return null;
		return nx + ny < -0.2 ? "#ffffff" : "#c9d3e3";
	});
	p.ellipse(3.5, 12.5, 1.6, 1.6, "#3f7fd9");
	p.outline("#3f5f8f");
	return sprite(p, 8, 8);
};

const makeSparkle = (): Sprite => {
	const p = new Pix(7, 7);
	p.pattern(
		[
			"...w...",
			"...w...",
			"..wyw..",
			"wwyyyww",
			"..wyw..",
			"...w...",
			"...w...",
		],
		{
			w: "#ffffff",
			y: "#fff3a8",
		},
	);
	return sprite(p, 3.5, 3.5);
};

const makeRock = (): Sprite => {
	const p = new Pix(14, 14);
	p.ellipse(7, 7.4, 5.6, 5, bodyShade("#9aa0b2", "#6b7086", "#d0d4e0"));
	p.set(5, 9, "#6b7086").set(6, 10, "#6b7086");
	p.outline("#2a2d3a");
	return sprite(p, 7, 7);
};

const makeDoor = (): Sprite => {
	const p = new Pix(20, 34);
	p.rect(1, 30, 18, 4, "#6b7086");
	p.rect(2, 11, 16, 20, "#5a3518");
	p.ellipse(10, 11, 8, 8, "#5a3518");
	p.rect(4, 12, 12, 19, "#a86a3a");
	p.ellipse(10, 12, 6, 6, (_nx, ny) => (ny > 0 ? null : "#a86a3a"));
	for (const x of [7, 10, 13])
		for (let y = 8; y < 31; y++)
			if (p.is(x, y, "#a86a3a")) p.set(x, y, "#8a5228");
	p.poly(starPoints(10, 12.5, 3.6, 1.6), "#ffe14d");
	p.set(14, 22, "#ffe14d").set(14, 23, "#c8a020");
	p.outline("#2a1608");
	return sprite(p, 10, 34);
};

const makeFlag = (on: boolean): Sprite => {
	const p = new Pix(16, 34);
	p.rect(1, 30, 8, 4, "#6b7086");
	p.rect(4, 5, 2, 26, "#e0e4ee");
	p.ellipse(5, 4, 1.8, 1.8, "#ffe14d");
	const f = on ? "#8ff0cf" : "#9aa3b5";
	p.poly(
		[
			[6, 6],
			[15, 8.5],
			[6, 12],
		],
		f,
	);
	if (on) p.set(9, 9, "#ffffff");
	p.outline("#2a2d3a");
	return sprite(p, 5, 34);
};

const sprites = () => {
	const s = {
		starBit: star(11, "#ffe14d", "#fff8c0", "#b8860b"),
		shot: star(16, "#ffe14d", "#fff8c0", "#c47a10"),
		bigShot: star(22, "#ffe14d", "#ffffff", "#c47a10"),
		abilityStar: {
			none: star(16, "#ffe14d", "#fff8c0", "#8a5a10"),
			fire: star(16, "#ff7a3d", "#ffe14d", "#7a2010"),
			cutter: star(16, "#5ab0ff", "#ffffff", "#1b3a66"),
			spark: star(16, "#ffd84a", "#ffffff", "#6b5210"),
		} as Record<Ability, Sprite>,
		goal: ["#ffe14d", "#ff9ec4", "#8ff0cf", "#9ad0ff"].map((c) =>
			star(28, c, "#ffffff", "#4a2f70"),
		),
		apple: makeApple(),
		puff: makePuff(),
		flame: [makeFlame(4), makeFlame(3), makeFlame(2)],
		boomerang: [] as Sprite[],
		sparkle: makeSparkle(),
		rock: makeRock(),
		door: makeDoor(),
		flag: [makeFlag(false), makeFlag(true)],
	};
	const b0 = makeBoomerang();
	const b1 = rot90(b0);
	const b2 = rot90(b1);
	s.boomerang = [b0, b1, b2, rot90(b2)];
	return s;
};

let _items: ReturnType<typeof sprites> | null = null;
export const items = (): ReturnType<typeof sprites> => {
	_items ??= sprites();
	return _items;
};

// ───────────────── マス ─────────────────

export const TILE = {
	EMPTY: 0,
	GROUND: 1,
	STONE: 2,
	CLOUD: 3,
	STAR: 4,
	SPIKE: 5,
} as const;

/** マスの 絵。地面は 上が 空いていれば 草つき。 */
const makeTile = (kind: string, v: number): HTMLCanvasElement => {
	const p = new Pix(T, T);
	const rnd = (i: number) => {
		const x = Math.sin(i * 12.9898 + v * 78.233) * 43758.5453;
		return x - Math.floor(x);
	};
	switch (kind) {
		case "dirt":
		case "grass": {
			p.rect(0, 0, T, T, "#d08a50");
			for (let i = 0; i < 7; i++) {
				const x = Math.floor(rnd(i) * 15);
				const y = Math.floor(rnd(i + 20) * 15);
				p.rect(x, y, 2, 1, i % 2 ? "#b06e3a" : "#e8a46a");
			}
			if (kind === "grass") {
				p.rect(0, 0, T, 4, "#6cc84a");
				for (let x = 0; x < T; x++) {
					if ((x + v) % 3 !== 0) p.set(x, 4, "#6cc84a");
					else p.set(x, 4, "#8a5a30");
					if ((x * 7 + v) % 5 === 0) p.set(x, 5, "#b06e3a");
					if ((x + v) % 4 === 1) p.set(x, 0, "#a6e86a");
				}
				p.rect(0, 1, T, 1, "#86d85e");
			}
			break;
		}
		case "stone": {
			p.rect(0, 0, T, T, "#a0a8bc");
			p.rect(0, 0, T, 1, "#d0d6e2").rect(0, 0, 1, T, "#d0d6e2");
			p.rect(0, T - 1, T, 1, "#6a7288").rect(T - 1, 0, 1, T, "#6a7288");
			p.rect(1, 1, T - 2, 1, "#b8c0d0");
			for (let i = 0; i < 4; i++)
				p.set(
					2 + Math.floor(rnd(i) * 12),
					2 + Math.floor(rnd(i + 9) * 12),
					"#8890a6",
				);
			break;
		}
		case "cloud": {
			const sh = (_nx: number, ny: number) =>
				ny > 0.35 ? "#dbe9f7" : "#ffffff";
			p.ellipse(3.5, 5, 3.6, 3.6, sh)
				.ellipse(8, 4.2, 4.6, 4.2, sh)
				.ellipse(12.5, 5, 3.6, 3.6, sh);
			p.rect(1, 5, 14, 4, "#dbe9f7");
			p.rect(1, 5, 14, 2, "#ffffff");
			p.outline("#9ab6d8");
			break;
		}
		case "star": {
			p.rect(0, 0, T, T, "#c47a2a");
			p.rect(1, 1, T - 2, T - 2, "#ffd98a");
			p.rect(1, 1, T - 2, 1, "#fff0c0").rect(1, 1, 1, T - 2, "#fff0c0");
			p.rect(2, T - 2, T - 3, 1, "#e8b060").rect(T - 2, 2, 1, T - 3, "#e8b060");
			p.poly(starPoints(8, 8.4, 5.4, 2.4), "#f0a030");
			p.set(8, 8, "#ffcf60").set(7, 8, "#ffcf60");
			break;
		}
		case "spike": {
			const s = (x0: number) => {
				p.poly(
					[
						[x0, 16],
						[x0 + 3.5, 6],
						[x0 + 7, 16],
					],
					"#d6dbe6",
				);
				p.poly(
					[
						[x0 + 3.5, 6],
						[x0 + 7, 16],
						[x0 + 3.5, 16],
					],
					"#9aa3b5",
				);
			};
			s(0.5);
			s(8.5);
			p.outline("#4a5060");
			break;
		}
	}
	return p.canvas();
};

const tileCache = new Map<string, HTMLCanvasElement>();
export const tileImg = (kind: string, v = 0): HTMLCanvasElement => {
	const key = `${kind}:${v}`;
	let c = tileCache.get(key);
	if (!c) {
		c = makeTile(kind, v);
		tileCache.set(key, c);
	}
	return c;
};

// ───────────────── 背景 ─────────────────

export type Sky = "day" | "dusk";

const SKY: Record<
	Sky,
	{ bands: string[]; far: string; farHi: string; near: string; nearOl: string }
> = {
	day: {
		bands: ["#7cc8ff", "#8fd3ff", "#a4dcff", "#b9e5ff", "#cdeeff", "#e0f6ff"],
		far: "#b4e4d0",
		farHi: "#d4f4e4",
		near: "#7cd08e",
		nearOl: "#5aae6e",
	},
	dusk: {
		bands: ["#3b2a5c", "#55366e", "#7a4478", "#a8587a", "#d8737a", "#ff9f6b"],
		far: "#5a4a80",
		farHi: "#7a6aa0",
		near: "#3e3462",
		nearOl: "#2a2448",
	},
};

/** 横に つながる 遠景（幅 W） */
const makeFar = (sky: Sky): HTMLCanvasElement => {
	const p = new Pix(W, 90);
	const k = (n: number, x: number) => Math.sin((2 * Math.PI * n * x) / W);
	for (let x = 0; x < W; x++) {
		const h = 46 + 16 * k(2, x) + 9 * k(5, x + 20) + 4 * k(11, x);
		for (let y = Math.floor(90 - h); y < 90; y++) p.set(x, y, SKY[sky].far);
		p.set(x, Math.floor(90 - h), SKY[sky].farHi);
	}
	return p.canvas();
};

const makeNear = (sky: Sky): HTMLCanvasElement => {
	const p = new Pix(W, 70);
	const hills = [
		[0, 46],
		[70, 38],
		[150, 50],
		[235, 40],
		[320, 46],
	];
	for (let x = 0; x < W; x++) {
		let top = 70;
		for (const [hx, r] of hills) {
			const dx = x - hx;
			if (Math.abs(dx) < r)
				top = Math.min(top, 70 - Math.sqrt(r * r - dx * dx) * 1.1);
		}
		for (let y = Math.floor(top); y < 70; y++) p.set(x, y, SKY[sky].near);
	}
	p.outline(SKY[sky].nearOl);
	// 草の 点々
	for (let i = 0; i < 40; i++) {
		const x = (i * 37) % W;
		const y = 40 + ((i * 13) % 26);
		if (p.get(x, y - 3)) p.set(x, y, SKY[sky].nearOl);
	}
	return p.canvas();
};

const makeCloud = (w: number): HTMLCanvasElement => {
	const p = new Pix(w + 4, 16);
	const n = Math.max(2, Math.floor(w / 9));
	for (let i = 0; i < n; i++) {
		const cx = 3 + ((i + 0.5) * w) / n;
		p.ellipse(cx, 9 - (i % 2) * 2, w / n / 1.4 + 2, 5 - (i % 2), "#ffffff");
	}
	p.rect(3, 9, w - 2, 4, "#ffffff");
	p.outline("#e8f4ff");
	return p.canvas();
};

const bgCache = new Map<
	Sky,
	{
		far: HTMLCanvasElement;
		near: HTMLCanvasElement;
		clouds: HTMLCanvasElement[];
	}
>();

const bgOf = (sky: Sky) => {
	let b = bgCache.get(sky);
	if (!b) {
		b = {
			far: makeFar(sky),
			near: makeNear(sky),
			clouds: [makeCloud(30), makeCloud(46), makeCloud(22)],
		};
		bgCache.set(sky, b);
	}
	return b;
};

/** 空・雲・遠い 山・近い 丘（視差）。cam は 画面左上の 世界座標。 */
export const drawBackground = (
	c: CanvasRenderingContext2D,
	sky: Sky,
	camX: number,
	camY: number,
	t: number,
): void => {
	const s = SKY[sky];
	const bh = Math.ceil(H / s.bands.length);
	s.bands.forEach((col, i) => {
		c.fillStyle = col;
		c.fillRect(0, i * bh, W, bh);
	});
	const b = bgOf(sky);
	// 雲：ゆっくり 流れる
	if (sky === "day") {
		const span = W + 80;
		[
			[0, 18, 0],
			[130, 36, 1],
			[230, 12, 2],
			[300, 48, 0],
		].forEach(([x, y, k]) => {
			const cx = ((((x - camX * 0.08 - t * 0.05) % span) + span) % span) - 50;
			c.drawImage(b.clouds[k], Math.round(cx), Math.round(y - camY * 0.04));
		});
	}
	const tile = (img: HTMLCanvasElement, f: number, y: number) => {
		const ox = Math.round(-((camX * f) % W));
		const yy = Math.round(y - camY * f * 0.5);
		c.drawImage(img, ox, yy);
		c.drawImage(img, ox + W, yy);
		c.drawImage(img, ox - W, yy);
	};
	tile(b.far, 0.2, H - 108);
	tile(b.near, 0.45, H - 92);
};
