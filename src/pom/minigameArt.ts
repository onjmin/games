// ミニゲームの ドット絵（ぜんぶ コードで 描く）。作るのは はじめて 要ったとき 1回だけ。
//
// わたげ・そり・ゆきだるま・ジャンプ台・つりの うき・さかな（と その かげ）・ながぐつ・うに・
// ひのいし・手前の 火山・リズムの おと玉、それと エリア地図に 出す 16×16 の アイコン。

import { Pix, type Sprite, sprite, starPoints } from "../shared/pixel";

/** 左上から 光が 当たる 陰影（art.ts と 同じ 考えかた） */
const shade =
	(body: string, sh: string, hi: string) =>
	(nx: number, ny: number): string => {
		if (nx * 0.55 + ny * 0.85 > 0.6) return sh;
		if ((nx + 0.42) ** 2 + (ny + 0.5) ** 2 < 0.05) return hi;
		return body;
	};

// ───────── わたげ（草原） ─────────

/** たんぽぽの わたげ：ふわふわの 玉と 下に たね。rot で 毛の 向きを ずらす */
const fluffPix = (rot: number, r = 5.4): Pix => {
	const n = Math.ceil(r * 2 + 6);
	const p = new Pix(n, n + 6);
	const cx = n / 2;
	const cy = n / 2;
	// くき と たね
	p.line(Math.floor(cx), Math.floor(cy + 2), Math.floor(cx), n + 2, "#b8c49a");
	p.ellipse(cx, n + 3, 1.3, 1.8, "#a0703a");
	// 毛の 玉
	p.ellipse(cx, cy, r, r, (nx, ny) =>
		nx * 0.5 + ny * 0.8 > 0.55 ? "#dfe8f8" : "#f6f9ff",
	);
	for (let i = 0; i < 12; i++) {
		const a = rot + (i * Math.PI * 2) / 12;
		p.line(
			cx - 0.5 + Math.cos(a) * 1.5,
			cy - 0.5 + Math.sin(a) * 1.5,
			cx - 0.5 + Math.cos(a) * (r - 0.6),
			cy - 0.5 + Math.sin(a) * (r - 0.6),
			"#cfdcf0",
		);
		p.set(
			cx - 0.5 + Math.cos(a) * (r + 1.2),
			cy - 0.5 + Math.sin(a) * (r + 1.2),
			"#ffffff",
		);
	}
	p.rect(Math.floor(cx) - 1, Math.floor(cy) - 1, 2, 2, "#c8b890");
	p.outline("#7d93bd");
	return p;
};

// ───────── そり（雪山） ─────────

const makeSled = (): Sprite => {
	const p = new Pix(28, 11);
	p.rect(3, 3, 19, 3, "#e05a3a");
	p.rect(3, 3, 19, 1, "#ff9a7a");
	p.rect(3, 5, 19, 1, "#a83a2a");
	p.rect(22, 1, 2, 5, "#e05a3a");
	p.set(22, 1, "#ff9a7a");
	p.rect(6, 6, 2, 2, "#8a5228").rect(17, 6, 2, 2, "#8a5228");
	p.line(2, 8, 23, 8, "#c3c8d6");
	p.line(24, 7, 25, 5, "#c3c8d6");
	p.set(25, 4, "#c3c8d6").set(24, 3, "#e8ecf4");
	p.outline("#2a1a20");
	return sprite(p, 13, 10);
};

