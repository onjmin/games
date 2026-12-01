// BGM（手書きのオリジナル。既存の曲の旋律は借りていない）。@onjmin/dtm の playMMLで鳴らす。
// 書きかたは src/pom/music.ts と同じ：1小節＝192ステップ・4/4。o4c＝真ん中のド。小節は空白で区切る。
// [ ] は和音（中の音を同時に鳴らす）。小節の長さは checkBars()（開発用）でしらべられる。
//
// クラシック風：ドラムなし。旋律・通奏低音・低音・持続音の4声で、和音は終止と5度進行（ゼクエンツ）が中心。
// #t<n>inst は管弦楽の楽器名（エディタで開いたときの音）。playMML の内蔵の音源では、
// 高音を少しけずり（eqhi）残響（rev）を足して、ピコピコした音をやわらげる。
// ゲームの中では VOICE の音色（shared/audio.ts の Voice）で鳴らす。

import type { Voice } from "../shared/audio";

/** 楽器ごとの音色（波形・立ち上がり・高音カット・ビブラート） */
const VOICE: Record<string, Voice> = {
	Violin: {
		wave: "sawtooth",
		attack: 0.03,
		cut: 3400,
		vib: 14,
		gain: 0.9,
		rev: 0.7,
	},
	Harpsichord: {
		wave: "sawtooth",
		ring: 0.22,
		cut: 5000,
		gain: 0.75,
		rev: 0.5,
	},
	Cello: {
		wave: "sawtooth",
		attack: 0.05,
		cut: 1300,
		vib: 9,
		gain: 1.15,
		rev: 0.4,
	},
	"French Horn": {
		wave: "triangle",
		attack: 0.12,
		cut: 1500,
		gain: 1.6,
		rev: 0.9,
	},
	Flute: { wave: "sine", attack: 0.06, vib: 12, gain: 1.9, rev: 0.9 },
	"Orchestral Harp": {
		wave: "triangle",
		ring: 0.5,
		cut: 4000,
		gain: 1.7,
		rev: 0.8,
	},
	"String Ensemble 1": {
		wave: "sawtooth",
		attack: 0.3,
		cut: 1700,
		chorus: 9,
		gain: 0.6,
		rev: 1,
	},
};

/** 曲ごとのトラックの音色 */
const voicesOf = new Map<string, Voice[]>();
export const voices = (mml: string): Voice[] | undefined => voicesOf.get(mml);

interface Track {
	inst: string;
	v: number;
	/** 残響に送る量（0-100） */
	rev: number;
	/** 高音の上げ下げ（-12〜12） */
	eqhi: number;
	bars: string[];
}

/**
 * 曲を組みたてる。gainDb は曲ごとの大きさの補正（ゲームの中で -23 LUFS になるように。下の ■ 大きさ）
 */
const build = (tempo: number, tracks: Track[], gainDb = 0): string => {
	const decl = [
		"#inst=orchestra",
		"#drum=none",
		"#volume=32",
		"#reverb=34",
		"#reverbdecay=24",
		"#mode=simple",
		...tracks.map(
			(t, i) => `#t${i}inst=${t.inst}#t${i}rev=${t.rev}#t${i}eqhi=${t.eqhi}`,
		),
	].join("");
	const body = tracks
		.map((t, i) => `@${i}t${tempo}v${t.v}${t.bars.join(" ")};`)
		.join("");
	const mml = `${decl};${body}#end;`;
	const k = 10 ** (gainDb / 20);
	voicesOf.set(
		mml,
		tracks.map((t) => {
			const v = VOICE[t.inst] ?? { wave: "triangle" };
			return { ...v, gain: (v.gain ?? 1) * k };
		}),
	);
	return mml;
};

// ■ 大きさ（ラウドネス）
// ゲームの中の出力（ミュートなし）を、BS.1770 の K 特性で 30 秒ほど測った I（ゲート付きの平均）を -23 LUFS にそろえる
// （EBU R128 と同じ値。効果音の目標は sound.ts）。曲や音色をかえたら測りなおして、build の gainDb を直す。
// | 曲     | 補正前 I | 補正前のピーク | gainDb |
// |--------|----------|----------------|--------|
// | 対戦   | -37.4    | -28.1 dBFS     | +14.4  |
// | タイトル | -33.2  | -25.6 dBFS     | +10.2  |

