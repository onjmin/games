// ドット絵（ぜんぶ コードで 描く。画像ファイルは 使わない）。
//
// 主人公の ポムは ミント色の まんまるに 若葉の 芽が 生えた オリジナルの キャラ。
// コピー能力を 持つと 頭の 芽が かわる（ほのお＝火・ブーメラン＝はちまきと 刃・でんき＝電球・
// こおり＝氷の かんむり・いし＝小石の ぼうし・パラソル＝かさ・ハンマー＝赤い はちまき・
// つるぎ＝銀の かぶとと 赤い 羽・おの＝こうしの ニットぼう・ドラゴン＝つのと とさかと 小さな つばさ・
// まじょ＝とんがりぼうし・ユニコーン＝金の つのと にじの たてがみ）。
// 能力の アイコン（abilityIcon）・技の ぶき（weaponSprite）も ここ。文字の かわりに アイコンで 能力を しめす。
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
	| "swim1"
	| "swim2"
	| "stone"
	| "dead"
	/** 下へ つっこむ（たてに のびる） */
	| "dive"
	/** ためている（ぎゅっと ちぢむ） */
	| "charge"
	/** ほうきに すわる */
	| "ride";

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
	swim1: {
		rx: 7,
		ry: 5.6,
		feet: [-7, -1.5, -4, 0.5],
		footR: [2.4, 1.4],
		face: "normal",
		mouth: "dot",
	},
	swim2: {
		rx: 7,
		ry: 5.8,
		feet: [-7.5, 0.5, -4.5, -1.5],
		footR: [2.4, 1.4],
		face: "normal",
		mouth: "dot",
	},
	stone: {
		rx: 7.6,
		ry: 6.8,
		feet: [0, 0, 0, 0],
		face: "closed",
		mouth: "none",
	},
	dead: { rx: 6.8, ry: 6.4, feet: [-4, 0, 4, 0], face: "dead", mouth: "o" },
	dive: {
		rx: 5.6,
		ry: 7,
		feet: [-2, -1.4, 2, -1.4],
		footR: [2, 1.3],
		face: "squint",
		mouth: "dot",
		lift: 1,
	},
	charge: {
		rx: 7.6,
		ry: 5.4,
		feet: [-4.5, 0, 4, 0],
		face: "closed",
		mouth: "line",
	},
	ride: {
		rx: 6.6,
		ry: 5.8,
		feet: [1.5, -1.2, 5, -1.2],
		footR: [2.2, 1.4],
		face: "normal",
		mouth: "dot",
		lift: 1,
	},
};

/** いしに なった ポムの 色 */
const ROCK = { body: "#b0a8a0", sh: "#857d78", hi: "#e0dad2", ol: "#3a3530" };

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
	const rock = pose === "stone";
	// 足（体の 後ろ）
	const footY = BASE - fry + 0.9;
	if (!rock) {
		p.ellipse(cx + s.feet[0], footY + s.feet[1], frx, fry, POM.foot);
		p.ellipse(cx + s.feet[2], footY + s.feet[3], frx, fry, POM.foot);
	}
	// ドラゴン：せなかの つばさ（体の 後ろ。flick で はばたく）
	if (ability === "dragon" && !rock) drawWing(p, cx - s.rx + 3, cy - 1, flick);
	// 体
	const shade = rock
		? bodyShade(ROCK.body, ROCK.sh, ROCK.hi)
		: bodyShade(POM.body, POM.sh, POM.hi);
	p.ellipse(cx, cy, s.rx, s.ry, shade);
	if (rock) {
		// いし：ひびと こけ。顔は ねむった まま
		p.line(cx - 5, cy + 1, cx - 3, cy + 3, ROCK.sh).line(
			cx - 3,
			cy + 3,
			cx - 3,
			cy + 5,
			ROCK.sh,
		);
		p.line(cx + 3, cy - 4, cx + 5, cy - 2, ROCK.sh);
		for (const x of [cx + 1, cx + 4]) p.rect(x - 1, cy - 1, 2, 1, ROCK.ol);
		const top = p.topOf(cx);
		drawHeadgear(p, cx, top, "none", 0);
		p.outline(ROCK.ol);
		return sprite(p, PCX, BASE + 2);
	}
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
			band(p, top, "#6aa8ff", "#3f7fd9", flick);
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
		case "ice": {
			// 氷の かんむり
			p.pattern(
				["...w...", "..wcd..", "w.wcd.w", "cdwcdcd"],
				{ w: "#ffffff", c: "#8fe3ff", d: "#3f9fd0" },
				cx - 3,
				top - 4,
			);
			if (flick % 2) p.set(cx + 4, top - 5, "#ffffff");
			break;
		}
		case "stone":
			// 小石の ぼうし
			p.ellipse(cx, top + 1.5, 5, 3.2, (nx, ny) =>
				ny > 0.2
					? null
					: nx < -0.2 && ny < -0.3
						? ROCK.hi
						: nx * 0.5 + ny > 0.1
							? ROCK.sh
							: ROCK.body,
			);
			p.set(cx + 3, top, ROCK.sh).set(cx - 2, top + 1, ROCK.sh);
			break;
		case "parasol": {
			// 頭の 上で ひらいた かさ
			const ccy = top - 4;
			p.line(cx, top - 1, cx, ccy, "#7a4a2a");
			p.ellipse(cx + 0.5, ccy, 8.5, 5, (nx, ny) =>
				ny > 0.05
					? null
					: Math.floor((Math.atan2(ny, nx) + Math.PI) / (Math.PI / 4)) % 2 === 0
						? ny < -0.7
							? "#ffd0e4"
							: "#ff8fc0"
						: "#fff0f6",
			);
			for (let x = cx - 7; x <= cx + 8; x += 3) p.set(x, ccy, "#d05a90");
			p.set(cx, ccy - 6, "#d05a90");
			break;
		}
		case "hammer":
			band(p, top, "#ff8a3d", "#d0502a", flick);
			p.set(cx - 1, top + 1, "#ffffff");
			break;
		case "sword": {
			// 銀の かぶとと 赤い 羽かざり
			// 目の 行まで かぶる（目は のぞき窓）
			cap(p, top, 2, (x, y) =>
				y <= top - 1 && x < cx - 1
					? "#ffffff"
					: y >= top + 2
						? "#5a6480"
						: y === top + 1
							? "#8a96b0"
							: "#c8d2e6",
			);
			const rows =
				flick % 2 === 0
					? ["..rr", ".rrw", "rrr.", "rr.."]
					: [".rr.", "rrrw", "rrr.", ".r.."];
			p.pattern(rows, { r: "#e8402a", w: "#ff9a7a" }, cx - 3, top - 5);
			break;
		}
		case "axe": {
			// 赤と 黒の こうしの ニット帽と ぼんぼり
			cap(p, top, 1, (x, y) =>
				y >= top + 1
					? "#f0e0c8"
					: (Math.floor(x / 2) + Math.floor(y / 2)) % 2
						? "#c83a2a"
						: "#3a1a1a",
			);
			p.ellipse(cx - 1, top - 3.4, 1.9, 1.9, flick % 2 ? "#ffffff" : "#f0e0c8");
			break;
		}
		case "dragon":
			// 小さな つのと たてがみの とげ
			p.pattern(["c...c", "c..cc", "cc.c."], { c: "#fff0c0" }, cx - 1, top - 3);
			p.set(cx - 4, top, "#ff8a2a").set(cx - 5, top + 2, "#ff8a2a");
			p.set(cx - 3, top - 1, "#ff8a2a");
			break;
		case "witch": {
			// とんがり ぼうし（先が ゆれる）
			const tip = flick % 2;
			p.poly(
				[
					[cx - 4.5, top + 0.5],
					[cx + 5, top + 0.5],
					[cx + 0.5, top - 7],
					[cx - 3 - tip, top - 9 + tip],
					[cx - 1.5, top - 5],
				],
				"#7a4ac8",
			);
			p.line(cx - 1, top - 5, cx - 3, top - 1, "#9a6ae8");
			p.ellipse(cx + 0.5, top + 0.8, 8, 1.7, "#5a2aa0");
			p.rect(cx - 3, top - 2, 7, 2, "#ffd84a");
			p.set(cx + 1, top - 2, "#ffffff").set(cx + 1, top - 1, "#ffb040");
			break;
		}
		case "unicorn": {
			// おでこの 金の つのと にじの たてがみ
			p.poly(
				[
					[cx + 1.5, top + 2],
					[cx + 5, top + 2],
					[cx + 5.5, top - 7],
				],
				"#ffd84a",
			);
			p.set(cx + 3, top, "#ffffff").set(cx + 4, top - 3, "#ffffff");
			p.set(cx + 3, top + 1, "#e09a10").set(cx + 4, top - 2, "#e09a10");
			const sway = flick % 2;
			const mane = ["#ff8fc0", "#ffb84a", "#b88aff", "#8ad0ff"];
			mane.forEach((c, i) => {
				p.rect(cx - 3 - i - sway, top - 1 + i * 2, 3, 2, c);
			});
			break;
		}
	}
};

/** 頭に かぶる もの：体の 上の 行を 塗りかえ、上へ まるく もりあげる */
const cap = (
	p: Pix,
	top: number,
	down: number,
	col: (x: number, y: number) => string,
): void => {
	const isBody = (x: number, y: number) =>
		p.is(x, y, POM.body) || p.is(x, y, POM.sh) || p.is(x, y, POM.hi);
	const cols = [...Array(p.w).keys()].filter((x) => isBody(x, top + down));
	const x0 = Math.min(...cols);
	const x1 = Math.max(...cols);
	const ccx = (x0 + x1) / 2;
	p.ellipse(ccx + 0.5, top + down + 0.5, (x1 - x0) / 2 + 0.6, 3.6, (_nx, ny) =>
		ny > 0 ? null : "#000001",
	);
	for (let y = top - 4; y <= top + down; y++)
		for (let x = 0; x < p.w; x++)
			if (p.is(x, y, "#000001") || (y >= top && isBody(x, y)))
				p.set(x, y, col(x, y));
};

/** ドラゴンの つばさ（コウモリがた）。(x, y) が つけね */
const drawWing = (p: Pix, x: number, y: number, flick: number): void => {
	const up = flick % 2 === 0;
	const pts: [number, number][] = up
		? [
				[x, y],
				[x - 6, y - 7],
				[x - 6, y - 3],
				[x - 8, y - 2],
				[x - 5, y],
				[x - 6, y + 2],
			]
		: [
				[x, y - 1],
				[x - 7, y + 2],
				[x - 5, y + 3],
				[x - 6, y + 5],
				[x - 3, y + 4],
				[x - 1, y + 3],
			];
	p.poly(pts, "#9be06a");
	for (let i = 1; i < pts.length - 1; i++)
		p.line(x, y, pts[i][0], pts[i][1], "#4fa83a");
};

