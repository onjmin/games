// 5つの エリア。1つの エリアは ステージ 3つ＋おまけ＋ミニゲーム＋ボス。
// 地図の 文字は level.ts の 先頭、部屋の 中身は area1〜5.ts、設計の ねらいは STAGES.md。
// 名前は 画面に 出さない（地図は アイコンと 色だけ）。

import * as A1 from "./area1";
import * as A2 from "./area2";
import * as A3 from "./area3";
import * as A4 from "./area4";
import * as A5 from "./area5";
import { BOSS_ROOM, type BossKind } from "./bosses";
import { GIANT_ROOM, NOX_GATE } from "./giants";
import type { RoomDef } from "./level";
import type { GameKind } from "./minigames";
import {
	type AnyBossKind,
	type MidKind,
	RIVAL_ROAD,
	RIVAL_ROOM,
	RUSH_LOBBY,
} from "./rivals";

export type BgmKey = "meadow" | "cove" | "snow" | "volcano" | "ruins";

export type StageKind = "stage" | "ex" | "boss" | "rush";

export interface StageDef {
	/** セーブの かぎ（"1-1"・"1-ex"・"1-boss"） */
	id: string;
	/** 0〜4 */
	area: number;
	kind: StageKind;
	color: string;
	bgm: BgmKey;
	rooms: RoomDef[];
	/** ボスの しゅるいと 体力（ボスの ステージだけ） */
	boss?: AnyBossKind;
	bossHp?: number;
	/** 部屋ごとに ボスが いて、たおすと つぎの 部屋への 扉が 出る（ボスラッシュ・黒幕） */
	chain?: boolean;
}

export interface AreaDef {
	color: string;
	/** 地図の 地面の 色 */
	ground: string;
	bgm: BgmKey;
	/** ふつうの ステージ 3つ */
	stages: StageDef[];
	ex: StageDef;
	boss: StageDef;
	/** なぞの 剣士の 道場（エリア5だけ） */
	rival?: StageDef;
	/** 真の 黒幕（エリア5だけ） */
	final?: StageDef;
	game: GameKind;
}

interface AreaSrc {
	color: string;
	ground: string;
	bgm: BgmKey;
	stages: RoomDef[][];
	ex: RoomDef[];
	gate: RoomDef;
	boss: BossKind;
	bossHp: number;
	game: GameKind;
	/** 中ボス：[ステージ（0〜2）, 部屋, 左の 列, 床の 行, しゅるい]。列から 20マスは たいらな 床 */
	mids: [number, number, number, number, MidKind][];
	/** おまけの さいごに まつ 大きな ボス */
	giant?: "robo" | "roc";
	/** カゲポムが 遠くから のぞく：[ステージ（0〜2）, 部屋, ポムが こえる 列] */
	peek?: [number, number, number];
}

const SRC: AreaSrc[] = [
	{
		color: "#8ff0cf",
		ground: "#6cc46a",
		bgm: "meadow",
		stages: [A1.S1_1, A1.S1_2, A1.S1_3],
		ex: A1.S1_EX,
		gate: A1.S1_BOSS_GATE,
		boss: "kinoko",
		bossHp: 14,
		game: "watage",
		mids: [
			[1, 0, 100, 12, "mole"],
			[0, 0, 82, 7, "kenshi"],
		],
	},
	{
		color: "#7ad8ff",
		ground: "#e8d29a",
		bgm: "cove",
		stages: [A2.S2_1, A2.S2_2, A2.S2_3],
		ex: A2.S2_EX,
		gate: A2.S2_BOSS_GATE,
		boss: "kani",
		bossHp: 16,
		game: "tsuri",
		mids: [
			[0, 0, 54, 10, "hermit"],
			[2, 0, 80, 14, "kenshi"],
		],
		giant: "roc",
	},
	{
		color: "#d8f0ff",
		ground: "#e9f3ff",
		bgm: "snow",
		stages: [A3.S3_1, A3.S3_2, A3.S3_3],
		ex: A3.S3_EX,
		gate: A3.S3_BOSS_GATE,
		boss: "fubuki",
		bossHp: 18,
		game: "sori",
		mids: [
			[0, 0, 56, 12, "snowman"],
			[1, 0, 8, 12, "kenshi"],
		],
	},
	{
		color: "#ff9a5a",
		ground: "#8a5a4a",
		bgm: "volcano",
		stages: [A4.S4_1, A4.S4_2, A4.S4_3],
		ex: A4.S4_EX,
		gate: A4.S4_BOSS_GATE,
		boss: "magma",
		bossHp: 20,
		game: "kazan",
		mids: [
			[1, 0, 72, 12, "brazier"],
			[1, 0, 4, 12, "kenshi"],
		],
		peek: [0, 0, 30],
	},
	{
		color: "#c3c8d6",
		ground: "#a8a3b8",
		bgm: "ruins",
		stages: [A5.S5_1, A5.S5_2, A5.S5_3],
		ex: A5.S5_EX,
		gate: A5.S5_BOSS_GATE,
		boss: "goronga",
		bossHp: 24,
		game: "taiko",
		mids: [
			[2, 0, 72, 11, "tome"],
			[1, 2, 50, 12, "kenshi"],
		],
		giant: "robo",
		peek: [0, 0, 14],
	},
];

/**
 * 中ボスの 場所に 足場の 雲を おく（床から 2マス上）。地ひびき・ころがり・いっせんを よける ところ。
 * 剣士は まん中に 1つ、ほかは 左右に 1つずつ。空いている マス（.）だけ かえる
 */
