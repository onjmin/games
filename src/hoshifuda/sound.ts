// 効果音。RPGEN の素材（rpgen-search で探して public/hoshifuda/se/<id>.mp3 に置いた）を鳴らす。
// 取れないときと、読みこみが終わる前は、その場で合成した音にかえる（shared/sfx.ts）。
//
// ■ 大きさ（ラウドネス）
// 素材のままだと大きさが 19 LU ほどばらつく（-24〜-5 LUFS）。そこで素材ごとに測った大きさ（LOUD）から、
// 区分ごとの目標（TARGET。最終出力の LUFS）になるよう倍率をかける。BGM は -23 LUFS（music.ts）を基準にして、
// 何度も鳴る操作音は小さく、攻撃・回復は BGM より少し大きく、会心の一撃や着地の衝撃はいちばん大きくする。
// 測り方は shared/sfx.ts。素材を足したり替えたりしたら、`node scripts/se-loudness.mjs hoshifuda` で
// 測りなおして LOUD を書きかえる。

import { jingle, noise, tone } from "../shared/audio";
import { type Loud, sampleSfx } from "../shared/sfx";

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

/** 測った大きさ [L（LUFS）, true peak（dBTP）, 頭の無音（ms）]。（ ）は RPGEN の素材名 */
const LOUD: Record<string, Loud> = {
	// <loudness>
	GklUsK: [-20.2, -15.3, 10], // ﾄﾞﾗｸｴｶｰｿﾙ
	DkePps: [-17.4, 0.2, 90], // 紙をめくる音
	h50BUS: [-2.3, 0.7, 0], // マリオ3-カード
	FTCG4H: [-15.8, -9.9, 20], // FF 逃げる
	AdYsD7: [-10.7, 0.2, 10], // [ツクール]フラッシュ
	s4F8yQ: [-8.2, 0, 40], // [自然癒]深緑の温もり
	kRaKfN: [-19, -9.7, 0], // [ポケ]着地
	"1NR7Gu": [-6.7, -0.1, 40], // [ツクール]アイテム
	wGCfnC: [-17.4, -15.7, 40], // ﾄﾞﾗｸｴ呪文
	n0fqek: [-10.3, -3.6, 30], // ﾄﾞﾗｸｴ攻撃時
	"7JKd21": [-5.9, -0.7, 10], // ﾄﾞﾗｸｴ攻撃
	"3xdWAT": [-12.6, -7.8, 0], // [ﾄﾞﾗｸｴ3]会心の一撃
	DApPoE: [-12.1, -3, 0], // 撃破音
	n0UqyV: [-24.1, -20.9, 60], // ﾄﾞﾗｸｴ5回復
	jVuw6M: [-10.8, -0.6, 40], // [ツクール]バフ
	GVcUB2: [-18.8, -0.5, 0], // [Minecraft]石1
	VocXum: [-17, -7.1, 0], // FF 盾ガード
	S2cI2P: [-12.9, -0.3, 10], // ガラス
	nxfqEP: [-5.4, 2.5, 40], // [ツクール]氷系
	"5gsQbG": [-11.9, -11.9, 0], // [マリオRPG]睡眠
	eak6tQ: [-11, 0.7, 90], // [ツクール]沈黙
	WiZ0AR: [-9.1, -0.1, 10], // [ツクール]デバフ
	DUfPo9: [-15.9, -0.4, 0], // [Minecraft]武器破損
	"9g1Fwk": [-12.2, -8.7, 10], // 幽霊音(低)
	QWmAiA: [-14.2, -2, 0], // 消滅
	AeNs0l: [-11.3, -6, 50], // ﾄﾞﾗｸｴﾐｽ
	NpQzGz: [-21.2, -14.3, 10], // 雷
	MmQnbe: [-10.1, -0.8, 40], // [ツクール]逃走
	jVZwZE: [-11.6, 0, 10], // [ツクール]場所移動
	etf6Rz: [-3.4, 2.2, 30], // 龍騎/変身音
	rlDCFo: [-17, -10.6, 0], // [マリオRPG]いいもの
	s4Y8HY: [-13.5, -1.4, 30], // [ツクール]装備
	Tth1RZ: [-5.9, 1.3, 0], // [FF7CC]パワーサージ
	"3c5WT6": [-19.4, -9.8, 70], // FF 魔法効果
	"7rvdIi": [-9.2, -4.5, 0], // [マリオRPG]Sフラワー
	TEz1SV: [-15.8, -6.3, 0], // 萎縮
	"538Qz4": [-12.6, 0.5, 0], // [Minecraft]飲物
	FM2G43: [-13.8, -0.4, 40], // [ツクール]売買
	"90yFhr": [-13.2, -5.9, 70], // FF 斬鉄剣
	FMcGao: [-6.4, 0.9, 40], // [ツクール]聖2
	OwFJHF: [-22.2, -11.6, 10], // FF ターン開始時
	Kyp5z7: [-21.3, -16.7, 0], // 決定
	HxjVKT: [-22.8, -13.9, 10], // FF カーソル
	jQjwvm: [-16.1, -0.4, 0], // 大時計
	VDnXCJ: [-15.3, -6.5, 0], // chimes
	PQNT0M: [-8.9, 0.9, 0], // 魔法音(炎系)
	ouzlG6: [-12.8, -7.2, 0], // [マリオRPG]コイン
	W7Z0Eh: [-16, -4.9, 330], // 倒れる/ぶつかる音
	tSHy6V: [-13.7, -7.8, 10], // ﾄﾞﾗｸｴ戦闘終了
	rEaCCP: [-10.5, -5.8, 550], // [ﾄﾞﾗｸｴ]全滅
	ZDEM7V: [-14, -3.6, 0], // FF 使用不可
	// </loudness>
};

