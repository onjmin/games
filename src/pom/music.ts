// BGM（手書きの オリジナル MML。既存の 曲の 旋律は 借りていない）。@onjmin/dtm の playMML で 鳴らす。
//
// 書きかたは unj-reze の bgm-library.ts と 同じ：1小節＝192ステップ・4/4。bars は 小節ごとに 空白で 区切り、
// 小節の 頭で 必ず o（オクターブ）を 書き直す。どの トラックも 同じ 小節数ぴったりに する
// （dtm の ループは いちばん 最後に 鳴り終わる 音で 折り返す。ベースを 最後の 小節線まで 鳴らしておく）。

interface Track {
	/** GM の 楽器名（#t<n>inst=） */
	inst: string;
	/** ベロシティ 0-127 */
	v: number;
	bars: string[];
}

interface Song {
	tempo: number;
	/** 楽器の まとめ（dtm の INSTRUMENT_PRESETS） */
	inst: string;
	drum?: string;
	volume: number;
	tracks: Track[];
}

const build = ({ tempo, inst, drum, volume, tracks }: Song): string => {
	const decl = [
		`#inst=${inst}`,
		...(drum ? [`#drum=${drum}`] : []),
		`#volume=${volume}`,
		"#mode=simple",
		...tracks.map((t, i) => `#t${i}inst=${t.inst}`),
	].join("");
	const body = tracks
		.map((t, i) => `@${i}t${tempo}v${t.v}${t.bars.join(" ")};`)
		.join("");
	return `${decl};${body}#end;`;
};

/** ルートと オクターブ上を 8分で 行き来する ベース（1小節）。half を わたすと 前半・後半で かえる */
const bass = (a: string, b = a): string => {
	const half = (n: string) => {
		const [, note, oct] = /^([a-g][+-]?)(\d)$/.exec(n) ?? ["", "c", "2"];
		const lo = `o${oct}${note}8`;
		const hi = `o${Number(oct) + 1}${note}8`;
		return `${lo}${hi}${lo}${hi}`;
	};
	return half(a) + half(b);
};

/**
 * そよかぜ そうげん — ト長調・150BPM・16小節（約26秒で 一周）。はずむ 8分の 旋律。
 * G | Em | C | D | G | Em | Am7 D | G ‖ C | D | Bm | Em | Am | C | D | D7（頭の G へ もどる）
 */
const MEADOW_BGM = build({
	tempo: 150,
	inst: "retro_game",
	drum: "8beat",
	volume: 30,
	tracks: [
		{
			inst: "Lead 1 (square)",
			v: 96,
			bars: [
				"o5d8g8b8g8a4g4",
				"o5e8g8b8g8o6c4o5b4",
				"o5c8e8g8e8a8g8e4",
				"o5d8f+8a8o6d8o5a4r4",
				"o5d8g8b8g8o6d4o5b4",
				"o5e8g8b8o6e8d8o5b8g4",
				"o5a8o6c8e8o5a8f+8a8o6d4",
				"o5b4a8b8g2",
				"o5e4g8e8o6c4o5g4",
				"o5f+4a8f+8o6d4o5a4",
				"o5d8f+8b8o6d8c+8o5b8a4",
				"o5g8e8b4g8e8b4",
				"o5a4o6c8o5a8o6e4c4",
				"o6e8d8c8o5b8o6c4o5g4",
				"o5a4b8a8f+4d4",
				"o5f+8a8o6c8o5a8f+8d8r4",
			],
		},
		{
			inst: "Clavinet",
			v: 64,
			bars: [
				"o4b2o5d2",
				"o4b2g2",
				"o4e2g2",
				"o4f+2a2",
				"o4g2b2",
				"o4g2b2",
				"o4g2f+2",
				"o4g1",
				"o4g2e2",
				"o4f+2a2",
				"o4f+2b2",
				"o4g2e2",
				"o4e2a2",
				"o4g2e2",
				"o4f+2a2",
				"o4f+2o5c2",
			],
		},
		{
			inst: "Synth Bass 1",
			v: 88,
			bars: [
				bass("g2"),
				bass("e2"),
				bass("c3"),
				bass("d3"),
				bass("g2"),
				bass("e2"),
				bass("a2", "d3"),
				bass("g2"),
				bass("c3"),
				bass("d3"),
				bass("b2"),
				bass("e2"),
				bass("a2"),
				bass("c3"),
				bass("d3"),
				bass("d3"),
			],
		},
	],
});

