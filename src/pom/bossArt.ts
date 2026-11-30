// ボスの ドット絵（ぜんぶ コードで 描く。画像ファイルは 使わない）。
//
// ゴロンガは art.ts の bossSprite を そのまま 使う。ここは あたらしい 4体と、ボスが 出す もの。
// - ポヨタケ：バネキノコの おおきな キノコ。かさは バネと おなじ 赤と 白の みずたま
// - シオマネキング：かたほうだけ 大きな はさみの かに（しおまねき）。こうらは みずいろ
// - フブキザル：ヤツデの うちわを もった 白い 雪ざる。かおが 赤い
// - ヨウガンウパ：せなかに 岩を しょった 溶岩の ウーパールーパー。えらが ちらちら 光る
//
// どれも 左むきに 描く（右むきは drawSprite の flip）。ふちは #2a2d3a、光は 左上から。
// 作った 絵は 1回だけ 作って 覚えておく。

import { Pix, type Sprite, sprite } from "../shared/pixel";

const OL = "#2a2d3a";

type Pick = (nx: number, ny: number) => string | null;

/** 体の 塗り：左上から 光が 当たる 陰影 */
const shade =
	(body: string, sh: string, hi: string): Pick =>
	(nx, ny) => {
		if (nx * 0.55 + ny * 0.85 > 0.6) return sh;
		if ((nx + 0.42) ** 2 + (ny + 0.5) ** 2 < 0.05) return hi;
		return body;
	};

/** ふわふわの 毛：ふちが 少し ぎざぎざ。かげは ふちの 右下だけ */
const fur =
	(body: string, sh: string, hi: string, n = 9, k = 0.05): Pick =>
	(nx, ny) => {
		const r = Math.hypot(nx, ny);
		if (r > 1 - k + k * Math.sin(Math.atan2(ny, nx) * n)) return null;
		if (r > 0.62 && nx * 0.55 + ny * 0.85 > 0.32) return sh;
		if ((nx + 0.4) ** 2 + (ny + 0.45) ** 2 < 0.05) return hi;
		return body;
	};

const cache = new Map<string, Sprite>();
const memo = (key: string, make: () => Sprite): Sprite => {
	let s = cache.get(key);
	if (!s) {
		s = make();
		cache.set(key, s);
	}
	return s;
};

/** ふちを 付けて 絵に する。white は 当たった ときの 白い 光 */
const finish = (
	p: Pix,
	white: boolean,
	ax: number,
	ay: number,
	ol = OL,
): Sprite => {
	p.outline(ol);
	return sprite(white ? p.silhouette("#ffffff") : p, ax, ay);
};

/** 2ドットの 太い 線 */
const thick = (
	p: Pix,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
	c: string,
): void => {
	p.line(x0, y0, x1, y1, c).line(x0 + 1, y0, x1 + 1, y1, c);
};

/** まるい ものを 線に そって ならべた 腕・足 */
const limb = (
	p: Pix,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
	r: number,
	c: string | Pick,
): void => {
	const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.5));
	for (let i = 0; i <= n; i++)
		p.ellipse(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, r, r, c);
};

/** かお：ふつう・おこる（黒目が 赤い）・目が まわる（×）・さけぶ（口を あける） */
export type Face = "normal" | "angry" | "dizzy" | "shout";

/** 白目と 黒目（左を 見る） */
const eyes = (
	p: Pix,
	pts: [number, number][],
	face: Face,
	rx = 2.6,
	ry = 3.2,
): void => {
	for (const [x, y] of pts) {
		p.ellipse(x, y, rx, ry, "#ffffff");
		const ix = Math.round(x);
		const iy = Math.round(y);
		if (face === "dizzy") {
			for (const [a, b] of [
				[-1, -1],
				[1, 1],
				[1, -1],
				[-1, 1],
				[0, 0],
			])
				p.set(ix + a, iy + b, OL);
			continue;
		}
		p.rect(ix - 2, iy - 1, 2, 3, face === "angry" ? "#e8402a" : "#1c2440");
		p.set(ix - 2, iy - 1, "#ffffff");
	}
};

/** おこった まゆ（2つの 目の まんなかへ さがる） */
const brows = (
	p: Pix,
	a: [number, number],
	b: [number, number],
	face: Face,
): void => {
	if (face !== "angry" && face !== "shout") return;
	const [x1, y1] = a;
	const [x2, y2] = b;
	p.line(x1 - 3, y1 - 6, x1 + 2, y1 - 4, OL).line(
		x1 - 3,
		y1 - 5,
		x1 + 2,
		y1 - 3,
		OL,
	);
	p.line(x2 + 3, y2 - 6, x2 - 2, y2 - 4, OL).line(
		x2 + 3,
		y2 - 5,
		x2 - 2,
		y2 - 3,
		OL,
	);
};