const makeSnowman = (): Sprite => {
	const p = new Pix(20, 34);
	const snow = shade("#ffffff", "#c8daf0", "#ffffff");
	// うで（えだ）
	p.line(4, 21, 0, 17, "#7a4a2a").line(1, 18, 0, 16, "#7a4a2a");
	p.line(15, 21, 19, 18, "#7a4a2a");
	p.ellipse(10, 26, 7.4, 6.6, snow);
	p.ellipse(10, 14.5, 5.4, 5, snow);
	// バケツの ぼうし
	p.rect(6, 7, 9, 2, "#3a4a7a");
	p.rect(7, 3, 7, 4, "#4f63a0");
	p.rect(7, 3, 2, 4, "#6f83c0");
	// 顔（左を 向く：すべってくる ポムの ほう）
	p.set(7, 13, "#1c2440").set(10, 13, "#1c2440");
	p.set(6, 15, "#ff8a2a").set(5, 15, "#ff8a2a").set(4, 16, "#e06a10");
	p.set(7, 17, "#1c2440").set(8, 17, "#1c2440");
	// マフラー
	p.rect(5, 19, 11, 2, "#e0402a");
	p.rect(12, 21, 2, 4, "#c03020");
	// ボタン
	p.set(10, 25, "#1c2440").set(10, 28, "#1c2440");
	p.outline("#4a6a98");
	return sprite(p, 10, 34);
};

const makeRamp = (): Sprite => {
	const p = new Pix(32, 16);
	p.poly(
		[
			[1, 15],
			[30, 15],
			[30, 3],
		],
		"#ffffff",
	);
	p.poly(
		[
			[1, 15],
			[30, 15],
			[30, 11],
		],
		"#c8daf0",
	);
	p.rect(28, 3, 2, 12, "#a8c0e0");
	p.set(27, 5, "#ffe14d").set(27, 6, "#ffe14d");
	p.outline("#4a6a98");
	return sprite(p, 16, 16);
};

const makePine = (): Sprite => {
	const p = new Pix(18, 30);
	p.rect(8, 24, 3, 6, "#5a3a20");
	for (const [y, w] of [
		[4, 3],
		[10, 5],
		[16, 7],
		[21, 8],
	] as const) {
		p.poly(
			[
				[9, y - 4],
				[9 - w, y + 4],
				[9 + w + 1, y + 4],
			],
			"#2f6a4a",
		);
		p.poly(
			[
				[9, y - 4],
				[9 - w * 0.6, y + 1],
				[9 + w * 0.6 + 1, y + 1],
			],
			"#f4f8ff",
		);
	}
	p.outline("#1e3a30");
	return sprite(p, 9, 30);
};

// ───────── つり（海辺） ─────────

export type FishKind = "small" | "mid" | "big" | "gold";

interface FishLook {
	rx: number;
	ry: number;
	body: string;
	sh: string;
	hi: string;
	fin: string;
	ol: string;
	stripe?: string;
}

const FISH_LOOK: Record<FishKind, FishLook> = {
	small: {
		rx: 4.6,
		ry: 3,
		body: "#ffd84a",
		sh: "#e0a020",
		hi: "#fff6c0",
		fin: "#ff9a3a",
		ol: "#6b4a10",
	},
	mid: {
		rx: 7,
		ry: 4.2,
		body: "#ff8a6a",
		sh: "#d05a40",
		hi: "#ffd0c0",
		fin: "#e04a3a",
		ol: "#5a1a14",
	},
	big: {
		rx: 10.5,
		ry: 6,
		body: "#6a9ae0",
		sh: "#3f6fb8",
		hi: "#cfe2ff",
		fin: "#3a5a9a",
		ol: "#16264a",
		stripe: "#2f4f8a",
	},
	gold: {
		rx: 6.4,
		ry: 4,
		body: "#ffe14d",
		sh: "#e0a820",
		hi: "#ffffff",
		fin: "#ffb020",
		ol: "#8a5a10",
		stripe: "#fff6c0",
	},
};

