// ステージの 地図。1文字＝1マス（16px）。
//
//   . 空        # 地面       X 石        = 雲（下から すりぬけ・上に 乗れる）
//   B ほしブロック（こわせる・すいこめる）   ^ トゲ
//   P はじまりの 位置   F 中間の 旗   D ボスの 部屋への 扉   K ボス
//   o 星のかけら（点）  a りんご（回復）
//   w ドングリン  f ヒノコ（ほのお）  c キリハ（ブーメラン）  s ピリリ（でんき）  g イガグリ
//
// 草原は 16行の 「かたまり」を 横に つないで 作る（かたまりの 中で 行の 長さが ちがっても 右を 空きで 埋める）。

import { type Sky, TILE } from "./art";
import { T } from "./consts";

export type RoomId = "stage" | "boss";

export interface Spawn {
	ch: string;
	tx: number;
	ty: number;
}

const TILE_OF: Record<string, number> = {
	"#": TILE.GROUND,
	X: TILE.STONE,
	"=": TILE.CLOUD,
	B: TILE.STAR,
	"^": TILE.SPIKE,
};

export class Level {
	readonly w: number;
	readonly h: number;
	readonly tiles: Uint8Array;
	readonly spawns: Spawn[] = [];

	constructor(
		rows: string[],
		readonly sky: Sky,
	) {
		this.h = rows.length;
		this.w = Math.max(...rows.map((r) => r.length));
		this.tiles = new Uint8Array(this.w * this.h);
		rows.forEach((row, ty) => {
			[...row].forEach((ch, tx) => {
				const t = TILE_OF[ch];
				if (t !== undefined) this.tiles[ty * this.w + tx] = t;
				else if (ch !== ".") this.spawns.push({ ch, tx, ty });
			});
		});
	}

	get pw(): number {
		return this.w * T;
	}
	get ph(): number {
		return this.h * T;
	}

	/** 左右と 上の 外は 石（出られない）、下の 外は 空（落ちる） */
	get(tx: number, ty: number): number {
		if (tx < 0 || tx >= this.w || ty < 0) return TILE.STONE;
		if (ty >= this.h) return TILE.EMPTY;
		return this.tiles[ty * this.w + tx];
	}

	set(tx: number, ty: number, v: number): void {
		if (tx >= 0 && tx < this.w && ty >= 0 && ty < this.h)
			this.tiles[ty * this.w + tx] = v;
	}

	solid(tx: number, ty: number): boolean {
		const t = this.get(tx, ty);
		return t === TILE.GROUND || t === TILE.STONE || t === TILE.STAR;
	}

	/** 上に 立てる（雲も 入る）。px で 聞く */
	standableAt(x: number, y: number): boolean {
		const tx = Math.floor(x / T);
		const ty = Math.floor(y / T);
		return this.solid(tx, ty) || this.get(tx, ty) === TILE.CLOUD;
	}
}

const join = (chunks: string[][]): string[] => {
	const rows: string[] = [];
	for (const chunk of chunks) {
		const w = Math.max(...chunk.map((r) => r.length));
		chunk.forEach((r, i) => {
			rows[i] = (rows[i] ?? "") + r.padEnd(w, ".");
		});
	}
	return rows;
};

const SKYROWS = (n: number) => Array.from({ length: n }, () => "");

// ───────── ステージ1「そよかぜ そうげん」 ─────────

const GROUND = "################################";

const CHUNKS: string[][] = [
	// はじまり：歩く・とぶ・すいこむ
	[
		...SKYROWS(9),
		"................o.o.o.......",
		"............................",
		"...............=======......",
		"..P........w..........w.....",
		GROUND.slice(0, 28),
		GROUND.slice(0, 28),
		GROUND.slice(0, 28),
	],
	// ほしブロックと ヒノコ・小さな 穴
	[
		...SKYROWS(9),
		"..........ooo.................",
		"..............................",
		".........BBBBB................",
		"....f.................f.......",
		"##############...#############",
		"##############...#############",
		"##############...#############",
	],
	// 高い 石の かべ：ふくらんで こえる
	[
		...SKYROWS(5),
		"...............o..............",
		"..............................",
		"..............XXX.............",
		"..........c...XXX.............",
		"..............XXX.......c.....",
		"..............XXX.............",
		"..............XXX.............",
		".....w........XXX.....w.......",
		GROUND.slice(0, 30),
		GROUND.slice(0, 30),
		GROUND.slice(0, 30),
	],
	// 大きな 穴と 雲
	[
		...SKYROWS(7),
		"..............c.............",
		"...........o....o...........",
		"............................",
		"..........===..===..........",
		"............................",
		".F..........................",
		"#######..............#######",
		"#######..............#######",
		"#######..............#######",
	],
	// ピリリと イガグリ
	[
		...SKYROWS(8),
		"...........g..................",
		"..............................",
		"..............................",
		".....................XX.......",
		"...s.......a.........XX...s...",
		GROUND.slice(0, 30),
		GROUND.slice(0, 30),
		GROUND.slice(0, 30),
	],
	// ほしブロックの かべ：こわすか すいこむ
	[
		"..............XX..........",
		"..............XX..........",
		"..............XX..........",
		"..............XX..........",
		"..............BB..........",
		"..............BB..........",
		"..............BB..........",
		"..............BB..........",
		"..............BB..........",
		"..............BB..........",
		"..............BB..........",
		"..............BB..........",
		"...F...w......BB.....f....",
		GROUND.slice(0, 26),
		GROUND.slice(0, 26),
		GROUND.slice(0, 26),
	],
	// 石の 階段と トゲ
	[
		...SKYROWS(7),
		"...................o............",
		"..............XXXX..............",
		"..............XXXX......c.......",
		"...........XX.XXXX..............",
		"........XX.XX.XXXX..............",
		".....w..XX.XX.XXXX^^^^^^.....w..",
		GROUND.slice(0, 32),
		GROUND.slice(0, 32),
		GROUND.slice(0, 32),
	],
	// ボスの 扉
	[
		...SKYROWS(12),
		"..F...a.....o.o..D......",
		GROUND.slice(0, 24),
		GROUND.slice(0, 24),
		GROUND.slice(0, 24),
	],
];

const BOSS_ROOM = [
	"XXXXXXXXXXXXXXXXXXXX",
	"X..................X",
	"X..................X",
	"X..................X",
	"X..................X",
	"X..................X",
	"X..................X",
	"X..===........===..X",
	"X..................X",
	"X..................X",
	"X.P............K...X",
	"XXXXXXXXXXXXXXXXXXXX",
];

/** 部屋を 新しく 作る（こわした ブロックも 元に もどる） */
export const makeLevel = (room: RoomId): Level =>
	room === "stage"
		? new Level(join(CHUNKS), "day")
		: new Level(BOSS_ROOM, "dusk");
