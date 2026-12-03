// 効果音。RPGEN の素材（rpgen-search で探して public/pom/se/<id>.mp3 に置いた）を鳴らす。
// 取れないときと、読みこみが終わる前は、その場で合成した音にかえる（shared/sfx.ts）。
// カービィの素材は使わない（元のゲームの音をなぞらないため）。
//
// ■ 大きさ（ラウドネス）
// 素材ごとに測った大きさ（LOUD）から、区分ごとの目標（TARGET。最終出力の LUFS）になるよう倍率をかける。
// BGM は -23 LUFS（music.ts）を基準に、ジャンプや着地のように何度も鳴る音は小さく、
// 当てた・やられた音は BGM の上に聞こえるように、ボスの地ひびきや爆発はいちばん大きくする。
// 押しっぱなしで続けて鳴る音（火・氷の息・吸いこみなど）は区分を loop にし、gap で重なりすぎないようにする。
// 測り方は shared/sfx.ts。素材を足したり替えたりしたら、`node scripts/se-loudness.mjs pom` で
// 測りなおして LOUD を書きかえる。

import { jingle, noise, tone } from "../shared/audio";
import { type Loud, sampleSfx } from "../shared/sfx";

type Kind = "ui" | "move" | "loop" | "field" | "battle" | "impact" | "jingle";

/** 区分ごとの目標（最終出力の LUFS。BGM は -23） */
const TARGET: Record<Kind, number> = {
	/** メニュー・時計の音。何度も鳴るので控えめ */
	ui: -30,
	/** ジャンプ・着地・泳ぐなど、動くたびに鳴る音 */
	move: -27,
	/** 押しっぱなしで続けて鳴る音（重なって大きく聞こえる） */
	loop: -29,
	/** 吸う・はく・扉・水・しかけなど */
	field: -25,
	/** 技・当てた音・やられた音。BGM の上に聞こえるように */
	battle: -22,
	/** ボスの地ひびき・爆発・雷。いちばん目立たせる */
	impact: -19,
	/** コピー・クリア・ミス・1UP などの短い曲 */
	jingle: -24,
};

