// BGM（手書きのオリジナル。既存の曲の旋律は借りていない）。@onjmin/dtm の playMML で鳴らす。
//
// 曲作りの決まり（どの曲も同じ）：
// - 旋律は2小節の動機を繰り返し、少し変えて答える（A A' B A"）。口ずさめる高さ（だいたい G4〜A5）。
// - 明るい長調が基本。II7・III7 などのドミナントで次のコードへ引っぱり、
//   最後は IV→IVm（同じ主音の短調から借りる）や sus4→7 でふわっと頭へ戻す。
// - 16小節（ミニゲームは8小節）で20〜30秒。最後の小節は頭のコードへ向かう形にして、ループのつなぎ目をなくす。
// - 旋律だけ手で書き、残りはコード名から作る：
//   ベース（はずむ・歩く・刻む・ボサ）、伴奏（裏拍・分散和音・つっこみ）、
//   2本目（やまびこ＝旋律を8分遅らせて小さく・16分のきらきら・伸ばし）。
//
// MMLの書き方は unj-reze の bgm-library.ts と同じ：1小節＝192ステップ・4/4。o4c＝真ん中のド（MIDI 60）。
// 旋律の bars は小節ごとに空白で区切り、小節の頭で必ず o（オクターブ）を書き直す。
// 小節の長さと強拍（1・3拍目）の音がコードに合っているかは checkSheets() で調べられる（開発用）。

interface Track {
	/** GMの楽器名（#t<n>inst=） */
	inst: string;
	/** ベロシティ0-127 */
	v: number;
	bars: string[];
}

const build = (
	tempo: number,
	drum: string,
	tracks: Track[],
	volume: number,
): string => {
	const decl = [
		"#inst=retro_game",
		`#drum=${drum}`,
		`#volume=${volume}`,
		"#mode=simple",
		...tracks.map((t, i) => `#t${i}inst=${t.inst}`),
	].join("");
	const body = tracks
		.map((t, i) => `@${i}t${tempo}v${t.v}${t.bars.join(" ")};`)
		.join("");
	return `${decl};${body}#end;`;
};

// ■ 大きさ（ラウドネス）
// ゲームの中の出力（ミュートなし）を BS.1770 の K 特性で 30 秒測った I（ゲート付きの平均）を -23 LUFS にそろえる
// （星札デュエルと同じ。効果音の目標は sound.ts）。#volume は振幅に比例するので、
// 新しい volume = 30 × 10^((-23 − 30 のときの I) / 20)。曲や楽器をかえたら測りなおす。
// | 曲           | 30 のときの I | volume | 直した後 |
// |--------------|---------------|--------|----------|
// | そよかぜ草原 | -27.1         | 48     | -23.0    |
// | 潮風の岬     | -27.1         | 48     | -23.0    |
// | 吹雪の山     | -27.2         | 49     | -22.9    |
// | 炎の山       | -27.7         | 52     | -22.8    |
// | 古い遺跡     | -27.4         | 50     | -22.9    |
// | ボス         | -27.1         | 48     | -23.0    |
// | わたげ       | -27.3         | 49     | -23.0    |
// | つり         | -28.2         | 55     | -23.0    |
// | そり         | -27.4         | 50     | -23.0    |
// | かざん       | -27.5         | 50     | -23.0    |
// （2026-12 測定）

// ───────────────── 音とコード ─────────────────

const BAR = 192;
const PCS: Record<string, number> = {
	c: 0,
	d: 2,
	e: 4,
	f: 5,
	g: 7,
	a: 9,
	b: 11,
};
const NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"];
const LEN: Record<number, string> = {
	192: "1",
	144: "2.",
	96: "2",
	72: "4.",
	48: "4",
	36: "8.",
	24: "8",
	18: "16.",
	12: "16",
	6: "32",
};
const LENS = Object.keys(LEN)
	.map(Number)
	.sort((a, b) => b - a);

/** 音（MIDIの高さ・null は休み）と長さ（ステップ） */
interface Ev {
	m: number | null;
	steps: number;
}

