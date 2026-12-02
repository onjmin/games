// 地図画面のエリアごとの見た目：点の場所・道の曲がり方・地形と飾り。
// 点の並びは main.ts の nodesOf と同じ（0〜2ステージ・3ボス・4ミニゲーム・5おまけ・6剣士・7黒幕）。
// 下の真ん中（y150〜174）は点の説明の箱、上は左にコピー・真ん中にエリアの帯があるので、点は y40〜142 に置く。

import { H, W } from "./consts";

export const AREA_NAME = [
	"BREEZY MEADOW",
	"SEASIDE CAPE",
	"POWDER PEAK",
	"ROARING VOLCANO",
	"STARFALL RUINS",
];

export interface AreaLook {
	/** 点の場所 [x, y] */
	pts: [number, number][];
	/** 道のふくらみ（LINKS と同じ順。+で上へ、-で下へ） */
	bend: number[];
	/** 道の色（ふち・中） */
	road: [string, string];
}

export const LOOKS: AreaLook[] = [
	// 草原：なだらかな丘を左から右へ
	{
		pts: [
			[44, 126],
			[108, 104],
			[174, 120],
			[270, 98],
			[86, 146],
			[222, 66],
			[146, 56],
			[292, 52],
		],
		bend: [10, -8, 10, -4, 8, 8, 6],
		road: ["#8a6a3a", "#d8b878"],
	},
	// 岬：浜辺から島をつたって沖の島へ。おまけは灯台の崖の上
	{
		pts: [
			[36, 114],
			[94, 132],
			[152, 108],
			[262, 126],
			[40, 146],
			[200, 64],
			[118, 60],
			[296, 70],
		],
		bend: [-8, 10, -12, 4, 6, 6, 8],
		road: ["#9a7a48", "#f0dca0"],
	},
	// 雪山：ふもとから頂上へジグザグに登る
	{
		pts: [
			[38, 140],
			[104, 118],
			[156, 88],
			[244, 52],
			[30, 102],
			[210, 116],
			[102, 64],
			[292, 76],
		],
		bend: [8, -10, 10, 6, -6, 8, -6],
		road: ["#6a7a9a", "#f4f8ff"],
	},
	// 火山：すそから火口へぐるっと登る。ミニゲームは温泉
	{
		pts: [
			[38, 138],
			[118, 132],
			[112, 92],
			[170, 52],
			[262, 142],
			[236, 98],
			[44, 80],
			[290, 50],
		],
		bend: [-6, 12, -10, -8, -8, 10, 6],
		road: ["#3a2420", "#7a5040"],
	},
	// 遺跡：石段をのぼって神殿の上へ
	{
		pts: [
			[38, 140],
			[94, 116],
			[150, 96],
			[236, 70],
			[206, 142],
			[278, 118],
			[110, 56],
			[290, 40],
		],
		bend: [6, -6, 8, -8, -8, 8, 4],
		road: ["#4a4660", "#a8a3b8"],
	},
];

const hash = (n: number): number => {
	const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
	return s - Math.floor(s);
};

const blob = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	rx: number,
	ry: number,
	col: string,
): void => {
	c.fillStyle = col;
	c.beginPath();
	c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
	c.fill();
};

const poly = (
	c: CanvasRenderingContext2D,
	pts: number[][],
	col: string,
): void => {
	c.fillStyle = col;
	c.beginPath();
	c.moveTo(pts[0][0], pts[0][1]);
	for (const [x, y] of pts.slice(1)) c.lineTo(x, y);
	c.closePath();
	c.fill();
};

/** 下から y の高さまで、曲線でつないだ地面 */
const hill = (c: CanvasRenderingContext2D, ys: number[], col: string): void => {
	c.fillStyle = col;
	c.beginPath();
	c.moveTo(0, H);
	const step = W / (ys.length - 1);
	c.lineTo(0, ys[0]);
	for (let i = 1; i < ys.length; i++) {
		const x0 = (i - 1) * step;
		const x1 = i * step;
		c.quadraticCurveTo(x0 + step / 2, (ys[i - 1] + ys[i]) / 2 - 6, x1, ys[i]);
	}
	c.lineTo(W, H);
	c.fill();
};

