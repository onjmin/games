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
// | 闘技場 | -37.5    | -28.4 dBFS     | +14.5  |
// レジェンドレアのテーマ（下）は測っていない。同じ楽器の曲にあわせて、ヴァイオリンの曲は +13〜14、フルートの曲は +10 にしてある。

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

// ───────── 闘技場 ─────────
// 変ロ長調・116BPM・16小節。試合の前の、にぎやかな行進曲。闘技場の画面（試合のあいだはのぞく）で鳴る。
// 付点のリズムのヴァイオリンに、チェンバロの刻み・チェロの4分の歩み・ホルンの持続音。
// 前半は C7→F の半終止、後半は E♭→F7 から主和音へ。最後の小節は F7 で頭へもどる。
// B♭ | F | Gm | E♭ F | B♭ | Cm F | B♭ Gm | C7 F ‖ E♭ | B♭ | Cm | F | Gm | E♭ F7 | B♭ F | B♭ F7

const AC = {
	Bb: "[o4dfb-]",
	F: "[o4cfa]",
	F7: "[o4ce-fa]",
	Gm: "[o4dgb-]",
	Eb: "[o4e-gb-]",
	Cm: "[o4ce-g]",
	C7: "[o4cegb-]",
};
type ACK = keyof typeof AC;
const ARENA_CHORDS: ACK[][] = [
	["Bb"],
	["F"],
	["Gm"],
	["Eb", "F"],
	["Bb"],
	["Cm", "F"],
	["Bb", "Gm"],
	["C7", "F"],
	["Eb"],
	["Bb"],
	["Cm"],
	["F"],
	["Gm"],
	["Eb", "F7"],
	["Bb", "F"],
	["Bb", "F7"],
];