/** 右を 向いた さかな。frame で しっぽを ふる */
const fishPix = (kind: FishKind, frame: number): Pix => {
	const f = FISH_LOOK[kind];
	const tail = Math.max(3, f.rx * 0.8);
	const w = Math.ceil(f.rx * 2 + tail + 4);
	const h = Math.ceil(f.ry * 2 + 6);
	const p = new Pix(w, h);
	const cx = w - f.rx - 2;
	const cy = h / 2;
	const tl = cx - f.rx + 1.2;
	const flick = frame % 2 === 0 ? 0 : 1;
	p.poly(
		[
			[tl, cy],
			[tl - tail, cy - f.ry * 0.95 - flick],
			[tl - tail + 1, cy + f.ry * 0.95 - flick],
		],
		f.fin,
	);
	p.ellipse(cx, cy, f.rx, f.ry, shade(f.body, f.sh, f.hi));
	p.poly(
		[
			[cx - f.rx * 0.45, cy - f.ry + 0.8],
			[cx + f.rx * 0.25, cy - f.ry + 0.4],
			[cx - f.rx * 0.25, cy - f.ry - 1.8],
		],
		f.fin,
	);
	if (f.stripe)
		for (const sx of [cx - f.rx * 0.35, cx + f.rx * 0.1])
			for (let y = 0; y < h; y++) {
				const x = Math.round(sx);
				if (p.is(x, y, f.body)) p.set(x, y, f.stripe);
			}
	p.set(Math.round(cx + f.rx * 0.55), Math.round(cy - f.ry * 0.3), "#1c1020");
	p.outline(f.ol);
	return p;
};

const bootPix = (): Pix => {
	const p = new Pix(14, 14);
	p.rect(3, 1, 5, 8, "#7a5a3a");
	p.rect(3, 1, 5, 1, "#a07a50");
	p.rect(3, 8, 9, 3, "#7a5a3a");
	p.ellipse(11, 9.5, 2, 1.6, "#7a5a3a");
	p.rect(2, 11, 11, 1, "#3a2a1a");
	p.set(4, 4, "#5a3a20").set(6, 6, "#5a3a20");
	p.outline("#2a1a10");
	return p;
};

const urchinPix = (frame: number): Pix => {
	const p = new Pix(16, 16);
	for (let i = 0; i < 12; i++) {
		const a = (i * Math.PI) / 6 + (frame % 2) * 0.14;
		p.line(
			8 + Math.cos(a) * 4,
			8.6 + Math.sin(a) * 4,
			8 + Math.cos(a) * 7,
			8.6 + Math.sin(a) * 7,
			"#b07ad8",
		);
	}
	p.ellipse(8, 8.6, 4.6, 4.2, shade("#8a4aa8", "#6a2a88", "#d0a0f0"));
	p.outline("#2a1030");
	return p;
};

const makeBobber = (): Sprite => {
	const p = new Pix(9, 13);
	p.rect(4, 0, 1, 4, "#3a2a1a");
	p.ellipse(4.5, 7.5, 3.4, 3.6, (_nx, ny) =>
		ny < -0.05 ? "#e8402a" : ny < 0.25 ? "#ffffff" : "#d8e0f0",
	);
	p.set(3, 5, "#ff9a8a");
	p.outline("#2a1a1a");
	return sprite(p, 4.5, 8);
};

// ───────── 火山 ─────────

const makeFireRock = (frame: number): Sprite => {
	const p = new Pix(16, 16);
	const glow = frame % 2 === 0 ? "#ffb03a" : "#ffe070";
	p.ellipse(8, 8.4, 5.6, 5.2, shade("#5a2a24", "#3a1614", "#8a4a3a"));
	p.line(4, 7, 7, 9, glow).line(7, 9, 10, 6, glow).line(7, 9, 8, 12, glow);
	p.set(11, 10, glow);
	// ふちが 赤く 光る
	for (let y = 0; y < 16; y++)
		for (let x = 0; x < 16; x++) {
			if (!p.get(x, y)) continue;
			const edge = !p.get(x - 1, y) || !p.get(x, y - 1);
			if (edge) p.set(x, y, frame % 2 === 0 ? "#e8402a" : "#ff6a3a");
		}
	p.outline("#1a0606");
	return sprite(p, 8, 8);
};