const arenaClouds = (
	rows: string[],
	x: number,
	floor: number,
	kind: MidKind,
): string[] => {
	const out = [...rows];
	const ty = floor - 2;
	const cols =
		kind === "kenshi"
			? [x + 8, x + 9, x + 10, x + 11]
			: [x + 3, x + 4, x + 5, x + 14, x + 15, x + 16];
	const r = [...out[ty]];
	for (const c of cols) if (r[c] === ".") r[c] = "=";
	out[ty] = r.join("");
	return out;
};

const GIANT_HP = { robo: 34, roc: 28 } as const;

/** おまけの さいごの 部屋の ゴールの 星を、大きな ボスの 部屋への 扉に かえる（星の 下の 床に 立てる） */
const goalToDoor = (r: RoomDef): RoomDef => {
	const rows = [...r.rows];
	const ty = rows.findIndex((s) => s.includes("G"));
	const tx = rows[ty].indexOf("G");
	rows[ty] = `${rows[ty].slice(0, tx)}.${rows[ty].slice(tx + 1)}`;
	let dy = ty;
	while (dy + 1 < rows.length && ".oS".includes(rows[dy + 1][tx] ?? "#")) dy++;
	rows[dy] = `${rows[dy].slice(0, tx)}D${rows[dy].slice(tx + 1)}`;
	return { ...r, rows };
};

export const AREAS: AreaDef[] = SRC.map((s, area) => {
	const n = area + 1;
	const base = { area, color: s.color, bgm: s.bgm };
	return {
		color: s.color,
		ground: s.ground,
		bgm: s.bgm,
		stages: s.stages.map((rooms, i) => ({
			...base,
			id: `${n}-${i + 1}`,
			kind: "stage" as const,
			rooms: rooms.map((r, ri) => {
				const pk = s.peek;
				const peek = pk && pk[0] === i && pk[1] === ri ? pk[2] : undefined;
				const ms = s.mids.filter(([st, room]) => st === i && room === ri);
				if (!ms.length) return peek === undefined ? r : { ...r, peek };
				let rows = r.rows;
				for (const [, , x, y, kind] of ms) rows = arenaClouds(rows, x, y, kind);
				return {
					...r,
					rows,
					peek,
					mids: ms.map(([, , x, , kind]) => ({ x, kind })),
				};
			}),
		})),
		ex: {
			...base,
			id: `${n}-ex`,
			kind: "ex",
			rooms: s.giant
				? [
						...s.ex.slice(0, -1),
						goalToDoor(s.ex[s.ex.length - 1]),
						{
							...GIANT_ROOM[s.giant],
							bossKind: s.giant,
							bossHp: GIANT_HP[s.giant],
						},
					]
				: s.ex,
		},
		boss: {
			...base,
			id: `${n}-boss`,
			kind: "boss",
			rooms: [s.gate, BOSS_ROOM[s.boss]],
			boss: s.boss,
			bossHp: s.bossHp,
		},
		rival:
			area === SRC.length - 1
				? {
						...base,
						id: "rival",
						kind: "boss",
						color: "#d8343e",
						rooms: [...RIVAL_ROAD, RIVAL_ROOM.kenshi],
						boss: "kenshi",
						bossHp: 30,
					}
				: undefined,
		final:
			area === SRC.length - 1
				? {
						...base,
						id: "final",
						kind: "boss",
						color: "#5a2a9a",
						chain: true,
						rooms: [
							NOX_GATE,
							{
								...GIANT_ROOM.robo,
								bossKind: "robo",
								bossHp: 30,
								possessed: true,
							},
							// 黒い 光が ポムの 影から うみだした カゲポム
							{
								...RIVAL_ROOM.kage,
								bossKind: "kage",
								bossHp: 28,
								possessed: true,
							},
							{ ...GIANT_ROOM.nox, bossKind: "nox", bossHp: 40 },
						],
					}
				: undefined,
		game: s.game,
	};
});

/** ボスラッシュ：コピーを えらんで、ボスを 7体 つづけて たおす（さいごは カゲポム） */
export const RUSH: StageDef = {
	id: "rush",
	area: SRC.length - 1,
	kind: "rush",
	chain: true,
	color: "#b07aff",
	bgm: "ruins",
	rooms: [
		RUSH_LOBBY,
		...SRC.flatMap((s): RoomDef[] => [
			{ ...BOSS_ROOM[s.boss], bossKind: s.boss, bossHp: s.bossHp },
			...(s.giant
				? [
						{
							...GIANT_ROOM[s.giant],
							bossKind: s.giant,
							bossHp: GIANT_HP[s.giant],
						},
					]
				: []),
		]),
		{ ...RIVAL_ROOM.kenshi, bossKind: "kenshi", bossHp: 30 },
		{ ...RIVAL_ROOM.kage, bossKind: "kage", bossHp: 32 },
	],
};

/** ぜんぶの ステージ（エリア順・ステージ→おまけ→ボス） */
export const ALL_STAGES: StageDef[] = AREAS.flatMap((a) => [
	...a.stages,
	a.ex,
	a.boss,
	...(a.rival ? [a.rival] : []),
	...(a.final ? [a.final] : []),
]);

export const stageById = (id: string): StageDef | undefined =>
	ALL_STAGES.find((s) => s.id === id);

/** ステージの ひみつの たねの 場所（"部屋:列:行"） */
export const seedKeys = (st: StageDef): string[] =>
	st.rooms.flatMap((r, room) =>
		r.rows.flatMap((row, ty) =>
			[...row].flatMap((ch, tx) => (ch === "S" ? [`${room}:${tx}:${ty}`] : [])),
		),
	);