/**
 * しおかぜ みさき — ヘ長調・132BPM・8小節。スチールドラムの のんびり した 波の 歌。
 * F | Dm | B♭ | C | F | Dm | Gm C | F
 */
const COVE_BGM = build({
	tempo: 132,
	inst: "retro_game",
	drum: "bossa",
	volume: 30,
	tracks: [
		{
			inst: "Steel Drums",
			v: 100,
			bars: [
				"o5c8f8a8f8g8a8f4",
				"o5d8f8a8o6d8c8o5a8f4",
				"o5d8f8b-8f8o6d4c4",
				"o5c8e8g8o6c8o5b-4g4",
				"o5a8o6c8f8c8o5a8g8f4",
				"o5f8a8o6d8o5a8f8e8d4",
				"o5d8g8b-8g8e8g8o6c4",
				"o5a4g8a8f2",
			],
		},
		{
			inst: "Vibraphone",
			v: 58,
			bars: [
				"o4a2o5c2",
				"o4f2a2",
				"o4f2b-2",
				"o4e2g2",
				"o4a2o5c2",
				"o4f2a2",
				"o4g2e2",
				"o4f1",
			],
		},
		{
			inst: "Fretless Bass",
			v: 86,
			bars: [
				bass("f2"),
				bass("d2"),
				bass("b-1"),
				bass("c2"),
				bass("f2"),
				bass("d2"),
				bass("g1", "c2"),
				bass("f2"),
			],
		},
	],
});

/**
 * ふぶきの やま — イ短調・140BPM・8小節。オルゴールの つめたい 粒。
 * Am | F | G | E | Am | F | Dm E | Am
 */
const SNOW_BGM = build({
	tempo: 140,
	inst: "retro_game",
	drum: "light_backbeat",
	volume: 30,
	tracks: [
		{
			inst: "Music Box",
			v: 104,
			bars: [
				"o5e8a8o6c8o5a8e8a8o6c4",
				"o5f8a8o6c8o5a8o6d4c4",
				"o5g8b8o6d8o5b8o6d8e8d4",
				"o5g+4b4e2",
				"o6e8d8c8o5b8a8b8o6c4",
				"o6c8o5a8f8a8o6c4f4",
				"o5f8a8o6d8o5a8g+8b8o6e4",
				"o5a4.g+8a2",
			],
		},
		{
			inst: "Pizzicato Strings",
			v: 62,
			bars: [
				"o4e2a2",
				"o4f2a2",
				"o4g2b2",
				"o4g+2b2",
				"o4e2a2",
				"o4f2a2",
				"o4f2g+2",
				"o4e1",
			],
		},
		{
			inst: "Synth Bass 1",
			v: 84,
			bars: [
				bass("a2"),
				bass("f2"),
				bass("g2"),
				bass("e2"),
				bass("a2"),
				bass("f2"),
				bass("d2", "e2"),
				bass("a2"),
			],
		},
	],
});

/**
 * ほのおの やま — ニ短調・160BPM・8小節。ぎらぎらの のこぎり波。
 * Dm | B♭ | C | A | Dm | B♭ | Gm A | Dm
 */