const tree = (c: CanvasRenderingContext2D, x: number, y: number): void => {
	c.fillStyle = "#6a4a2a";
	c.fillRect(x - 1, y - 6, 3, 7);
	blob(c, x, y - 10, 7, 6, "#2e8a4a");
	blob(c, x - 2, y - 12, 4, 3, "#4ab866");
};

const palm = (c: CanvasRenderingContext2D, x: number, y: number): void => {
	c.strokeStyle = "#8a6a3a";
	c.lineWidth = 2;
	c.beginPath();
	c.moveTo(x, y);
	c.quadraticCurveTo(x + 4, y - 8, x + 2, y - 16);
	c.stroke();
	c.fillStyle = "#3aa85a";
	for (const d of [-1, 1]) {
		c.beginPath();
		c.moveTo(x + 2, y - 16);
		c.quadraticCurveTo(x + 2 + d * 8, y - 22, x + 2 + d * 12, y - 12);
		c.quadraticCurveTo(x + 2 + d * 6, y - 17, x + 2, y - 15);
		c.fill();
	}
};

const pine = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	s = 1,
): void => {
	c.fillStyle = "#5a3a2a";
	c.fillRect(x - 1, y - 3 * s, 2, 3 * s);
	poly(
		c,
		[
			[x, y - 16 * s],
			[x + 6 * s, y - 3 * s],
			[x - 6 * s, y - 3 * s],
		],
		"#2a6a5a",
	);
	poly(
		c,
		[
			[x, y - 16 * s],
			[x + 3 * s, y - 10 * s],
			[x - 3 * s, y - 10 * s],
		],
		"#ffffff",
	);
};

const pillar = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	h: number,
	broken = false,
): void => {
	c.fillStyle = "#5a5670";
	c.fillRect(x - 4, y - h, 8, h);
	c.fillStyle = "#8a86a0";
	c.fillRect(x - 3, y - h, 2, h);
	c.fillStyle = "#6a6680";
	c.fillRect(x - 5, y - 2, 10, 2);
	if (broken) {
		poly(
			c,
			[
				[x - 5, y - h],
				[x + 5, y - h],
				[x + 5, y - h - 3],
				[x + 1, y - h + 1],
				[x - 2, y - h - 4],
			],
			"#5a5670",
		);
	} else c.fillRect(x - 5, y - h - 2, 10, 3);
};

// ───────── エリアごとの地形 ─────────

const meadow = (c: CanvasRenderingContext2D, t: number): void => {
	hill(c, [96, 80, 92, 74, 88, 70, 84], "#9ad888");
	hill(c, [128, 112, 102, 112, 122, 108, 96, 86], "#6cc46a");
	// 川
	c.fillStyle = "#5ab0e8";
	c.beginPath();
	c.moveTo(196, H);
	c.quadraticCurveTo(206, 150, 236, 132);
	c.quadraticCurveTo(262, 118, W, 116);
	c.lineTo(W, 124);
	c.quadraticCurveTo(268, 128, 246, 140);
	c.quadraticCurveTo(220, 156, 214, H);
	c.fill();
	c.fillStyle = "#bfe8ff";
	for (let i = 0; i < 4; i++) {
		const k = (t * 0.01 + i / 4) % 1;
		c.fillRect(Math.round(206 + k * 100), Math.round(150 - k * 30), 3, 1);
	}
	for (const [x, y] of [
		[20, 110],
		[70, 98],
		[136, 92],
		[196, 98],
		[246, 82],
		[310, 92],
		[8, 150],
		[150, 150],
	])
		tree(c, x, y);
	// 花
	for (let i = 0; i < 24; i++) {
		const x = Math.floor(hash(i) * W);
		const y = 118 + Math.floor(hash(i + 9) * 56);
		c.fillStyle = i % 3 ? "#ffe14d" : "#ff8ab0";
		c.fillRect(x, y, 2, 2);
	}
};