/** 和音を8分で刻む（8分休みをはさんで n 回） */
const stab = (chord: string, n: number): string => `${chord}8r8`.repeat(n);

// ───────── 対戦 ─────────
// ト短調・138BPM・16小節。バロックの協奏曲ふう。
// 前半は分散和音で走りだし、5度ずつ下がるゼクエンツ（Gm→Cm→F→B♭→E♭→A°→D）で半終止。
// 後半は付点の長い音で歌い、ナポリの和音（A♭）からドミナントへ。最後の小節は D7 で頭へもどる。
// Gm | Gm D7 | Gm | Cm D | Gm Cm | F B♭ | E♭ A° | D ‖ B♭ | F | Gm | D | E♭ | Cm A♭ | Gm D | D7

const BC = {
	Gm: "[o4dgb-]",
	Cm: "[o4ce-g]",
	D: "[o3ao4df+]",
	D7: "[o4cdf+a]",
	F: "[o4cfa]",
	Bb: "[o4dfb-]",
	Eb: "[o4e-gb-]",
	Adim: "[o4ce-a]",
	Ab: "[o4ce-a-]",
};
type BK = keyof typeof BC;
const BATTLE_CHORDS: BK[][] = [
	["Gm"],
	["Gm", "D7"],
	["Gm"],
	["Cm", "D"],
	["Gm", "Cm"],
	["F", "Bb"],
	["Eb", "Adim"],
	["D"],
	["Bb"],
	["F"],
	["Gm"],
	["D"],
	["Eb"],
	["Cm", "Ab"],
	["Gm", "D"],
	["D7"],
];

export const BATTLE_BGM = build(
	138,
	[
		{
			inst: "Violin",
			v: 92,
			rev: 30,
			eqhi: -3,
			bars: [
				"o5d8g8g16a16b-16a16g8d8o4b-8g8",
				"o5d8c8o4b-8g8f+8a8o5c8o4a8",
				"o4g8o5g8b-16a16g16f+16g8d8o4b-8g8",
				"o5c8e-8g8e-8d16c16o4b-16a16f+8a8",
				"o6d16c16o5b-16a16b-8g8g16f16e-16d16e-8c8",
				"o6c16o5b-16a16g16a8f8f16e-16d16c16d8o4b-8",
				"o5b-16a16g16f16g8e-8e-16d16c16o4b-16o5c8o4a8",
				"o5a8f+8d8f+8a8o6c8o5b-8a8",
				"o5f4.g8f8e-8d8c8",
				"o5c4.d8c8o4b-8a8g8",
				"o4b-4o5d4g4b-4",
				"o5a4.g8f+8e8f+8d8",
				"o5g4.f8e-8d8e-8o4b-8",
				"o5c8e-8g8o6c8o5a-8g8e-8c8",
				"o5d4o4b-8g8a8f+8a8o5c8",
				"o5f+8a8d8f+8c16o4b-16a16g16f+16g16a16o5c16",
			],
		},
		{
			inst: "Harpsichord",
			v: 34,
			rev: 24,
			eqhi: -5,
			bars: BATTLE_CHORDS.map((cs) =>
				cs.map((c) => stab(BC[c], 4 / cs.length)).join(""),
			),
		},
		{
			inst: "Cello",
			v: 82,
			rev: 20,
			eqhi: -6,
			bars: [
				"o2g8a8b-8o3c8d4o2d4",
				"o2g4b-4a4f+4",
				"o2g8o3g8f8e-8d8c8o2b-8a8",
				"o2c4e-4d4c4",
				"o2g4o3d4c4o2g4",
				"o2f4o3c4o2b-4f4",
				"o2e-4b-4a4o3e-4",
				"o2d4a4f+4d4",
				"o2b-4o3d4f4d4",
				"o2f4a4o3c4o2a4",
				"o2g4b-4o3d4o2b-4",
				"o2d4f+4a4f+4",
				"o2e-4g4b-4g4",
				"o2c4e-4a-4o3c4",
				"o2d4b-4d4c4",
				"o2d4e8f+8a4f+4",
			],
		},
		{
			inst: "French Horn",
			v: 40,
			rev: 40,
			eqhi: -6,
			bars: [
				"o3b-1",
				"o3b-2a2",
				"o3b-1",
				"o4e-2d2",
				"o4d2e-2",
				"o4c2d2",
				"o4e-1",
				"o4d1",
				"o4d1",
				"o4c1",
				"o3b-1",
				"o3a1",
				"o3b-1",
				"o4c1",
				"o3b-2a2",
				"o4c1",
			],
		},
	],
	14.4,
);