// ───────────────── ポヨタケ（kinoko） ─────────────────

export type KinokoPose = "stand" | "squash" | "stretch" | "tiltL" | "tiltR";

const makeKinoko = (
	pose: KinokoPose,
	face: Face,
	hot: boolean,
	white: boolean,
): Sprite => {
	const p = new Pix(64, 62);
	const G = 59;
	const X0 = 32;
	const sx = pose === "squash" ? 1.16 : pose === "stretch" ? 0.88 : 1;
	const sy = pose === "squash" ? 0.78 : pose === "stretch" ? 1.12 : 1;
	const tilt = pose === "tiltL" ? -2 : pose === "tiltR" ? 2 : 0;
	const X = (u: number) => X0 + u * sx;
	const Y = (v: number) => G - v * sy;
	// くつ
	const shoe = shade("#9a6a44", "#6e4a2e", "#c89a70");
	p.ellipse(X(-9), G - 2.4, 5.2 * sx, 2.6, shoe);
	p.ellipse(X(9), G - 2.4, 5.2 * sx, 2.6, shoe);
	// からだ（キノコの え）
	p.ellipse(
		X(0),
		Y(13.5),
		13.5 * sx,
		13 * sy,
		shade("#fbf0d8", "#dcc8a4", "#ffffff"),
	);
	// かさの うらの ひだ
	const cy = Y(30);
	const rx = 25 * sx;
	const ry = 17 * sy;
	p.ellipse(X(0) + tilt * 0.5, cy + ry * 0.3, rx * 0.78, 3.6 * sy, (nx) =>
		Math.floor((nx + 1) * 9) % 2 === 0 ? "#ead2ae" : "#c8a882",
	);
	// かさ：バネキノコと おなじ 赤と 白の みずたま（おこると こい 赤）
	const [cb, cs, ch] = hot
		? ["#ff4a3a", "#c42a2a", "#ffa090"]
		: ["#ff5a7a", "#d83a5a", "#ffa8bc"];
	const dots: [number, number, number][] = [
		[-0.56, -0.3, 0.2],
		[0.04, -0.7, 0.17],
		[0.58, -0.26, 0.19],
		[-0.16, -0.02, 0.13],
		[0.3, 0.14, 0.11],
		[-0.8, 0.16, 0.1],
	];
	p.ellipse(X(0) + tilt, cy, rx, ry, (nx, ny) => {
		if (ny > 0.3) return null;
		for (const [a, b, r] of dots)
			if ((nx - a) ** 2 + (ny - b) ** 2 < r * r) return "#ffffff";
		if (nx * 0.45 + ny > 0) return cs;
		if ((nx + 0.42) ** 2 + (ny + 0.6) ** 2 < 0.03) return ch;
		return cb;
	});
	// かお（左むきなので 少し 左に よせる）
	const ey = Y(17.5);
	const e1: [number, number] = [X(-7.5), ey];
	const e2: [number, number] = [X(1.5), ey];
	eyes(p, [e1, e2], face);
	brows(p, e1, e2, face);
	const by = Math.round(Y(12.5));
	p.rect(Math.round(X(-12)), by, 2, 1, "#ff9ec4");
	p.rect(Math.round(X(4)), by, 2, 1, "#ff9ec4");
	const mx = Math.round(X(-3));
	const my = Math.round(Y(9.5));
	const M = "#6a1f3a";
	if (face === "shout") {
		p.ellipse(mx, my, 3.2, 2.8 * sy, M);
		p.rect(mx - 1, my + 1, 2, 1, "#ff6f8e");
	} else if (face === "dizzy") {
		for (let x = mx - 3; x <= mx + 3; x++)
			p.set(x, my + (x % 2 === 0 ? 0 : 1), M);
	} else if (face === "angry") {
		p.rect(mx - 2, my, 5, 1, M);
		p.set(mx - 3, my + 1, M).set(mx + 3, my + 1, M);
	} else {
		p.rect(mx - 2, my + 1, 4, 1, M);
		p.set(mx - 3, my, M).set(mx + 2, my, M);
	}
	return finish(p, white, X0, G + 1);
};

export const kinokoSprite = (
	pose: KinokoPose,
	face: Face,
	hot: boolean,
	white = false,
): Sprite =>
	memo(`kinoko:${pose}:${face}:${hot}:${white}`, () =>
		makeKinoko(pose, face, hot, white),
	);

// ───────────────── シオマネキング（kani） ─────────────────

export type KaniPose =
	| "stand"
	| "walk"
	| "up"
	| "wave"
	| "slam"
	| "crouch"
	| "foam";

