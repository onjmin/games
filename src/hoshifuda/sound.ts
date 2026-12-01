// 効果音。RPGEN の素材（rpgen-search で探して public/hoshifuda/se/<id>.mp3 に置いた）を鳴らす。
// 取れないときと、読みこみが終わる前は、その場で合成した音にかえる。
//
// ■ 大きさ（ラウドネス）
// 素材のままだと大きさが 19 LU ほどばらつく（-24〜-5 LUFS）。そこで素材ごとに測った大きさ（LOUD）から、
// 区分ごとの目標（TARGET。最終出力の LUFS）になるよう倍率をかける。BGM は -23 LUFS（music.ts）を基準にして、
// 何度も鳴る操作音は小さく、攻撃・回復は BGM より少し大きく、会心の一撃や着地の衝撃はいちばん大きくする
// （roguelike の data/audio/loudness.ts と同じ考え。Sony ASWG-R001・EBU R128）。
// - L：48kHz・ステレオ（モノラルは L=R）にして測った M-max（400 ms 窓の最大）。400 ms より短い音は、
//   鳴っている時間（10 ms ごとに -50 dBFS を超えるか。200〜400 ms に丸める）で 10·log10(400/有音 ms) を足す。
// - true peak が -1 dBTP を超えないよう、倍率をおさえる。
// - head：頭の無音（ms）。鳴らすときはとばす（押してからの遅れをなくす）。
// 素材を足したり替えたりしたら、scripts/hoshifuda-loudness.mjs で測りなおして LOUD を書きかえる。

import {
	jingle,
	noise,
	playSample,
	preloadSamples,
	tone,
} from "../shared/audio";

const soundUrl = (id: string) =>
	`${import.meta.env.BASE_URL}hoshifuda/se/${id}.mp3`;

type Kind = "ui" | "field" | "battle" | "impact" | "jingle";

/** 区分ごとの目標（最終出力の LUFS。BGM は -23） */
const TARGET: Record<Kind, number> = {
	/** 手札やボタンを押す音。何度も鳴るので控えめ */
	ui: -30,
	/** カードを引く・出す・ユニットが着く。よく鳴るので BGM より少し小さく */
	field: -25,
	/** 攻撃・特技・回復。BGM の上に聞こえるように */
	battle: -21,
	/** 会心の一撃・対戦の始まりの衝撃。いちばん目立たせる */
	impact: -19,
	/** 勝ち負け・レジェンドの登場の短い曲 */
	jingle: -24,
};

/** shared/audio.ts の効果音の音量（0.45）の dB */
const BUS_DB = 20 * Math.log10(0.45);
const PEAK_MAX = -1;

/** 測った大きさ [L（LUFS）, true peak（dBTP）, 頭の無音（ms）]。（ ）は RPGEN の素材名 */
const LOUD: Record<string, [number, number, number]> = {
	// <loudness>
	GklUsK: [-20.2, -15.3, 10], // ﾄﾞﾗｸｴｶｰｿﾙ
	DkePps: [-17.4, 0.2, 90], // 紙をめくる音
	h50BUS: [-2.3, 0.7, 0], // マリオ3-カード
	FTCG4H: [-15.8, -9.9, 20], // FF 逃げる
	AdYsD7: [-10.7, 0.2, 10], // [ツクール]フラッシュ
	CvnSzp: [-6.2, 1.4, 30], // 桃/ファンファーレ
	kRaKfN: [-19, -9.7, 0], // [ポケ]着地
	"1NR7Gu": [-6.7, -0.1, 40], // [ツクール]アイテム
	wGCfnC: [-17.4, -15.7, 40], // ﾄﾞﾗｸｴ呪文
	n0fqek: [-10.3, -3.6, 30], // ﾄﾞﾗｸｴ攻撃時
	"7JKd21": [-5.9, -0.7, 10], // ﾄﾞﾗｸｴ攻撃
	"3xdWAT": [-12.6, -7.8, 0], // [ﾄﾞﾗｸｴ3]会心の一撃
	DApPoE: [-12.1, -3, 0], // 撃破音
	n0UqyV: [-24.1, -20.9, 60], // ﾄﾞﾗｸｴ5回復
	jVuw6M: [-10.8, -0.6, 40], // [ツクール]バフ
	VocXum: [-17, -7.1, 0], // FF 盾ガード
	S2cI2P: [-12.9, -0.3, 10], // ガラス
	nxfqEP: [-5.4, 2.5, 40], // [ツクール]氷系
	eak6tQ: [-11, 0.7, 90], // [ツクール]沈黙
	NpQzGz: [-21.2, -14.3, 10], // 雷
	s4Y8HY: [-13.5, -1.4, 30], // [ツクール]装備
	Tth1RZ: [-5.9, 1.3, 0], // [FF7CC]パワーサージ
	"3c5WT6": [-19.4, -9.8, 70], // FF 魔法効果
	FMcGao: [-6.4, 0.9, 40], // [ツクール]聖2
	OwFJHF: [-22.2, -11.6, 10], // FF ターン開始時
	Kyp5z7: [-21.3, -16.7, 0], // 決定
	HxjVKT: [-22.8, -13.9, 10], // FF カーソル
	VDnXCJ: [-15.3, -6.5, 0], // chimes
	PQNT0M: [-8.9, 0.9, 0], // 魔法音(炎系)
	ouzlG6: [-12.8, -7.2, 0], // [マリオRPG]コイン
	W7Z0Eh: [-16, -4.9, 330], // 倒れる/ぶつかる音
	tSHy6V: [-13.7, -7.8, 10], // ﾄﾞﾗｸｴ戦闘終了
	rEaCCP: [-10.5, -5.8, 550], // [ﾄﾞﾗｸｴ]全滅
	ZDEM7V: [-14, -3.6, 0], // FF 使用不可
	// </loudness>
};