const VOLCANO_BGM = build({
	tempo: 160,
	inst: "retro_game",
	drum: "16beat",
	volume: 30,
	tracks: [
		{
			inst: "Lead 2 (sawtooth)",
			v: 90,
			bars: [
				"o5d8a8f8a8d8a8f8a8",
				"o5d8b-8f8b-8o6d4c4",
				"o5e8g8o6c8o5g8o6e4d4",
				"o5c+4e4a4g4",
				"o6d8c8o5a8f8a8o6d8f4",
				"o6f8e8d8c8d4o5b-4",
				"o5g8b-8o6d8o5b-8a8c+8e4",
				"o5d2.r4",
			],
		},
		{
			inst: "Overdriven Guitar",
			v: 52,
			bars: [
				"o4f2a2",
				"o4f2b-2",
				"o4g2o5c2",
				"o4e2a2",
				"o4f2a2",
				"o4f2b-2",
				"o4g2a2",
				"o4d1",
			],
		},
		{
			inst: "Synth Bass 2",
			v: 94,
			bars: [
				bass("d2"),
				bass("b-1"),
				bass("c2"),
				bass("a1"),
				bass("d2"),
				bass("b-1"),
				bass("g1", "a1"),
				bass("d2"),
			],
		},
	],
});

/**
 * ふるい いせき — ホ短調（ときどき F）・120BPM・8小節。パンフルートの なぞめいた 旋律。
 * Em | F | Em | D | C | B | Am B | Em
 */
const RUINS_BGM = build({
	tempo: 120,
	inst: "retro_game",
	drum: "4beat",
	volume: 30,
	tracks: [
		{
			inst: "Pan Flute",
			v: 100,
			bars: [
				"o5e4g8b8a4g4",
				"o5f4a8o6c8o5b4a4",
				"o5g8a8b8o6e8d4o5b4",
				"o5a4f+8d8f+2",
				"o5e4g8o6c8o5b4g4",
				"o5f+4b8d+8f+2",
				"o5a8o6c8e8c8o5b8d+8f+4",
				"o5e2.r4",
			],
		},
		{
			inst: "Kalimba",
			v: 64,
			bars: [
				"o4g2b2",
				"o4a2o5c2",
				"o4g2b2",
				"o4f+2a2",
				"o4e2g2",
				"o4d+2f+2",
				"o4e2d+2",
				"o4e1",
			],
		},
		{
			inst: "Fretless Bass",
			v: 82,
			bars: [
				bass("e2"),
				bass("f2"),
				bass("e2"),
				bass("d2"),
				bass("c2"),
				bass("b1"),
				bass("a1", "b1"),
				bass("e2"),
			],
		},
	],
});

/** ステージの 曲 */
export const BGM = {
	meadow: MEADOW_BGM,
	cove: COVE_BGM,
	snow: SNOW_BGM,
	volcano: VOLCANO_BGM,
	ruins: RUINS_BGM,
};

/**
 * いわの おおおとこ — ホ短調・172BPM・8小節（約11秒で 一周）。せまる 8分の リフ。
 * Em | C | D | B7 | Em | C | Am B | B7（頭の Em へ もどる）
 */
export const BOSS_BGM = build({
	tempo: 172,
	inst: "retro_game",
	drum: "16beat",
	volume: 30,
	tracks: [
		{
			inst: "Lead 2 (sawtooth)",
			v: 92,
			bars: [
				"o5e8b8o6c8o5b8a8g8f+8g8",
				"o5e8g8o6c8e8d8c8o5b8o6c8",
				"o5d8a8o6c8o5a8g8f+8e8f+8",
				"o5d+4f+4b4a4",
				"o5e8b8o6c8o5b8a8g8f+8g8",
				"o6c8o5b8a8g8o6e4c4",
				"o5a8o6c8e8c8o5b8o6d+8f+8d+8",
				"o5b4.a8g8f+8d+4",
			],
		},
		{
			inst: "Lead 1 (square)",
			v: 60,
			bars: [
				"o4g2b2",
				"o4g2o5c2",
				"o4f+2a2",
				"o4f+2a2",
				"o4g2b2",
				"o4e2g2",
				"o4e2f+2",
				"o4d+1",
			],
		},
		{
			inst: "Synth Bass 2",
			v: 92,
			bars: [
				bass("e2"),
				bass("c2"),
				bass("d2"),
				bass("b1"),
				bass("e2"),
				bass("c2"),
				bass("a1", "b1"),
				bass("b1"),
			],
		},
	],
});