/** 大きな はさみ：ang＝さきの むき、open＝ひらき */
const pincers = (
	p: Pix,
	cx: number,
	cy: number,
	ang: number,
	open: number,
	hot: boolean,
): void => {
	const [cb, cs, ch] = hot
		? ["#ff8a3a", "#d0501a", "#ffd0a0"]
		: ["#ffb03a", "#e07a20", "#ffe6a8"];
	for (const s of [-1, 1]) {
		const a = ang + s * open;
		const ox = Math.cos(ang + (s * Math.PI) / 2) * 4.4;
		const oy = Math.sin(ang + (s * Math.PI) / 2) * 4.4;
		const bx = cx + Math.cos(ang) * 6 + ox;
		const by = cy + Math.sin(ang) * 6 + oy;
		const len = s < 0 ? 19 : 15;
		const tx = bx + Math.cos(a) * len;
		const ty = by + Math.sin(a) * len;
		const nx = Math.cos(a + Math.PI / 2) * 4;
		const ny = Math.sin(a + Math.PI / 2) * 4;
		const mx = bx + Math.cos(a) * len * 0.4;
		const my = by + Math.sin(a) * len * 0.4;
		p.poly(
			[
				[bx + nx, by + ny],
				[mx + nx * 0.9, my + ny * 0.9],
				[tx, ty],
				[mx - nx * 0.9, my - ny * 0.9],
				[bx - nx, by - ny],
			],
			s < 0 ? cb : cs,
		);
		// うちがわの ぎざぎざ
		for (let k = 5; k < len - 3; k += 3)
			p.set(
				bx + Math.cos(a) * k - Math.cos(a + (s * Math.PI) / 2) * 2.4,
				by + Math.sin(a) * k - Math.sin(a + (s * Math.PI) / 2) * 2.4,
				"#fff3d0",
			);
	}
	p.ellipse(cx, cy, 11, 9, shade(cb, cs, ch));
};

const makeKani = (
	pose: KaniPose,
	face: Face,
	hot: boolean,
	white: boolean,
): Sprite => {
	const p = new Pix(100, 72);
	const G = 69;
	const low = pose === "crouch" || pose === "slam" ? 3 : 0;
	const bx = 62;
	const by = G - 14 + low;
	const [sb, ss, sh] = ["#4ab8b8", "#2a8a96", "#b0f0e8"];
	// あし（左右 3本ずつ）
	const step = pose === "walk" ? 1 : 0;
	for (let i = 0; i < 3; i++) {
		const up = (i + step) % 2 === 0 ? 0 : 2;
		for (const s of [-1, 1]) {
			const kx = bx + s * (17 + i * 5);
			const ky = by - 2 - up + low * 0.5;
			thick(p, bx + s * (8 + i * 4), by + 5, kx, ky, ss);
			thick(p, kx, ky, bx + s * (20 + i * 6), G - 1 - (up ? 1 : 0), ss);
		}
	}
	// 小さい はさみ（うしろ）
	p.ellipse(bx + 19, by - 6, 4.4, 3.4, shade("#ffb03a", "#e07a20", "#ffe6a8"));
	p.set(bx + 23, by - 8, "#ffb03a").set(bx + 24, by - 9, "#ffb03a");
	// こうら
	p.ellipse(bx, by, 18, 11, shade(sb, ss, sh));
	for (const [x, y] of [
		[-9, -5],
		[-2, -7],
		[5, -6],
		[11, -2],
		[-12, 0],
		[2, -2],
		[8, 2],
	])
		p.set(bx + x, by + y, "#e8d8a0");
	// にょきっと のびた 目
	thick(p, bx - 8, by - 9, bx - 9, by - 18, ss);
	thick(p, bx + 1, by - 10, bx + 1, by - 19, ss);
	const e1: [number, number] = [bx - 9, by - 21];
	const e2: [number, number] = [bx + 1.5, by - 22];
	eyes(p, [e1, e2], face, 3, 3.4);
	brows(p, e1, e2, face);
	// 口（あわを ふく）
	if (pose === "foam") {
		for (const [x, y] of [
			[bx - 20, by - 1],
			[bx - 23, by + 2],
			[bx - 19, by + 4],
		]) {
			p.ellipse(x, y, 1.8, 1.8, "#ffffff");
			p.set(x, y, "#bfe8ff");
		}
	} else if (face === "shout") p.ellipse(bx - 16, by + 2, 2.4, 2, "#1e3a40");
	else p.rect(bx - 17, by + 2, 3, 1, "#1e3a40");
	// 大きな はさみ（前・左）
	let cx = bx - 32;
	let cy = by - 8;
	let ang = Math.PI + 0.25;
	let open = 0.3;
	if (pose === "up")
		[cx, cy, ang, open] = [bx - 26, by - 26, -Math.PI / 2 - 0.55, 0.5];
	else if (pose === "wave")
		[cx, cy, ang, open] = [bx - 30, by - 20, -Math.PI / 2 - 1.0, 0.35];
	else if (pose === "slam")
		[cx, cy, ang, open] = [bx - 34, G - 10, Math.PI - 0.25, 0.08];
	else if (pose === "crouch")
		[cx, cy, ang, open] = [bx - 31, by - 4, Math.PI + 0.1, 0.18];
	limb(p, bx - 14, by - 3, cx, cy, 2.6, shade("#ffb03a", "#e07a20", "#ffe6a8"));
	pincers(p, cx, cy, ang, open, hot);
	return finish(p, white, bx - 8, G + 1);
};