/** 手前の 大きな 火山（火口は 上の まんなか (100, 4)） */
const makeVolcano = (): HTMLCanvasElement => {
	const w = 200;
	const h = 100;
	const p = new Pix(w, h);
	p.poly(
		[
			[0, h],
			[82, 5],
			[118, 5],
			[w, h],
		],
		"#4a2230",
	);
	// 右がわの かげ
	p.poly(
		[
			[100, 5],
			[118, 5],
			[w, h],
			[128, h],
		],
		"#3a1826",
	);
	// 岩の すじ
	for (let i = 0; i < 9; i++) {
		const x = 30 + i * 18;
		const y0 = 40 + ((i * 37) % 30);
		p.line(x, y0, x + 6, y0 + 10, "#5a2c3a");
	}
	// 流れる 溶岩
	const lava = (x0: number, len: number, sway: number) => {
		for (let y = 6; y < len; y++) {
			const x = Math.round(x0 + Math.sin(y * 0.15) * sway + (y - 6) * 0.08);
			p.set(x, y, "#c8401a").set(x + 1, y, y < 20 ? "#ff7a3a" : "#a8301a");
		}
	};
	lava(92, 46, 1.5);
	lava(108, 30, 2);
	// 火口
	p.rect(84, 3, 32, 3, "#ff7a3a");
	p.rect(88, 2, 24, 2, "#ffd060");
	p.line(82, 6, 118, 6, "#2a1018");
	p.outline("#24101a");
	return p.canvas();
};

// ───────── リズム（いせき） ─────────

const GLYPH: Record<"A" | "B", string[]> = {
	A: [".##.", "#..#", "####", "#..#", "#..#"],
	B: ["###.", "#..#", "###.", "#..#", "###."],
};

const makeNote = (
	body: string,
	sh: string,
	hi: string,
	ol: string,
	g: "A" | "B",
): Sprite => {
	const p = new Pix(20, 20);
	p.ellipse(10, 10, 8, 8, shade(body, sh, hi));
	p.ellipse(10, 10, 5.2, 5.2, (nx, ny) => (nx + ny > 0.4 ? sh : body));
	p.pattern(GLYPH[g], { "#": ol }, 8, 8);
	p.pattern(GLYPH[g], { "#": "#ffffff" }, 8, 7);
	p.outline(ol);
	return sprite(p, 10, 10);
};

/** 判定の わく（輪っか） */
const makeRing = (c: string, hi: string): Sprite => {
	const p = new Pix(24, 24);
	p.ellipse(12, 12, 10.5, 10.5, (nx, ny) => {
		const d = nx * nx + ny * ny;
		if (d < 0.62) return null;
		return ny < -0.2 ? hi : c;
	});
	p.outline("#101824");
	return sprite(p, 12, 12);
};

// ───────── まとめ ─────────

const build = () => {
	const fishSil = (p: Pix): Sprite =>
		sprite(p.silhouette("#0e2a48"), p.w / 2, p.h / 2);
	const fishSet = (kind: FishKind) => {
		const ps = [fishPix(kind, 0), fishPix(kind, 1)];
		return {
			img: ps.map((p) => sprite(p, p.w / 2, p.h / 2)),
			sil: ps.map(fishSil),
		};
	};
	const boot = bootPix();
	const urchin = [urchinPix(0), urchinPix(1)];
	return {
		fluff: [fluffPix(0), fluffPix(0.26)].map((p) =>
			sprite(p, p.w / 2, p.w / 2),
		),
		sled: makeSled(),
		snowman: makeSnowman(),
		ramp: makeRamp(),
		pine: makePine(),
		fish: {
			small: fishSet("small"),
			mid: fishSet("mid"),
			big: fishSet("big"),
			gold: fishSet("gold"),
		} as Record<FishKind, { img: Sprite[]; sil: Sprite[] }>,
		boot: sprite(boot, 7, 7),
		bootSil: fishSil(boot),
		urchin: urchin.map((p) => sprite(p, 8, 8)),
		urchinSil: urchin.map(fishSil),
		bobber: makeBobber(),
		fireRock: [makeFireRock(0), makeFireRock(1)],
		volcano: makeVolcano(),
		noteA: makeNote("#4fd8c4", "#2a9a8e", "#c8fff4", "#0e3a40", "A"),
		noteB: makeNote("#ff8a4a", "#d0582a", "#ffd8b0", "#4a1a0a", "B"),
		ringA: makeRing("#4fd8c4", "#c8fff4"),
		ringB: makeRing("#ff8a4a", "#ffd8b0"),
	};
};

