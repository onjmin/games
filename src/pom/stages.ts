// 5つの エリア。1つの エリアは ステージ 3つ＋おまけ＋ミニゲーム＋ボス。
// 地図の 文字は level.ts の 先頭、部屋の 中身は area1〜5.ts、設計の ねらいは STAGES.md。
// 名前は 画面に 出さない（地図は アイコンと 色だけ）。

import * as A1 from "./area1";
import * as A2 from "./area2";
import * as A3 from "./area3";
import * as A4 from "./area4";
import * as A5 from "./area5";
import { BOSS_ROOM, type BossKind } from "./bosses";
import type { RoomDef } from "./level";
import type { GameKind } from "./minigames";

export type BgmKey = "meadow" | "cove" | "snow" | "volcano" | "ruins";

export type StageKind = "stage" | "ex" | "boss";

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
	boss?: BossKind;
	bossHp?: number;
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
	},
];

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
			rooms,
		})),
		ex: { ...base, id: `${n}-ex`, kind: "ex", rooms: s.ex },
		boss: {
			...base,
			id: `${n}-boss`,
			kind: "boss",
			rooms: [s.gate, BOSS_ROOM[s.boss]],
			boss: s.boss,
			bossHp: s.bossHp,
		},
		game: s.game,
	};
});

/** ぜんぶの ステージ（エリア順・ステージ→おまけ→ボス） */
export const ALL_STAGES: StageDef[] = AREAS.flatMap((a) => [
	...a.stages,
	a.ex,
	a.boss,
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