/** 1つの音をMMLに。長さが半端なら音のあとに休みを足す */
const emit = ({ m, steps }: Ev): string => {
	let out = "";
	let left = steps;
	let first = true;
	for (const l of LENS)
		while (left >= l) {
			out +=
				m !== null && first
					? `o${Math.floor(m / 12) - 1}${NAMES[m % 12]}${LEN[l]}`
					: `r${LEN[l]}`;
			first = false;
			left -= l;
		}
	return out;
};

/** 旋律のMMLを音の並びに */
const parse = (bars: string[]): Ev[][] => {
	let oct = 4;
	return bars.map((b) => {
		const out: Ev[] = [];
		for (const t of b.matchAll(/o(\d)|([a-gr])([+#-]*)(\d+)(\.?)/g)) {
			if (t[1]) {
				oct = Number(t[1]);
				continue;
			}
			const steps = (BAR / Number(t[4])) * (t[5] ? 1.5 : 1);
			if (t[2] === "r") {
				out.push({ m: null, steps });
				continue;
			}
			let m = (oct + 1) * 12 + PCS[t[2]];
			for (const ch of t[3]) m += ch === "-" ? -1 : 1;
			out.push({ m, steps });
		}
		return out;
	});
};

const QUALITY: Record<string, number[]> = {
	"": [0, 4, 7],
	m: [0, 3, 7],
	"7": [0, 4, 7, 10],
	m7: [0, 3, 7, 10],
	maj7: [0, 4, 7, 11],
	"6": [0, 4, 7, 9],
	dim: [0, 3, 6, 9],
	"m7-5": [0, 3, 6, 10],
	sus4: [0, 5, 7],
	aug: [0, 4, 8],
};

interface Chord {
	/** ベースの音（分数コードなら分母） */
	bass: number;
	/** 根音・3度・5度…（ピッチクラス） */
	tones: number[];
}

/** "F#m7" "Bb" "F/C" など */
const chord = (sym: string): Chord => {
	const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(sym);
	const iv = m ? QUALITY[m[3]] : undefined;
	if (!m || !iv) throw new Error(`知らないコード: ${sym}`);
	const pc = (l: string, acc: string) =>
		(PCS[l.toLowerCase()] + (acc === "#" ? 1 : acc === "b" ? -1 : 0) + 12) % 12;
	const root = pc(m[1], m[2]);
	return {
		bass: m[4] ? pc(m[4], m[5]) : root,
		tones: iv.map((i) => (root + i) % 12),
	};
};

/** 小節の前半・後半のコード（1つだけなら両方同じ） */
const halves = (bar: string): [Chord, Chord] => {
	const [a, b] = bar.split(" ");
	const ca = chord(a);
	return [ca, b ? chord(b) : ca];
};

/** ピッチクラスを lo 以上でいちばん低い高さに */
const up = (pc: number, lo: number): number =>
	lo + ((((pc - lo) % 12) + 12) % 12);

/** 根音から数えた5度（減5度・増5度も） */
const fifthOf = (c: Chord): number => (c.tones[2] - c.tones[0] + 12) % 12;

// ───────────────── ベース ─────────────────

type BassStyle = "pop" | "walk" | "drive" | "bossa";

const bassBar = (
	style: BassStyle,
	[h0, h1]: [Chord, Chord],
	next: Chord,
): Ev[] => {
	const root = (c: Chord) => up(c.bass, 36);
	const five = (c: Chord) => root(c) + fifthOf(c);
	/** 次の小節の根音へ半音で寄る（同じコードなら r） */
	const lead = (r: number, cur: Chord): number => {
		const to = root(next);
		if (next.bass === cur.bass) return r;
		return r <= to ? to - 1 : to + 1;
	};
	const e = (m: number, steps = 24): Ev => ({ m, steps });
	const one =
		h0 === h1 || (h0.bass === h1.bass && h0.tones.join() === h1.tones.join());
	switch (style) {
		case "pop": {
			const r0 = root(h0);
			const r1 = root(h1);
			return [
				e(r0),
				e(r0 + 12),
				e(five(h0)),
				e(r0 + 12),
				e(r1),
				e(r1 + 12),
				e(five(h1)),
				e(lead(r1 + 12, h1)),
			];
		}
		case "walk": {
			const r0 = root(h0);
			const r1 = root(h1);
			if (one) {
				const third = r0 + ((h0.tones[1] - h0.tones[0] + 12) % 12);
				return [
					e(r0, 48),
					e(third, 48),
					e(five(h0), 48),
					e(lead(five(h0), h0), 48),
				];
			}
			return [e(r0, 48), e(five(h0), 48), e(r1, 48), e(lead(five(h1), h1), 48)];
		}
		case "drive": {
			const r0 = root(h0);
			const r1 = root(h1);
			return [
				e(r0),
				e(r0),
				e(r0),
				e(r0 + 12),
				e(r1),
				e(r1),
				e(r1 + 12),
				e(lead(r1, h1)),
			];
		}
		case "bossa": {
			const r0 = root(h0);
			const r1 = root(h1);
			return [e(r0, 72), e(five(h0)), e(r1, 72), e(lead(five(h1), h1))];
		}
	}
};

// ───────────────── 伴奏・2本目 ─────────────────

type CompStyle = "off" | "arp8" | "push" | "hold" | "arp16";

/** コードの音を lo から上へ並べる（根音・3度・5度・オクターブ上の根音） */
const voicing = (c: Chord, lo: number): number[] => {
	const v0 = up(c.tones[0], lo);
	const v1 = up(c.tones[1], v0 + 1);
	const v2 = up(c.tones[2], v1 + 1);
	return [v0, v1, v2, v0 + 12];
};

const compBar = (style: CompStyle, [h0, h1]: [Chord, Chord]): Ev[] => {
	const e = (m: number | null, steps = 24): Ev => ({ m, steps });
	const same = h0 === h1;
	switch (style) {
		case "off": {
			// 裏拍で3度と5度を交互に（チャッ・チャッ）
			const a = voicing(h0, 58);
			const b = voicing(h1, 58);
			return [
				e(null),
				e(a[1]),
				e(null),
				e(a[2]),
				e(null),
				e(b[1]),
				e(null),
				e(b[2]),
			];
		}
		case "arp8": {
			const a = voicing(h0, 55);
			const b = voicing(h1, 55);
			return same
				? [a[0], a[1], a[2], a[3], a[2], a[1], a[2], a[1]].map((m) => e(m))
				: [a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]].map((m) => e(m));
		}
		case "arp16": {
			// きらきら：16分で上がって下がる
			const out: Ev[] = [];
			for (const h of [h0, h1]) {
				const v = voicing(h, 60);
				for (const i of [0, 1, 2, 3, 2, 1, 2, 3]) out.push(e(v[i], 12));
			}
			return out;
		}
		case "push": {
			// つっこみ：付点4分・付点4分・4分（ジャン・ジャン・ジャン）
			const a = voicing(h0, 55);
			const b = voicing(h1, 55);
			return same
				? [e(a[2], 72), e(a[2], 72), e(a[1], 48)]
				: [e(a[2], 72), e(a[1]), e(b[2], 72), e(b[1])];
		}
		case "hold": {
			const a = voicing(h0, 60);
			const b = voicing(h1, 60);
			return [e(a[1], 96), e(same ? a[2] : b[1], 96)];
		}
	}
};

/** やまびこ：旋律を8分遅らせる（最後の8分はループの頭で消える） */
const echo = (lead: Ev[][]): string[] => {
	const all = lead.flat();
	const out: Ev[] = [{ m: null, steps: 24 }];
	let left = all.reduce((s, x) => s + x.steps, 0) - 24;
	for (const x of all) {
		if (left <= 0) break;
		const steps = Math.min(x.steps, left);
		out.push({ m: x.m, steps });
		left -= steps;
	}
	return [out.map(emit).join("")];
};

// ───────────────── 曲の楽譜 ─────────────────

interface Part {
	inst: string;
	v: number;
}

interface Sheet {
	/** 曲の名前（コメント用） */
	title: string;
	tempo: number;
	drum: string;
	/** 小節ごとのコード（空白で2つ並べると前半・後半） */
	chords: string[];
	lead: Part & { bars: string[] };
	/** 2本目（なくてもよい） */
	sub?: Part & { style: "echo" | "arp16" | "hold" };
	comp: Part & { style: CompStyle };
	bass: Part & { style: BassStyle };
	/** 曲全体の音量（#volume=）。ゲームの中で -23 LUFS になるように（上の ■ 大きさ） */
	volume: number;
}

const song = (s: Sheet): string => {
	const hs = s.chords.map(halves);
	const lead = parse(s.lead.bars);
	const tracks: Track[] = [
		{ inst: s.lead.inst, v: s.lead.v, bars: s.lead.bars },
	];
	if (s.sub)
		tracks.push({
			inst: s.sub.inst,
			v: s.sub.v,
			bars:
				s.sub.style === "echo"
					? echo(lead)
					: hs.map((h) =>
							compBar(s.sub?.style as CompStyle, h)
								.map(emit)
								.join(""),
						),
		});
	tracks.push({
		inst: s.comp.inst,
		v: s.comp.v,
		bars: hs.map((h) => compBar(s.comp.style, h).map(emit).join("")),
	});
	tracks.push({
		inst: s.bass.inst,
		v: s.bass.v,
		bars: hs.map((h, i) =>
			bassBar(s.bass.style, h, hs[(i + 1) % hs.length][0])
				.map(emit)
				.join(""),
		),
	});
	return build(s.tempo, s.drum, tracks, s.volume);
};

// ───────────────── ステージの曲 ─────────────────

/**
 * そよかぜ草原 — ニ長調・150BPM・16小節（約26秒）。
 * 「ラ〜 レッ・ラシラファ#」のファンファーレの動機が何度も戻ってくる。
 * D6 | G | E7 | A7 | D6 | F#7 | Bm D7 | G A7 ‖ G | A | F#m | Bm | Em7 | A7 | G Gm | D A7
 */
const MEADOW: Sheet = {
	title: "そよかぜ草原",
	tempo: 150,
	drum: "8beat",
	volume: 48,
	chords: [
		"D6",
		"G",
		"E7",
		"A7",
		"D6",
		"F#7",
		"Bm D7",
		"G A7",
		"G",
		"A",
		"F#m",
		"Bm",
		"Em7",
		"A7",
		"G Gm",
		"D A7",
	],
	lead: {
		inst: "Lead 1 (square)",
		v: 96,
		bars: [
			"o4a4o5d8.o4a16b8a8f+4",
			"o4g8b8o5d8e8d8o4b8g4",
			"o5e4d8c+8o4b4g+4",
			"o4a8b8o5c+8e8r8c+8o4a8g8",
			"o4a4o5d8.o4a16b8a8f+4",
			"o4a+8o5c+8f+8e8c+8d8c+4",
			"o5d4o4b8o5d8c4o4a4",
			"o4b8g8b8o5d8c+4e4",
			"o5d4.o4b8o5d4e4",
			"o5c+4.o4a8o5c+4e4",
			"o5f+4e8d8c+4o4a4",
			"o4b4o5c+8d8f+2",
			"o5g4f+8e8d4o4b4",
			"o4a8b8o5c+8e8g4f+8e8",
			"o5d4o4b8g8o5d4o4b-4",
			"o4a4f+4e4c+8e8",
		],
	},
	sub: { inst: "Lead 1 (square)", v: 34, style: "echo" },
	comp: { inst: "Clavinet", v: 56, style: "off" },
	bass: { inst: "Synth Bass 1", v: 88, style: "pop" },
};

/**
 * 潮風の岬 — ヘ長調・128BPM・16小節（約30秒）・ボサ。スチールドラムの「ド・ラ〜ファラソファ」。
 * F | Dm7 | Gm7 | C7 | F | A7 | Dm7 | Gm7 C7 ‖ Bb | C | Am7 | Dm | Gm7 | C7 | Bb Bdim | F/C C7
 */
const COVE: Sheet = {
	title: "潮風の岬",
	tempo: 128,
	drum: "bossa",
	volume: 48,
	chords: [
		"F",
		"Dm7",
		"Gm7",
		"C7",
		"F",
		"A7",
		"Dm7",
		"Gm7 C7",
		"Bb",
		"C",
		"Am7",
		"Dm",
		"Gm7",
		"C7",
		"Bb Bdim",
		"F/C C7",
	],
	lead: {
		inst: "Steel Drums",
		v: 100,
		bars: [
			"o5c8o4a4f8a8g8f4",
			"o4a8f4d8f8e8d4",
			"o4b-8g4f8g8b-8o5d4",
			"o5c4o4b-8g8e4c4",
			"o5c8o4a4f8a8g8f4",
			"o4e8c+4o3a8o4c+8e8g4",
			"o4f8a4o5d8c8o4a8f4",
			"o4g8b-8o5d8f8e8c8o4b-8g8",
			"o5d4.c8o4b-4o5d4",
			"o5e4.d8c4o4g4",
			"o5c8o4a8r8o5c8e8d8c8o4a8",
			"o4f2a4r4",
			"o5d4.c8o4b-4g4",
			"o4b-8o5c8d8e8g4e4",
			"o5f4d8o4b-8o5d4o4b4",
			"o5c4o4a4g8a8b-8b8",
		],
	},
	sub: { inst: "Vibraphone", v: 38, style: "hold" },
	comp: { inst: "Acoustic Guitar (nylon)", v: 58, style: "arp8" },
	bass: { inst: "Fretless Bass", v: 86, style: "bossa" },
};

/**
 * 吹雪の山 — ホ短調→ハ長調のサビ・140BPM・16小節（約27秒）。
 * 「シ〜 ミ・レシソ」の寂しい動機が、サビで「ソ〜 ミ・ソラソ」と明るく開ける。
 * Em7 | Cmaj7 | Am7 | B7 | Em7 | Cmaj7 | Am D | G B7 ‖ C | D | Bm7 | Em | Am7 | D7 | C Cm | Bsus4 B7
 */
const SNOW: Sheet = {
	title: "吹雪の山",
	tempo: 140,
	drum: "light_backbeat",
	volume: 49,
	chords: [
		"Em7",
		"Cmaj7",
		"Am7",
		"B7",
		"Em7",
		"Cmaj7",
		"Am D",
		"G B7",
		"C",
		"D",
		"Bm7",
		"Em",
		"Am7",
		"D7",
		"C Cm",
		"Bsus4 B7",
	],
	lead: {
		inst: "Ocarina",
		v: 100,
		bars: [
			"o4b4.o5e8d8o4b8g4",
			"o4g4.o5c8o4b8g8e4",
			"o4a4o5c8e8g4f+4",
			"o5f+4.d+8o4b4a4",
			"o4b4.o5e8d8o4b8g4",
			"o4g4.o5c8o4b8g8e4",
			"o4a8b8o5c8e8d8c8o4a8f+8",
			"o4g4b4o5d+4f+4",
			"o5g4.e8g8a8g4",
			"o5f+4.d8f+8g8f+4",
			"o5d4o4b8o5d8f+4a4",
			"o5g2e4r4",
			"o5e4c8e8a4g4",
			"o5f+4d8f+8c4o4a4",
			"o4g8o5c8e8g8e-4c4",
			"o4b4o5e4d+4f+4",
		],
	},
	sub: { inst: "Celesta", v: 34, style: "arp16" },
	comp: { inst: "Pizzicato Strings", v: 54, style: "off" },
	bass: { inst: "Acoustic Bass", v: 88, style: "pop" },
};

/**
 * 炎の山 — ニ短調・164BPM・16小節（約23秒）。
 * 低いレを叩き続けるリフ（レレラ・レレド・レレレ）→サビは6度・7度の和音で上りつめる。
 * Dm | Bb C | Dm | Gm A7 | Dm | Bb C | Gm A7 | Dm A7 ‖ Bb | C | Am | Dm | Bb | C | Gm E7 | A7
 */
const VOLCANO: Sheet = {
	title: "炎の山",
	tempo: 164,
	drum: "16beat",
	volume: 52,
	chords: [
		"Dm",
		"Bb C",
		"Dm",
		"Gm A7",
		"Dm",
		"Bb C",
		"Gm A7",
		"Dm A7",
		"Bb",
		"C",
		"Am",
		"Dm",
		"Bb",
		"C",
		"Gm E7",
		"A7",
	],
	lead: {
		inst: "Lead 2 (sawtooth)",
		v: 90,
		bars: [
			"o4d16d16a8d16d16o5c8o4d16d16o5d8c8o4a8",
			"o3b-16b-16o4f8o3b-16b-16o4b-8c16c16g8c16c16o5c8",
			"o4d16d16a8d16d16o5c8o4d16d16o5f8e8d8",
			"o4g16g16o5d8o4g16g16o5c8o4a16a16o5c+8e8g8",
			"o5d4.f8a4g8f8",
			"o5f4d4e4g4",
			"o5b-4a8g8a4e4",
			"o5d4f4e8d8c+8e8",
			"o5d4.c8d8f8d4",
			"o5e4.d8e8g8e4",
			"o5a4.g8e8c8o4a4",
			"o5d2r8o4a8o5d8f8",
			"o5f4.e8d8f8b-4",
			"o5g4.f8e8g8o6c4",
			"o5b-4g8d8g+4b4",
			"o5a4g8e8c+8o4b-8a8g8",
		],
	},
	comp: { inst: "Overdriven Guitar", v: 50, style: "push" },
	bass: { inst: "Synth Bass 2", v: 94, style: "drive" },
};

/**
 * 古い遺跡 — イ短調（ドリア）・124BPM・16小節（約31秒）。歩くベースとやまびこの笛。
 * 「ミラ・シド〜 シラ」の動機をIVの D7 で明るくずらす。
 * Am7 | D7 | Am7 | D7 | Fmaj7 | E7 | Am7 D7 | Fmaj7 E7 ‖ Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7-5 | E7 | F G | Esus4 E7
 */
const RUINS: Sheet = {
	title: "古い遺跡",
	tempo: 124,
	drum: "light_backbeat",
	volume: 50,
	chords: [
		"Am7",
		"D7",
		"Am7",
		"D7",
		"Fmaj7",
		"E7",
		"Am7 D7",
		"Fmaj7 E7",
		"Dm7",
		"G7",
		"Cmaj7",
		"Fmaj7",
		"Bm7-5",
		"E7",
		"F G",
		"Esus4 E7",
	],
	lead: {
		inst: "Pan Flute",
		v: 100,
		bars: [
			"o4e8a8r8b8o5c4o4b8a8",
			"o4f+8a8r8b8o5c4o4a4",
			"o4e8a8r8b8o5c8e8d8c8",
			"o4b8a8f+8a8d4r4",
			"o5c4.o4b8a4e4",
			"o4g+4.a8b4o5d4",
			"o5c8o4b8a8g8f+4a4",
			"o4a8o5c8e8c8o4b4g+4",
			"o5f4.e8d4c4",
			"o5d4.c8o4b4g4",
			"o5e4.d8c8o4b8g8e8",
			"o4a2r8a8b8o5c8",
			"o5d4.c8o4b4f4",
			"o4e4g+8b8o5d4c4",
			"o4a8o5c8f8e8d8o4b8g8b8",
			"o4a4b4g+4b4",
		],
	},
	sub: { inst: "Pan Flute", v: 36, style: "echo" },
	comp: { inst: "Orchestral Harp", v: 58, style: "arp8" },
	bass: { inst: "Fretless Bass", v: 86, style: "walk" },
};

/** ステージの曲 */
export const BGM = {
	meadow: song(MEADOW),
	cove: song(COVE),
	snow: song(SNOW),
	volcano: song(VOLCANO),
	ruins: song(RUINS),
};

/**
 * ボス — ハ短調・176BPM・16小節（約22秒）。刻むベースと金管のつっこみ。
 * 前半は「ソド・ドミ♭ レド」の問いかけ、後半は Fm → B♭ → E♭ と上る勇ましいサビ。
 * Cm | Cm | Ab | Bb | Cm | Cm | Ab Bb | G7 ‖ Fm | Bb | Eb | Ab | Dm7-5 | G7 | Ab Bb | G7
 */
const BOSS: Sheet = {
	title: "ボス",
	tempo: 176,
	drum: "16beat",
	volume: 48,
	chords: [
		"Cm",
		"Cm",
		"Ab",
		"Bb",
		"Cm",
		"Cm",
		"Ab Bb",
		"G7",
		"Fm",
		"Bb",
		"Eb",
		"Ab",
		"Dm7-5",
		"G7",
		"Ab Bb",
		"G7",
	],
	lead: {
		inst: "Lead 2 (sawtooth)",
		v: 92,
		bars: [
			"o4g8o5c8r8c8e-8d8c8o4g8",
			"o4a-4g8f8g4r4",
			"o5c8o4a-8r8a-8o5c8e-8f8e-8",
			"o5d4c8o4b-8o5d4f4",
			"o4g8o5c8r8c8e-8d8c8o4g8",
			"o5e-8d8c8o4b8o5c4g4",
			"o5a-4g8f8f4e-8d8",
			"o5d8o4b8g8b8o5d8f8a-8b8",
			"o5c4.o4a-8o5c4f4",
			"o5d4.o4b-8o5d4f4",
			"o5g4.f8e-4d4",
			"o5c2r8c8d8e-8",
			"o5f4.e-8d4o4a-4",
			"o4b4.o5c8d4f4",
			"o5e-8c8o4a-8o5c8d8o4b-8f8b-8",
			"o5d8c8o4b8a-8g4b4",
		],
	},
	sub: { inst: "Lead 1 (square)", v: 28, style: "arp16" },
	comp: { inst: "Brass Section", v: 58, style: "push" },
	bass: { inst: "Synth Bass 2", v: 94, style: "drive" },
};

export const BOSS_BGM = song(BOSS);

// ───────────────── ミニゲームの曲（8小節） ─────────────────

/**
 * わたげ — ヘ長調・144BPM。フルートの「ドファラ〜 ラソファ」。
 * F | A7 | Dm7 | Bb C | F | D7 | Gm7 C7 | F C7
 */
const MG_FIELD: Sheet = {
	title: "わたげ",
	tempo: 144,
	drum: "8beat",
	volume: 49,
	chords: ["F", "A7", "Dm7", "Bb C", "F", "D7", "Gm7 C7", "F C7"],
	lead: {
		inst: "Flute",
		v: 100,
		bars: [
			"o5c8f8a4a8g8f4",
			"o5e8c+8o4a4o5c+8e8g4",
			"o5f8a8o6d4c8o5a8f4",
			"o5d8f8b-8a8g8e8c4",
			"o5c8f8a4o6c8o5a8f4",
			"o5f+8a8o6c4o5a8f+8d4",
			"o5g8b-8o6d8o5b-8c8e8g8b-8",
			"o5a4f4e8g8b-8g8",
		],
	},
	sub: { inst: "Flute", v: 34, style: "echo" },
	comp: { inst: "Vibraphone", v: 48, style: "arp8" },
	bass: { inst: "Synth Bass 1", v: 84, style: "pop" },
};

/**
 * つり — ハ長調・112BPM・ボサ。ビブラフォンが「ミ〜 ソ・（休み）シラソ」とのんびり。
 * Cmaj7 | Am7 | Dm7 | G7 | Cmaj7 | A7 | Dm7 G7 | C G7
 */
const MG_SEA: Sheet = {
	title: "つり",
	tempo: 112,
	drum: "bossa",
	volume: 55,
	chords: ["Cmaj7", "Am7", "Dm7", "G7", "Cmaj7", "A7", "Dm7 G7", "C G7"],
	lead: {
		inst: "Vibraphone",
		v: 104,
		bars: [
			"o4e4.g8r8b8a8g8",
			"o4a4.e8r8g8e8c8",
			"o4f4.a8o5c4o4a4",
			"o4b4a8g8f4d4",
			"o4e4.g8r8b8o5c8e8",
			"o5c+4.o4a8r8e8g8a8",
			"o4f8a8o5c8o4a8g8b8o5d8f8",
			"o5e4c4o4b8g8d4",
		],
	},
	comp: { inst: "Electric Piano 1", v: 48, style: "off" },
	bass: { inst: "Acoustic Bass", v: 86, style: "bossa" },
};

/**
 * そり — ト長調・176BPM。駆け上がる分散和音で滑り降りる。
 * G | Em | C | D7 | G | B7 | Em C | Am D7
 */
const MG_SNOW: Sheet = {
	title: "そり",
	tempo: 176,
	drum: "8beat",
	volume: 50,
	chords: ["G", "Em", "C", "D7", "G", "B7", "Em C", "Am D7"],
	lead: {
		inst: "Lead 1 (square)",
		v: 94,
		bars: [
			"o4g8b8o5d8g8r8d8o4b8o5d8",
			"o5e8d8o4b8g8e4g4",
			"o4e8g8o5c8e8r8c8o4g8o5c8",
			"o5d8c8o4a8f+8d4f+4",
			"o4g8b8o5d8g8r8d8o4b8o5d8",
			"o5d+8f+8b8a8f+4d+4",
			"o5e8g8b8g8e8c8o4g8o5c8",
			"o4a8o5c8e8c8d8f+8a8f+8",
		],
	},
	sub: { inst: "Celesta", v: 32, style: "arp16" },
	comp: { inst: "Pizzicato Strings", v: 50, style: "off" },
	bass: { inst: "Synth Bass 1", v: 86, style: "pop" },
};

/**
 * かざん — ホ短調・184BPM。16分で駆け回るのこぎり波。
 * Em | C D | Em | Am B7 | Em | C D | Am B7 | C B7
 */
const MG_LAVA: Sheet = {
	title: "かざん",
	tempo: 184,
	drum: "16beat",
	volume: 50,
	chords: ["Em", "C D", "Em", "Am B7", "Em", "C D", "Am B7", "C B7"],
	lead: {
		inst: "Lead 2 (sawtooth)",
		v: 90,
		bars: [
			"o4e16f+16g16a16b8e8o5e16d16o4b16a16g8b8",
			"o4g16a16b16o5c16e8c8d16e16f+16d16a8f+8",
			"o4e16f+16g16a16b8e8o5e16d16o4b16a16g8b8",
			"o5c8o4a8e8a8b8d+8f+8a8",
			"o5e4d8o4b8o5e4g4",
			"o5g4e8c8f+4d4",
			"o5e4c8o4a8b4o5d+4",
			"o5e8d8c8o4b8a8g8f+8d+8",
		],
	},
	comp: { inst: "Overdriven Guitar", v: 48, style: "push" },
	bass: { inst: "Synth Bass 2", v: 92, style: "drive" },
};

/** ミニゲームの曲 */
export const MG_BGM = {
	field: song(MG_FIELD),
	sea: song(MG_SEA),
	snow: song(MG_SNOW),
	lava: song(MG_LAVA),
};

// ───────────────── 調べる（開発用） ─────────────────

const SHEETS = [
	MEADOW,
	COVE,
	SNOW,
	VOLCANO,
	RUINS,
	BOSS,
	MG_FIELD,
	MG_SEA,
	MG_SNOW,
	MG_LAVA,
];

/**
 * 楽譜の間違いを探す：小節の長さ・強拍（1・3拍目）の音がコードにない（経過音ならわざとでもよい）。
 * ブラウザのコンソールで import("/pom/music.ts").then((m) => m.checkSheets())
 */
export const checkSheets = (): string[] => {
	const out: string[] = [];
	for (const s of SHEETS) {
		if (s.lead.bars.length !== s.chords.length)
			out.push(`${s.title}: 小節の数がちがう`);
		parse(s.lead.bars).forEach((bar, i) => {
			const len = bar.reduce((n, x) => n + x.steps, 0);
			if (len !== BAR) out.push(`${s.title} ${i + 1}小節: 長さ${len}`);
			const hs = halves(s.chords[i] ?? "C");
			let at = 0;
			for (const x of bar) {
				if ((at === 0 || at === 96) && x.m !== null) {
					const c = hs[at === 0 ? 0 : 1];
					if (!c.tones.includes(x.m % 12))
						out.push(
							`${s.title} ${i + 1}小節${at === 0 ? 1 : 3}拍: ${NAMES[x.m % 12]}（${s.chords[i]}）`,
						);
				}
				at += x.steps;
			}
		});
	}
	return out;
};