/** はちまき：体の 上から 2〜3行目を 塗り、結び目の はしを 後ろへ なびかせる */
const band = (
	p: Pix,
	top: number,
	light: string,
	dark: string,
	flick: number,
): void => {
	for (let y = top + 2; y <= top + 3; y++)
		for (let x = 0; x < p.w; x++)
			if (p.is(x, y, POM.body) || p.is(x, y, POM.sh) || p.is(x, y, POM.hi))
				p.set(x, y, y === top + 2 ? light : dark);
	const back = Math.min(
		...[...Array(p.w).keys()].filter((x) => p.get(x, top + 2)),
	);
	p.set(back - 1, top + 2, dark).set(back - 2, top + 3, dark);
	p.set(back - 3, top + 3 + (flick % 2), light);
};

const pomCache = new Map<string, Sprite>();
export const pomSprite = (
	pose: PomPose,
	ability: Ability,
	flick = 0,
): Sprite => {
	const f = ability === "none" || ability === "stone" ? 0 : flick % 2;
	const key = `${pose}:${ability}:${f}`;
	let s = pomCache.get(key);
	if (!s) {
		s = makePom(pose, ability, f);
		pomCache.set(key, s);
	}
	return s;
};

// ───────────────── 敵 ─────────────────

export type EnemyKind =
	| "acorn"
	| "ember"
	| "bird"
	| "zap"
	| "burr"
	| "yuki"
	| "goro"
	| "kasa"
	| "tonten"
	| "fish"
	| "crab"
	| "knight"
	| "kikori"
	| "drako"
	| "majo"
	| "pony"
	| "gargo"
	| "tako"
	| "gryph";