let _art: ReturnType<typeof build> | null = null;
export const mgArt = (): ReturnType<typeof build> => {
	_art ??= build();
	return _art;
};

// ───────── エリア地図の アイコン（16×16） ─────────

export type IconKind = "watage" | "tsuri" | "sori" | "kazan" | "taiko";

const makeIcon = (kind: IconKind): Sprite => {
	const p = new Pix(16, 16);
	switch (kind) {
		case "watage": {
			// たんぽぽの わたげ
			p.line(8, 9, 8, 15, "#3e9c4a");
			p.set(9, 13, "#6fd36a").set(10, 12, "#6fd36a").set(7, 14, "#6fd36a");
			p.ellipse(8, 6, 5.2, 5.2, (nx, ny) =>
				nx * 0.5 + ny * 0.8 > 0.55 ? "#dfe8f8" : "#ffffff",
			);
			for (let i = 0; i < 8; i++) {
				const a = (i * Math.PI) / 4 + 0.3;
				p.line(
					7.5 + Math.cos(a) * 1.2,
					5.5 + Math.sin(a) * 1.2,
					7.5 + Math.cos(a) * 4,
					5.5 + Math.sin(a) * 4,
					"#c8d6ee",
				);
			}
			p.rect(7, 5, 2, 2, "#c8b890");
			p.outline("#2a3a66");
			break;
		}
		case "tsuri": {
			// うきと さかな
			p.rect(0, 7, 16, 1, "#8fd0ff");
			p.rect(5, 1, 1, 3, "#3a2a1a");
			p.ellipse(5.5, 5.5, 2.6, 2.6, (_nx, ny) =>
				ny < 0 ? "#e8402a" : "#ffffff",
			);
			p.poly(
				[
					[4, 12],
					[0.5, 9.5],
					[0.5, 14.5],
				],
				"#e04a3a",
			);
			p.ellipse(9, 12, 5, 3.2, shade("#ff8a6a", "#d05a40", "#ffd0c0"));
			p.set(12, 11, "#1c1020");
			p.outline("#14203a");
			break;
		}
		case "sori": {
			// そり
			p.ellipse(8, 14, 8, 3, "#ffffff");
			p.rect(2, 7, 11, 3, "#e05a3a");
			p.rect(2, 7, 11, 1, "#ff9a7a");
			p.rect(13, 5, 2, 5, "#e05a3a");
			p.rect(4, 10, 2, 2, "#8a5228").rect(10, 10, 2, 2, "#8a5228");
			p.line(1, 12, 14, 12, "#c3c8d6");
			p.set(15, 11, "#c3c8d6").set(15, 10, "#c3c8d6");
			p.outline("#2a1a20");
			break;
		}
		case "kazan": {
			// 火山と ふきだす 火
			p.poly(
				[
					[0, 16],
					[6, 7],
					[10, 7],
					[16, 16],
				],
				"#6a3040",
			);
			p.poly(
				[
					[8, 7],
					[10, 7],
					[16, 16],
					[11, 16],
				],
				"#4a2030",
			);
			p.rect(6, 6, 4, 2, "#ff7a3a");
			p.line(7, 8, 6, 12, "#ff7a3a");
			p.ellipse(8, 3, 2.4, 2.4, "#ffb03a");
			p.set(8, 2, "#fff3a8");
			p.set(4, 1, "#ff7a3a").set(12, 2, "#ff7a3a");
			p.outline("#24101a");
			break;
		}
		case "taiko": {
			// おと玉
			p.ellipse(8, 8, 6.6, 6.6, shade("#4fd8c4", "#2a9a8e", "#c8fff4"));
			p.pattern(GLYPH.A, { "#": "#ffffff" }, 6, 5);
			p.poly(starPoints(13, 3, 3, 1.4), "#ffe14d");
			p.outline("#0e3a40");
			break;
		}
	}
	return sprite(p, 8, 8);
};

const iconCache = new Map<IconKind, Sprite>();
export const mgIcon = (kind: IconKind): Sprite => {
	let s = iconCache.get(kind);
	if (!s) {
		s = makeIcon(kind);
		iconCache.set(kind, s);
	}
	return s;
};