const cove = (c: CanvasRenderingContext2D, t: number): void => {
	// 海
	c.fillStyle = "#2a86c8";
	c.fillRect(0, 96, W, H - 96);
	c.fillStyle = "#4aa8e0";
	c.fillRect(0, 96, W, 6);
	for (let i = 0; i < 18; i++) {
		const x = (hash(i) * W + t * 0.2 * (i % 2 ? 1 : -1) + W) % W;
		const y = 104 + Math.floor(hash(i + 7) * 72);
		c.fillStyle = "#9ad8ff";
		c.fillRect(Math.round(x), y, 5, 1);
	}
	// 浜辺（左）
	c.fillStyle = "#e8d29a";
	c.beginPath();
	c.moveTo(0, 96);
	c.quadraticCurveTo(90, 100, 118, 136);
	c.quadraticCurveTo(110, 160, 60, H);
	c.lineTo(0, H);
	c.fill();
	c.fillStyle = "#ffffffaa";
	c.fillRect(0, 96, 70, 1);
	// 島
	const isle = (x: number, y: number, rx: number) => {
		const bob = Math.sin(t * 0.04 + x) * 0.5;
		blob(c, x, y + 4, rx + 3, 7, "#ffffff88");
		blob(c, x, y + 2 + bob, rx, 6, "#e8d29a");
		blob(c, x, y + bob, rx - 4, 4, "#6cc46a");
	};
	isle(152, 110, 22);
	isle(262, 128, 32);
	// 崖と灯台（おまけ）
	poly(
		c,
		[
			[172, 96],
			[184, 70],
			[222, 66],
			[236, 96],
		],
		"#a8885a",
	);
	poly(
		c,
		[
			[184, 70],
			[222, 66],
			[220, 72],
			[186, 76],
		],
		"#6cc46a",
	);
	c.fillStyle = "#ffffff";
	c.fillRect(186, 40, 8, 28);
	c.fillStyle = "#e84a4a";
	c.fillRect(186, 46, 8, 4);
	c.fillRect(186, 56, 8, 4);
	c.fillStyle = "#14112a";
	c.fillRect(185, 36, 10, 4);
	if (Math.floor(t / 20) % 2) {
		poly(
			c,
			[
				[190, 38],
				[140, 28],
				[140, 46],
			],
			"#ffe14d55",
		);
	}
	// 遠くの岬（剣士・黒幕）
	poly(
		c,
		[
			[96, 96],
			[110, 66],
			[130, 64],
			[146, 96],
		],
		"#8a7a5a",
	);
	poly(
		c,
		[
			[276, 96],
			[288, 76],
			[310, 74],
			[W, 96],
		],
		"#6a5a4a",
	);
	palm(c, 16, 118);
	palm(c, 64, 108);
	palm(c, 274, 124);
};

const snow = (c: CanvasRenderingContext2D, t: number): void => {
	// 遠くの山
	poly(
		c,
		[
			[0, 110],
			[60, 54],
			[110, 90],
			[170, 40],
			[230, 80],
			[290, 30],
			[W, 50],
			[W, H],
			[0, H],
		],
		"#b8c8e8",
	);
	// 登る山
	poly(
		c,
		[
			[0, 150],
			[90, 124],
			[150, 96],
			[244, 58],
			[300, 86],
			[W, 96],
			[W, H],
			[0, H],
		],
		"#e9f3ff",
	);
	poly(
		c,
		[
			[244, 58],
			[300, 86],
			[W, 96],
			[W, H],
			[250, H],
			[270, 110],
		],
		"#c8d8f0",
	);
	// 洞くつ（おまけ）
	blob(c, 210, 122, 12, 9, "#5a6a8a");
	blob(c, 210, 124, 9, 7, "#14112a");
	// 旗（頂上）
	c.fillStyle = "#14112a";
	c.fillRect(262, 34, 1, 26);
	const f = Math.floor(t / 10) % 2;
	poly(
		c,
		[
			[263, 34],
			[274, 37 + f],
			[263, 41],
		],
		"#e84a4a",
	);
	for (const [x, y, s] of [
		[14, 150, 1],
		[60, 140, 1.2],
		[132, 112, 1],
		[180, 104, 0.9],
		[168, 150, 1.3],
		[290, 140, 1.2],
		[12, 112, 0.8],
	])
		pine(c, x, y, s);
	// 雪
	c.fillStyle = "#ffffff";
	for (let i = 0; i < 40; i++) {
		const x = (hash(i) * W + Math.sin(t * 0.03 + i) * 6 + t * 0.2) % W;
		const y = (hash(i + 40) * H + t * (0.4 + hash(i + 80) * 0.4)) % H;
		c.fillRect(Math.round(x), Math.round(y), 1, 1);
	}
};