/** かさの しま（上半分の だ円） */
const stripes =
	(a: string, b: string) =>
	(nx: number, ny: number): string | null =>
		ny > 0.05
			? null
			: Math.floor((Math.atan2(ny, nx) + Math.PI) / (Math.PI / 4)) % 2 === 0
				? a
				: b;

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
		case "yuki": {
			// ユキマル：青い マフラーの 雪だま。つめたい いきを はく（frame 2）
			feet2(p, frame, "#5a7aa8");
			p.ellipse(9, 10.6, 5.6, 5, bodyShade("#ffffff", "#c8daf0", "#ffffff"));
			for (let x = 0; x < EW; x++)
				for (const y of [12, 13])
					if (p.get(x, y)) p.set(x, y, y === 12 ? "#5aa8f0" : "#3a80d0");
			p.set(4, 14, "#3a80d0").set(3, 15, "#5aa8f0");
			p.pattern(["..c..", ".cwc."], { c: "#8fe3ff", w: "#ffffff" }, 7, 4);
			p.rect(11, 8, 1, 2, "#1c2440").rect(13, 8, 1, 2, "#1c2440");
			if (frame === 2) p.rect(14, 10, 2, 2, "#3a80d0");
			p.outline("#4a6a98");
			break;
		}
		case "goro": {
			// ゴロ：こけの 生えた 小石。いしに なる（frame 2）
			const st = frame === 2;
			if (!st) feet2(p, frame, "#5a5048");
			p.ellipse(
				9,
				st ? 11.4 : 10.6,
				6,
				st ? 5.4 : 5,
				bodyShade("#a89c90", "#7a7068", "#d8d0c4"),
			);
			p.line(4, 10, 6, 12, "#7a7068").line(6, 12, 6, 14, "#7a7068");
			p.set(8, 6, "#6fbf4a").set(9, 5, "#6fbf4a").set(10, 6, "#9be06a");
			if (st) p.rect(10, 10, 2, 1, "#3a3530").rect(13, 10, 2, 1, "#3a3530");
			else {
				p.rect(11, 9, 1, 2, "#1e1a16").rect(13, 9, 1, 2, "#1e1a16");
				p.line(10, 7, 12, 8, "#3a3530");
			}
			p.outline("#3a3530");
			break;
		}
		case "kasa": {
			// カサッコ：しまの かさで ふわふわ 下りてくる
			const sway = frame % 2 === 0 ? 0 : 1;
			p.line(9, 4, 9, 10, "#7a4a2a");
			p.ellipse(9 + sway * 0.6, 6.5, 7.5, 4.6, stripes("#5ab0ff", "#ffffff"));
			p.set(9, 1, "#2a5a9a");
			feet2(p, frame, "#b07a20", 15.4);
			p.ellipse(9, 12.6, 4.4, 3.6, bodyShade("#ffd060", "#e0a030", "#fff0b0"));
			p.rect(10, 11, 1, 2, "#3a2a05").rect(12, 11, 1, 2, "#3a2a05");
			p.outline("#2a3a66");
			break;
		}
		case "tonten": {
			// トンテン：ヘルメットの もぐら。木づちを ふりおろす（2＝ふりあげ・3＝ふりおろし）
			feet2(p, frame >= 2 ? 0 : frame, "#5a3a20");
			p.ellipse(9, 11, 5.6, 4.8, bodyShade("#a8784a", "#80583a", "#d0a070"));
			p.ellipse(9, 7.6, 5.4, 2.8, (_nx, ny) => (ny > 0.2 ? null : "#ffcf3a"));
			p.rect(4, 8, 11, 1, "#e0a020");
			p.rect(11, 10, 1, 1, "#1e1008").rect(13, 10, 1, 1, "#1e1008");
			p.set(15, 12, "#ff9ec4").set(14, 12, "#ff9ec4");
			const W0 = "#8a5228";
			const HD = "#c8884a";
			if (frame === 2) {
				p.line(5, 11, 3, 4, W0);
				p.rect(0, 1, 6, 4, HD);
			} else if (frame === 3) {
				p.line(12, 12, 16, 12, W0);
				p.rect(14, 12, 4, 5, HD);
			} else {
				p.line(4, 12, 1, 15, W0);
				p.rect(0, 14, 4, 3, HD);
			}
			p.outline("#3a2410");
			break;
		}
		case "fish": {
			// プクリ：まるい 魚。水が ひくと ぴちぴち はねる（frame 2）
			const t2 = frame % 2 === 0;
			p.poly(
				t2
					? [
							[1, 6],
							[6, 10],
							[1, 14],
						]
					: [
							[2, 7],
							[6, 10],
							[0, 13],
						],
				"#ff7a8a",
			);
			p.ellipse(10, 10, 6, 4.8, bodyShade("#ff9eb0", "#e06a80", "#ffe0e8"));
			p.poly(
				[
					[8, 5],
					[12, 5.5],
					[10, 7],
				],
				"#ff7a8a",
			);
			p.rect(13, 8, 1, 2, "#2a1020");
			if (frame === 2) p.rect(15, 11, 2, 2, "#c04a60");
			else p.set(16, 11, "#c04a60");
			p.outline("#7a2a40");
			break;
		}
		case "crab": {
			// ハサミン：よこ歩きの かに
			const a = frame % 2 === 0 ? 0 : 1;
			for (const [x0, x1] of [
				[5, 2],
				[7, 4],
				[11, 14],
				[13, 16],
			])
				p.line(x0, 13, x1, 15 - a, "#c04030");
			p.ellipse(9, 11.6, 6.4, 4, bodyShade("#ff6a4a", "#d04a30", "#ffb0a0"));
			p.ellipse(2.6, 8 - a, 2.2, 2, "#ff6a4a").ellipse(
				15.4,
				8 - a,
				2.2,
				2,
				"#ff6a4a",
			);
			p.set(2, 6 - a, "#ffffff").set(16, 6 - a, "#ffffff");
			p.line(7, 8, 7, 6, "#c04030").line(11, 8, 11, 6, "#c04030");
			p.rect(7, 5, 1, 1, "#1e0a05").rect(11, 5, 1, 1, "#1e0a05");
			p.outline("#6a1a10");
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
		case "knight": {
			// ナイトン：まるい よろいの 小さな 騎士。赤い 羽かざり（2＝ふりかぶり・3＝切る）
			feet2(p, frame >= 2 ? 0 : frame, "#4a5068");
			const SW = { s: "#e0e8f4", g: "#ffcf3a", h: "#8a5228" };
			if (frame === 2) {
				p.line(6, 9, 2, 1, SW.s).line(7, 9, 3, 1, SW.s);
				p.line(5, 10, 8, 8, SW.g);
			}
			p.ellipse(9, 10.8, 5.6, 4.8, bodyShade("#c8d2e6", "#8a96b0", "#ffffff"));
			p.rect(10, 8, 6, 2, "#2a2d4a");
			p.set(12, 8, "#ffe14d").set(14, 8, "#ffe14d");
			p.rect(4, 12, 10, 1, "#8a96b0");
			p.pattern(
				frame % 2
					? ["..rr.", ".rrr.", "rrr..", "r...."]
					: [".rr..", "rrrr.", "rr...", "r...."],
				{ r: "#e8402a" },
				4,
				3,
			);
			if (frame === 3) {
				p.line(13, 11, 17, 11, SW.s).line(13, 12, 17, 12, "#a8b4c8");
				p.line(12, 9, 12, 13, SW.g);
			} else if (frame < 2) {
				p.line(14, 12, 17, 6, SW.s).line(15, 12, 17, 8, "#a8b4c8");
				p.line(13, 11, 16, 13, SW.g);
			}
			p.outline("#2a2d4a");
			break;
		}
		case "kikori": {
			// キコリス：おのを かついだ りす。赤い こうしの ぼうし（2＝ふりかぶり・3＝なげた）
			feet2(p, frame >= 2 ? 0 : frame, "#6b3c1c");
			p.ellipse(4, 8, 3.4, 5.4, (nx, ny) =>
				ny < -0.55 ? "#f0c08a" : nx * 0.5 + ny > 0.4 ? "#a05a28" : "#c87a3a",
			);
			p.ellipse(10, 11.4, 5, 4.4, bodyShade("#d8904a", "#b0703a", "#f0c08a"));
			p.ellipse(12, 12.6, 2.4, 2.4, "#f8e0b8");
			p.set(7, 5, "#b0703a").set(14, 5, "#b0703a");
			p.ellipse(10.5, 8, 4.6, 2.8, (nx, ny) =>
				ny > 0.1
					? null
					: (Math.floor((nx + 1) * 3) + Math.floor((ny + 1) * 2)) % 2
						? "#c83a2a"
						: "#3a1a1a",
			);
			p.rect(13, 9, 1, 2, "#1e1008");
			p.set(15, 11, "#3a1a10");
			const AX = { h: "#8a5228", b: "#c9d3e3" };
			if (frame === 2) {
				p.line(9, 9, 6, 2, AX.h);
				p.rect(3, 0, 4, 3, AX.b);
			} else if (frame < 2) {
				p.line(12, 12, 15, 6, AX.h);
				p.rect(14, 4, 3, 4, AX.b);
				p.set(17, 5, AX.b).set(17, 6, AX.b);
			}
			p.outline("#3a2410");
			break;
		}
		case "drako": {
			// ドラコロ：ちいさな ドラゴン。はばたいて 飛ぶ（2＝火を はく）
			const up = frame % 2 === 0;
			p.poly(
				up
					? [
							[8, 9],
							[3, 2],
							[3, 6],
							[1, 8],
							[5, 10],
						]
					: [
							[8, 10],
							[2, 15],
							[3, 12],
							[1, 11],
							[5, 9],
						],
				"#9be06a",
			);
			p.line(8, up ? 9 : 10, up ? 3 : 2, up ? 2 : 15, "#4fa83a");
			p.line(5, 13, 2, 15, "#4fa83a")
				.set(1, 15, "#4fa83a")
				.set(1, 14, "#4fa83a");
			p.ellipse(9.6, 11, 5, 4.4, bodyShade("#7ad85a", "#4fa83a", "#c0f0a0"));
			p.ellipse(10.5, 13, 3, 1.8, "#fff0c0");
			p.ellipse(
				14.6,
				10.6,
				2.6,
				2.1,
				bodyShade("#7ad85a", "#4fa83a", "#c0f0a0"),
			);
			p.set(9, 5, "#fff0c0")
				.set(9, 6, "#fff0c0")
				.set(12, 5, "#fff0c0")
				.set(13, 4, "#fff0c0");
			p.rect(12, 8, 1, 2, "#1c2440");
			p.set(16, 9, "#1c2440");
			if (frame === 2) {
				p.rect(15, 12, 2, 1, "#6a1f3a");
				p.set(17, 12, "#ff8a2a").set(17, 11, "#ffe14d");
			}
			p.set(8, 15, "#3a7a2a").set(11, 15, "#3a7a2a");
			p.outline("#1e4a1a");
			break;
		}
		case "majo": {
			// マジョリン：ほうきに のった 見習い 魔女（2＝つえを ふる）
			p.line(1, 14, 17, 13, "#8a5228").line(1, 15, 17, 14, "#a86a3a");
			const fl = frame % 2;
			p.pattern(
				fl
					? ["yy..", "yyyy", "yyyy", "yy.."]
					: ["y...", "yyyy", "yyyy", ".yy."],
				{ y: "#e8c060" },
				0,
				12,
			);
			p.ellipse(
				9.5,
				10.4,
				4.4,
				3.6,
				bodyShade("#ffe0d0", "#f0b8a8", "#ffffff"),
			);
			p.ellipse(9, 13, 4, 1.6, "#6a4ab8");
			p.poly(
				[
					[5, 7.5],
					[14, 7.5],
					[10, 2],
					[6 - fl, 0],
					[7.5, 3],
				],
				"#7a4ac8",
			);
			p.ellipse(9.5, 7.6, 6.2, 1.3, "#4a2a90");
			p.rect(7, 5, 5, 1, "#ffd84a");
			p.rect(11, 9, 1, 2, "#2a1450").rect(13, 9, 1, 2, "#2a1450");
			p.set(14, 11, "#ff9ec4");
			if (frame === 2) {
				p.line(13, 12, 16, 8, "#8a5228");
				p.poly(starPoints(16.5, 6.5, 2.4, 1), "#ffe14d");
			}
			p.outline("#2a1450");
			break;
		}
		case "pony": {
			// ユニポコ：ユニコーンの 子ども（2＝足で かく・3＝とっしん）
			const charge = frame === 3;
			const down = frame >= 2;
			const legs = charge
				? [3, 6, 12, 15]
				: frame % 2
					? [5, 7, 11, 13]
					: [4, 7, 11, 14];
			for (const [i, x] of legs.entries()) {
				const lift = frame === 2 && i === 3 ? 2 : 0;
				p.rect(x, 13 - lift, 2, 3, "#f0ecff");
				p.rect(x, 15 - lift, 2, 1, "#e0b040");
			}
			p.ellipse(9, 10.6, 5.6, 3.6, bodyShade("#ffffff", "#ddd4f0", "#ffffff"));
			const hy = down ? 9.6 : 7.4;
			p.ellipse(14, hy, 3.2, 2.8, bodyShade("#ffffff", "#ddd4f0", "#ffffff"));
			p.ellipse(16, hy + 1.4, 1.6, 1.3, "#ffd8e8");
			if (down)
				p.line(15, hy - 1, 17, hy - 3, "#ffd84a").set(17, hy - 4, "#ffffff");
			else p.line(14, hy - 2, 16, hy - 6, "#ffd84a").set(16, hy - 7, "#ffffff");
			p.set(15, Math.round(hy - 1), "#2a1450");
			for (const [i, c] of ["#ff8fc0", "#b88aff", "#ff8fc0"].entries())
				p.rect(11 - i, Math.round(hy) - 2 + i, 2, 2, c);
			p.set(3, 9, "#ff8fc0").set(2, 10, "#b88aff").set(2, 11, "#8ad0ff");
			p.outline("#6a4a8a");
			break;
		}
		case "gargo": {
			// ガーゴ：いせきの 石像。0＝ねむる 石・1／2＝目を さまして はばたく
			const awake = frame > 0;
			const G = bodyShade("#9aa0b2", "#6b7086", "#c3c8d6");
			if (awake) {
				const up = frame === 1;
				for (const sx of [1, -1]) {
					const bx = 9 - sx * 4;
					p.poly(
						up
							? [
									[bx, 9],
									[bx - sx * 6, 1],
									[bx - sx * 5, 6],
									[bx - sx * 7, 8],
								]
							: [
									[bx, 9],
									[bx - sx * 7, 13],
									[bx - sx * 4, 12],
									[bx - sx * 6, 15],
								],
						"#7a8096",
					);
				}
			} else {
				p.ellipse(3.5, 10.5, 2.2, 3.6, "#7a8096").ellipse(
					14.5,
					10.5,
					2.2,
					3.6,
					"#7a8096",
				);
			}
			p.ellipse(9, 11, 5.2, 4.6, G);
			p.set(6, 6, "#6b7086").set(5, 5, "#6b7086").set(5, 4, "#6b7086");
			p.set(12, 6, "#6b7086").set(13, 5, "#6b7086").set(13, 4, "#6b7086");
			if (awake) {
				p.rect(10, 9, 2, 1, "#ff4040").rect(13, 9, 2, 1, "#ff4040");
				p.set(11, 13, "#2a2d3a").set(12, 13, "#ffffff").set(13, 13, "#2a2d3a");
			} else {
				p.rect(10, 10, 2, 1, "#4a5060").rect(13, 10, 2, 1, "#4a5060");
				p.line(6, 13, 8, 12, "#6b7086");
			}
			p.rect(6, 15, 2, 1, "#6b7086").rect(11, 15, 2, 1, "#6b7086");
			p.outline("#2a2d3a");
			break;
		}
		case "tako": {
			// スミッコ：水に すむ 小さな たこ（2＝すみを ふく）
			const squirt = frame === 2;
			const w = frame % 2;
			for (const [i, x] of [5, 8, 11, 14].entries()) {
				const sway = (i + w) % 2 ? 1 : -1;
				p.line(x, 11, x + sway, 14, "#c86ad8");
				p.set(x + sway * 2, 15, "#c86ad8");
			}
			p.ellipse(
				9.5,
				squirt ? 8 : 7.4,
				squirt ? 5.6 : 4.8,
				squirt ? 4.4 : 5,
				bodyShade("#d878e8", "#a050b8", "#f8c8ff"),
			);
			p.rect(9, 8, 2, 2, "#ffffff").rect(12, 8, 2, 2, "#ffffff");
			p.set(10, 9, "#2a1030").set(13, 9, "#2a1030");
			p.set(6, 5, "#f8c8ff").set(7, 4, "#f8c8ff");
			if (squirt) p.rect(15, 10, 2, 2, "#6a2a7a");
			p.outline("#4a1a5a");
			break;
		}
		case "gryph": {
			// グリピィ：グリフォンの ひな（0／1＝はばたく・2＝まいおりる）
			p.line(4, 12, 1, 10, "#d8a050").set(0, 9, "#8a5a20").set(1, 9, "#8a5a20");
			p.ellipse(8.6, 10.6, 5, 4.2, bodyShade("#e8b868", "#c89040", "#f8d8a0"));
			p.ellipse(13, 7.6, 3.6, 3.4, bodyShade("#ffffff", "#e8e0d0", "#ffffff"));
			p.set(11, 4, "#e8e0d0").set(12, 3, "#e8e0d0").set(14, 4, "#e8e0d0");
			p.rect(16, 7, 2, 2, "#ffb830").set(17, 9, "#e09020");
			p.rect(14, 6, 1, 2, "#2a1a10");
			if (frame === 2) {
				p.poly(
					[
						[9, 8],
						[1, 5],
						[3, 9],
						[8, 11],
					],
					"#ffffff",
				);
				p.set(11, 15, "#ffb830").set(13, 15, "#ffb830").set(12, 15, "#ffb830");
			} else if (frame === 0) p.ellipse(7, 5.4, 3.6, 2.2, "#ffffff");
			else p.ellipse(7, 13, 3.6, 2, "#ffffff");
			if (frame !== 2) p.set(7, 15, "#ffb830").set(10, 15, "#ffb830");
			p.outline("#6a4a20");
			break;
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

const makeBoomerang = (n = 16): Sprite => {
	const p = new Pix(n, n);
	const c = n / 2;
	const r = c - 1.5;
	p.ellipse(c, c, r, r, (nx, ny) => {
		if ((nx - 0.45) ** 2 + (ny + 0.45) ** 2 < 0.75) return null;
		return nx + ny < -0.2 ? "#ffffff" : "#c9d3e3";
	});
	p.ellipse(c - r * 0.7, c + r * 0.7, 1.6, 1.6, "#3f7fd9");
	p.outline("#3f5f8f");
	return sprite(p, c, c);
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

const makeSeed = (): Sprite => {
	const p = new Pix(12, 15);
	p.ellipse(6, 10, 4, 4.6, bodyShade("#ffd84a", "#e0a020", "#fff6c0"));
	p.line(6, 5, 6, 3, "#3e9c4a");
	p.set(5, 3, "#6fd36a").set(4, 2, "#b6f0a0").set(7, 2, "#6fd36a");
	p.set(8, 1, "#6fd36a").set(9, 1, "#b6f0a0");
	p.set(5, 8, "#ffffff");
	p.outline("#8a5a10");
	return sprite(p, 6, 8);
};

const makeOneUp = (): Sprite => {
	const p = new Pix(14, 14);
	p.ellipse(7, 8.5, 5.4, 4.8, bodyShade(POM.body, POM.sh, POM.hi));
	p.rect(7, 6, 1, 2, POM.eye).rect(9, 6, 1, 2, POM.eye);
	p.set(6, 9, POM.blush).set(10, 9, POM.blush);
	p.set(7, 3, POM.stem)
		.set(6, 2, POM.leaf)
		.set(8, 2, POM.leaf)
		.set(9, 1, POM.leafHi);
	p.outline(POM.ol);
	return sprite(p, 7, 8);
};

/** うきいかだ（しおに のって 上がり下がり） */
const makeRaft = (): HTMLCanvasElement => {
	const p = new Pix(26, 10);
	for (let i = 0; i < 3; i++) {
		const y = 1 + i * 3;
		p.rect(1, y, 24, 3, i % 2 ? "#c8884a" : "#b0703a");
		p.rect(1, y, 24, 1, i % 2 ? "#e0a868" : "#c8884a");
	}
	for (const x of [6, 19]) p.rect(x, 1, 2, 9, "#e8d0a0");
	p.outline("#5a3418");
	return p.canvas();
};

/** 動く 石の 床（いせき） */
const makeSlab = (): HTMLCanvasElement => {
	const p = new Pix(34, 10);
	p.rect(1, 1, 32, 8, "#c8b890");
	p.rect(1, 1, 32, 2, "#e8c860");
	p.rect(1, 7, 32, 2, "#a08a60");
	for (const x of [4, 16, 29]) p.set(x, 5, "#7a6a4a");
	p.outline("#4a3a20");
	return p.canvas();
};

const makeSwitch = (on: boolean): Sprite => {
	const p = new Pix(16, 16);
	p.rect(2, 10, 12, 6, "#8a93a6");
	p.rect(2, 10, 12, 1, "#c3c8d6");
	p.ellipse(8, 9, 5, 4, (_nx, ny) =>
		ny > 0.3
			? null
			: on
				? ny < -0.5
					? "#c8ffb0"
					: "#5ad04a"
				: ny < -0.5
					? "#ffb0b0"
					: "#e8402a",
	);
	p.outline("#2a2d3a");
	return sprite(p, 8, 16);
};

const makeIcicle = (): Sprite => {
	const p = new Pix(10, 16);
	p.poly(
		[
			[1, 0],
			[9, 0],
			[5, 15],
		],
		"#a8e4ff",
	);
	p.line(4, 1, 5, 10, "#ffffff");
	p.rect(1, 0, 8, 1, "#ffffff");
	p.outline("#3f8fc0");
	return sprite(p, 5, 0);
};

const makeCube = (): Sprite => {
	const p = new Pix(16, 16);
	p.rect(1, 1, 14, 14, "#8fd8f8");
	p.rect(2, 2, 12, 12, "#b8ecff");
	p.rect(2, 2, 12, 1, "#ffffff").rect(2, 2, 1, 12, "#ffffff");
	p.line(10, 4, 12, 6, "#ffffff");
	p.set(5, 10, "#ffffff");
	p.outline("#3f8fc0");
	return sprite(p, 8, 8);
};

const makeDrop = (): Sprite => {
	const p = new Pix(9, 8);
	p.ellipse(4, 4.5, 3.6, 2.8, "#6ac8ff");
	p.set(3, 3, "#ffffff").set(7, 4, "#6ac8ff").set(8, 4, "#6ac8ff");
	p.outline("#2a6aa8");
	return sprite(p, 4.5, 4);
};

const makeShard = (r: number, cold: boolean): Sprite => {
	const n = Math.ceil(r * 2 + 2);
	const p = new Pix(n, n);
	const c = n / 2;
	p.ellipse(c, c, r, r, (nx, ny) => {
		const d = nx * nx + ny * ny;
		if (r <= 2) return cold ? "#6aa8e0" : "#8fe3ff";
		return d < 0.3
			? "#ffffff"
			: d < 0.6
				? "#c8f0ff"
				: cold
					? "#7ab0e8"
					: "#8fe3ff";
	});
	return sprite(p, c, c);
};

/** ハンマー：にぎりを (11, 11) に して 3つの 向き（ふりあげ・まえ・ふりおろし） */
const makeHammer = (ang: number): Sprite => {
	const p = new Pix(26, 26);
	const ox = 13;
	const oy = 13;
	const ca = Math.cos(ang);
	const sa = Math.sin(ang);
	p.line(ox, oy, ox + ca * 7, oy + sa * 7, "#8a5228");
	const hx = ox + ca * 9;
	const hy = oy + sa * 9;
	// 頭（柄と 直角に 長い 四角）
	const corner = (u: number, v: number): [number, number] => [
		hx + ca * u - sa * v,
		hy + sa * u + ca * v,
	];
	p.poly(
		[corner(-3, -5), corner(3, -5), corner(3, 5), corner(-3, 5)],
		"#c8884a",
	);
	p.poly(
		[corner(-3, -5), corner(-1, -5), corner(-1, 5), corner(-3, 5)],
		"#e0a868",
	);
	p.outline("#3a2410");
	return sprite(p, ox, oy);
};

/** パラソルを まえに ふる */
const makeParasolSwing = (): Sprite => {
	const p = new Pix(12, 20);
	p.ellipse(2, 10, 9, 9, (nx, ny) =>
		nx < 0.05
			? null
			: Math.floor((Math.atan2(nx, ny) + Math.PI) / (Math.PI / 4)) % 2 === 0
				? "#ff8fc0"
				: "#fff0f6",
	);
	p.outline("#c04a80");
	return sprite(p, 0, 10);
};

// ───────────────── ぶき（16の 向き。にぎりが 基準点） ─────────────────

export type Weapon = "sword" | "axe" | "hammer" | "broom" | "brolly";

/** 右向きで 描き、ang（ラジアン・下が プラス）だけ まわす。u＝先の ほう、v＝横 */
const makeWeapon = (kind: Weapon, ang: number): Sprite => {
	if (kind === "hammer") return makeHammer(ang);
	const p = new Pix(36, 36);
	const ox = 18;
	const oy = 18;
	const ca = Math.cos(ang);
	const sa = Math.sin(ang);
	const at = (u: number, v: number): [number, number] => [
		ox + ca * u - sa * v,
		oy + sa * u + ca * v,
	];
	const quad = (u0: number, u1: number, v0: number, v1: number, c: string) =>
		p.poly([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], c);
	const seg = (u0: number, v0: number, u1: number, v1: number, c: string) => {
		const [x0, y0] = at(u0, v0);
		const [x1, y1] = at(u1, v1);
		p.line(x0, y0, x1, y1, c);
	};
	switch (kind) {
		case "sword":
			quad(-3.5, 0.5, -1, 1, "#8a5228");
			quad(0, 1.6, -3.6, 3.6, "#ffcf3a");
			quad(1.6, 12.5, -1.4, 1.4, "#c8d2e6");
			p.poly([at(12.5, -1.4), at(15.5, 0), at(12.5, 1.4)], "#c8d2e6");
			seg(2.5, -0.5, 13.5, -0.5, "#ffffff");
			seg(2.5, 0.9, 12.5, 0.9, "#8a96b0");
			p.outline("#2a2d4a");
			break;
		case "axe":
			quad(-4, 12, -0.9, 0.9, "#a86a3a");
			seg(-4, 0.4, 12, 0.4, "#8a5228");
			// 刃（v の プラスがわ）と うしろの でっぱり
			p.poly(
				[at(7.5, 1), at(12.5, 1), at(14.5, 7.5), at(10, 6.5), at(5.5, 7.5)],
				"#c9d3e3",
			);
			seg(14, 7.2, 5.8, 7.2, "#ffffff");
			quad(8, 12, -2.6, 1, "#7a8296");
			p.outline("#2a2410");
			break;
		case "broom":
			quad(-6, 12, -0.8, 0.8, "#a86a3a");
			quad(-7.5, -5.5, -1.6, 1.6, "#c83a2a");
			p.poly(
				[at(-7.5, -1.6), at(-7.5, 1.6), at(-14, 4.5), at(-15, 0), at(-14, -4)],
				"#e8c060",
			);
			seg(-8, 0, -14.5, 0, "#c09030");
			seg(-8, 1, -13.5, 3, "#c09030");
			seg(-8, -1, -13.5, -3, "#fff0a0");
			p.outline("#3a2410");
			break;
		case "brolly":
			// とじた パラソル（先が とがる）
			quad(-4, 0, -0.7, 0.7, "#7a4a2a");
			p.poly([at(0, -2.6), at(0, 2.6), at(11, 0.8), at(11, -0.8)], "#ff8fc0");
			seg(1, -1, 10, -0.4, "#fff0f6");
			quad(11, 14, -0.5, 0.5, "#d05a90");
			p.outline("#8a2a5a");
			break;
	}
	return sprite(p, ox, oy);
};

const weaponCache = new Map<string, Sprite>();
/** ぶきの 絵。step は 0〜15（22.5度 きざみ・0＝前・4＝下・12＝上） */
export const weaponSprite = (kind: Weapon, step: number): Sprite => {
	const st = ((Math.round(step) % 16) + 16) % 16;
	const key = `${kind}:${st}`;
	let s = weaponCache.get(key);
	if (!s) {
		s = makeWeapon(kind, (st * Math.PI) / 8);
		weaponCache.set(key, s);
	}
	return s;
};

/** ドラゴンの 火の玉（r＝半径） */
const makeFireball = (r: number): Sprite => {
	const n = Math.ceil(r * 2 + 4);
	const p = new Pix(n, n);
	const c = n / 2;
	p.ellipse(c, c, r, r, (nx, ny) => {
		const d = nx * nx + (ny + 0.15) ** 2;
		return d < 0.2
			? "#fff8d0"
			: d < 0.5
				? "#ffe14d"
				: d < 0.8
					? "#ff8a2a"
					: "#e8402a";
	});
	p.outline("#7a2010");
	return sprite(p, c, c);
};

/** すみの 玉（すいこめる） */
const makeInk = (): Sprite => {
	const p = new Pix(12, 12);
	p.ellipse(6, 6.4, 4, 3.6, bodyShade("#3a2a50", "#241a36", "#7a6a9a"));
	p.set(4, 4, "#b0a0d0");
	p.set(9, 9, "#3a2a50").set(10, 10, "#3a2a50");
	p.outline("#120a1e");
	return sprite(p, 6, 6);
};

/** なげた おの（小さく くるくる） */
const makeSmallAxe = (): Sprite => {
	const p = new Pix(14, 14);
	p.line(3, 11, 9, 4, "#a86a3a").line(4, 11, 10, 4, "#8a5228");
	p.poly(
		[
			[7, 1],
			[12, 1.5],
			[13, 7],
			[10, 5],
		],
		"#c9d3e3",
	);
	p.line(12, 2, 12, 6, "#ffffff");
	p.rect(7, 2, 3, 2, "#7a8296");
	p.outline("#2a2410");
	return sprite(p, 7, 7);
};

/** つるぎの 波（三日月） */
const makeWave = (): Sprite => {
	const p = new Pix(12, 20);
	p.ellipse(3, 10, 8, 9, (nx, ny) => {
		if ((nx + 0.42) ** 2 + ny ** 2 < 0.62) return null;
		return nx > 0.75 ? "#ffffff" : "#8fe3ff";
	});
	p.outline("#2a6aa8");
	return sprite(p, 6, 10);
};

/** まほうの 足場 */
const makeMagicSlab = (): HTMLCanvasElement => {
	const p = new Pix(26, 8);
	p.rect(1, 1, 24, 6, "#b88aff");
	p.rect(1, 1, 24, 2, "#f0d8ff");
	p.rect(1, 5, 24, 2, "#8a5ae0");
	for (const x of [4, 12, 20])
		p.poly(starPoints(x + 1, 4, 2.6, 1.1), "#ffe88a");
	p.outline("#4a2a90");
	return p.canvas();
};

const sprites = () => {
	const s = {
		starBit: star(11, "#ffe14d", "#fff8c0", "#b8860b"),
		shot: star(16, "#ffe14d", "#fff8c0", "#c47a10"),
		bigShot: star(22, "#ffe14d", "#ffffff", "#c47a10"),
		megaShot: star(26, "#ffb8e8", "#ffffff", "#a03a8a"),
		abilityStar: {
			none: star(16, "#ffe14d", "#fff8c0", "#8a5a10"),
			fire: star(16, "#ff7a3d", "#ffe14d", "#7a2010"),
			cutter: star(16, "#5ab0ff", "#ffffff", "#1b3a66"),
			spark: star(16, "#ffd84a", "#ffffff", "#6b5210"),
			ice: star(16, "#8fe3ff", "#ffffff", "#2a6aa8"),
			stone: star(16, "#c8b48a", "#f0e8d8", "#5a4a30"),
			parasol: star(16, "#ff8fc0", "#ffffff", "#8a2a5a"),
			hammer: star(16, "#ffa64d", "#fff0c0", "#7a3a10"),
			sword: star(16, "#c8d8ff", "#ffffff", "#2a2d4a"),
			axe: star(16, "#d8904a", "#fff0c0", "#5a3010"),
			dragon: star(16, "#7ad85a", "#fff0c0", "#1e4a1a"),
			witch: star(16, "#b88aff", "#ffe88a", "#2a1450"),
			unicorn: star(16, "#ffc8f0", "#ffffff", "#6a4a8a"),
		} satisfies Record<Ability, Sprite> as Record<Ability, Sprite>,
		fireball: makeFireball(4.5),
		ember: makeFireball(3),
		magicStar: star(11, "#ff9af0", "#ffffff", "#6a2a8a"),
		twinkle: star(9, "#d8b8ff", "#ffffff", "#4a2a90"),
		ink: makeInk(),
		axeSpin: [] as Sprite[],
		wave: makeWave(),
		magicSlab: makeMagicSlab(),
		seed: makeSeed(),
		oneUp: makeOneUp(),
		raft: makeRaft(),
		slab: makeSlab(),
		switchOff: makeSwitch(false),
		switchOn: makeSwitch(true),
		icicle: makeIcicle(),
		cube: makeCube(),
		drop: makeDrop(),
		ice: [makeShard(4, false), makeShard(3, false), makeShard(2, false)],
		cold: [makeShard(3, true), makeShard(2, true)],
		hammer: [
			makeHammer(-Math.PI * 0.75),
			makeHammer(-0.2),
			makeHammer(Math.PI * 0.35),
		],
		parasolSwing: makeParasolSwing(),
		goal: ["#ffe14d", "#ff9ec4", "#8ff0cf", "#9ad0ff"].map((c) =>
			star(28, c, "#ffffff", "#4a2f70"),
		),
		apple: makeApple(),
		puff: makePuff(),
		flame: [makeFlame(4), makeFlame(3), makeFlame(2)],
		boomerang: [] as Sprite[],
		bigBoomerang: [] as Sprite[],
		sparkle: makeSparkle(),
		rock: makeRock(),
		door: makeDoor(),
		flag: [makeFlag(false), makeFlag(true)],
	};
	const b0 = makeBoomerang();
	const b1 = rot90(b0);
	const b2 = rot90(b1);
	s.boomerang = [b0, b1, b2, rot90(b2)];
	const g0 = makeBoomerang(22);
	const g1 = rot90(g0);
	const g2 = rot90(g1);
	s.bigBoomerang = [g0, g1, g2, rot90(g2)];
	const a0 = makeSmallAxe();
	const a1 = rot90(a0);
	const a2 = rot90(a1);
	s.axeSpin = [a0, a1, a2, rot90(a2)];
	return s;
};

let _items: ReturnType<typeof sprites> | null = null;
export const items = (): ReturnType<typeof sprites> => {
	_items ??= sprites();
	return _items;
};

// ───────────────── 能力の アイコン（文字の かわり） ─────────────────

/** 14×14 の アイコン。描いて ふちどる。基準点は まんなか */
const icon = (draw: (p: Pix) => void, ol: string): Sprite => {
	const p = new Pix(14, 14);
	draw(p);
	p.outline(ol);
	return sprite(p, 7, 7);
};

const ICON_DRAW: Record<Ability, [(p: Pix) => void, string]> = {
	// ポムの 顔と 若葉
	none: [
		(p) => {
			p.ellipse(7, 8.4, 5.2, 4.6, bodyShade(POM.body, POM.sh, POM.hi));
			p.rect(7, 6, 1, 2, POM.eye).rect(9, 6, 1, 2, POM.eye);
			p.set(5, 9, POM.blush).set(10, 9, POM.blush);
			p.set(7, 3, POM.stem).set(6, 2, POM.leaf).set(5, 2, POM.leafHi);
			p.set(8, 2, POM.leaf).set(9, 1, POM.leaf).set(10, 1, POM.leafHi);
		},
		POM.ol,
	],
	fire: [
		(p) =>
			p.pattern(
				[
					".....r......",
					".....rr.....",
					"....rorr....",
					"....roor..r.",
					"...rooor.rr.",
					"..rrooyorror",
					"..roooyyoor.",
					".rooyyyyyor.",
					".royyywyyor.",
					".royywwyyor.",
					"..royyyyor..",
					"...rrrrrr...",
				],
				{ r: "#e8402a", o: "#ff8a2a", y: "#ffe14d", w: "#fff8d0" },
				1,
				1,
			),
		"#5c1a10",
	],
	cutter: [
		(p) => {
			p.ellipse(7, 7, 5.6, 5.6, (nx, ny) => {
				if ((nx - 0.5) ** 2 + (ny + 0.5) ** 2 < 0.78) return null;
				return nx + ny < -0.25 ? "#ffffff" : "#c9d3e3";
			});
			p.ellipse(3.2, 10.8, 1.5, 1.5, "#3f7fd9");
		},
		"#1b3a66",
	],
	spark: [
		(p) =>
			p.pattern(
				[
					".......yyy..",
					"......ywy...",
					".....ywy....",
					"....ywy.....",
					"...ywyyyyy..",
					"..yyyyyyyy..",
					"......ywy...",
					".....ywy....",
					"....ywy.....",
					"...yyy......",
					"..yy........",
					"..y.........",
				],
				{ y: "#ffd84a", w: "#ffffff" },
				1,
				1,
			),
		"#6b5210",
	],
	ice: [
		(p) => {
			for (let i = 0; i < 6; i++) {
				const a = (i * Math.PI) / 3 - Math.PI / 2;
				const ex = 7 + Math.cos(a) * 5.4;
				const ey = 7 + Math.sin(a) * 5.4;
				p.line(7, 7, ex, ey, "#8fe3ff");
				const bx = 7 + Math.cos(a) * 3.4;
				const by = 7 + Math.sin(a) * 3.4;
				p.line(
					bx,
					by,
					bx + Math.cos(a + 0.9) * 1.6,
					by + Math.sin(a + 0.9) * 1.6,
					"#8fe3ff",
				);
				p.line(
					bx,
					by,
					bx + Math.cos(a - 0.9) * 1.6,
					by + Math.sin(a - 0.9) * 1.6,
					"#8fe3ff",
				);
				p.set(Math.round(ex), Math.round(ey), "#ffffff");
			}
			p.rect(6, 6, 2, 2, "#ffffff");
		},
		"#2a6aa8",
	],
	stone: [
		(p) => {
			p.ellipse(7, 8, 5.6, 4.6, bodyShade("#b0a8a0", "#857d78", "#e0dad2"));
			p.line(4, 7, 6, 9, "#857d78").line(6, 9, 6, 11, "#857d78");
			p.line(9, 5, 10, 7, "#857d78");
			p.set(6, 3, "#6fbf4a").set(7, 3, "#9be06a").set(8, 4, "#6fbf4a");
		},
		"#3a3530",
	],
	parasol: [
		(p) => {
			p.ellipse(7, 7, 6.2, 5.4, (nx, ny) =>
				ny > 0.05
					? null
					: Math.floor((Math.atan2(ny, nx) + Math.PI) / (Math.PI / 4)) % 2 === 0
						? "#ff8fc0"
						: "#fff0f6",
			);
			p.line(7, 7, 7, 11, "#7a4a2a");
			p.set(6, 12, "#7a4a2a").set(5, 11, "#7a4a2a");
			p.set(7, 1, "#d05a90");
		},
		"#8a2a5a",
	],
	hammer: [
		(p) => {
			p.rect(2, 2, 10, 5, "#c8884a");
			p.rect(2, 2, 3, 5, "#e0a868");
			p.rect(2, 2, 10, 1, "#f0c890");
			p.rect(6, 7, 2, 6, "#8a5228");
			p.set(7, 7, "#6b3c1c");
		},
		"#3a2410",
	],
	sword: [
		(p) => {
			p.line(5, 8, 11, 2, "#ffffff");
			p.line(6, 9, 12, 3, "#a8b4c8");
			p.line(5, 9, 11, 3, "#d8e0ee");
			p.set(12, 2, "#ffffff");
			p.line(2, 7, 7, 12, "#ffcf3a");
			p.line(3, 7, 7, 11, "#ffe88a");
			p.line(4, 10, 2, 12, "#8a5228").line(3, 10, 1, 12, "#8a5228");
			p.set(1, 12, "#ffcf3a");
		},
		"#2a2d4a",
	],
	axe: [
		(p) => {
			p.line(3, 12, 8, 3, "#a86a3a").line(4, 12, 9, 3, "#8a5228");
			p.poly(
				[
					[7.5, 1],
					[12.5, 1.5],
					[13, 8],
					[9.5, 6],
				],
				"#c9d3e3",
			);
			p.line(12, 2, 12, 7, "#ffffff");
			p.rect(7, 2, 3, 3, "#7a8296");
		},
		"#2a2410",
	],
	dragon: [
		(p) => {
			p.poly(
				[
					[3, 6],
					[2, 1],
					[5.5, 5],
				],
				"#fff0c0",
			);
			p.poly(
				[
					[6, 5],
					[6.5, 1],
					[8.5, 5],
				],
				"#fff0c0",
			);
			p.ellipse(5.6, 8, 4.4, 4, bodyShade("#7ad85a", "#4fa83a", "#c0f0a0"));
			p.ellipse(9.8, 9.4, 3.2, 2.4, bodyShade("#7ad85a", "#4fa83a", "#c0f0a0"));
			p.rect(4, 11, 7, 1, "#fff0c0");
			p.rect(6, 7, 1, 2, "#1c2440");
			p.set(11, 8, "#1c2440");
			p.set(1, 9, "#ff8a2a").set(1, 10, "#ffcf3a").set(0, 8, "#ff8a2a");
		},
		"#1e4a1a",
	],
	witch: [
		(p) => {
			p.poly(
				[
					[3, 10.5],
					[10.5, 10.5],
					[8, 3],
					[11.5, 1],
					[6.5, 2.5],
				],
				"#7a4ac8",
			);
			p.line(7, 3, 5, 9, "#9a6ae8");
			p.rect(4, 8, 6, 2, "#ffd84a");
			p.ellipse(7, 11.4, 6.4, 1.6, "#5a2aa0");
			p.set(7, 5, "#ffe88a").set(6, 6, "#ffe88a").set(8, 6, "#ffe88a");
			p.set(7, 6, "#ffffff").set(7, 7, "#ffe88a");
		},
		"#2a1450",
	],
	unicorn: [
		(p) => {
			p.poly(
				[
					[1.5, 10],
					[5.5, 13.5],
					[12.5, 0.5],
				],
				"#ffd84a",
			);
			// らせんの すじ
			for (const k of [0.18, 0.4, 0.62]) {
				const cx = 3.5 + 9 * k;
				const cy = 11.8 - 11.3 * k;
				const w = (1 - k) * 2.6;
				p.line(
					cx - 0.8 * w,
					cy - 0.6 * w,
					cx + 0.8 * w,
					cy + 0.6 * w - 1,
					"#e09a10",
				);
				p.set(Math.round(cx - 0.8 * w), Math.round(cy - 0.6 * w), "#ffffff");
			}
			p.set(11, 2, "#ffffff");
			p.set(0, 12, "#ff8fc0").set(1, 13, "#b88aff").set(0, 13, "#8ad0ff");
		},
		"#6a4a10",
	],
};

const iconCache = new Map<Ability, Sprite>();
/** 能力の アイコン（14×14・基準点は まんなか）。文字の かわりに HUD や 地図で 使う */
export const abilityIcon = (ab: Ability): Sprite => {
	let s = iconCache.get(ab);
	if (!s) {
		const [draw, ol] = ICON_DRAW[ab];
		s = icon(draw, ol);
		iconCache.set(ab, s);
	}
	return s;
};

// ───────────────── マス ─────────────────

export const TILE = {
	EMPTY: 0,
	GROUND: 1,
	STONE: 2,
	CLOUD: 3,
	STAR: 4,
	SPIKE: 5,
	/** すべる 氷の 床 */
	ICE: 6,
	/** こおりの ブロック（ほのお・ハンマーで こわれる） */
	ICEBLOCK: 7,
	/** ひびわれ ブロック（いし・ハンマーで こわれる） */
	CRACK: 8,
	/** 乗ると くずれる 岩（しばらくで もどる） */
	CRUMBLE: 9,
	/** 溶岩（さわると いたくて はねあがる） */
	LAVA: 10,
	/** くい（ハンマー・いしで うちこむ） */
	STAKE: 11,
	/** バネキノコ */
	BOUNCE: 12,
	/** リズム ブロック（交互に 出たり 消えたり） */
	RHYTHM_A: 13,
	RHYTHM_B: 14,
	/** スイッチで ひらく 鉄の とびら */
	GATE: 15,
	/** こおりで かためた 溶岩 */
	COOLED: 16,
	/** 天井の トゲ */
	SPIKE_DOWN: 17,
	/** つたの カーテン（剣・ブーメラン・斧で 切れる・ほのおで もえる） */
	VINE: 18,
	/** まるたの かべ（斧だけが 割れる） */
	WOOD: 19,
} as const;

/** つたの 色（こい・ふつう・明るい・はっぱ・うしろの かげ） */
const VINE_PAL: Record<Theme, [string, string, string, string, string]> = {
	meadow: ["#2e7a3a", "#4fae48", "#9be06a", "#6fd36a", "#1a3a24"],
	beach: ["#4a6a2a", "#7a9a3a", "#c8e070", "#a8c850", "#2a3a1a"],
	snow: ["#3a6a6a", "#5a9a90", "#e8f8ff", "#8ac8b8", "#1e3440"],
	volcano: ["#5a2a1a", "#8a4a2a", "#ff8a4a", "#c86a3a", "#200e0a"],
	ruins: ["#1e5a34", "#3a8a44", "#8ad070", "#5aae58", "#102a1c"],
};

/** まるたの 色（皮・木・年輪・すきま） */
const WOOD_PAL: Record<Theme, [string, string, string, string]> = {
	meadow: ["#8a5228", "#e8b878", "#c08848", "#3a2410"],
	beach: ["#9a8a70", "#ece0c8", "#c8b898", "#4a4030"],
	snow: ["#6a4a30", "#d8b080", "#b08850", "#2a1c10"],
	volcano: ["#2a1e1e", "#8a5a3a", "#ff6a2a", "#140a0a"],
	ruins: ["#5a4a30", "#b89868", "#8a7048", "#241a10"],
};

/** 地面の 色の くみあわせ（ステージごと） */
export type Theme = "meadow" | "beach" | "snow" | "volcano" | "ruins";

interface GroundPal {
	top: string;
	topHi: string;
	topMid: string;
	edge: string;
	fill: string;
	dark: string;
	light: string;
	brick?: boolean;
}

const GROUND_PAL: Record<Theme, GroundPal> = {
	meadow: {
		top: "#6cc84a",
		topHi: "#a6e86a",
		topMid: "#86d85e",
		edge: "#8a5a30",
		fill: "#d08a50",
		dark: "#b06e3a",
		light: "#e8a46a",
	},
	beach: {
		top: "#f4e2a0",
		topHi: "#fff6d0",
		topMid: "#ecd690",
		edge: "#c8a060",
		fill: "#d8a868",
		dark: "#b8884a",
		light: "#ecc890",
	},
	snow: {
		top: "#ffffff",
		topHi: "#ffffff",
		topMid: "#e6eefc",
		edge: "#c8d8f0",
		fill: "#8a9cc0",
		dark: "#6f80a8",
		light: "#a8b8d8",
	},
	volcano: {
		top: "#6a5458",
		topHi: "#8a7074",
		topMid: "#5a464a",
		edge: "#ff6a2a",
		fill: "#3e3038",
		dark: "#2a1e26",
		light: "#a8401e",
	},
	ruins: {
		top: "#7ab060",
		topHi: "#a0d080",
		topMid: "#68984e",
		edge: "#5a7a40",
		fill: "#b09070",
		dark: "#8a6c50",
		light: "#c8a888",
		brick: true,
	},
};

/** マスの 絵。地面は 上が 空いていれば 草（雪・砂）つき。 */
const makeTile = (kind: string, v: number, theme: Theme): HTMLCanvasElement => {
	const p = new Pix(T, T);
	const rnd = (i: number) => {
		const x = Math.sin(i * 12.9898 + v * 78.233) * 43758.5453;
		return x - Math.floor(x);
	};
	const g = GROUND_PAL[theme];
	switch (kind) {
		case "dirt":
		case "grass": {
			p.rect(0, 0, T, T, g.fill);
			if (g.brick) {
				for (let y = 0; y < T; y += 4) {
					p.rect(0, y, T, 1, g.dark);
					const off = (y / 4 + v) % 2 ? 4 : 0;
					for (let x = off; x < T; x += 8) p.rect(x, y, 1, 4, g.dark);
				}
				p.set(
					Math.floor(rnd(1) * 14) + 1,
					Math.floor(rnd(2) * 3) * 4 + 2,
					g.light,
				);
			} else
				for (let i = 0; i < 7; i++) {
					const x = Math.floor(rnd(i) * 15);
					const y = Math.floor(rnd(i + 20) * 15);
					p.rect(x, y, 2, 1, i % 2 ? g.dark : g.light);
				}
			if (kind === "grass") {
				p.rect(0, 0, T, 4, g.top);
				for (let x = 0; x < T; x++) {
					if ((x + v) % 3 !== 0) p.set(x, 4, g.top);
					else p.set(x, 4, g.edge);
					if ((x * 7 + v) % 5 === 0) p.set(x, 5, g.dark);
					if ((x + v) % 4 === 1) p.set(x, 0, g.topHi);
				}
				p.rect(0, 1, T, 1, g.topMid);
			}
			break;
		}
		case "stone":
		case "crack": {
			p.rect(0, 0, T, T, "#a0a8bc");
			p.rect(0, 0, T, 1, "#d0d6e2").rect(0, 0, 1, T, "#d0d6e2");
			p.rect(0, T - 1, T, 1, "#6a7288").rect(T - 1, 0, 1, T, "#6a7288");
			p.rect(1, 1, T - 2, 1, "#b8c0d0");
			if (kind === "crack") {
				const k = "#3a404e";
				p.line(3, 1, 7, 7, k).line(7, 7, 5, 14, k);
				p.line(7, 7, 13, 9, k).line(13, 9, 14, 13, k);
				p.line(8, 7, 11, 3, k);
			} else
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
		case "spike":
		case "spikeDown": {
			const down = kind === "spikeDown";
			const Y = (y: number) => (down ? 16 - y : y);
			const sp = (x0: number) => {
				p.poly(
					[
						[x0, Y(16)],
						[x0 + 3.5, Y(6)],
						[x0 + 7, Y(16)],
					],
					"#d6dbe6",
				);
				p.poly(
					[
						[x0 + 3.5, Y(6)],
						[x0 + 7, Y(16)],
						[x0 + 3.5, Y(16)],
					],
					"#9aa3b5",
				);
			};
			sp(0.5);
			sp(8.5);
			p.outline("#4a5060");
			break;
		}
		case "ice": {
			p.rect(0, 0, T, T, "#bfe8ff");
			p.rect(0, 0, T, 2, "#ffffff");
			p.rect(0, T - 1, T, 1, "#7ab8e0");
			p.line(3 + (v % 2) * 4, 12, 8 + (v % 2) * 4, 4, "#ffffff");
			p.line(11, 13, 13, 10, "#e8f8ff");
			break;
		}
		case "iceblock": {
			p.rect(0, 0, T, T, "#5aa8e0");
			p.rect(1, 1, T - 2, T - 2, "#8fd0f8");
			p.rect(1, 1, T - 2, 1, "#e8f8ff").rect(1, 1, 1, T - 2, "#e8f8ff");
			p.line(4, 11, 10, 5, "#c8ecff");
			p.line(6, 12, 12, 6, "#c8ecff");
			p.set(12, 3, "#ffffff").set(3, 13, "#ffffff");
			break;
		}
		case "crumble": {
			p.rect(0, 0, T, T, "#8a6a58");
			p.rect(0, 0, T, 2, "#b08a70");
			p.rect(0, T - 1, T, 1, "#5a4034");
			p.line(4, 2, 6, 8, "#5a4034").line(6, 8, 3, 13, "#5a4034");
			p.line(11, 2, 10, 7, "#5a4034").line(10, 7, 13, 12, "#5a4034");
			for (let i = 0; i < 3; i++)
				p.set(
					2 + Math.floor(rnd(i) * 12),
					4 + Math.floor(rnd(i + 5) * 10),
					"#a8826a",
				);
			break;
		}
		case "lava":
		case "lavaTop": {
			p.rect(0, 0, T, T, "#d0401a");
			for (let i = 0; i < 4; i++) {
				const x = Math.floor(rnd(i + v * 3) * 13);
				const y = 4 + Math.floor(rnd(i + 7) * 10);
				p.rect(x, y, 3, 1, "#f0702a");
			}
			if (kind === "lavaTop") {
				for (let x = 0; x < T; x++) {
					const h = 2 + Math.round(Math.sin((x + v * 4) * 0.8));
					p.rect(x, 0, 1, h + 1, "#ffb03a");
					p.set(x, 0, "#ffe080");
				}
				p.set((v * 5 + 3) % T, 5, "#ffe080");
			}
			break;
		}
		case "cooled": {
			p.rect(0, 0, T, T, "#4a3c3c");
			p.rect(0, 0, T, 2, "#6a5656");
			p.line(2, 6, 7, 8, "#8a3a24").line(7, 8, 9, 13, "#8a3a24");
			p.line(10, 3, 14, 6, "#6a2a1c");
			for (let i = 0; i < 3; i++)
				p.set(
					2 + Math.floor(rnd(i) * 12),
					3 + Math.floor(rnd(i + 4) * 11),
					"#5e4c4c",
				);
			break;
		}
		case "stake": {
			p.rect(4, 0, 8, T, "#b0703a");
			p.rect(4, 0, 2, T, "#d08a4a");
			p.rect(10, 0, 2, T, "#8a5228");
			p.rect(4, 3, 8, 2, "#9aa3b5");
			p.rect(4, 3, 8, 1, "#d0d6e2");
			if (v === 1) {
				// いちばん 上：まるい 頭
				p.clear(4, 0).clear(11, 0);
				p.rect(5, 0, 6, 1, "#e0a060");
			}
			p.outline("#3a2410");
			break;
		}
		case "bounce": {
			p.rect(5, 8, 6, 8, "#f4e8d0");
			p.rect(9, 8, 2, 8, "#d8c8a8");
			p.ellipse(8, 7.5, 8, 7, (nx, ny) => {
				if (ny > 0.15) return null;
				if ((nx + 0.4) ** 2 + (ny + 0.4) ** 2 < 0.06) return "#ffffff";
				if ((nx - 0.45) ** 2 + (ny + 0.25) ** 2 < 0.05) return "#ffffff";
				if (nx ** 2 + (ny + 0.85) ** 2 < 0.03) return "#ffffff";
				return nx * 0.5 + ny > -0.05 ? "#d83a5a" : "#ff5a7a";
			});
			p.outline("#6a1a2a");
			break;
		}
		case "rhythmA":
		case "rhythmB":
		case "ghostA":
		case "ghostB": {
			const a = kind.endsWith("A");
			const c = a
				? ["#ff7aa8", "#ffc0d8", "#c03a6a"]
				: ["#5ab8ff", "#c0e4ff", "#2a6ab0"];
			if (kind.startsWith("rhythm")) {
				p.rect(0, 0, T, T, c[2]);
				p.rect(1, 1, T - 2, T - 2, c[0]);
				p.rect(1, 1, T - 2, 1, c[1]).rect(1, 1, 1, T - 2, c[1]);
				// ♪
				p.rect(9, 4, 1, 7, c[2])
					.rect(10, 4, 2, 1, c[2])
					.rect(11, 5, 1, 1, c[2]);
				p.ellipse(7.5, 11, 2, 1.6, c[2]);
			} else
				for (let i = 0; i < T; i += 2) {
					p.set(i, 0, c[0]).set(i, T - 1, c[0]);
					p.set(0, i, c[0]).set(T - 1, i, c[0]);
				}
			break;
		}
		case "vine": {
			// つたの カーテン。v：0／1＝ならびの ちがい、2／3＝いちばん 上（えだから たれる）
			const [dk, md, lt, lf, back] = VINE_PAL[theme];
			p.rect(0, 0, T, T, back);
			const top = v >= 2;
			for (let i = 0; i < 4; i++) {
				const x0 = i * 4 + 1 + ((v + i) % 2);
				for (let y = top ? 2 : 0; y < T; y++) {
					const x = x0 + (Math.floor((y + i * 3 + v * 5) / 5) % 2);
					p.set(x, y, md).set(x + 1, y, dk);
				}
				// はっぱ
				for (let k = 0; k < 2; k++) {
					const ly = ((i * 5 + k * 8 + v * 3) % 14) + 1;
					const lx = x0 + (k % 2 ? 2 : -1);
					p.set(lx, ly, lf)
						.set(lx + 1, ly, lf)
						.set(lx, ly + 1, lt);
				}
			}
			if (top) {
				p.rect(0, 0, T, 2, dk);
				p.rect(0, 0, T, 1, md);
				p.set(3, 0, lt).set(11, 0, lt);
			}
			break;
		}
		case "wood": {
			// まるたの こぐち を つんだ かべ。v：0／1＝ずらし、2／3＝いちばん 上
			const [bark, wood, ring, gap] = WOOD_PAL[theme];
			p.rect(0, 0, T, T, gap);
			const off = v % 2 ? 4 : 0;
			for (const [lx, ly] of [
				[4 + off, 4],
				[12 + off, 4],
				[off - 4, 4],
				[4, 12],
				[12, 12],
			]) {
				p.ellipse(lx, ly, 4, 3.8, bark);
				p.ellipse(lx, ly, 2.9, 2.7, wood);
				p.ellipse(lx, ly, 1.6, 1.5, (nx, ny) =>
					nx * nx + ny * ny > 0.45 ? ring : wood,
				);
				p.set(Math.floor(lx), Math.floor(ly), ring);
			}
			if (v >= 2) {
				if (theme === "snow") {
					p.rect(0, 0, T, 2, "#ffffff");
					p.set(3, 2, "#ffffff").set(9, 2, "#e6eefc").set(13, 2, "#ffffff");
				} else if (theme === "ruins" || theme === "meadow") {
					p.rect(0, 0, T, 1, "#6fbf4a");
					p.set(2, 1, "#6fbf4a").set(7, 1, "#9be06a").set(12, 1, "#6fbf4a");
				} else if (theme === "volcano") {
					p.set(5, 1, "#ff8a3a").set(11, 2, "#ffd060");
				}
			}
			break;
		}
		case "gate":
		case "gateOpen": {
			if (kind === "gate") {
				p.rect(0, 0, T, 2, "#5a6070").rect(0, T - 2, T, 2, "#5a6070");
				for (const x of [1, 6, 11]) {
					p.rect(x, 0, 3, T, "#8a93a6");
					p.rect(x, 0, 1, T, "#c3c8d6");
				}
				p.set(7, 7, "#ffd84a").set(8, 8, "#ffd84a");
			} else
				for (let i = 0; i < T; i += 3) {
					p.set(i, 0, "#8a93a6").set(i, T - 1, "#8a93a6");
				}
			break;
		}
	}
	return p.canvas();
};

const tileCache = new Map<string, HTMLCanvasElement>();
export const tileImg = (
	kind: string,
	v = 0,
	theme: Theme = "meadow",
): HTMLCanvasElement => {
	const key = `${kind}:${v}:${theme}`;
	let c = tileCache.get(key);
	if (!c) {
		c = makeTile(kind, v, theme);
		tileCache.set(key, c);
	}
	return c;
};

// ───────────────── 背景 ─────────────────

export type Sky =
	| "day"
	| "dusk"
	| "sea"
	| "snow"
	| "volcano"
	| "ruins"
	| "cave";

interface SkyPal {
	bands: string[];
	far: string;
	farHi: string;
	near: string;
	nearOl: string;
}

const SKY: Record<Sky, SkyPal> = {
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
	sea: {
		bands: ["#4aa8f0", "#5cb6f4", "#70c4f8", "#88d2fa", "#a2e0fc", "#c0eeff"],
		far: "#6aa898",
		farHi: "#9ad4c0",
		near: "#3a8ad0",
		nearOl: "#2a6aa8",
	},
	snow: {
		bands: ["#7a98d0", "#8aa6d8", "#9ab4e0", "#aac2e8", "#bad0f0", "#cadcf6"],
		far: "#dce6f8",
		farHi: "#ffffff",
		near: "#3e5c7c",
		nearOl: "#2a4460",
	},
	volcano: {
		bands: ["#1e0c18", "#3a1220", "#5a1a24", "#802424", "#a83a24", "#d05a2a"],
		far: "#3a1a2a",
		farHi: "#ff7a3a",
		near: "#24141c",
		nearOl: "#140a10",
	},
	ruins: {
		bands: ["#161e40", "#202a54", "#2e3a68", "#44527e", "#62708e", "#8e8ea0"],
		far: "#2a3458",
		farHi: "#46547a",
		near: "#1a2436",
		nearOl: "#101824",
	},
	cave: {
		bands: ["#140e0c", "#1a1310", "#201814", "#261c16", "#2c2018", "#30241a"],
		far: "#3a2c22",
		farHi: "#4e3c2e",
		near: "#1e1610",
		nearOl: "#120c08",
	},
};

/** x を W で ぐるっと まわした ときの 距離（つなぎ目を なくす） */
const wrapDx = (x: number, px: number): number =>
	((((x - px) % W) + W * 1.5) % W) - W / 2;

/** 横に つながる 遠景（幅 W） */
const makeFar = (sky: Sky): HTMLCanvasElement => {
	const s = SKY[sky];
	const p = new Pix(W, 90);
	const k = (n: number, x: number) => Math.sin((2 * Math.PI * n * x) / W);
	switch (sky) {
		case "sea": {
			// 水平線の 島
			for (let x = 0; x < W; x++) {
				let top = 90;
				for (const [px, w, h] of [
					[40, 30, 12],
					[190, 46, 22],
					[285, 18, 8],
				]) {
					const dx = wrapDx(x, px);
					if (Math.abs(dx) < w)
						top = Math.min(top, 46 - h * Math.sqrt(1 - (dx / w) ** 2));
				}
				for (let y = Math.floor(top); y < 46; y++)
					p.set(x, y, y === Math.floor(top) ? s.farHi : s.far);
				for (let y = 46; y < 90; y++) p.set(x, y, "#5aa0d8");
			}
			break;
		}
		case "snow": {
			// ぎざぎざの 雪山
			const peaks = [
				[20, 64],
				[90, 82],
				[160, 58],
				[225, 78],
				[290, 66],
			];
			for (let x = 0; x < W; x++) {
				let top = 90;
				let right = false;
				for (const [px, h] of peaks) {
					const dx = wrapDx(x, px);
					const t2 = 90 - (h - Math.abs(dx) * 1.15);
					if (t2 < top) {
						top = t2;
						right = dx > 0;
					}
				}
				for (let y = Math.max(0, Math.floor(top)); y < 90; y++) {
					const snowy = y - top < 12 + k(7, x) * 3;
					p.set(
						x,
						y,
						snowy
							? right
								? "#d8e2f4"
								: s.farHi
							: right
								? "#a8b8d8"
								: "#c0cce6",
					);
				}
			}
			break;
		}
		case "volcano": {
			// まんなかの 火山と 低い 山
			for (let x = 0; x < W; x++) {
				const dx = wrapDx(x, 160);
				let top = 70 + 8 * k(3, x) + 4 * k(7, x);
				const cone = Math.abs(dx) < 12 ? 22 : 22 + (Math.abs(dx) - 12) * 1.3;
				top = Math.min(top, cone);
				for (let y = Math.floor(top); y < 90; y++) p.set(x, y, s.far);
				if (Math.abs(dx) < 12) {
					p.set(x, Math.floor(top), s.farHi);
					p.set(x, Math.floor(top) + 1, "#c84a2a");
				}
				// 流れる 溶岩の すじ
				if (Math.abs(dx - 6) < 1 && top < 60)
					for (let y = Math.floor(top) + 2; y < 50; y++) p.set(x, y, "#a8301a");
			}
			break;
		}
		case "ruins": {
			// くずれた 塔と 柱
			for (let x = 0; x < W; x++) {
				const top = 74 + 6 * k(2, x) + 3 * k(5, x);
				for (let y = Math.floor(top); y < 90; y++) p.set(x, y, s.far);
			}
			const pillar = (x0: number, w: number, h: number) => {
				for (let x = x0; x < x0 + w; x++) {
					const jag = ((x * 7) % 5) - 2;
					for (let y = 90 - h + jag; y < 90; y++) p.set(x % W, y, s.far);
				}
			};
			pillar(30, 8, 46);
			pillar(52, 8, 38);
			pillar(250, 10, 52);
			pillar(276, 8, 30);
			// 大きな 塔（窓つき）
			for (let x = 130; x < 166; x++)
				for (let y = 8 + Math.abs(148 - x) * 0.2; y < 90; y++)
					p.set(x, Math.floor(y), s.far);
			for (const [wx, wy] of [
				[144, 24],
				[152, 24],
				[148, 40],
				[140, 56],
				[156, 56],
			])
				p.rect(wx, wy, 3, 5, s.farHi);
			break;
		}
		case "cave": {
			// 上から 下まで つながる 岩の 柱
			for (const [px, w] of [
				[30, 14],
				[120, 20],
				[210, 12],
				[280, 18],
			])
				for (let y = 0; y < 90; y++) {
					const hw = w / 2 + Math.sin(y * 0.15 + px) * 2 + (90 - y) * 0.02;
					for (let x = Math.floor(px - hw); x < px + hw; x++)
						p.set(((x % W) + W) % W, y, s.far);
				}
			break;
		}
		default:
			for (let x = 0; x < W; x++) {
				const h = 46 + 16 * k(2, x) + 9 * k(5, x + 20) + 4 * k(11, x);
				for (let y = Math.floor(90 - h); y < 90; y++) p.set(x, y, s.far);
				p.set(x, Math.floor(90 - h), s.farHi);
			}
	}
	return p.canvas();
};

const makeNear = (sky: Sky): HTMLCanvasElement => {
	const s = SKY[sky];
	const p = new Pix(W, 70);
	switch (sky) {
		case "sea": {
			// 海
			for (let y = 30; y < 70; y++)
				for (let x = 0; x < W; x++) p.set(x, y, y < 33 ? "#5aa8e8" : s.near);
			for (let i = 0; i < 26; i++) {
				const x = (i * 47) % W;
				const y = 36 + ((i * 17) % 30);
				p.rect(x, y, 4 + (i % 3) * 2, 1, "#7ac4f4");
			}
			return p.canvas();
		}
		case "snow": {
			// 雪を かぶった もみの木
			for (let x = 0; x < W; x++)
				for (let y = 60; y < 70; y++) p.set(x, y, s.near);
			for (const [tx, h] of [
				[16, 40],
				[44, 30],
				[96, 46],
				[130, 34],
				[190, 42],
				[236, 28],
				[280, 44],
				[306, 32],
			])
				for (let y = 0; y < h; y++) {
					const hw = Math.floor((y / h) * (h * 0.32)) + (y % 6 < 3 ? 0 : -1);
					const yy = 60 - h + y;
					for (let x = tx - hw; x <= tx + hw; x++)
						p.set(
							((x % W) + W) % W,
							yy,
							y % 6 < 2 && Math.abs(x - tx) < hw ? "#ffffff" : s.near,
						);
				}
			p.outline(s.nearOl);
			return p.canvas();
		}
		case "volcano": {
			// とがった 黒い 岩
			for (let x = 0; x < W; x++) {
				const t1 = Math.abs(((x * 13) % 37) - 18) * 1.4;
				const top = 26 + t1 + Math.sin(x * 0.05) * 8;
				for (let y = Math.floor(top); y < 70; y++) p.set(x, y, s.near);
			}
			p.outline(s.nearOl);
			for (let i = 0; i < 12; i++) p.set((i * 61) % W, 60 + (i % 5), "#a8301a");
			return p.canvas();
		}
		default:
			break;
	}
	const hills =
		sky === "ruins" || sky === "cave"
			? [
					[0, 24],
					[40, 18],
					[90, 26],
					[150, 16],
					[200, 28],
					[260, 20],
					[320, 24],
				]
			: [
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
		for (let y = Math.floor(top); y < 70; y++) p.set(x, y, s.near);
	}
	p.outline(s.nearOl);
	// 草の 点々
	for (let i = 0; i < 40; i++) {
		const x = (i * 37) % W;
		const y = 40 + ((i * 13) % 26);
		if (p.get(x, y - 3)) p.set(x, y, s.nearOl);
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

/** 0〜1 の かんたんな 乱数（i で きまる） */
const hash = (i: number): number => {
	const x = Math.sin(i * 91.345) * 47453.5453;
	return x - Math.floor(x);
};

/** 空・雲・遠い 山・近い 丘（視差）・ふる 雪や 火の粉。cam は 画面左上の 世界座標。 */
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
	if (sky === "day" || sky === "sea") {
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
	// 星と 月（いせき）
	if (sky === "ruins") {
		for (let i = 0; i < 30; i++) {
			if ((t + i * 13) % 90 < 8) continue;
			c.fillStyle = i % 4 ? "#c8d0ff" : "#ffffff";
			c.fillRect(Math.floor(hash(i) * W), Math.floor(hash(i + 50) * 70), 1, 1);
		}
		c.fillStyle = "#fff4c8";
		c.beginPath();
		c.arc(260, 30, 9, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = s.bands[0];
		c.beginPath();
		c.arc(264, 27, 8, 0, Math.PI * 2);
		c.fill();
	}
	const tile = (img: HTMLCanvasElement, f: number, y: number) => {
		const ox = Math.round(-((camX * f) % W));
		const yy = Math.round(y - camY * f * 0.5);
		c.drawImage(img, ox, yy);
		c.drawImage(img, ox + W, yy);
		c.drawImage(img, ox - W, yy);
	};
	tile(b.far, 0.2, H - 108);
	// 火山の けむり
	if (sky === "volcano") {
		const vx = 160 - ((camX * 0.2) % W);
		for (let i = 0; i < 6; i++) {
			const k = ((t * 0.4 + i * 30) % 180) / 180;
			c.fillStyle = `rgba(90,70,80,${0.5 * (1 - k)})`;
			const r = 4 + k * 14;
			for (const off of [0, W, -W]) {
				c.beginPath();
				c.arc(
					vx + off + Math.sin(k * 6 + i) * 8 + k * 20,
					H - 108 + 22 - camY * 0.1 - k * 70,
					r,
					0,
					Math.PI * 2,
				);
				c.fill();
			}
		}
	}
	tile(b.near, 0.45, H - 92);
	// 前の かざり
	if (sky === "snow")
		for (let i = 0; i < 50; i++) {
			const sp = 0.35 + hash(i) * 0.5;
			const x =
				(((hash(i + 7) * W +
					Math.sin(t * 0.02 + i) * 12 -
					camX * 0.6 +
					t * 0.25) %
					W) +
					W) %
				W;
			const y = (((hash(i + 3) * H + t * sp - camY * 0.6) % H) + H) % H;
			c.fillStyle = "#ffffff";
			c.fillRect(Math.floor(x), Math.floor(y), i % 3 ? 1 : 2, i % 3 ? 1 : 2);
		}
	if (sky === "volcano")
		for (let i = 0; i < 24; i++) {
			const sp = 0.3 + hash(i) * 0.6;
			const x =
				(((hash(i + 9) * W + Math.sin(t * 0.03 + i) * 10 - camX * 0.5) % W) +
					W) %
				W;
			const y = H - ((((hash(i + 4) * H + t * sp + camY * 0.3) % H) + H) % H);
			c.fillStyle = i % 3 ? "#ff8a3a" : "#ffd060";
			c.fillRect(Math.floor(x), Math.floor(y), 1, 1);
		}
	if (sky === "cave") {
		// つらら石
		for (let i = 0; i < 9; i++) {
			const len = 10 + hash(i) * 26;
			const w = 4 + hash(i + 2) * 6;
			const x =
				((((i * 41 + hash(i + 5) * 20 - camX * 0.3) % (W + 40)) + W + 40) %
					(W + 40)) -
				20;
			c.fillStyle = s.far;
			for (let y = 0; y < len; y++) {
				const hw = w * (1 - y / len);
				c.fillRect(Math.round(x - hw), y, Math.max(1, Math.round(hw * 2)), 1);
			}
		}
	}
};