/** 測った大きさ [L（LUFS）, true peak（dBTP）, 頭の無音（ms）]。（ ）は RPGEN の素材名 */
const LOUD: Record<string, Loud> = {
	// <loudness>
	mYWx64: [-6.2, 0.6, 0], // エネルギー球(チャージ)
	"7DJdSZ": [-20.9, -18.9, 0], // 落ちる
	oY6laX: [-3.7, 0, 0], // 魔界村-植物
	AWEsg7: [-18.8, -0.4, 0], // [Minecraft]木1
	wGCfnC: [-17.4, -15.7, 40], // ﾄﾞﾗｸｴ呪文
	Ngz1AX: [-9, -4.7, 0], // 泡の音2
	zVcKAw: [-8.9, -4.8, 0], // 泡の音3
	tGLyTT: [-7.9, -0.4, 0], // 重厚
	lFwisU: [-14.4, -5.2, 0], // [Minecraft]消火
	sqE8yJ: [-2.7, 2.5, 0], // マリオ3-大ｼﾞｬﾝﾌﾟ
	ouzlG6: [-12.8, -7.2, 0], // [マリオRPG]コイン
	C2JSQa: [-8.9, -3.6, 0], // 注意音
	"2MfY6z": [-16.8, -6.6, 0], // ding
	th6yCr: [-9.7, -0.4, 10], // [ツクール]チャイム・ピンポン
	HxjVKT: [-22.8, -13.9, 10], // FF カーソル
	qyR3Q0: [-0.2, 0.4, 0], // マリオ3-ｺｲﾝ
	h5IB9Z: [-3.5, 1.3, 0], // マリオ3-ﾎﾟｲﾝﾄ
	FTCG4H: [-15.8, -9.9, 20], // FF 逃げる
	LM9pn5: [-13.2, -2.9, 0], // rise
	rzXCtC: [-4.9, 1.8, 0], // マリオ3-壁
	HlYVmj: [-5.5, 4.8, 120], // ダメージ
	hFhBTQ: [-10.9, 0.4, 320], // 剣を振るう音
	"1SF7Br": [-13.5, -0.3, 0], // 沼に飛び込む音
	z9vcbT: [-10.9, -0.5, 0], // 食べる音Ⅱ
	Q1CAWo: [-16, -0.4, 60], // 噛みつく音
	Kyp5z7: [-21.3, -16.7, 0], // 決定
	XDabHl: [-27.8, -13.2, 0], // カーソル
	DUfPo9: [-15.9, -0.4, 0], // [Minecraft]武器破損
	uGt2Mb: [-7.2, 0.1, 0], // 水に飛び込む音
	dFc4hs: [-24.4, -14.2, 0], // アイテム
	"82RRs0": [-10.1, -7.4, 330], // はずれ
	RJwe7P: [-12, -4.2, 30], // [ツクール]ジャンプ
	PUMNHM: [-15.9, -0.4, 0], // [Minecraft]落下(小)
	DkKPTF: [-1.7, -0.7, 10], // 跳ねる
	Cz7Sg7: [-12.4, -0.2, 0], // バールを振る
	"2FWYSN": [-17, -7.7, 40], // 高級乗用車に衝突する音
	"1lg7B1": [-22.2, -19.3, 40], // 爆発
	DjrP3h: [-9.7, 0.6, 0], // 食べる音
	XdQbwb: [-3.9, 2.6, 0], // 手榴弾(爆発)
	XyhbTo: [-14.8, -4.6, 0], // Teleport
	UJnLJo: [-20.4, -5, 0], // 909 ClosedHat
	"0N5T3P": [-22.8, -3.7, 10], // Click
	"1By7B0": [-13, -6.9, 0], // ぷよ
	v9Xmo6: [-12.7, -0.3, 0], // 飛び出す
	WlY0EN: [-13.1, -0.2, 10], // 飲み込む音
	aD8tEr: [-2.8, 1.4, 0], // マリオ3-ｷﾉｺ
	TEz1SV: [-15.8, -6.3, 0], // 萎縮
	VaBXqn: [-8, 0.1, 0], // 命中
	J9caUS: [-9, -0.5, 0], // 破裂
	CiuSo7: [-7.7, -4.1, 0], // [マリオRPG]回復
	s098YP: [-20.1, -0.4, 0], // [Minecraft]石2
	HDbV5i: [-22.3, -13.3, 0], // fire
	mLHxrK: [-15.6, -5, 10], // ドルアーガ/斬る
	"8x4RbZ": [-18.1, -4.5, 0], // 東方 グレイズ音
	jArwmv: [-7.8, 2.7, 0], // マリオ3-ﾎﾟｺｯ
	rlDCFo: [-17, -10.6, 0], // [マリオRPG]いいもの
	jVZwZE: [-11.6, 0, 10], // [ツクール]場所移動
	"7zYdm0": [-3.3, 1.8, 10], // [ツクール]モンスター3
	XD1bxE: [-16.3, -12, 0], // ズシン
	BQhjMK: [-9, 0, 0], // 空振り
	"3xdWAT": [-12.6, -7.8, 0], // [ﾄﾞﾗｸｴ3]会心の一撃
	C9sS47: [-16.8, -9.6, 0], // ドルアーガ/miss
	"3Y1WDA": [-12.4, -3.9, 0], // tada
	YFbES4: [-5.4, 0.9, 0], // [FF7CC]戦闘終了
	MmQnbe: [-10.1, -0.8, 40], // [ツクール]逃走
	"9RtFUy": [-3, 0.7, 0], // マリオ3-すべる
	dxJ45Q: [-11.6, -2.8, 20], // 加入
	"0EcTeU": [-7.1, -0.5, 0], // backwarp
	Yb4EnA: [-14.5, -8.5, 0], // FF ダメージ
	QWmAiA: [-14.2, -2, 0], // 消滅
	H7jVen: [-5, 0.5, 0], // マリオ3-泳ぐ
	aCOtzT: [-14, -3.6, 320], // 水音
	fQ89K4: [-6.5, 0.6, 0], // 魔界村-高波迫る
	"2ZzYrh": [-7.5, -0.7, 0], // icespell
	QSRAPG: [-21.8, -13.3, 0], // ice storm
	NBsz1M: [-15.4, -0.9, 50], // [マリオRPG]甲羅キック
	R7Ve5N: [-12.3, 0.6, 0], // [Minecraft]ガラス1
	YQ0ESD: [-17.6, -0.6, 0], // [Minecraft]落下(大)
	URALPB: [-5, 0.5, 0], // 魔界村-鎧装着
	M7xnmE: [-11.8, -1.9, 0], // [マリオRPG]ハンマー
	wGEfAY: [-10.3, -1.2, 330], // 空を飛ぶ/滑空する音
	PQNT0M: [-8.9, 0.9, 0], // 魔法音(炎系)
	RSetbN: [-9.5, -4.7, 0], // 泡の音1
	tlNyE9: [-5.9, 1, 0], // 魔界村-高波
	ZIeM1O: [-22.7, -12.7, 70], // 岩の音
	sTJ89N: [-15.7, -7.5, 0], // 上昇
	Ye4E4T: [-6.5, 1.2, 50], // [ツクール]風系
	Qy7A0i: [-13.4, -1.2, 0], // 拍子木
	kR9KFk: [-5.7, -0.3, 0], // [ドンキー]ボーナス入口出現
	Q3NA30: [-12.6, -0.2, 0], // [Minecraft]閉扉
	"839RZT": [-3.5, 2.2, 0], // マリオ3-豆の木
	amDtMl: [-10.1, -8.2, 0], // [マリオRPG]1UP
	eIw6qU: [-12.7, -8.5, 0], // FF 剣攻撃
	oLrlUq: [-4.8, 0.9, 20], // [ツクール]斬撃
	TDO1Aj: [-8.6, -0.4, 0], // YARI
	PjKNnb: [-4.1, 2, 0], // 魔界村-斧
	W7Z0Eh: [-16, -4.9, 330], // 倒れる/ぶつかる音
	iYUDMf: [-8.6, -2.2, 60], // [マリオRPG]腕回し
	mQpxqn: [-16.1, -8.1, 0], // 光線
	"9BFwhq": [-6.3, -5.5, 0], // ping
	EKJhy7: [-3.5, 2.3, 0], // マリオ3-尻尾
	PUvN4F: [-19, 0, 0], // [Minecraft]着火
	"95bF44": [-9.8, -4.3, 0], // [マリオRPG]ファイアボール
	"0SJTYf": [-18.1, -9.3, 90], // ﾎﾟﾝ
	"1oZ7v4": [-27.6, -0.8, 0], // [Minecraft]炎上
	VtiXwN: [-10.3, -0.5, 0], // mahou
	"7jNdAO": [-5.8, -0.9, 40], // growCube/設置
	"4aUO0j": [-21.6, -11.2, 20], // 飛行
	uFU201: [-5.1, 0.3, 0], // 魔界村-雷
	V7UXpN: [-6.9, 0.2, 0], // エネルギー球(爆発)
	R75er3: [-20.6, -18.1, 0], // パカッ
	"07CTUg": [-8.3, -6.4, 0], // ホイッスル風
	pOOknR: [-10.8, -0.6, 0], // 摩擦
	PLsNO9: [-15.3, -7.9, 0], // 下降
	zhDcbS: [-5.7, -3.8, 350], // 鳥の鳴き声
	wkdf3X: [-7.1, 0, 0], // クラゲ射出
	csMuCw: [-19, -10, 0], // [自然癒]カーソル・移動
	yBprPg: [-6.8, -0.2, 10], // [自然癒]カーソル・決定
	w0gfEm: [-10.3, -5.6, 0], // ポーズ
	// </loudness>
};