// ───────── タイトル ─────────
// ニ長調・88BPM・8小節。古典派のゆったりしたアンダンテ。
// フルートの旋律に、ハープのアルベルティ・バス（低・高・中・高の分散和音）とチェロの2分音符。
// D | Bm | G | A7 | D/F♯ G | Em A7 | D Bm | Em7 A7

const ALB = {
	D: "o4d8a8f+8a8",
	Bm: "o3b8o4f+8d8f+8",
	G: "o3b8o4g8d8g8",
	A7: "o3c+8o4g8e8g8",
	Em: "o3b8o4g8e8g8",
	Em7: "o4d8g8e8g8",
};
type AK = keyof typeof ALB;
const TITLE_CHORDS: AK[][] = [
	["D"],
	["Bm"],
	["G"],
	["A7"],
	["D", "G"],
	["Em", "A7"],
	["D", "Bm"],
	["Em7", "A7"],
];

export const TITLE_BGM = build(
	88,
	[
		{
			inst: "Flute",
			v: 80,
			rev: 42,
			eqhi: -4,
			bars: [
				"o5f+4.e8d4a4",
				"o5b4.a8f+4d4",
				"o5g8a8b8g8o6d4.o5b8",
				"o5a4g8f+8e2",
				"o5f+8e8d8f+8b4a8g8",
				"o5g8f+8e8g8c+8e8a8g8",
				"o5f+4a4o6d4o5b4",
				"o5g8f+8e8d8c+4e4",
			],
		},
		{
			inst: "Orchestral Harp",
			v: 44,
			rev: 36,
			eqhi: -5,
			bars: TITLE_CHORDS.map((cs) =>
				cs.map((c) => ALB[c].repeat(2 / cs.length)).join(""),
			),
		},
		{
			inst: "Cello",
			v: 70,
			rev: 30,
			eqhi: -6,
			bars: [
				"o3d2o2a2",
				"o2b2f+2",
				"o2g2o3d2",
				"o2a2o3c+2",
				"o2f+2g2",
				"o2e2a2",
				"o3d2o2b2",
				"o2e2a2",
			],
		},
		{
			inst: "String Ensemble 1",
			v: 36,
			rev: 50,
			eqhi: -6,
			bars: [
				"o4a1",
				"o4f+1",
				"o4g1",
				"o4g2e2",
				"o4f+2g2",
				"o4g1",
				"o4f+1",
				"o4e1",
			],
		},
	],
	10.2,
);

/** 小節の長さが192ステップでないものを返す（開発用） */
export const checkBars = (mml: string): string[] => {
	const out: string[] = [];
	for (const track of mml.split(";").filter((t) => t.startsWith("@"))) {
		const bars = track.replace(/^@\d+t\d+v\d+/, "").split(" ");
		bars.forEach((b, i) => {
			let sum = 0;
			// 和音 [..] はかっこごと1つの音として数える
			for (const m of b.matchAll(/(?:\[[^\]]*\]|[a-gr][+#-]*)(\d+)(\.?)/g))
				sum += (192 / Number(m[1])) * (m[2] ? 1.5 : 1);
			if (sum !== 192) out.push(`${track.slice(0, 6)}小節${i + 1}: ${sum}`);
		});
	}
	return out;
};