/** 素材の音（なければ合成の音） */
const def = sampleSfx("hoshifuda/se", TARGET, LOUD);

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
	legend: def("s4F8yQ", "jingle", () =>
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
	/** におうだちの石垣がせり上がる（石を置く音を小さく低く。いくつも同時に建っても1回） */
	wallRise: def(
		"GVcUB2",
		"ui",
		() => noise({ dur: 0.2, freq: 300, to: 120, vol: 0.12 }),
		{ gap: 0.15 },
	),
	/** におうだちの石垣ができあがる（盾の音を小さく） */
	wallDone: def(
		"VocXum",
		"ui",
		() => tone({ freq: 1600, to: 900, dur: 0.12, type: "triangle", vol: 0.08 }),
		{ gap: 0.15 },
	),
	glass: def("S2cI2P", "battle", () => {
		noise({ dur: 0.2, freq: 5200, q: 3, vol: 0.12 });
		tone({ freq: 2400, to: 1200, dur: 0.18, type: "triangle", vol: 0.08 });
	}),
	freeze: def("nxfqEP", "battle", () => {
		noise({ dur: 0.3, freq: 6000, to: 2000, q: 4, vol: 0.12 });
		tone({ freq: 1800, to: 2600, dur: 0.2, type: "sine", vol: 0.08 });
	}),
	/** 眠らせる */
	sleep: def("5gsQbG", "battle", () =>
		jingle(["e5", "c5", "a4"], 0.12, { type: "sine", vol: 0.08 }),
	),
	/** 封印（効果を消す） */
	seal: def("eak6tQ", "battle", () =>
		tone({ freq: 300, to: 150, dur: 0.3, type: "square", vol: 0.08 }),
	),
	/** 弱体化（-N/-N） */
	debuff: def("WiZ0AR", "battle", () =>
		jingle(["c6", "g5", "c5"], 0.06, { type: "square", vol: 0.06 }),
	),
	/** 受けるダメージ2倍（守りがくだける） */
	vuln: def("DUfPo9", "battle", () => {
		noise({ dur: 0.15, freq: 3000, to: 800, q: 2, vol: 0.14 });
		tone({ freq: 700, to: 350, dur: 0.15, type: "square", vol: 0.05 });
	}),
	/** 死相（やがて死ぬ） */
	doom: def("9g1Fwk", "battle", () =>
		tone({ freq: 220, to: 180, dur: 0.6, type: "sine", vol: 0.12 }),
	),
	/** 消滅 */
	exile: def("QWmAiA", "battle", () =>
		noise({ dur: 0.5, freq: 4000, to: 600, q: 1.2, vol: 0.12 }),
	),
	/** ダメージ0（戦闘以外のダメージを受けない・受けるダメージを0にする） */
	guard: def("AeNs0l", "battle", () =>
		jingle(["g5", "e5", "c5"], 0.04, { type: "square", vol: 0.06 }),
	),
	bolt: def("NpQzGz", "battle", () => {
		noise({ dur: 0.4, freq: 3000, to: 200, vol: 0.34 });
		tone({ freq: 90, to: 40, dur: 0.35, type: "sawtooth", vol: 0.16 });
	}),
	/** ユニットが手札へもどる */
	bounce: def("MmQnbe", "battle", () =>
		noise({ dur: 0.25, freq: 1200, to: 3000, q: 1.5, vol: 0.12 }),
	),
	/** 前列と後列が入れかわる */
	swap: def("jVZwZE", "battle", () => {
		noise({ dur: 0.12, freq: 2000, to: 800, q: 1.5, vol: 0.1 });
		noise({ dur: 0.12, freq: 800, to: 2000, q: 1.5, vol: 0.1, at: 0.14 });
	}),
	/** ユニットが別のユニットに変わる */
	transform: def("etf6Rz", "battle", () =>
		tone({ freq: 400, to: 1600, dur: 0.4, type: "sawtooth", vol: 0.06 }),
	),
	/** 相手のカードをぬすむ */
	steal: def("rlDCFo", "battle", () =>
		jingle(["c5", "e5", "g5", "c6"], 0.05, { type: "square", vol: 0.06 }),
	),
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
	/** MP・最大MPがふえる */
	mana: def("7rvdIi", "battle", () =>
		jingle(["c6", "e6", "g6", "c7"], 0.04, { type: "triangle", vol: 0.1 }),
	),
	/** MP がへる */
	manaDown: def("TEz1SV", "battle", () =>
		tone({ freq: 800, to: 250, dur: 0.3, type: "triangle", vol: 0.1 }),
	),
	/** まほうのせいすいを飲む */
	drink: def("538Qz4", "battle", () => {
		for (let i = 0; i < 3; i++)
			noise({ dur: 0.08, freq: 500, to: 300, vol: 0.12, at: i * 0.12 });
	}),
	/** 手札のコストが下がる */
	discount: def("FM2G43", "battle", () =>
		jingle(["e6", "c6"], 0.06, { type: "square", vol: 0.06 }),
	),
	/** 必殺技（テンションを使う札） */
	finisher: def("90yFhr", "impact", () => {
		noise({ dur: 0.2, freq: 2000, to: 400, vol: 0.25 });
		jingle(["c5", "g5", "c6"], 0.06, { type: "sawtooth", vol: 0.06, hold: 6 });
	}),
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
	/** 持ち時間のカウントダウン（のこり30秒から1秒ごと） */
	clock: def("jQjwvm", "field", (r) =>
		tone({ freq: 1500 * r, dur: 0.08, type: "triangle", vol: 0.08 }),
	),
	/** 持ち時間のカウントダウン（のこり10秒から。大きくして、高さは呼ぶほうで上げる） */
	clockLate: def("jQjwvm", "battle", (r) =>
		tone({ freq: 1500 * r, dur: 0.08, type: "triangle", vol: 0.14 }),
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