/** 素材の音（なければ合成の音） */
export const def = sampleSfx("pom/se", TARGET, LOUD);

export const se = {
	jump: def("RJwe7P", "move", () =>
		tone({ freq: 380, to: 760, dur: 0.1, vol: 0.1 }),
	),
	puff: def("1By7B0", "move", () =>
		tone({ freq: 540, to: 360, dur: 0.09, type: "triangle", vol: 0.22 }),
	),
	exhale: def("FTCG4H", "field", () =>
		noise({ dur: 0.18, freq: 1400, to: 500, vol: 0.22 }),
	),
	inhale: def(
		"LM9pn5",
		"loop",
		() => noise({ dur: 0.24, freq: 500, to: 2400, q: 2, vol: 0.16 }),
		{ gap: 0.45 },
	),
	gulp: def("DjrP3h", "field", () =>
		tone({ freq: 240, to: 110, dur: 0.12, vol: 0.14 }),
	),
	spit: def("v9Xmo6", "field", () => {
		tone({ freq: 900, to: 300, dur: 0.14, vol: 0.12 });
		noise({ dur: 0.12, freq: 2200, vol: 0.1 });
	}),
	swallow: def("WlY0EN", "field", () =>
		tone({ freq: 330, to: 140, dur: 0.22, type: "triangle", vol: 0.3 }),
	),
	copy: def("aD8tEr", "jingle", () =>
		jingle(["c5", "e5", "g5", "c6"], 0.06, { vol: 0.1, hold: 5 }),
	),
	drop: def("TEz1SV", "field", () =>
		tone({ freq: 760, to: 300, dur: 0.25, type: "triangle", vol: 0.2 }),
	),
	hit: def("VaBXqn", "battle", () =>
		noise({ dur: 0.1, freq: 1500, to: 400, vol: 0.22 }),
	),
	defeat: def("J9caUS", "battle", () => {
		noise({ dur: 0.2, freq: 900, to: 200, vol: 0.22 });
		tone({ freq: 600, to: 1200, dur: 0.08, vol: 0.06 });
	}),
	hurt: def("HlYVmj", "battle", () =>
		tone({ freq: 520, to: 130, dur: 0.3, type: "sawtooth", vol: 0.14 }),
	),
	star: def("qyR3Q0", "field", () => {
		tone({ freq: 1320, dur: 0.06, vol: 0.06 });
		tone({ freq: 1760, dur: 0.12, vol: 0.06, at: 0.05 });
	}),
	heal: def("CiuSo7", "jingle", () =>
		jingle(["e5", "g5", "c6"], 0.07, { type: "triangle", vol: 0.25 }),
	),
	land: def("PUMNHM", "move", () => noise({ dur: 0.06, freq: 300, vol: 0.1 })),
	/** 石になって転がる（ごろごろ） */
	roll: def(
		"s098YP",
		"move",
		() => noise({ dur: 0.08, freq: 400, to: 200, q: 1, vol: 0.12 }),
		{ gap: 0.2 },
	),
	fire: def(
		"HDbV5i",
		"loop",
		() => noise({ dur: 0.2, freq: 500, to: 260, q: 0.7, vol: 0.18 }),
		{ gap: 0.3 },
	),
	/** ブーメランを投げる（短く空を切る音） */
	cutter: def("mLHxrK", "field", () =>
		noise({ dur: 0.1, freq: 1800, to: 3200, q: 1.4, vol: 0.12 }),
	),
	/** ブーメランが飛んでいる間の回る音（小さく、間をあける） */
	cutterSpin: def(
		"Cz7Sg7",
		"loop",
		() => noise({ dur: 0.06, freq: 1600, to: 2400, q: 2, vol: 0.05 }),
		{ gap: 0.2 },
	),
	spark: def("8x4RbZ", "loop", () => {
		noise({ dur: 0.08, freq: 4000, q: 3, vol: 0.1 });
		tone({ freq: 2200, to: 1800, dur: 0.05, vol: 0.03 });
	}),
	block: def("jArwmv", "field", () =>
		noise({ dur: 0.14, freq: 700, to: 260, vol: 0.22 }),
	),
	flag: def("rlDCFo", "jingle", () =>
		jingle(["g5", "c6", "e6"], 0.07, { vol: 0.08 }),
	),
	door: def("jVZwZE", "field", () =>
		tone({ freq: 300, to: 900, dur: 0.3, type: "triangle", vol: 0.2 }),
	),
	roar: def("7zYdm0", "impact", () => {
		noise({ dur: 0.9, freq: 200, to: 90, q: 0.8, vol: 0.4 });
		tone({ freq: 95, to: 60, dur: 0.9, type: "sawtooth", vol: 0.12 });
	}),
	stomp: def("XD1bxE", "impact", () => {
		noise({ dur: 0.25, freq: 140, to: 60, q: 0.7, vol: 0.45 });
		tone({ freq: 80, to: 40, dur: 0.25, type: "sine", vol: 0.4 });
	}),
	throwRock: def("BQhjMK", "field", () =>
		noise({ dur: 0.12, freq: 600, to: 1300, vol: 0.14 }),
	),
	bossHit: def("3xdWAT", "impact", () => {
		noise({ dur: 0.12, freq: 900, to: 300, vol: 0.28 });
		tone({ freq: 220, to: 120, dur: 0.12, vol: 0.1 });
	}),
	boom: def("XdQbwb", "impact", () =>
		noise({ dur: 0.35, freq: 320, to: 80, q: 0.6, vol: 0.38 }),
	),
	miss: def("C9sS47", "jingle", () =>
		jingle(["c6", "g5", "e5", "c5", "r", "g4", "c4"], 0.1, {
			vol: 0.1,
			hold: 4,
		}),
	),
	clear: def("3Y1WDA", "jingle", () =>
		jingle(["g4", "c5", "e5", "g5", "r", "e5", "g5", "c6/e6"], 0.09, {
			vol: 0.1,
			hold: 8,
		}),
	),
	bossDown: def("YFbES4", "jingle", () =>
		jingle(["c5", "d5", "e5", "g5", "c6"], 0.08, {
			type: "triangle",
			vol: 0.25,
			hold: 6,
		}),
	),
	dash: def("MmQnbe", "move", () =>
		noise({ dur: 0.12, freq: 900, to: 2000, q: 1, vol: 0.12 }),
	),
	slide: def("9RtFUy", "move", () =>
		noise({ dur: 0.24, freq: 1800, to: 500, q: 0.8, vol: 0.16 }),
	),
	summon: def("dxJ45Q", "jingle", () =>
		jingle(["g5", "c6", "e6", "g6"], 0.05, { type: "triangle", vol: 0.22 }),
	),
	recall: def("0EcTeU", "jingle", () =>
		jingle(["g6", "e6", "c6"], 0.05, { type: "triangle", vol: 0.2 }),
	),
	helperHurt: def("Yb4EnA", "field", () =>
		tone({ freq: 640, to: 220, dur: 0.18, type: "triangle", vol: 0.2 }),
	),
	helperDown: def("QWmAiA", "jingle", () =>
		jingle(["e5", "c5", "a4"], 0.09, { type: "triangle", vol: 0.22 }),
	),
	boing: def("DkKPTF", "move", () =>
		tone({ freq: 220, to: 880, dur: 0.18, type: "triangle", vol: 0.25 }),
	),
	swim: def("H7jVen", "move", () =>
		noise({ dur: 0.1, freq: 700, to: 400, q: 1.5, vol: 0.08 }),
	),
	splash: def("uGt2Mb", "field", () =>
		noise({ dur: 0.25, freq: 1200, to: 300, q: 0.8, vol: 0.18 }),
	),
	water: def("aCOtzT", "field", () =>
		noise({ dur: 0.1, freq: 1600, to: 900, q: 2, vol: 0.1 }),
	),
	tide: def("fQ89K4", "field", () =>
		noise({ dur: 1.2, freq: 300, to: 700, q: 0.6, vol: 0.12 }),
	),
	freeze: def("2ZzYrh", "battle", () => {
		tone({ freq: 1800, to: 2600, dur: 0.12, type: "triangle", vol: 0.12 });
		noise({ dur: 0.15, freq: 5000, q: 4, vol: 0.06 });
	}),
	icebreath: def(
		"QSRAPG",
		"loop",
		() => noise({ dur: 0.18, freq: 3000, to: 1800, q: 1.5, vol: 0.1 }),
		{ gap: 0.3 },
	),
	coldPuff: def(
		"QSRAPG",
		"loop",
		() => noise({ dur: 0.15, freq: 2600, to: 1600, q: 1.5, vol: 0.06 }),
		{ gap: 0.3 },
	),
	kick: def("NBsz1M", "battle", () =>
		tone({ freq: 300, to: 160, dur: 0.08, vol: 0.18 }),
	),
	shatter: def("R7Ve5N", "battle", () => {
		noise({ dur: 0.14, freq: 4200, to: 2000, q: 2, vol: 0.14 });
		tone({ freq: 2400, to: 1800, dur: 0.06, vol: 0.05 });
	}),
	crack: def("s098YP", "field", () =>
		noise({ dur: 0.08, freq: 3000, q: 4, vol: 0.08 }),
	),
	thud: def("YQ0ESD", "impact", () => {
		noise({ dur: 0.18, freq: 160, to: 70, q: 0.7, vol: 0.32 });
		tone({ freq: 90, to: 50, dur: 0.16, type: "sine", vol: 0.25 });
	}),
	stoneOn: def("URALPB", "field", () =>
		tone({ freq: 160, to: 90, dur: 0.12, type: "square", vol: 0.08 }),
	),
	hammer: def("M7xnmE", "battle", () =>
		noise({ dur: 0.1, freq: 900, to: 500, q: 1, vol: 0.18 }),
	),
	whoosh: def("hFhBTQ", "field", () =>
		noise({ dur: 0.16, freq: 1600, to: 3000, q: 1, vol: 0.12 }),
	),
	glide: def(
		"wGEfAY",
		"move",
		() => tone({ freq: 700, to: 900, dur: 0.08, type: "triangle", vol: 0.08 }),
		{ gap: 1.0 },
	),
	lava: def("PQNT0M", "field", () => {
		noise({ dur: 0.3, freq: 600, to: 200, q: 0.7, vol: 0.25 });
		tone({ freq: 400, to: 900, dur: 0.12, vol: 0.06 });
	}),
	steam: def("lFwisU", "field", () =>
		noise({ dur: 0.4, freq: 2200, to: 800, q: 0.5, vol: 0.12 }),
	),
	bubble: def("RSetbN", "field", () =>
		tone({ freq: 300, to: 600, dur: 0.08, type: "sine", vol: 0.12 }),
	),
	geyser: def("tlNyE9", "field", () =>
		noise({ dur: 0.6, freq: 400, to: 1200, q: 0.6, vol: 0.28 }),
	),
	crumble: def("ZIeM1O", "field", () =>
		noise({ dur: 0.2, freq: 500, to: 200, q: 1, vol: 0.14 }),
	),
	windWarn: def("sTJ89N", "field", () =>
		noise({ dur: 0.9, freq: 500, to: 1400, q: 1.2, vol: 0.08 }),
	),
	gust: def("Ye4E4T", "field", () =>
		noise({ dur: 2.2, freq: 900, to: 600, q: 0.7, vol: 0.14 }),
	),
	tick: def("HxjVKT", "ui", () =>
		tone({ freq: 1600, dur: 0.03, type: "square", vol: 0.04 }),
	),
	tock: def("Qy7A0i", "ui", () =>
		tone({ freq: 1000, dur: 0.05, type: "square", vol: 0.06 }),
	),
	gateOpen: def("kR9KFk", "jingle", () =>
		jingle(["c5", "g5", "c6"], 0.05, { type: "triangle", vol: 0.18 }),
	),
	gateClose: def("Q3NA30", "field", () =>
		tone({ freq: 200, to: 120, dur: 0.2, type: "square", vol: 0.1 }),
	),
	seed: def("839RZT", "jingle", () =>
		jingle(["e6", "g6", "b6", "e7"], 0.06, {
			type: "triangle",
			vol: 0.2,
			hold: 4,
		}),
	),
	oneUp: def("amDtMl", "jingle", () =>
		jingle(["e5", "g5", "e6", "c6", "d6", "g6"], 0.07, { vol: 0.1, hold: 3 }),
	),
	// ───── 技（剣・斧・ドラゴン・魔女・ユニコーンとため技） ─────
	slash: def("eIw6qU", "battle", () =>
		noise({ dur: 0.09, freq: 3400, to: 1600, q: 1.4, vol: 0.14 }),
	),
	slashBig: def("oLrlUq", "battle", () => {
		noise({ dur: 0.18, freq: 2600, to: 900, q: 1, vol: 0.18 });
		tone({ freq: 1200, to: 500, dur: 0.12, type: "triangle", vol: 0.06 });
	}),
	thrust: def("TDO1Aj", "battle", () =>
		noise({ dur: 0.14, freq: 1200, to: 3600, q: 1.6, vol: 0.14 }),
	),
	chop: def("PjKNnb", "battle", () => {
		noise({ dur: 0.12, freq: 500, to: 250, q: 1, vol: 0.22 });
		tone({ freq: 180, to: 110, dur: 0.08, type: "square", vol: 0.05 });
	}),
	axeSpin: def("Cz7Sg7", "loop", () =>
		noise({ dur: 0.08, freq: 1100, to: 1800, q: 2, vol: 0.06 }),
	),
	quake: def("W7Z0Eh", "impact", () => {
		noise({ dur: 0.3, freq: 200, to: 70, q: 0.6, vol: 0.32 });
		tone({ freq: 70, to: 40, dur: 0.25, type: "sine", vol: 0.28 });
	}),
	spin: def("iYUDMf", "battle", () =>
		noise({ dur: 0.22, freq: 900, to: 2600, q: 1.2, vol: 0.1 }),
	),
	wave: def("mQpxqn", "battle", () =>
		tone({ freq: 500, to: 1600, dur: 0.18, type: "triangle", vol: 0.14 }),
	),
	charge: def("mYWx64", "field", () =>
		tone({ freq: 300, to: 700, dur: 0.25, type: "triangle", vol: 0.06 }),
	),
	chargeReady: def("9BFwhq", "field", () =>
		jingle(["c6", "g6"], 0.04, { type: "triangle", vol: 0.12 }),
	),
	flap: def("EKJhy7", "move", () =>
		noise({ dur: 0.1, freq: 600, to: 300, q: 0.8, vol: 0.12 }),
	),
	ember: def("PUvN4F", "loop", () =>
		noise({ dur: 0.12, freq: 700, to: 300, q: 0.8, vol: 0.1 }),
	),
	fireball: def("95bF44", "battle", () => {
		noise({ dur: 0.16, freq: 600, to: 250, q: 0.7, vol: 0.18 });
		tone({ freq: 300, to: 160, dur: 0.1, type: "sawtooth", vol: 0.04 });
	}),
	pop: def("0SJTYf", "field", () =>
		noise({ dur: 0.12, freq: 900, to: 300, q: 0.7, vol: 0.14 }),
	),
	burn: def("1oZ7v4", "field", () =>
		noise({ dur: 0.4, freq: 800, to: 400, q: 0.5, vol: 0.1 }),
	),
	magic: def("VtiXwN", "battle", () =>
		jingle(["e6", "b6"], 0.035, { type: "triangle", vol: 0.12 }),
	),
	platform: def("7jNdAO", "field", () =>
		jingle(["c6", "e6", "g6"], 0.04, { type: "triangle", vol: 0.14 }),
	),
	broom: def("4aUO0j", "move", () =>
		noise({ dur: 0.3, freq: 1400, to: 2400, q: 1, vol: 0.1 }),
	),
	bolt: def("uFU201", "impact", () => {
		noise({ dur: 0.25, freq: 5000, to: 1500, q: 1.5, vol: 0.16 });
		tone({ freq: 1800, to: 300, dur: 0.2, type: "square", vol: 0.04 });
	}),
	burst: def("V7UXpN", "impact", () => {
		noise({ dur: 0.35, freq: 3000, to: 600, q: 0.8, vol: 0.2 });
		tone({ freq: 900, to: 1800, dur: 0.15, type: "triangle", vol: 0.06 });
	}),
	gallop: def("R75er3", "move", () =>
		tone({ freq: 260, to: 200, dur: 0.05, type: "square", vol: 0.05 }),
	),
	neigh: def("07CTUg", "field", () =>
		tone({ freq: 900, to: 1400, dur: 0.22, type: "triangle", vol: 0.1 }),
	),
	grind: def("pOOknR", "field", () =>
		noise({ dur: 0.45, freq: 300, to: 160, q: 2, vol: 0.18 }),
	),
	swoop: def("PLsNO9", "field", () =>
		noise({ dur: 0.3, freq: 900, to: 500, q: 1.2, vol: 0.12 }),
	),
	chirp: def("zhDcbS", "field", () =>
		jingle(["a6", "e6", "a6"], 0.035, { type: "triangle", vol: 0.1 }),
	),
	ink: def("wkdf3X", "battle", () =>
		noise({ dur: 0.18, freq: 500, to: 900, q: 2, vol: 0.12 }),
	),
	select: def("csMuCw", "ui", () => tone({ freq: 880, dur: 0.05, vol: 0.06 })),
	confirm: def("yBprPg", "ui", () => jingle(["c6", "g6"], 0.05, { vol: 0.07 })),
	pause: def("w0gfEm", "ui", () => jingle(["e6", "c6"], 0.05, { vol: 0.07 })),
};