export const kaniSprite = (
	pose: KaniPose,
	face: Face,
	hot: boolean,
	white = false,
): Sprite =>
	memo(`kani:${pose}:${face}:${hot}:${white}`, () =>
		makeKani(pose, face, hot, white),
	);

// ───────────────── フブキザル（fubuki） ─────────────────

export type FubukiPose =
	| "stand"
	| "raise"
	| "fan1"
	| "fan2"
	| "hold"
	| "throw"
	| "crouch"
	| "leap";

/** ヤツデの うちわ：(hx, hy)＝もち手の はし、ang＝葉の むき */
const leafFan = (p: Pix, hx: number, hy: number, ang: number): void => {
	const bx = hx + Math.cos(ang) * 9;
	const by = hy + Math.sin(ang) * 9;
	thick(p, hx, hy, bx, by, "#8a5a2a");
	for (let k = -3; k <= 3; k++) {
		const a = ang + k * 0.34;
		const len = 15 - Math.abs(k) * 1.2;
		const tx = bx + Math.cos(a) * len;
		const ty = by + Math.sin(a) * len;
		const nx = Math.cos(a + Math.PI / 2) * 2.8;
		const ny = Math.sin(a + Math.PI / 2) * 2.8;
		const mx = bx + Math.cos(a) * len * 0.55;
		const my = by + Math.sin(a) * len * 0.55;
		p.poly(
			[
				[bx, by],
				[mx + nx, my + ny],
				[tx, ty],
				[mx - nx, my - ny],
			],
			k % 2 === 0 ? "#5ab04a" : "#4a9a3e",
		);
	}
	p.ellipse(bx, by, 5, 5, "#5ab04a");
	for (let k = -3; k <= 3; k++) {
		const a = ang + k * 0.34;
		const len = 12 - Math.abs(k);
		p.line(bx, by, bx + Math.cos(a) * len, by + Math.sin(a) * len, "#2e7a2e");
	}
};