export const ARENA_BGM = build(
	116,
	[
		{
			inst: "Violin",
			v: 90,
			rev: 30,
			eqhi: -3,
			bars: [
				"o5f4.d8b-4f4",
				"o5a8.g16f8.g16a4f4",
				"o5b-4.a8g4d4",
				"o5e-8.f16g8.e-16f8.g16a8.f16",
				"o5b-4.f8d8f8b-8o6d8",
				"o6e-8.d16c8.o5b-16a4f4",
				"o5d8.e-16f8.d16g8.f16e-8.d16",
				"o5e8.f16g8.b-16a2",
				"o6e-4.d8c8o5b-8g8b-8",
				"o5f4.g8f8e-8d8f8",
				"o5g8.f16e-8.f16g4o6c4",
				"o5a8.b-16o6c8.d16c4o5a4",
				"o5b-4.a8g8a8b-8o6d8",
				"o6e-8.d16c8.o5b-16a8.b-16o6c8.e-16",
				"o6d4o5b-4o6c8.o5b-16a8.g16",
				"o5b-4d4f8r8f8e-8",
			],
		},
		{
			inst: "Harpsichord",
			v: 34,
			rev: 24,
			eqhi: -5,
			bars: ARENA_CHORDS.map((cs) =>
				cs.map((c) => stab(AC[c], 4 / cs.length)).join(""),
			),
		},
		{
			inst: "Cello",
			v: 82,
			rev: 20,
			eqhi: -6,
			bars: [
				"o2b-4o3d4f4d4",
				"o2f4a4o3c4o2a4",
				"o2g4b-4o3d4o2b-4",
				"o2e-4g4f4a4",
				"o2b-4o3d4f4d4",
				"o2c4g4f4o3c4",
				"o2b-4o3d4o2g4b-4",
				"o2c4e4f2",
				"o2e-4g4b-4g4",
				"o2d4f4b-4f4",
				"o2c4e-4g4e-4",
				"o2f4a4o3c4o2a4",
				"o2g4b-4o3d4o2b-4",
				"o2e-4b-4f4o3c4",
				"o2b-4o3d4o2f4a4",
				"o2b-4f4b-4a4",
			],
		},
		{
			inst: "French Horn",
			v: 40,
			rev: 40,
			eqhi: -6,
			bars: [
				"o4d1",
				"o4c1",
				"o4d1",
				"o3b-2o4c2",
				"o4d1",
				"o4c1",
				"o4d2o3b-2",
				"o4c1",
				"o4e-1",
				"o4d1",
				"o4e-1",
				"o4c1",
				"o4d1",
				"o4e-2c2",
				"o4d2c2",
				"o4d2c2",
			],
		},
	],
	14.5,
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

// ───────── レジェンドレアのテーマ ─────────
// レジェンドレアを出すと、その試合の BGM がそのカードのテーマに変わる（後から出たレジェンドレアのテーマで上書き）。
// 系統の近いレジェンドレアは同じテーマを使う。どれも 8 小節で、旋律・伴奏・低音・持続音の4声。
// 伴奏と低音は和音の表（構成音3つ）から作る。1小節に和音が2つのときは半分ずつ。
// 淫夢・クッキー☆のレジェンドレアだけは、キャラごとのテーマ曲（ファイル。下の LEGEND_FILE）。

/** 和音：根音・第3音・第5音（オクターブなし） */
type Ch = [string, string, string];
const CH: Record<string, Ch> = {
	C: ["c", "e", "g"],
	Cm: ["c", "e-", "g"],
	C7: ["c", "e", "b-"],
	D: ["d", "f+", "a"],
	Dm: ["d", "f", "a"],
	E: ["e", "g+", "b"],
	Em: ["e", "g", "b"],
	F: ["f", "a", "c"],
	Fm: ["f", "a-", "c"],
	"F#": ["f+", "a+", "c+"],
	"F#m": ["f+", "a", "c+"],
	G: ["g", "b", "d"],
	G7: ["g", "b", "f"],
	Gm: ["g", "b-", "d"],
	Ab: ["a-", "c", "e-"],
	A: ["a", "c+", "e"],
	Am: ["a", "c", "e"],
	Bb: ["b-", "d", "f"],
	B: ["b", "d+", "f+"],
	B7: ["b", "d+", "a"],
	Bm: ["b", "d", "f+"],
};

/** 伴奏の型。arp：分散和音（8分）・stab：和音を刻む・drive：低音を8分で刻む */
type Acc = "arp" | "stab";
type Bass = "drive" | "half" | "march";

/** 和音1つぶん（1小節の 1/n）の伴奏 */
const accOf = (c: Ch, n: number, kind: Acc): string => {
	const [r, t, f] = c;
	if (kind === "stab") return stab(`[o4${r}${t}${f}]`, 4 / n);
	const up = [
		`o4${r}`,
		`o4${t}`,
		`o4${f}`,
		`o5${r}`,
		`o4${f}`,
		`o4${t}`,
		`o4${r}`,
		`o4${t}`,
	];
	return up
		.slice(0, 8 / n)
		.map((x) => `${x}8`)
		.join("");
};
const bassOf = (c: Ch, n: number, kind: Bass): string => {
	const [r, , f] = c;
	if (kind === "half") return n === 1 ? `o2${r}2${f}2` : `o2${r}2`;
	if (kind === "march")
		return n === 1 ? `o2${r}4${f}4${r}4${f}4` : `o2${r}4${f}4`;
	const d = [r, r, f, r, `o3${r}`, `o2${r}`, f, r].map((x) =>
		x.startsWith("o") ? `${x}8` : `${x}8`,
	);
	return `o2${d.slice(0, 8 / n).join("")}`;
};
const padOf = (c: Ch, n: number): string =>
	`[o4${c.join("")}]${n === 1 ? 1 : 2}`;

const theme = (o: {
	tempo: number;
	lead: string;
	leadV: number;
	melody: string[];
	chords: string[][];
	acc: Acc;
	bass: Bass;
	gainDb: number;
}): string => {
	const per = (f: (c: Ch, n: number) => string) =>
		o.chords.map((cs) => cs.map((c) => f(CH[c], cs.length)).join(""));
	return build(
		o.tempo,
		[
			{ inst: o.lead, v: o.leadV, rev: 36, eqhi: -3, bars: o.melody },
			{
				inst: o.acc === "arp" ? "Orchestral Harp" : "Harpsichord",
				v: o.acc === "arp" ? 44 : 34,
				rev: 28,
				eqhi: -5,
				bars: per((c, n) => accOf(c, n, o.acc)),
			},
			{
				inst: "Cello",
				v: 80,
				rev: 20,
				eqhi: -6,
				bars: per((c, n) => bassOf(c, n, o.bass)),
			},
			{
				inst: "String Ensemble 1",
				v: 34,
				rev: 50,
				eqhi: -6,
				bars: per(padOf),
			},
		],
		o.gainDb,
	);
};

/** 竜：ハ短調・150BPM。低音が8分で押しよせる */
const DRAGON = theme({
	tempo: 150,
	lead: "Violin",
	leadV: 92,
	melody: [
		"o5c4.d8e-4g4",
		"o5c2.o4b8o5d8",
		"o5e-4.f8a-4o6c4",
		"o5b2g4d4",
		"o5a-4.g8f4c4",
		"o5g4.a-8g4e-4",
		"o5a-4o6c4o5b-4d4",
		"o5b8o6c8d8e-8d4o5b4",
	],
	chords: [["Cm"], ["Cm"], ["Ab"], ["G"], ["Fm"], ["Cm"], ["Ab", "Bb"], ["G7"]],
	acc: "stab",
	bass: "drive",
	gainDb: 14,
});

/** 聖獣：ニ長調・108BPM。フルートとハープでおごそかに */
const HOLY = theme({
	tempo: 108,
	lead: "Flute",
	leadV: 82,
	melody: [
		"o5a4.f+8d4a4",
		"o6c+4.o5b8a4e4",
		"o5f+4b4o6d4.o5b8",
		"o5a4.g+8f+2",
		"o5g4b4o6d4e4",
		"o6f+2.e8d8",
		"o6e4d4c+4o5e4",
		"o6d2.r4",
	],
	chords: [["D"], ["A"], ["Bm"], ["F#m"], ["G"], ["D"], ["Em", "A"], ["D"]],
	acc: "arp",
	bass: "half",
	gainDb: 10,
});

/** 武人：ホ短調・132BPM の行進曲。付点のリズム */
const WARRIOR = theme({
	tempo: 132,
	lead: "Violin",
	leadV: 92,
	melody: [
		"o5e8.e16e8.f+16g4e4",
		"o5f+8.f+16f+8.a16d4o4a4",
		"o5e8.e16g8.e16c4o4g4",
		"o4b8.o5d+16f+8.d+16o4b2",
		"o5e8.g16b8.g16e4b4",
		"o5a4.g8e4c4",
		"o5c8.e16g8.e16f+8.d+16o4b8.o5d+16",
		"o5e2.r4",
	],
	chords: [["Em"], ["D"], ["C"], ["B"], ["Em"], ["Am"], ["C", "B7"], ["Em"]],
	acc: "stab",
	bass: "march",
	gainDb: 14,
});

/** 魔導：ニ短調・100BPM。ハープの分散和音にフルート */
const ARCANE = theme({
	tempo: 100,
	lead: "Flute",
	leadV: 82,
	melody: [
		"o5d2f4a4",
		"o5b-2.a8g8",
		"o5g4.a8b-4d4",
		"o5c+2.e4",
		"o5f4e8d8a4o6d4",
		"o6d4.c8o5b-4f4",
		"o5g4b-4a4c+4",
		"o5d1",
	],
	chords: [["Dm"], ["Bb"], ["Gm"], ["A"], ["Dm"], ["Bb"], ["Gm", "A"], ["Dm"]],
	acc: "arp",
	bass: "half",
	gainDb: 10,
});

/** 魔獣・亡者：ロ短調・126BPM。暗くうねる */
const DARK = theme({
	tempo: 126,
	lead: "Violin",
	leadV: 90,
	melody: [
		"o5b4.a+8b4f+4",
		"o5g4.f+8e4d4",
		"o5e4g4b4o6d4",
		"o6c+4.o5b8a+2",
		"o5b8o6c+8d8e8f+4d4",
		"o6g4.f+8e4d4",
		"o6e4d4c+4o5a+4",
		"o5b2.r4",
	],
	chords: [["Bm"], ["G"], ["Em"], ["F#"], ["Bm"], ["G"], ["Em", "F#"], ["Bm"]],
	acc: "arp",
	bass: "drive",
	gainDb: 13,
});

/** レジェンドレアごとのテーマ（ないものは竜のテーマ） */
const LEGEND_BGM: Record<string, string> = {
	n_firedrake: DRAGON,
	n_blackdrake: DRAGON,
	n_hydra: DRAGON,
	n_serpent: DRAGON,
	mk_dragon: DRAGON,
	n_phoenix: HOLY,
	pr_seraph: HOLY,
	pr_tiger: HOLY,
	as_starlord: HOLY,
	as_zhuque: HOLY,
	n_wolfking: WARRIOR,
	sw_master: WARRIOR,
	sw_dullahan: WARRIOR,
	bt_tengu: WARRIOR,
	bt_ettin: WARRIOR,
	mc_elephant: WARRIOR,
	mg_archmage: ARCANE,
	mg_djinn: ARCANE,
	as_stargazer: ARCANE,
	mk_lord: DARK,
	mc_chimera: DARK,
	th_manticore: DARK,
	th_nue: DARK,
};

/**
 * 淫夢・クッキー☆のレジェンドレアは、そのキャラのテーマ曲（ファイル。public/hoshifuda/bgm/legend/。
 * scripts/legend-bgm.py が作る。曲の出どころもそこに書いてある）。変身した姿・武器も同じ
 */
const LEGEND_FILE: Record<string, string> = {
	im_yajuu: "yajuu",
	im_kbtit: "kbtit",
	im_kbtit2: "kbtit2",
	im_akys: "akys",
	im_pinky: "pinky",
	im_pinky2: "pinky",
	im_go: "go",
	im_thanatos: "thanatos",
	im_billy: "billy",
	im_eahon: "eahon",
	im_jaken_full: "jaken",
	ck_knn: "knn",
	ck_blackknn: "blackknn",
	ck_alc: "alc",
	ck_astk: "astk",
	ck_swk: "swk",
	ck_udk2: "udk",
	ck_sik2: "sik",
};

/** そのカードのテーマ曲（レジェンドレアでなければ undefined） */
export const legendTheme = (id: string): string | undefined => {
	const f = LEGEND_FILE[id];
	if (f) return `${import.meta.env.BASE_URL}hoshifuda/bgm/legend/${f}.mp3`;
	return LEGEND_BGM[id];
};
/** レジェンドレアのテーマ曲（決まっていないものは竜のテーマ） */
export const legendBgm = (id: string): string => legendTheme(id) ?? DRAGON;
/** デッキの札のうち、ファイルのテーマ曲をもつものの URL（試合の前に先に取っておく） */
export const legendFiles = (ids: string[]): string[] => [
	...new Set(ids.filter((id) => LEGEND_FILE[id]).map((id) => legendBgm(id))),
];

// ───────── ストーリー（ほのぼの神社とそのアレンジ） ─────────
// ストーリーモードだけはファイルの曲（public/hoshifuda/bgm/。scripts/story-bgm.py が作る）。
// 原曲はクッキー☆でおなじみのほのぼの神社。アレンジがたくさんあるので、場面ごとに使いわける。

export const STORY_BGM = {
	/** 原曲。ストーリーの画面 */
	honobono: "ほのぼの神社",
	/** のどかな会話（道場・公園・部屋・光） */
	hirusagari: "昼下がりのほのぼの神社",
	/** しんみり・エンディング */
	orgel: "ほのぼの神社（オルゴール）",
	/** 神社の会話 */
	wafu: "ほのぼの神社 和風アレンジ",
	xmas: "クリスマス神社",
	/** 不穏（夜・森） */
	higurashi: "ひぐらし神社",
	/** 重い（雨・館） */
	tancho: "短調神社",
	/** 絶望・闇 */
	shuen: "世界の終焉を謳うほのぼの神社",
	/** 決戦の前（屋上・闘技場） */
	orchestra: "オーケストラ神社",
	/** 対戦（淫夢編） */
	kogeki: "攻撃戦だ神社",
	/** 対戦（クッキー☆編） */
	kosoku: "高速戦闘神社",
	/** 筋の最後の対戦 */
	lastboss: "ラスボス神社",
} as const;
export type StoryBgm = keyof typeof STORY_BGM;

/** ストーリーの曲のファイルの URL（bgm() にそのまま渡せる） */
export const storyBgm = (n: StoryBgm): string =>
	`${import.meta.env.BASE_URL}hoshifuda/bgm/${n}.mp3`;
