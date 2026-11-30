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
export const STAGE_BGM = build({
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