const makeFubuki = (
	pose: FubukiPose,
	face: Face,
	hot: boolean,
	white: boolean,
): Sprite => {
	const p = new Pix(88, 78);
	const G = 75;
	const X0 = 46;
	const sq = pose === "crouch" ? 0.84 : pose === "leap" ? 1.05 : 1;
	const Y = (v: number) => G - v * sq;
	// 毛は 灰いろがかった ベージュ、頭と かたに 雪が つもっている
	const furP = fur("#ddd3c6", "#a8998a", "#f2ede6");
	const armP = fur("#ddd3c6", "#a8998a", "#f2ede6", 5, 0.12);
	const snowP = fur("#ffffff", "#d6e2f4", "#ffffff", 11, 0.1);
	const [kb, ks, kh] = hot
		? ["#ff4a4a", "#c82e36", "#ff9a8a"]
		: ["#f06464", "#c84444", "#ff9e90"];
	// うしろの 手の うちわ
	const fanFront = pose === "raise" || pose === "fan1" || pose === "fan2";
	if (!fanFront) {
		const hx = X0 + 15;
		const hy = Y(pose === "leap" ? 30 : 20);
		leafFan(p, hx, hy, -Math.PI / 2 + (pose === "crouch" ? 0.55 : 0.3));
		limb(p, X0 + 8, Y(24), hx, hy, 2.6, armP);
	}
	// あし
	const foot = shade("#e08a80", "#b86a62", "#ffb8a8");
	if (pose === "leap") {
		p.ellipse(X0 - 7, Y(4), 4.4, 2.6, foot);
		p.ellipse(X0 + 9, Y(5), 4.4, 2.6, foot);
	} else {
		p.ellipse(X0 - 7, G - 2.2, 4.8, 2.4, foot);
		p.ellipse(X0 + 8, G - 2.2, 4.8, 2.4, foot);
	}
	// からだ（かたに 雪）
	p.ellipse(X0 + 2, Y(16), 16, 14.5 * sq, furP);
	p.ellipse(X0 + 4, Y(26), 10, 4, (_nx, ny) => (ny > 0.2 ? null : "#ffffff"));
	// 耳
	p.ellipse(X0 - 14, Y(35), 2.2, 2.6, shade(kb, ks, kh));
	p.ellipse(X0 + 10, Y(36), 2.2, 2.6, shade(kb, ks, kh));
	// あたま（てっぺんに 雪の ぼうし）
	p.ellipse(X0 - 2, Y(35), 13, 12, furP);
	p.ellipse(X0 - 1, Y(42), 11, 6.5, snowP);
	// 赤い かお（ハートの かたち）
	p.ellipse(X0 - 9, Y(33), 4.6, 5.4, shade(kb, ks, kh));
	p.ellipse(X0 - 3, Y(33), 4.6, 5.4, shade(kb, ks, kh));
	p.ellipse(X0 - 6, Y(30), 6, 4.6, shade(kb, ks, kh));
	// さるの 目：白目の ない まるい 黒目
	const ey = Math.round(Y(34));
	for (const ex of [X0 - 10, X0 - 4]) {
		p.rect(ex - 1, ey - 3, 4, 1, ks);
		if (face === "dizzy") {
			p.set(ex - 1, ey - 1, OL)
				.set(ex + 1, ey + 1, OL)
				.set(ex + 1, ey - 1, OL);
			p.set(ex - 1, ey + 1, OL).set(ex, ey, OL);
		} else {
			p.rect(ex - 1, ey - 1, 2, 3, OL).rect(ex + 1, ey, 1, 2, OL);
			p.set(ex - 1, ey - 1, face === "angry" ? "#ffd04a" : "#ffffff");
		}
	}
	if (face === "angry" || face === "shout") {
		p.line(X0 - 13, ey - 5, X0 - 8, ey - 3, OL).line(
			X0 - 13,
			ey - 4,
			X0 - 8,
			ey - 2,
			OL,
		);
		p.line(X0 - 1, ey - 5, X0 - 6, ey - 3, OL).line(
			X0 - 1,
			ey - 4,
			X0 - 6,
			ey - 2,
			OL,
		);
	}
	p.set(X0 - 7, Y(31.5), "#b04848").set(X0 - 5, Y(31.5), "#b04848");
	const mx = X0 - 6;
	const my = Math.round(Y(28.5));
	const M = "#6a1a1a";
	if (face === "shout") {
		p.ellipse(mx, my, 3.2, 2.4, M);
		p.rect(mx - 2, my - 2, 4, 1, "#ffffff");
	} else if (face === "dizzy") {
		for (let x = mx - 3; x <= mx + 3; x++)
			p.set(x, my + (x % 2 === 0 ? 0 : 1), M);
	} else if (face === "angry") {
		p.rect(mx - 2, my, 5, 1, M);
		p.set(mx - 3, my + 1, M).set(mx + 3, my + 1, M);
	} else {
		p.rect(mx - 2, my + 1, 4, 1, M);
		p.set(mx - 3, my, M).set(mx + 2, my, M);
	}
	// 前の 手（かおに かからない ように 体の 前から 出す）
	const sx = X0 - 12;
	const sy = Y(21);
	switch (pose) {
		case "raise":
			limb(p, sx, sy, X0 - 20, Y(40), 2.6, armP);
			leafFan(p, X0 - 20, Y(40), -Math.PI / 2 - 0.12);
			break;
		case "fan1":
			limb(p, sx, sy, X0 - 21, Y(24), 2.6, armP);
			leafFan(p, X0 - 21, Y(24), Math.PI + 0.12);
			break;
		case "fan2":
			limb(p, sx, sy, X0 - 21, Y(37), 2.6, armP);
			leafFan(p, X0 - 21, Y(37), -Math.PI / 2 - 0.8);
			break;
		case "hold":
			limb(p, sx, sy, X0 - 20, Y(42), 2.6, armP);
			p.ellipse(
				X0 - 21,
				Y(48),
				5.2,
				5.2,
				shade("#ffffff", "#c8daf0", "#ffffff"),
			);
			break;
		case "throw":
			limb(p, sx, sy, X0 - 24, Y(28), 2.6, armP);
			break;
		case "leap":
			limb(p, sx, sy, X0 - 19, Y(40), 2.6, armP);
			break;
		default:
			p.ellipse(X0 - 13, Y(15), 4.4, 6, armP);
	}
	return finish(p, white, X0, G + 1);
};

export const fubukiSprite = (
	pose: FubukiPose,
	face: Face,
	hot: boolean,
	white = false,
): Sprite =>
	memo(`fubuki:${pose}:${face}:${hot}:${white}`, () =>
		makeFubuki(pose, face, hot, white),
	);