const volcano = (c: CanvasRenderingContext2D, t: number): void => {
	hill(c, [120, 116, 124, 118, 126, 120], "#5a3a32");
	// 大きな火山
	poly(
		c,
		[
			[20, H],
			[140, 56],
			[200, 56],
			[310, H],
		],
		"#6a4a3e",
	);
	poly(
		c,
		[
			[170, 56],
			[200, 56],
			[310, H],
			[230, H],
		],
		"#4a302a",
	);
	// 火口
	const g = 0.6 + Math.sin(t * 0.08) * 0.3;
	blob(c, 170, 56, 30, 5, "#2a1814");
	blob(c, 170, 56, 24, 3, `rgba(255,110,40,${g})`);
	// 溶岩の川
	c.strokeStyle = "#ff7a3d";
	c.lineWidth = 3;
	c.beginPath();
	c.moveTo(188, 60);
	c.quadraticCurveTo(206, 96, 196, 124);
	c.quadraticCurveTo(188, 150, 214, H);
	c.stroke();
	c.strokeStyle = "#ffd84a";
	c.lineWidth = 1;
	c.stroke();
	// 煙
	for (let i = 0; i < 5; i++) {
		const k = (t * 0.006 + i / 5) % 1;
		blob(
			c,
			170 + Math.sin(k * 6 + i) * 8 + k * 30,
			50 - k * 40,
			4 + k * 10,
			3 + k * 7,
			`rgba(60,40,48,${0.7 - k * 0.6})`,
		);
	}
	// 温泉（ミニゲーム）
	blob(c, 262, 150, 20, 7, "#3a2420");
	blob(c, 262, 150, 16, 5, "#7ad8e8");
	c.fillStyle = "#ffffff88";
	for (let i = 0; i < 3; i++) {
		const k = (t * 0.02 + i / 3) % 1;
		c.fillRect(252 + i * 8, Math.round(144 - k * 12), 2, 3);
	}
	// 黒い岩
	for (const [x, y] of [
		[14, 120],
		[78, 150],
		[226, 124],
		[300, 140],
		[150, 160],
	]) {
		blob(c, x, y, 7, 5, "#2a1c1c");
		blob(c, x - 2, y - 2, 3, 2, "#4a3434");
	}
	// 火の粉
	for (let i = 0; i < 14; i++) {
		const k = (t * 0.01 + hash(i)) % 1;
		c.fillStyle = i % 2 ? "#ff7a3d" : "#ffd84a";
		c.fillRect(Math.round(hash(i + 3) * W), Math.round(H - k * 120), 1, 1);
	}
};

const ruins = (c: CanvasRenderingContext2D, t: number): void => {
	hill(c, [124, 118, 128, 120, 126, 116], "#3a3650");
	// 石段の神殿
	const steps = [
		[178, 142, 140],
		[192, 118, 112],
		[206, 96, 84],
		[218, 76, 60],
	];
	for (const [x, y, w] of steps) {
		c.fillStyle = "#5a5670";
		c.fillRect(x, y, w, H - y);
		c.fillStyle = "#7a7690";
		c.fillRect(x, y, w, 2);
	}
	// 神殿の柱と屋根（ボス）
	pillar(c, 222, 76, 18);
	pillar(c, 250, 76, 18);
	poly(
		c,
		[
			[214, 58],
			[236, 46],
			[258, 58],
		],
		"#6a6680",
	);
	// こわれた柱
	for (const [x, y, h, b] of [
		[18, 128, 22, true],
		[64, 118, 30, false],
		[128, 112, 16, true],
		[168, 132, 26, false],
		[306, 108, 20, true],
	] as [number, number, number, boolean][])
		pillar(c, x, y, h, b);
	// 浮かぶ灯り
	for (let i = 0; i < 6; i++) {
		const x = 20 + i * 54 + Math.sin(t * 0.02 + i) * 4;
		const y = 30 + hash(i) * 50 + Math.sin(t * 0.04 + i * 2) * 3;
		blob(c, x, y, 3, 3, "#ffe14d44");
		c.fillStyle = "#fff4c8";
		c.fillRect(Math.round(x), Math.round(y), 1, 1);
	}
};

const LANDS = [meadow, cove, snow, volcano, ruins];

/** エリアの地形と飾り（空は描いたあと） */
export const drawLand = (
	c: CanvasRenderingContext2D,
	a: number,
	t: number,
): void => {
	LANDS[a](c, t);
};