/** 目標の大きさにする倍率 */
const gainOf = (id: string, kind: Kind): number => {
	const [l, tp] = LOUD[id] ?? [TARGET[kind] - BUS_DB, -20, 0];
	let db = TARGET[kind] - l - BUS_DB;
	db = Math.min(db, PEAK_MAX - tp - BUS_DB);
	db = Math.max(-24, Math.min(12, db));
	return 10 ** (db / 20);
};

const urls: string[] = [];
/** 素材の音（なければ合成の音） */
const def = (id: string, kind: Kind, synth: () => void): (() => void) => {
	const url = soundUrl(id);
	const gain = gainOf(id, kind);
	const head = (LOUD[id]?.[2] ?? 0) / 1000;
	urls.push(url);
	return () => {
		if (!playSample(url, gain, head)) synth();
	};
};

export const se = {
	pick: def("GklUsK", "ui", () =>
		tone({ freq: 880, dur: 0.04, type: "triangle", vol: 0.12 }),
	),
	draw: def("DkePps", "field", () =>
		noise({ dur: 0.12, freq: 2600, to: 5200, q: 1.5, vol: 0.08 }),
	),
	play: def("h50BUS", "field", () => {
		tone({ freq: 420, to: 640, dur: 0.1, type: "triangle", vol: 0.2 });
		noise({ dur: 0.08, freq: 1800, vol: 0.06 });
	}),
	/** カットインがすべりこむ */
	whoosh: def("FTCG4H", "field", () => {
		noise({ dur: 0.28, freq: 600, to: 3200, q: 1.2, vol: 0.18 });
		tone({ freq: 220, to: 660, dur: 0.22, type: "sawtooth", vol: 0.04 });
	}),
	/** カットインが止まる瞬間 */
	cutStop: def("AdYsD7", "battle", () => {
		tone({ freq: 1320, dur: 0.06, type: "square", vol: 0.05 });
		tone({ freq: 1980, dur: 0.14, type: "triangle", vol: 0.08, at: 0.04 });
	}),
	legend: def("CvnSzp", "jingle", () =>
		jingle(["c5/g5", "e5/c6", "g5/e6", "c6/g6"], 0.07, {
			type: "square",
			vol: 0.07,
			hold: 8,
		}),
	),
	land: def("kRaKfN", "field", () => {
		noise({ dur: 0.18, freq: 420, to: 90, vol: 0.3 });
		tone({ freq: 130, to: 50, dur: 0.18, type: "sine", vol: 0.35 });
	}),
	reveal: def("1NR7Gu", "field", () =>
		jingle(["e5", "b5"], 0.05, { type: "triangle", vol: 0.12 }),
	),
	spell: def("wGCfnC", "battle", () =>
		jingle(["g5", "c6", "e6", "g6"], 0.045, { type: "triangle", vol: 0.12 }),
	),
	swing: def("n0fqek", "battle", () =>
		noise({ dur: 0.16, freq: 900, to: 2600, q: 2, vol: 0.14 }),
	),
	hit: def("7JKd21", "battle", () => {
		noise({ dur: 0.12, freq: 1400, to: 300, vol: 0.28 });
		tone({ freq: 180, to: 80, dur: 0.1, type: "square", vol: 0.06 });
	}),
	big: def("3xdWAT", "impact", () => {
		noise({ dur: 0.3, freq: 800, to: 100, vol: 0.34 });
		tone({ freq: 160, to: 45, dur: 0.3, type: "sawtooth", vol: 0.14 });
	}),
	die: def("DApPoE", "battle", () => {
		noise({ dur: 0.35, freq: 2400, to: 300, q: 0.8, vol: 0.16 });
		tone({ freq: 500, to: 90, dur: 0.32, type: "square", vol: 0.07 });
	}),
	heal: def("n0UqyV", "battle", () =>
		jingle(["e5", "g5", "c6", "e6"], 0.055, { type: "triangle", vol: 0.16 }),
	),
	buff: def("jVuw6M", "battle", () =>
		jingle(["c5", "g5", "c6"], 0.05, { type: "square", vol: 0.06 }),
	),
	shield: def("VocXum", "battle", () =>
		tone({ freq: 1600, to: 900, dur: 0.15, type: "triangle", vol: 0.15 }),
	),
	glass: def("S2cI2P", "battle", () => {
		noise({ dur: 0.2, freq: 5200, q: 3, vol: 0.12 });
		tone({ freq: 2400, to: 1200, dur: 0.18, type: "triangle", vol: 0.08 });
	}),
	freeze: def("nxfqEP", "battle", () => {
		noise({ dur: 0.3, freq: 6000, to: 2000, q: 4, vol: 0.12 });
		tone({ freq: 1800, to: 2600, dur: 0.2, type: "sine", vol: 0.08 });
	}),
	seal: def("eak6tQ", "battle", () =>
		tone({ freq: 300, to: 150, dur: 0.3, type: "square", vol: 0.08 }),
	),
	bolt: def("NpQzGz", "battle", () => {
		noise({ dur: 0.4, freq: 3000, to: 200, vol: 0.34 });
		tone({ freq: 90, to: 40, dur: 0.35, type: "sawtooth", vol: 0.16 });
	}),
	clang: def("s4Y8HY", "field", () => {
		tone({ freq: 1250, dur: 0.25, type: "square", vol: 0.06 });
		tone({ freq: 1870, dur: 0.2, type: "triangle", vol: 0.1, at: 0.01 });
		noise({ dur: 0.08, freq: 4000, vol: 0.1 });
	}),
	tension: def("Tth1RZ", "battle", () =>
		tone({ freq: 300, to: 900, dur: 0.2, type: "square", vol: 0.08 }),
	),
	tensionMax: def("3c5WT6", "battle", () =>
		jingle(["c6", "e6", "g6"], 0.05, { type: "square", vol: 0.07, hold: 5 }),
	),
	skill: def("FMcGao", "battle", () => {
		noise({ dur: 0.5, freq: 400, to: 3000, q: 1, vol: 0.2 });
		jingle(["c5", "e5", "g5", "c6", "e6", "g6"], 0.05, {
			type: "square",
			vol: 0.08,
			hold: 8,
		});
	}),
	turn: def("OwFJHF", "field", () =>
		jingle(["c5", "g5", "c6"], 0.07, { type: "triangle", vol: 0.15 }),
	),
	enemyTurn: def("Kyp5z7", "field", () =>
		jingle(["a4", "e5"], 0.09, { type: "square", vol: 0.06 }),
	),
	tick: def("HxjVKT", "ui", () =>
		tone({ freq: 1500, dur: 0.03, type: "square", vol: 0.04 }),
	),
	fortune: def("VDnXCJ", "battle", () =>
		jingle(["a5", "e6", "a6"], 0.07, { type: "sine", vol: 0.15 }),
	),
	burn: def("PQNT0M", "battle", () =>
		noise({ dur: 0.5, freq: 600, to: 200, q: 0.6, vol: 0.2 }),
	),
	coin: def("ouzlG6", "field", () => {
		for (let i = 0; i < 6; i++)
			tone({ freq: 2200, dur: 0.03, type: "square", vol: 0.03, at: i * 0.12 });
	}),
	slam: def("W7Z0Eh", "impact", () => {
		noise({ dur: 0.4, freq: 300, to: 60, vol: 0.4 });
		tone({ freq: 70, to: 35, dur: 0.4, type: "sawtooth", vol: 0.2 });
	}),
	win: def("tSHy6V", "jingle", () =>
		jingle(["c5", "e5", "g5", "c6", "r", "g5", "c6"], 0.11, {
			type: "square",
			vol: 0.1,
			hold: 8,
		}),
	),
	lose: def("rEaCCP", "jingle", () =>
		jingle(["g4", "f4", "e-4", "c4"], 0.18, {
			type: "triangle",
			vol: 0.18,
			hold: 6,
		}),
	),
	ng: def("ZDEM7V", "ui", () =>
		tone({ freq: 200, dur: 0.1, type: "square", vol: 0.06 }),
	),
};

preloadSamples(urls);