// ───────────────── ヨウガンウパ（magma） ─────────────────

export type MagmaPose =
	| "stand"
	| "puff"
	| "open"
	| "crouch"
	| "leap"
	| "walk1"
	| "walk2";

const makeMagma = (
	pose: MagmaPose,
	face: Face,
	hot: boolean,
	white: boolean,
): Sprite => {
	const p = new Pix(76, 58);
	const G = 55;
	const X0 = 38;
	const sq = pose === "crouch" ? 0.84 : pose === "leap" ? 1.08 : 1;
	const Y = (v: number) => G - v * sq;
	const [b0, b1, b2] = hot
		? ["#ff4a3a", "#b02a30", "#ff9a80"]
		: ["#f0604a", "#b83a36", "#ff9a80"];
	const skin = shade(b0, b1, b2);
	const belly = "#ffd07a";
	const glow = hot ? "#fff3a8" : "#ffb03a";
	// しっぽ
	const wag = pose === "walk1" ? -1 : pose === "walk2" ? 1 : 0;
	p.poly(
		[
			[X0 + 10, Y(18)],
			[X0 + 32, Y(16) + wag],
			[X0 + 33, Y(13) + wag],
			[X0 + 12, Y(5)],
		],
		b1,
	);
	p.poly(
		[
			[X0 + 12, Y(19)],
			[X0 + 32, Y(17) + wag],
			[X0 + 30, Y(15) + wag],
			[X0 + 12, Y(15)],
		],
		b0,
	);
	// あし
	const la = pose === "walk1" ? 2 : pose === "walk2" ? -2 : 0;
	if (pose === "leap") {
		p.ellipse(X0 - 7, Y(5), 4, 2.6, skin);
		p.ellipse(X0 + 14, Y(6), 4, 2.6, skin);
	} else {
		p.ellipse(X0 - 8 + la, G - 2.5, 4, 2.6, skin);
		p.ellipse(X0 + 12 - la, G - 2.5, 4, 2.6, skin);
	}
	// からだ（おなかは 黄色）
	p.ellipse(X0 + 4, Y(11), 16, 9 * sq, (nx, ny) =>
		ny > 0.42 ? belly : skin(nx, ny),
	);
	// せなかの 岩（ひびが 光る）
	p.ellipse(X0 + 6, Y(17.5), 9.5, 3.6, (_nx, ny) =>
		ny > 0.3 ? null : "#3a2a2e",
	);
	p.line(X0 + 1, Y(18.5), X0 + 5, Y(17), glow).line(
		X0 + 5,
		Y(17),
		X0 + 10,
		Y(19),
		glow,
	);
	p.set(X0 + 14, Y(11), glow)
		.set(X0 - 1, Y(8), glow)
		.set(X0 + 9, Y(6), glow);
	// えら（頭の うしろに 3本。ふさふさ。おこると 白く 光る）
	const gx = X0 - 5;
	const gy = Y(25);
	const tuft = hot ? "#ffd04a" : "#ff9a5a";
	const tip = hot ? "#fff3a8" : "#ffd04a";
	for (let k = 0; k < 3; k++) {
		const a = -1.55 + k * 0.7;
		const len = 14 - Math.abs(k - 1) * 2;
		const tx = gx + Math.cos(a) * len;
		const ty = gy + Math.sin(a) * len;
		for (let j = 5; j <= len; j += 3) {
			const x = gx + Math.cos(a) * j;
			const y = gy + Math.sin(a) * j;
			for (const s of [-1, 1])
				p.line(
					x,
					y,
					x + Math.cos(a + s * 1.2) * 3,
					y + Math.sin(a + s * 1.2) * 3,
					tuft,
				);
		}
		thick(p, gx, gy, tx, ty, "#e8503a");
		p.ellipse(tx, ty, 1.8, 1.8, tip);
	}
	// あたま（ひらたくて 大きい）
	const puff = pose === "puff" ? 1.5 : 0;
	const hx = X0 - 12;
	const hy = Y(21);
	p.ellipse(hx, hy, 15 + puff, 11.5 * sq + puff * 0.6, (nx, ny) =>
		ny > 0.55 ? belly : skin(nx, ny),
	);
	if (pose === "puff") p.ellipse(hx - 9, hy + 4, 4, 3.4, "#ff8a6a");
	const e1: [number, number] = [hx - 8, hy - 3];
	const e2: [number, number] = [hx + 2, hy - 3.5];
	eyes(p, [e1, e2], face, 2.8, 3);
	brows(p, e1, e2, face);
	const my = Math.round(hy + 5);
	const M = "#5a1a1a";
	if (pose === "open" || face === "shout") {
		p.ellipse(hx - 7, my, 5, 3.2, M);
		p.ellipse(hx - 7, my + 0.5, 2.6, 1.6, "#ffd04a");
	} else if (pose === "puff") p.ellipse(hx - 12, my, 1.6, 1.6, M);
	else if (face === "dizzy") {
		for (let x = hx - 13; x <= hx - 2; x++)
			p.set(x, my + (x % 2 === 0 ? 0 : 1), M);
	} else {
		p.line(hx - 14, my - 1, hx - 9, my + 1, M).line(
			hx - 9,
			my + 1,
			hx - 3,
			my,
			M,
		);
	}
	return finish(p, white, X0 - 2, G + 1);
};

