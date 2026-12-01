// BGM（手書きの オリジナル。既存の 曲の 旋律は 借りていない）。@onjmin/dtm の playMML で 鳴らす。
// 書きかたは src/pom/music.ts と 同じ：1小節＝192ステップ・4/4。o4c＝真ん中の ド。小節は 空白で 区切る。
// 小節の 長さは checkBars()（開発用）で しらべられる。

interface Track {
	inst: string;
	v: number;
	bars: string[];
}

const build = (tempo: number, drum: string, tracks: Track[]): string => {
	const decl = [
		"#inst=retro_game",
		`#drum=${drum}`,
		"#volume=30",
		"#mode=simple",
		...tracks.map((t, i) => `#t${i}inst=${t.inst}`),
	].join("");
	const body = tracks
		.map((t, i) => `@${i}t${tempo}v${t.v}${t.bars.join(" ")};`)
		.join("");
	return `${decl};${body}#end;`;
};

/** 根音を 8分で オクターブ 跳ね（半小節ぶん） */
const oct = (root: string, lo = 2): string =>
	`o${lo}${root}8o${lo + 1}${root}8o${lo}${root}8o${lo + 1}${root}8`;
/** 16分の 分散和音（4音 × n 回） */
const arp = (notes: string, n: number): string => notes.repeat(n);

// ───────── 対戦 ─────────
// ニ短調・152BPM・16小節。「レ・レミ ファ ミレ」の 前のめりな 動機が くり返し、後半は B♭ → C → Am と 上へ ひらく。
// Dm | B♭ | C | A7 | Dm | B♭ | Gm A7 | Dm ‖ B♭ | C | Am | Dm | Gm | C | B♭ A7 | A7

const CH = {
	Dm: { r: "d", a: "o4d16f16a16o5d16" },
	Bb: { r: "b-", a: "o3b-16o4d16f16b-16" },
	C: { r: "c", a: "o4c16e16g16o5c16" },
	A7: { r: "a", a: "o4c+16e16g16a16" },
	Gm: { r: "g", a: "o3g16b-16o4d16g16" },
	Am: { r: "a", a: "o3a16o4c16e16a16" },
};
type C = keyof typeof CH;
const BATTLE_CHORDS: C[][] = [
	["Dm"],
	["Bb"],
	["C"],
	["A7"],
	["Dm"],
	["Bb"],
	["Gm", "A7"],
	["Dm"],
	["Bb"],
	["C"],
	["Am"],
	["Dm"],
	["Gm"],
	["C"],
	["Bb", "A7"],
	["A7"],
];

export const BATTLE_BGM = build(152, "16beat", [
	{
		inst: "Lead 2 (sawtooth)",
		v: 88,
		bars: [
			"o5d8r8d8e8f4e8d8",
			"o5c8o4b-8a8b-8o5d4o4f4",
			"o4g8a8b-8o5c8e4c4",
			"o5c+4.o4b-8a2",
			"o5d8r8d8e8f4a4",
			"o5g8f8e8d8f4d4",
			"o5d8c8o4b-8a8b-8o5c8c+4",
			"o5d2r4o4a4",
			"o5f4.d8f4b-4",
			"o5a4.g8e4c4",
			"o5e8f8e8d8c4o4a4",
			"o5d4f8a8o6d4c4",
			"o5b-4.a8g4d4",
			"o5e4.f8g4e4",
			"o5f8e8d8c8o4b-4a4",
			"o4a8b-8o5c+8e8g4a4",
		],
	},
	{
		inst: "Lead 1 (square)",
		v: 26,
		bars: BATTLE_CHORDS.map((cs) =>
			cs.map((c) => arp(CH[c].a, 4 / cs.length)).join(""),
		),
	},
	{
		inst: "Synth Bass 2",
		v: 92,
		bars: BATTLE_CHORDS.map((cs) =>
			cs
				.map((c) =>
					cs.length === 1 ? oct(CH[c].r) + oct(CH[c].r) : oct(CH[c].r),
				)
				.join(""),
		),
	},
]);

// ───────── タイトル ─────────
// ヘ長調・108BPM・8小節。星空の 下で カードを ならべる ような ゆったりした 曲。
// F | C | Dm | B♭ | F | C | B♭ C | F

export const TITLE_BGM = build(108, "light_backbeat", [
	{
		inst: "Ocarina",
		v: 80,
		bars: [
			"o5c4a4g8f8g4",
			"o5e2.r4",
			"o5d4f4a8g8f4",
			"o5d2c4o4b-4",
			"o5c4a4o6c8o5b-8a4",
			"o5g2.r4",
			"o5f8g8a8f8e4g4",
			"o5f2.r4",
		],
	},
	{
		inst: "Orchestral Harp",
		v: 52,
		bars: [
			"o4f8a8o5c8f8o4f8a8o5c8f8",
			"o4e8g8o5c8e8o4e8g8o5c8e8",
			"o4d8f8a8o5d8o4d8f8a8o5d8",
			"o3b-8o4d8f8b-8o3b-8o4d8f8b-8",
			"o4f8a8o5c8f8o4f8a8o5c8f8",
			"o4e8g8o5c8e8o4e8g8o5c8e8",
			"o3b-8o4d8f8b-8o4c8e8g8o5c8",
			"o4f8a8o5c8f8o4a8o5c8f8a8",
		],
	},
	{
		inst: "Fretless Bass",
		v: 84,
		bars: [
			"o2f2o3c2",
			"o2c2g2",
			"o2d2a2",
			"o2b-2o3f2",
			"o2f2o3c2",
			"o2c2g2",
			"o2b-2o3c2",
			"o2f2o3c4o2f4",
		],
	},
]);

/** 小節の 長さが 192 ステップでない ものを 返す（開発用） */
export const checkBars = (mml: string): string[] => {
	const out: string[] = [];
	for (const track of mml.split(";").filter((t) => t.startsWith("@"))) {
		const bars = track.replace(/^@\d+t\d+v\d+/, "").split(" ");
		bars.forEach((b, i) => {
			let sum = 0;
			for (const m of b.matchAll(/[a-gr][+#-]*(\d+)(\.?)/g))
				sum += (192 / Number(m[1])) * (m[2] ? 1.5 : 1);
			if (sum !== 192) out.push(`${track.slice(0, 6)} 小節${i + 1}: ${sum}`);
		});
	}
	return out;
};