export const magmaSprite = (
	pose: MagmaPose,
	face: Face,
	hot: boolean,
	white = false,
): Sprite =>
	memo(`magma:${pose}:${face}:${hot}:${white}`, () =>
		makeMagma(pose, face, hot, white),
	);

// ───────────────── ボスが 出す もの ─────────────────

export type Bit =
	| "spore"
	| "sprout"
	| "sproutSquish"
	| "shock"
	| "clam"
	| "bubble"
	| "snowball"
	| "clump"
	| "ice"
	| "icicle"
	| "fireball"
	| "blob"
	| "ember"
	| "cinder";

const makeBit = (kind: Bit, f: number): Sprite => {
	switch (kind) {
		case "spore": {
			// ほうし：ふわふわ ただよう ピンクの たま
			const p = new Pix(11, 11);
			p.ellipse(5.5, 5.5, 3.6, 3.6, shade("#ffe8f0", "#ffb8cc", "#ffffff"));
			const fl =
				f === 0
					? [
							[1, 5],
							[9, 5],
							[5, 1],
							[5, 9],
						]
					: [
							[2, 2],
							[8, 8],
							[8, 2],
							[2, 8],
						];
			for (const [x, y] of fl) p.set(x, y, "#ffd0dc");
			p.set(5, 5, "#ff7a9a");
			p.outline("#a04a6a");
			return sprite(p, 5.5, 5.5);
		}
		case "sprout":
		case "sproutSquish": {
			// コタケ：ほうしから 生えた 小さな バネキノコ（上に のると はねる）
			const sq = kind === "sproutSquish" ? 2 : 0;
			const p = new Pix(18, 15);
			p.rect(6, 8 + sq, 6, 6 - sq, "#fbf0d8");
			p.rect(10, 8 + sq, 2, 6 - sq, "#dcc8a4");
			p.set(7, 10 + sq, "#1c2440").set(9, 10 + sq, "#1c2440");
			p.ellipse(9, 8 + sq, 8, 6 - sq, (nx, ny) => {
				if (ny > 0.3) return null;
				if ((nx + 0.4) ** 2 + (ny + 0.45) ** 2 < 0.06) return "#ffffff";
				if ((nx - 0.45) ** 2 + (ny + 0.25) ** 2 < 0.05) return "#ffffff";
				return nx * 0.5 + ny > -0.05 ? "#d83a5a" : "#ff5a7a";
			});
			p.outline("#6a1a2a");
			return sprite(p, 9, 14);
		}
		case "shock": {
			// じひびき：地面を はしる 波
			const p = new Pix(14, 11);
			p.ellipse(7, 11, 6.5, 8.5, (nx, ny) =>
				nx * nx + ny * ny > 0.45 ? (f ? "#ffffff" : "#eaf6d8") : null,
			);
			p.set(3 + f * 2, 1, "#ffffff").set(10 - f * 2, 2, "#ffffff");
			p.outline("#7a8a6a");
			return sprite(p, 7, 11);
		}
		case "clam": {
			// アサリ：はさみで はじきとばす 貝がら
			const p = new Pix(13, 11);
			p.ellipse(6.5, 6, 5.6, 4.6, (nx, ny) =>
				Math.floor((Math.atan2(ny - 1.1, nx) + Math.PI) * 4) % 2 === 0
					? "#f4e2c0"
					: "#d8b888",
			);
			p.rect(4, 9, 5, 1, "#b08050");
			if (f) p.set(4, 4, "#ffffff");
			else p.set(8, 4, "#ffffff");
			p.outline("#6a4a2a");
			return sprite(p, 6.5, 6);
		}
		case "bubble": {
			// あわ（すきとおった わ）
			const p = new Pix(13, 13);
			p.ellipse(6.5, 6.5, f ? 4.6 : 5, f ? 5.2 : 5, (nx, ny) => {
				const d = nx * nx + ny * ny;
				if (d > 0.68) return "#7cc8f4";
				if ((nx + 0.45) ** 2 + (ny + 0.4) ** 2 < 0.06) return "#ffffff";
				if (d > 0.4 && nx > 0.2 && ny > 0.2) return "#c4e8fc";
				return "#f0fbff";
			});
			p.set(8, 8, "#ffffff");
			p.outline("#3a8ac8");
			return sprite(p, 6.5, 6.5);
		}
		case "snowball": {
			const p = new Pix(13, 13);
			p.ellipse(6.5, 6.5, 5, 5, shade("#ffffff", "#c8daf0", "#ffffff"));
			p.set(4 + f, 8, "#c8daf0").set(8, 4 + f, "#e8f0ff");
			p.outline("#4a6a98");
			return sprite(p, 6.5, 6.5);
		}
		case "clump": {
			// ふぶきの かたまり（うちわの 風に のって とぶ）
			const p = new Pix(13, 10);
			p.ellipse(5, 5.5, 4, 3.4, "#ffffff");
			p.ellipse(8.5, 5, 3.4, 3, "#ffffff");
			p.set(3, 6, "#d8e4f6")
				.set(9, 6, "#d8e4f6")
				.set(6 + f, 4, "#e8f0ff");
			p.outline("#6a8ab8");
			return sprite(p, 6.5, 5);
		}
		case "ice": {
			// つららの かけら（地面に ささった 氷）
			const p = new Pix(13, 12);
			p.poly(
				[
					[2, 11],
					[4, 3],
					[7, 1],
					[10, 4],
					[11, 11],
				],
				"#b8ecff",
			);
			p.line(5, 4, 4, 10, "#ffffff").line(9, 5, 10, 10, "#8fd8f8");
			p.outline("#3f8fc0");
			return sprite(p, 6.5, 6);
		}
		case "icicle": {
			// 大きな つらら（上が 基準）
			const p = new Pix(13, 21);
			p.poly(
				[
					[1, 0],
					[12, 0],
					[6.5, 20],
				],
				"#a8e4ff",
			);
			p.line(4, 1, 6, 13, "#ffffff");
			p.line(9, 1, 7, 12, "#8fd0f0");
			p.rect(1, 0, 11, 1, "#ffffff");
			p.outline("#3f8fc0");
			return sprite(p, 6.5, 0);
		}
		case "fireball": {
			const p = new Pix(15, 15);
			p.ellipse(7.5, 7.5, 5.4, 5.4, (nx, ny) => {
				const d = nx * nx + ny * ny;
				return d < 0.25 ? "#fff3a8" : d < 0.6 ? "#ffcf3a" : "#ff7a2a";
			});
			const tails =
				f === 0
					? [
							[7, 1],
							[3, 3],
							[11, 2],
						]
					: [
							[8, 1],
							[4, 2],
							[12, 3],
						];
			for (const [x, y] of tails)
				p.set(x, y, "#ff7a2a").set(x, y + 1, "#ffcf3a");
			p.outline("#8a2416");
			return sprite(p, 7.5, 7.5);
		}
		case "blob": {
			// 溶岩の しずく
			const p = new Pix(10, 11);
			p.ellipse(5, 6.5, 3.2, 3.4, (nx, ny) =>
				nx * nx + ny * ny < 0.3 ? "#ffe080" : "#ffb03a",
			);
			p.set(5, 2, "#ffb03a").set(5, 1, "#ffb03a");
			p.outline("#8a2416");
			return sprite(p, 5, 6);
		}
		case "ember": {
			// 地面で もえている（まだ あつい）
			const p = new Pix(15, 10);
			p.ellipse(7.5, 7, 6, 2.4, (nx) =>
				Math.abs(nx) < 0.4 ? "#ffe080" : "#ff7a2a",
			);
			const flames =
				f === 0
					? [
							[5, 4],
							[9, 3],
						]
					: [
							[6, 3],
							[10, 4],
						];
			for (const [x, y] of flames)
				p.set(x, y, "#ffcf3a")
					.set(x, y + 1, "#ff7a2a")
					.set(x, y + 2, "#ff7a2a");
			p.outline("#8a2416");
			return sprite(p, 7.5, 6);
		}
		case "cinder": {
			// さめて かたまった 溶岩の 石（すいこめる）
			const p = new Pix(13, 11);
			p.ellipse(6.5, 5.8, 5, 4, shade("#6a5a5e", "#3e3236", "#8a7a7e"));
			p.set(5, 6, "#ff7a2a").set(8, 4, "#a84a2a");
			p.outline("#1e1418");
			return sprite(p, 6.5, 5.5);
		}
	}
};

export const bitSprite = (kind: Bit, frame = 0): Sprite =>
	memo(`bit:${kind}:${frame}`, () => makeBit(kind, frame));
