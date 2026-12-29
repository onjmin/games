/**
 * カードとテンションスキル。名前・絵・効果はぜんぶこのソフトのオリジナル。
 * text は画面と図鑑にそのまま出る（キーワードは自動で前につく）。
 */

import type {
	CardDef,
	Cls,
	Ctx,
	Effect,
	Game,
	Kw,
	Ref,
	Side,
	SkillDef,
	Unit,
} from "./engine";

const opp = (c: Ctx) => (c.side === 0 ? 1 : 0) as 0 | 1;
const leader = (s: 0 | 1): Ref => ({ s, i: -1 });
/** ほかの味方ユニットにその系統がいるか */
const hasKin = (g: Game, c: Ctx, kin: string): boolean =>
	g.p[c.side].field.some(
		(u) => u && !u.bld && u.uid !== c.uid && CARDS[u.id]?.kin === kin,
	);
/** 場にそのカードのユニットがいるか */
const has = (g: Game, s: Side, ...ids: string[]): boolean =>
	g.units(s).some((r) => ids.includes(g.unitAt(r)?.id ?? ""));
/** 手札で、条件を満たしているあいだ、効果の文のその部分を緑にする */
const litIf =
	(text: string, ok: (g: Game, s: Side) => boolean): CardDef["liveText"] =>
	(g, s) =>
		ok(g, s) ? { swap: [text, text] } : null;
const self = (g: Game, c: Ctx): Ref | null =>
	c.uid !== undefined ? g.findUid(c.uid) : null;
const dmgAllEnemyUnits = (g: Game, c: Ctx, n: number) => {
	for (const r of g.units(opp(c))) g.dmg(r, n);
};
const dmgTarget =
	(n: number): Effect =>
	(g, c) => {
		if (c.target) g.dmg(c.target, n);
	};
const healTarget =
	(n: number): Effect =>
	(g, c) => {
		if (c.target) g.heal(c.target, n);
	};
const buffTarget =
	(a: number, h: number): Effect =>
	(g, c) => {
		if (c.target) g.buff(c.target, a, h);
	};
const draw =
	(n: number): Effect =>
	(g, c) =>
		g.draw(c.side, n);
const randomEnemy = (g: Game, c: Ctx, withLeader: boolean): Ref | undefined =>
	g.pick([...g.units(opp(c)), ...(withLeader ? [leader(opp(c))] : [])]);
/** 山札から占いのカードを1枚引く（コストを costDelta かえる） */
const drawFortune = (g: Game, s: 0 | 1, costDelta: number) => {
	const deck = g.p[s].deck;
	const i = deck.findIndex((id) => CARDS[id]?.text?.includes("占い"));
	if (i < 0) return;
	const [id] = deck.splice(i, 1);
	g.giveHand(s, id, costDelta);
};
/** 武闘家の「気功弾」を手札に加える */
const giveKi = (g: Game, c: Ctx, n: number) => {
	for (let k = 0; k < n; k++) g.giveHand(c.side, "t_ki");
};
/** 武闘家の武術（効果で手札に加わる安い特技） */
const ARTS = ["t_ki", "t_palm", "t_breath"];
const giveArt = (g: Game, c: Ctx, n: number) => {
	for (let k = 0; k < n; k++) g.giveHand(c.side, g.pick(ARTS) as string);
};
/** 商人の道具（効果で手札に加わる安い特技） */
const ITEMS = ["t_anvil", "t_bell", "t_pot"];
const giveItem = (g: Game, c: Ctx, n: number, costDelta = 0) => {
	for (let k = 0; k < n; k++)
		g.giveHand(c.side, g.pick(ITEMS) as string, costDelta);
};

/** 敵のランダムな空きマスに氷塊を n 個出す（魔法使い） */
const iceBlocks = (g: Game, c: Ctx, n: number) => {
	const o = opp(c);
	for (let k = 0; k < n; k++) {
		const i = g.pick(g.emptySlots(o));
		if (i === undefined) return;
		g.summon(o, "t_ice", i);
	}
};

/** 迫真空手部（「迫真空手」が3ダメージになる味方） */
const KARATE_CLUB = [
	"im_yajuu",
	"im_mur",
	"im_murkakka",
	"im_kmr",
	"im_kmr2",
	"im_akys",
];
/** 淫夢之一太刀が壊れたときの剣（木刀「秀」はハズレ） */
const INMU_SWORDS = [
	"im_jaken",
	"im_jaken_full",
	"im_seiken",
	"im_chiguri",
	"im_zenkai",
	"im_souda",
	"t_im_bokuto",
];
/** DIYUSI の交通標識（手札に加わる安い特技） */
const SIGNS = ["t_ck_stop", "t_ck_closed", "t_ck_rock"];

/** 説明のことばから引く、まとめて渡すカード（カード詳細の関連カードに出す） */
export const CARD_POOLS: [string, string[]][] = [
	["ランダムな道具", ITEMS],
	["ランダムな武術", ARTS],
	["ランダムな交通標識", SIGNS],
	["迫真空手部", KARATE_CLUB],
	["淫夢拡張パックのランダムな剣", INMU_SWORDS],
];

const list: CardDef[] = [
	// ───────────── 共通（どのリーダーでもつかえる） ─────────────
	{
		id: "n_recruit",
		name: "ふいご胸の子竜",
		cls: "neutral",
		type: "unit",
		kin: "dragon",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🧑",
	},
	{
		id: "n_dwarf",
		name: "ドワーフの戦士",
		cls: "neutral",
		type: "unit",
		kin: "human",
		cost: 1,
		rarity: "N",
		atk: 2,
		hp: 3,
		icon: "🧔",
		text: "召喚時：相手はカードを1枚引く",
		play: (g, c) => g.draw(opp(c), 1),
		aiValue: -1,
		ratioOk:
			"ライバルズのスパイクヘッド（1コスト 2/3・召喚時：相手はカードを1枚引く）とおなじ数字",
	},
	{
		id: "n_imp",
		name: "いたずらピクシー",
		cls: "neutral",
		type: "unit",
		kin: "spirit",
		cost: 1,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🧚",
		text: "死亡時：おたがいのリーダーに2ダメージ",
		death: (g, c) => {
			g.dmg(leader(c.side), 2);
			g.dmg(leader(opp(c)), 2);
		},
		ratioOk:
			"ライバルズのことだまつかい（1コスト 2/2・死亡時：お互いのリーダーに2ダメージ）とおなじ数字",
	},
	{
		id: "n_straw",
		name: "かかし",
		cls: "neutral",
		type: "unit",
		kin: "golem",
		cost: 1,
		rarity: "N",
		atk: 0,
		hp: 2,
		kw: ["taunt"],
		icon: "🪆",
	},
	{
		id: "n_bard",
		name: "知らせガラス",
		cls: "neutral",
		type: "unit",
		kin: "bird",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🪕",
		text: "召喚時：カードを1枚引く",
		play: draw(1),
	},
	{
		id: "n_spider",
		name: "網張りの大グモ",
		cls: "neutral",
		type: "unit",
		kin: "bug",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		kw: ["poison"],
		icon: "🕷️",
	},
	{
		id: "n_archer",
		name: "闇エルフの弓手",
		cls: "neutral",
		type: "unit",
		kin: "human",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 1,
		icon: "🏹",
		text: "召喚時：正面の敵ユニットに2ダメージ",
		play: (g, c) => {
			const f = c.slot !== undefined ? g.facing(c.side, c.slot) : null;
			if (f) g.dmg(f, 2);
		},
	},
	{
		id: "n_boar",
		name: "突撃イノシシ",
		cls: "neutral",
		type: "unit",
		kin: "beast",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 1,
		kw: ["haste"],
		icon: "🐗",
	},
	{
		id: "n_fairy",
		name: "光の精霊",
		cls: "neutral",
		type: "unit",
		kin: "spirit",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🌸",
		target: "ally",
		text: "召喚時：味方1体を3回復",
		play: healTarget(3),
	},
	{
		id: "n_doll",
		name: "木の人形",
		cls: "neutral",
		type: "unit",
		kin: "golem",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 2,
		kw: ["taunt"],
		icon: "🤖",
		text: "死亡時：カードを1枚引く",
		death: draw(1),
		aiValue: 0.8,
	},
	{
		id: "n_knight",
		name: "鉄鎧のオーク",
		cls: "neutral",
		type: "unit",
		kin: "human",
		cost: 3,
		rarity: "N",
		atk: 2,
		hp: 4,
		kw: ["taunt"],
		icon: "🛡️",
	},
	{
		id: "n_hexer",
		name: "森の魔女",
		cls: "neutral",
		type: "unit",
		kin: "human",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 2,
		icon: "🧙",
		target: "anyUnit",
		text: "召喚時：ユニット1体に2ダメージ",
		play: dmgTarget(2),
	},
	{
		id: "n_windsword",
		name: "大スズメバチ",
		cls: "neutral",
		type: "unit",
		kin: "bug",
		cost: 3,
		rarity: "R",
		atk: 1,
		hp: 2,
		kw: ["haste", "poison"],
		icon: "🐝",
	},
	{
		id: "n_lancer",
		name: "リザードマンの槍兵",
		cls: "neutral",
		type: "unit",
		kin: "dragon",
		cost: 3,
		rarity: "N",
		atk: 4,
		hp: 4,
		icon: "🔱",
		text: "死亡時：相手の手札に「とらわれの宝玉」を加える",
		death: (g, c) => g.giveHand(opp(c), "t_guard_gem"),
		aiValue: -1,
		ratioOk:
			"ライバルズのドラゴン（3コスト 5/4・死亡時：相手の手札に王女の愛を加える）にならった。5/4 だと勝率が+7.9上がったので 4/4",
	},
	{
		id: "n_captain",
		name: "ホブゴブリンの隊長",
		cls: "neutral",
		type: "unit",
		kin: "human",
		cost: 5,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "🎖️",
		// ライバルズのデンダ（5コスト 3/3・後列に召喚した場合全ての味方ユニットを+1/+1）とおなじ。
		// 前は4コストで、となりの列（前後あわせて4体まで）を強化していた
		text: "召喚時：後列に出したなら、ほかの味方ユニット全員に+1/+1",
		play: (g, c) => {
			if (c.slot === undefined || c.slot < 3) return;
			for (const r of g.units(c.side))
				if (g.unitAt(r)?.uid !== c.uid) g.buff(r, 1, 1);
		},
	},
	{
		id: "n_alchemist",
		name: "テッポウエビ",
		cls: "neutral",
		type: "unit",
		kin: "water",
		cost: 4,
		rarity: "R",
		atk: 2,
		hp: 3,
		icon: "💣",
		text: "召喚時：前列に出したなら、正面の敵ユニットに4ダメージ",
		play: (g, c) => {
			if (c.slot === undefined || c.slot >= 3) return;
			const f = g.facing(c.side, c.slot);
			if (f) g.dmg(f, 4);
		},
	},
	{
		id: "n_twin",
		name: "双面の門番",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 4,
		rarity: "R",
		atk: 2,
		hp: 2,
		icon: "👯",
		text: "召喚時：「双面の門番」を出す",
		play: (g, c) => {
			// 効果で出したほうは召喚時の効果が起きないので増え続けない
			g.summon(c.side, "n_twin");
		},
	},
	{
		id: "n_vampire",
		name: "ヴァンパイア",
		cls: "neutral",
		type: "unit",
		kin: "undead",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 4,
		icon: "🧛",
		text: "攻撃時：自分のリーダーを2回復",
		aiValue: 1,
		onAttack: (g, c) => g.heal(leader(c.side), 2),
	},
	{
		id: "n_cavalry",
		name: "ケンタウロス",
		cls: "neutral",
		type: "unit",
		kin: "beast",
		cost: 4,
		rarity: "N",
		atk: 3,
		hp: 4,
		icon: "🐴",
		text: "召喚時：おたがいのテンション+3",
		play: (g, c) => {
			g.gainTension(c.side, 3);
			g.gainTension(opp(c), 3);
		},
	},
	{
		id: "n_guardian",
		name: "トレント",
		cls: "neutral",
		type: "unit",
		kin: "plant",
		cost: 5,
		rarity: "R",
		atk: 4,
		hp: 5,
		kw: ["taunt"],
		icon: "🌳",
		text: "自分のターン終了時：自分を2回復",
		aiValue: 1,
		turnEnd: (g, c) => {
			const r = self(g, c);
			if (r) g.heal(r, 2);
		},
	},
	{
		id: "n_beast",
		name: "サーベルタイガー",
		cls: "neutral",
		type: "unit",
		kin: "beast",
		cost: 5,
		rarity: "R",
		atk: 5,
		hp: 3,
		kw: ["haste"],
		icon: "👹",
	},
	{
		id: "n_giant",
		name: "縫い合わせの巨人",
		cls: "neutral",
		type: "unit",
		kin: "giant",
		cost: 6,
		rarity: "N",
		atk: 6,
		hp: 7,
		icon: "🗿",
	},
	{
		id: "n_sage",
		name: "砂時計の番人",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 6,
		rarity: "SR",
		atk: 4,
		hp: 5,
		icon: "⏳",
		text: "召喚時：カードを2枚引く",
		play: draw(2),
	},
	{
		id: "n_colossus",
		name: "苔むすゴーレム",
		cls: "neutral",
		type: "unit",
		kin: "golem",
		cost: 7,
		rarity: "R",
		atk: 6,
		hp: 8,
		kw: ["taunt"],
		icon: "⛰️",
	},
	{
		id: "n_firedrake",
		name: "紅蓮のドラゴン",
		cls: "neutral",
		type: "unit",
		kin: "dragon",
		cost: 8,
		rarity: "LR",
		atk: 6,
		hp: 7,
		icon: "🐉",
		text: "召喚時：敵ユニット全員に2ダメージ",
		play: (g, c) => dmgAllEnemyUnits(g, c, 2),
	},
	{
		id: "n_blackdrake",
		name: "骨の古竜",
		cls: "neutral",
		type: "unit",
		kin: "dragon",
		cost: 9,
		rarity: "LR",
		atk: 6,
		hp: 6,
		kw: ["pierce"],
		icon: "🐲",
		text: "召喚時：敵リーダーに3ダメージ",
		play: (g, c) => g.dmg(leader(opp(c)), 3),
	},
	{
		id: "n_cyclops",
		name: "サイクロプス",
		cls: "neutral",
		type: "unit",
		kin: "giant",
		cost: 5,
		rarity: "N",
		atk: 6,
		hp: 7,
		icon: "👁️",
		text: "正面に敵ユニットがいない間は攻撃できない",
		needFacing: true,
		ratioOk:
			"ライバルズのうごくせきぞう（5コスト 6/7・正面に敵ユニットが1体もいない場合攻撃できない）とおなじ数字",
	},
	{
		id: "n_mimic",
		name: "宝箱ミミック",
		cls: "neutral",
		type: "unit",
		kin: "golem",
		cost: 3,
		rarity: "R",
		atk: 4,
		hp: 4,
		icon: "🧰",
		text: "死亡時：相手はカードを1枚引く",
		death: (g, c) => g.draw(opp(c), 1),
		aiValue: -1,
		ratioOk:
			"ライバルズのミミック（3コスト 4/4・死亡時：相手はカードを1枚引く）とおなじ数字",
	},
	{
		id: "n_gargoyle",
		name: "ガーゴイル",
		cls: "neutral",
		type: "unit",
		kin: "golem",
		cost: 4,
		rarity: "R",
		atk: 2,
		hp: 3,
		kw: ["taunt", "metal"],
		icon: "🗿",
	},
	{
		id: "n_cradle_drake",
		name: "ゆりかご尾の子守竜",
		cls: "neutral",
		type: "unit",
		kin: "dragon",
		cost: 2,
		rarity: "SR",
		atk: 1,
		hp: 3,
		icon: "🦎",
		text: "死亡時：ランダムなコスト1の竜1体をこのマスに出す。スキルブースト：1回につき、出す竜のコスト+1",
		boostText: (n) => ["コスト1", `コスト${1 + n}`],
		aiValue: 1,
		death: (g, c) => {
			const pool = CARD_LIST.filter(
				(d) =>
					d.type === "unit" &&
					d.kin === "dragon" &&
					!d.set &&
					!d.token &&
					d.id !== "n_cradle_drake",
			);
			// そのコストの竜がいなければ、それより低いコストでいちばん高い竜
			const want = 1 + g.p[c.side].skillCount;
			const cost = Math.max(
				...pool.map((d) => d.cost).filter((n) => n <= want),
			);
			const d = g.pick(pool.filter((x) => x.cost === cost));
			if (d) g.summon(c.side, d.id, c.slot);
		},
	},
	{
		id: "n_wyvern",
		name: "ワイバーン",
		cls: "neutral",
		type: "unit",
		kin: "dragon",
		cost: 5,
		rarity: "R",
		atk: 4,
		hp: 5,
		icon: "🦇",
		target: "enemyUnit",
		text: "召喚時：敵ユニット1体に2ダメージ。ほかの竜の味方がいれば4ダメージ",
		liveText: (g, s) =>
			hasKin(g, { side: s }, "dragon")
				? { swap: ["2ダメージ", "4ダメージ"] }
				: null,
		play: (g, c) => {
			if (c.target) g.dmg(c.target, hasKin(g, c, "dragon") ? 4 : 2);
		},
	},
	{
		id: "n_medusa",
		name: "メデューサ",
		cls: "neutral",
		type: "unit",
		kin: "demon",
		cost: 4,
		rarity: "SR",
		atk: 2,
		hp: 4,
		kw: ["poison"],
		icon: "🐍",
		target: "enemyUnit",
		text: "召喚時：敵ユニット1体を次のターン攻撃不能にする",
		play: (g, c) => {
			if (c.target) g.freeze(c.target);
		},
	},
	{
		id: "n_phoenix",
		name: "不死鳥",
		cls: "neutral",
		type: "unit",
		kin: "bird",
		cost: 6,
		rarity: "LR",
		atk: 4,
		hp: 3,
		kw: ["haste"],
		icon: "🐦‍🔥",
		text: "死亡時：ランダムな敵1体に4ダメージ",
		aiValue: 2,
		death: (g, c) => {
			const r = randomEnemy(g, c, true);
			if (r) g.dmg(r, 4);
		},
	},
	{
		id: "n_hydra",
		name: "九頭のヒュドラ",
		cls: "neutral",
		type: "unit",
		kin: "dragon",
		cost: 7,
		rarity: "LR",
		atk: 5,
		hp: 5,
		kw: ["double"],
		icon: "🐉",
		text: "召喚時：ランダムな敵1体に1ダメージを3回",
		play: (g, c) => {
			for (let k = 0; k < 3; k++) {
				const r = randomEnemy(g, c, true);
				if (r) g.dmg(r, 1);
			}
		},
	},
	{
		id: "n_serpent",
		name: "海巻きの大蛇",
		cls: "neutral",
		type: "unit",
		kin: "dragon",
		cost: 10,
		rarity: "LR",
		atk: 7,
		hp: 7,
		kw: ["taunt"],
		icon: "🌊",
		text: "召喚時：ほかのユニット全員に3ダメージ",
		play: (g, c) => {
			for (const s of [0, 1] as const)
				for (const r of g.units(s)) if (g.unitAt(r)?.uid !== c.uid) g.dmg(r, 3);
		},
	},
	{
		id: "n_pup",
		name: "子オオカミ",
		cls: "neutral",
		type: "unit",
		kin: "beast",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🐶",
		text: "召喚時：「子オオカミ」を出す",
		// 効果で出したほうは召喚時の効果が起きないので増え続けない
		play: (g, c) => void g.summon(c.side, "n_pup"),
	},
	{
		id: "n_bear",
		name: "大ぐま",
		cls: "neutral",
		type: "unit",
		kin: "beast",
		cost: 5,
		rarity: "R",
		atk: 5,
		hp: 5,
		kw: ["taunt"],
		icon: "🐻",
	},
	{
		id: "n_wolfking",
		name: "枷断ちの大狼",
		cls: "neutral",
		type: "unit",
		kin: "beast",
		cost: 8,
		rarity: "LR",
		atk: 4,
		hp: 4,
		icon: "🦌",
		text: "召喚時：空いているマスに2/2の「人狼」を3体まで出す",
		play: (g, c) => {
			for (const i of g.emptySlots(c.side).slice(0, 3))
				g.summon(c.side, "t_wolf", i);
		},
	},

	// ───────────── 戦士（武器とリーダーの攻撃。ユニットは標準の強さ） ─────────────
	{
		id: "sw_steel",
		name: "赤目の魔剣",
		cls: "sw",
		type: "weapon",
		cost: 2,
		rarity: "N",
		atk: 2,
		dur: 2,
		icon: "🗡️",
	},
	{
		id: "sw_great",
		name: "ミノタウロスの大斧",
		cls: "sw",
		type: "weapon",
		cost: 4,
		rarity: "R",
		atk: 4,
		dur: 3,
		icon: "⚔️",
	},
	{
		id: "sw_squire",
		name: "ゴブリンの切りこみ兵",
		cls: "sw",
		type: "unit",
		kin: "human",
		cost: 1,
		rarity: "N",
		atk: 3,
		hp: 2,
		icon: "👦",
		text: "攻撃時：相手はカードを1枚引く",
		onAttack: (g, c) => g.draw(opp(c), 1),
		aiValue: -0.5,
		ratioOk:
			"ライバルズのニードルマン（1コスト 3/2・攻撃時：相手はカードを1枚引く）とおなじ数字",
	},
	{
		id: "sw_slash",
		name: "鎌爪の斬撃",
		cls: "sw",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "💥",
		target: "enemyUnit",
		text: "敵ユニット1体に2ダメージ",
		play: dmgTarget(2),
	},
	{
		id: "sw_warcry",
		name: "三管のつのぶえ",
		cls: "sw",
		type: "spell",
		cost: 3,
		rarity: "R",
		icon: "📯",
		text: "味方ユニット全員に+1/+1。このターン、自分のリーダーの攻撃力+1",
		play: (g, c) => {
			for (const r of g.units(c.side)) g.buff(r, 1, 1);
			g.p[c.side].tempAtk += 1;
		},
	},
	{
		id: "sw_smith",
		name: "鍛冶のドワーフ",
		cls: "sw",
		type: "unit",
		kin: "human",
		cost: 2,
		rarity: "R",
		atk: 1,
		hp: 3,
		icon: "🔨",
		text: "召喚時：装備している武器に攻撃+1・回数+1。武器がなければカードを1枚引く",
		play: (g, c) => {
			const w = g.p[c.side].weapon;
			if (w) {
				w.atk++;
				w.dur++;
				g.ev({ k: "weapon", side: c.side, id: w.id });
			} else g.draw(c.side, 1);
		},
	},
	{
		id: "sw_execute",
		name: "首狩りの一閃",
		cls: "sw",
		type: "spell",
		cost: 2,
		rarity: "SR",
		icon: "☠️",
		target: "damagedEnemyUnit",
		text: "ダメージを受けている敵ユニット1体を倒す",
		play: (g, c) => {
			if (c.target) g.kill(c.target);
		},
	},
	{
		id: "sw_shieldknight",
		name: "盾の戦乙女",
		cls: "sw",
		type: "unit",
		kin: "human",
		cost: 3,
		rarity: "N",
		atk: 2,
		hp: 4,
		kw: ["taunt"],
		icon: "🛡️",
	},
	{
		id: "sw_sweep",
		name: "大旋風",
		cls: "sw",
		type: "spell",
		cost: 3,
		rarity: "R",
		icon: "🌪️",
		text: "敵の前列のユニット全員に3ダメージ",
		play: (g, c) => {
			for (const r of g.units(opp(c))) if (r.i < 3) g.dmg(r, 3);
		},
	},
	{
		id: "sw_charger",
		name: "突進バイソン",
		cls: "sw",
		type: "unit",
		kin: "beast",
		cost: 5,
		rarity: "R",
		atk: 5,
		hp: 4,
		kw: ["haste"],
		icon: "🏇",
	},
	{
		id: "sw_master",
		name: "四腕の剣鬼",
		cls: "sw",
		type: "unit",
		kin: "demon",
		cost: 7,
		rarity: "LR",
		// ライバルズの戦士のアトラス（攻撃時：このターン中味方リーダーの攻撃力分攻撃力が上がる）
		text: "攻撃時：このターン、自分のリーダーの攻撃力ぶん自分の攻撃力+",
		liveText: (g, s) => (g.leaderAtk(s) ? { now: `+${g.leaderAtk(s)}` } : null),
		onAttack: (g, c) => {
			const me = self(g, c);
			const n = g.leaderAtk(c.side);
			if (me && n > 0) g.buff(me, n, 0);
		},
		atk: 6,
		hp: 6,
		kw: ["pierce"],
		icon: "🤺",
	},
	{
		id: "sw_oni",
		name: "灰色の鬼",
		cls: "sw",
		type: "unit",
		kin: "demon",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "👹",
		text: "攻撃時：自分に+1/+0",
		aiValue: 1,
		onAttack: (g, c) => {
			const r = self(g, c);
			if (r) g.buff(r, 1, 0);
		},
	},
	{
		id: "sw_dullahan",
		name: "首なし騎士",
		cls: "sw",
		type: "unit",
		kin: "undead",
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 6,
		icon: "🪓",
		text: "召喚時：武器をもっていれば攻撃+2・回数+1。なければ「赤目の魔剣」を装備する",
		liveText: litIf(
			"武器をもっていれば攻撃+2・回数+1",
			(g, s) => !!g.p[s].weapon,
		),
		play: (g, c) => {
			const p = g.p[c.side];
			if (p.weapon) {
				p.weapon.atk += 2;
				p.weapon.dur += 1;
			} else p.weapon = { id: "sw_steel", atk: 2, dur: 2 };
			g.ev({ k: "weapon", side: c.side, id: p.weapon.id });
		},
	},
	{
		id: "sw_rhino",
		name: "突進サイ",
		cls: "sw",
		type: "unit",
		kin: "beast",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 2,
		kw: ["haste", "pierce"],
		icon: "🐖",
	},
	{
		id: "sw_fang",
		name: "ヴァンパイアの細剣",
		cls: "sw",
		type: "weapon",
		cost: 3,
		rarity: "SR",
		atk: 2,
		dur: 3,
		icon: "🩸",
		text: "攻撃時：自分のリーダーを、リーダーの攻撃力と同じだけ回復",
		aiValue: 2,
		onAttack: (g, c) => g.heal(leader(c.side), g.leaderAtk(c.side)),
	},
	{
		id: "sw_bandit_saber",
		name: "山賊の曲刀",
		cls: "sw",
		type: "weapon",
		cost: 1,
		rarity: "N",
		atk: 1,
		dur: 3,
		icon: "🗡️",
	},
	{
		id: "sw_maneater",
		name: "人食いの刃",
		cls: "sw",
		type: "weapon",
		cost: 2,
		rarity: "R",
		atk: 3,
		dur: 2,
		icon: "🐯",
		text: "敵ユニットを倒すたび：敵リーダーに1ダメージ",
		afterAttack: (g, c) => {
			const u = c.target && c.target.i >= 0 ? g.unitAt(c.target) : null;
			if (u && u.hp <= 0) g.dmg(leader(opp(c)), 1);
		},
	},
	{
		id: "sw_thunder",
		name: "雷鳴の大剣",
		cls: "sw",
		type: "weapon",
		cost: 7,
		rarity: "R",
		atk: 5,
		dur: 2,
		icon: "🌩️",
		text: "攻撃後：ランダムな敵1体に3ダメージ",
		afterAttack: (g, c) => {
			const r = randomEnemy(g, c, true);
			if (r) g.dmg(r, 3);
		},
	},
	{
		id: "sw_lightning",
		name: "稲妻の剣",
		cls: "sw",
		type: "weapon",
		cost: 7,
		rarity: "SR",
		atk: 4,
		dur: 2,
		icon: "⚡",
		text: "装備したときと壊れたとき：敵ユニット全員に2ダメージ",
		play: (g, c) => {
			for (const r of g.units(opp(c))) g.dmg(r, 2);
		},
		death: (g, c) => {
			for (const r of g.units(opp(c))) g.dmg(r, 2);
		},
	},
	{
		id: "mc_abacus",
		name: "商人のそろばん",
		cls: "mc",
		type: "weapon",
		cost: 3,
		rarity: "R",
		atk: 2,
		dur: 2,
		icon: "🧮",
		text: "敵ユニットを倒すたび：ランダムな道具を1枚手札に加える",
		afterAttack: (g, c) => {
			const u = c.target && c.target.i >= 0 ? g.unitAt(c.target) : null;
			if (u && u.hp <= 0) giveItem(g, c, 1);
		},
	},
	{
		id: "mc_gem_abacus",
		name: "踊る宝石のそろばん",
		cls: "mc",
		type: "weapon",
		cost: 2,
		rarity: "N",
		atk: 1,
		dur: 3,
		icon: "💎",
		text: "壊れたとき：ランダムな道具を1枚手札に加える",
		death: (g, c) => giveItem(g, c, 1),
	},
	{
		id: "mc_mallet_abacus",
		name: "打ち出のそろばん",
		cls: "mc",
		type: "weapon",
		cost: 4,
		rarity: "R",
		atk: 2,
		dur: 3,
		icon: "🔨",
		text: "攻撃後：ランダムな道具を1枚手札に加える",
		afterAttack: (g, c) => giveItem(g, c, 1),
	},
	{
		id: "pr_charity_staff",
		name: "博愛の杖",
		cls: "pr",
		type: "weapon",
		cost: 2,
		rarity: "N",
		atk: 1,
		dur: 3,
		icon: "🪄",
		text: "攻撃後：味方ユニット全員を1回復",
		afterAttack: (g, c) => {
			for (const r of g.units(c.side)) g.heal(r, 1);
		},
	},
	{
		id: "pr_eros_bow",
		name: "恋の弓",
		cls: "pr",
		type: "weapon",
		cost: 3,
		rarity: "R",
		atk: 2,
		dur: 2,
		icon: "🏹",
		guard: 99,
		text: "反撃ダメージを受けない",
	},
	{
		id: "bt_eagle_claw",
		name: "大鷲の爪",
		cls: "bt",
		type: "weapon",
		cost: 2,
		rarity: "R",
		atk: 1,
		dur: 3,
		icon: "🦅",
		guard: 99,
		text: "反撃ダメージを受けない。攻撃後：攻撃した敵ユニットを、前列と後列で入れかえる",
		afterAttack: (g, c) => {
			const u = c.target && c.target.i >= 0 ? g.unitAt(c.target) : null;
			if (u && u.hp > 0 && c.target) g.swapLane(c.target);
		},
	},
	{
		id: "th_bronze_knife",
		name: "青銅のナイフ",
		cls: "th",
		type: "weapon",
		cost: 3,
		rarity: "N",
		atk: 2,
		dur: 4,
		icon: "🔪",
	},
	{
		id: "pr_raise",
		name: "イノリム",
		cls: "pr",
		type: "spell",
		cost: 4,
		rarity: "R",
		icon: "🕊️",
		text: "この対戦で倒れた味方ユニット1体をランダムに復活させる",
		play: (g, c) => void g.revive(c.side),
	},
	{
		id: "pr_full_raise",
		name: "イノリオン",
		cls: "pr",
		type: "spell",
		cost: 6,
		rarity: "SR",
		icon: "✨",
		text: "この対戦で倒れた味方ユニットのうち、コストがいちばん高いもの1体を復活させる",
		play: (g, c) => void g.revive(c.side, undefined, true),
	},
	{
		id: "pr_zao_staff",
		name: "蘇りの杖",
		cls: "pr",
		type: "weapon",
		cost: 4,
		rarity: "R",
		atk: 2,
		dur: 2,
		icon: "🪵",
		text: "攻撃後：この対戦で倒れたコスト2以下の味方ユニット1体をランダムに復活させる",
		afterAttack: (g, c) => void g.revive(c.side, (d) => d.cost <= 2),
	},
	{
		id: "pr_revive_staff",
		name: "復活の大杖",
		cls: "pr",
		type: "weapon",
		cost: 7,
		rarity: "SR",
		atk: 3,
		dur: 3,
		icon: "🪄",
		text: "攻撃後：この対戦で倒れた味方ユニット1体をランダムに復活させる",
		afterAttack: (g, c) => void g.revive(c.side),
	},
	{
		id: "pr_prayer",
		name: "よみがえりの祈り手",
		cls: "pr",
		type: "unit",
		kin: "none",
		cost: 9,
		rarity: "LR",
		atk: 3,
		hp: 6,
		icon: "🙏",
		text: "召喚時：この対戦で倒れた味方ユニット1体をランダムに復活させる。スキルブースト：1回につき、さらに1体",
		boostText: (n) => ["1体", `${1 + n}体`],
		play: (g, c) => {
			const n = 1 + g.p[c.side].skillCount;
			for (let k = 0; k < n; k++) if (!g.revive(c.side)) break;
		},
	},
	// ライバルズのダークドレアム（20コスト 12/12）とおなじ数字と効果
	{
		id: "n_asura_lord",
		name: "四腕の破壊魔神",
		cls: "neutral",
		type: "unit",
		kin: "demon",
		cost: 20,
		rarity: "LR",
		atk: 12,
		hp: 12,
		icon: "👹",
		deadDiscount: true,
		text: "この対戦で倒れた味方ユニットの数だけコスト-1。召喚時：ほかのユニットすべてを壊す。自分の手札のユニットカードをすべて捨てる",
		ratioOk: "ライバルズのダークドレアム（20コスト 12/12）とおなじ数字",
		play: (g, c) => {
			for (const s of [0, 1] as const) {
				for (const r of g.units(s))
					if (g.unitAt(r)?.uid !== c.uid && !g.unitAt(r)?.bld) g.kill(r);
			}
			g.discardUnits(c.side);
		},
	},
	{
		id: "n_stack_stone",
		name: "身代わりの重ね石",
		cls: "neutral",
		type: "unit",
		kin: "golem",
		cost: 3,
		rarity: "R",
		atk: 1,
		hp: 4,
		icon: "🪨",
		text: "死亡時：この対戦で倒れたコスト2以下の味方ユニット1体をランダムに復活させる",
		death: (g, c) => void g.revive(c.side, (d) => d.cost <= 2),
	},
	{
		id: "mg_headwraith",
		name: "風髪の首霊",
		cls: "mg",
		type: "unit",
		kin: "undead",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 3,
		icon: "🌀",
		spellPower: 1,
		text: "特技ダメージ+1",
	},
	{
		id: "n_light_spirit",
		name: "白金の光霊",
		cls: "neutral",
		type: "unit",
		kin: "spirit",
		cost: 4,
		rarity: "R",
		atk: 4,
		hp: 4,
		icon: "✴️",
		spellPower: 1,
		text: "特技ダメージ+1",
	},
	{
		id: "n_echo_regent",
		name: "不揃い冠の木霊主",
		cls: "neutral",
		type: "unit",
		kin: "plant",
		cost: 7,
		rarity: "SR",
		atk: 7,
		hp: 6,
		icon: "🔮",
		spellPower: 2,
		text: "特技ダメージ+2",
	},
	{
		id: "n_snow_giant",
		name: "峠越えの雪入道",
		cls: "neutral",
		type: "unit",
		kin: "giant",
		cost: 5,
		rarity: "R",
		atk: 7,
		hp: 8,
		icon: "🏔️",
		vuln: true,
		text: "受けるダメージ2倍",
		ratioOk: "ライバルズのトロル（5コスト 7/8・受けるダメージ2倍）とおなじ数字",
	},
	{
		id: "mg_cursed_shelf",
		name: "盲棚の菌樹",
		cls: "mg",
		type: "unit",
		kin: "plant",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 3,
		icon: "🍄",
		target: "enemyUnit",
		text: "召喚時：敵ユニット1体を「受けるダメージ2倍」にする",
		play: (g, c) => {
			if (c.target) g.makeVuln(c.target);
		},
	},
	{
		id: "n_headless_robe",
		name: "首なしの綴じ衣",
		cls: "neutral",
		type: "unit",
		kin: "undead",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 3,
		icon: "🧥",
		text: "召喚時：敵リーダーの武器を壊す",
		play: (g, c) => g.breakWeapon(opp(c)),
	},
	{
		id: "n_empty_poncho",
		name: "空袖の雨待ち",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "N",
		atk: 3,
		hp: 2,
		icon: "🌧️",
		elusive: true,
		text: "このユニットは特技や効果でえらぶ相手にならない",
	},
	{
		id: "n_bow_flea",
		name: "弓背ノミ",
		cls: "neutral",
		type: "unit",
		kin: "bug",
		cost: 3,
		rarity: "N",
		atk: 2,
		hp: 3,
		icon: "🏹",
		backShot: true,
		text: "後列から攻撃すると反撃を受けない",
	},
	{
		id: "mk_eightgrip",
		name: "八握りの封印番",
		cls: "mk",
		type: "unit",
		kin: "none",
		cost: 6,
		rarity: "SR",
		atk: 4,
		hp: 3,
		icon: "🫳",
		text: "召喚時：HPが2以下のランダムな敵ユニット1体を味方にする",
		play: (g, c) => {
			const r = g.pick(
				g.units(opp(c)).filter((x) => (g.unitAt(x)?.hp ?? 9) <= 2),
			);
			if (r) g.takeControl(c.side, r);
		},
	},
	{
		id: "sw_whet",
		name: "刃研ぎの砥石",
		cls: "sw",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "🪨",
		text: "装備している武器の回数+2",
		play: (g, c) => {
			const w = g.p[c.side].weapon;
			if (!w) return;
			w.dur += 2;
			g.ev({ k: "weapon", side: c.side, id: w.id });
		},
	},
	{
		id: "sw_chronicle",
		name: "戦記の書",
		cls: "sw",
		type: "spell",
		cost: 1,
		rarity: "R",
		icon: "📜",
		text: "カードを1枚引く。武器を装備していれば、さらに1枚引く",
		liveText: (g, s) => (g.p[s].weapon ? { now: "2枚" } : null),
		play: (g, c) => g.draw(c.side, g.p[c.side].weapon ? 2 : 1),
	},

	// ───────────── 魔法使い（ダメージの特技。ユニットは少し弱い） ─────────────
	{
		id: "mg_fireball",
		name: "エンラ",
		cls: "mg",
		type: "spell",
		cost: 0,
		rarity: "N",
		icon: "🔥",
		target: "any",
		text: "1ダメージを与える",
		play: dmgTarget(1),
	},
	{
		id: "mg_icebolt",
		name: "霜の刃",
		cls: "mg",
		type: "spell",
		cost: 2,
		rarity: "N",
		icon: "🧊",
		target: "enemyUnit",
		text: "敵ユニット1体に2ダメージを与え、次のターン攻撃不能にする",
		play: (g, c) => {
			if (!c.target) return;
			g.dmg(c.target, 2);
			g.freeze(c.target);
		},
	},
	{
		id: "mg_apprentice",
		name: "ホムンクルス",
		cls: "mg",
		type: "unit",
		kin: "human",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 3,
		icon: "🧑‍🎓",
		text: "自分のターン終了時：ランダムな敵1体に1ダメージ",
		aiValue: 1.2,
		turnEnd: (g, c) => {
			const r = randomEnemy(g, c, true);
			if (r) g.dmg(r, 1);
		},
	},
	{
		id: "mg_tome",
		name: "しゃべる魔導書",
		cls: "mg",
		type: "spell",
		cost: 3,
		rarity: "R",
		icon: "📖",
		text: "カードを2枚引く",
		play: draw(2),
	},
	{
		id: "mg_salamander",
		name: "サラマンダー",
		cls: "mg",
		type: "unit",
		kin: "spirit",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 3,
		icon: "🦎",
		text: "召喚時：敵リーダーに2ダメージ",
		play: (g, c) => g.dmg(leader(opp(c)), 2),
	},
	{
		id: "mg_storm",
		name: "シビラ",
		cls: "mg",
		type: "spell",
		cost: 4,
		rarity: "R",
		icon: "⚡",
		text: "敵ユニット全員に2ダメージ",
		play: (g, c) => dmgAllEnemyUnits(g, c, 2),
	},
	{
		id: "mg_icewarden",
		name: "氷の精霊",
		cls: "mg",
		type: "unit",
		kin: "spirit",
		cost: 4,
		rarity: "R",
		atk: 2,
		hp: 5,
		kw: ["taunt"],
		icon: "☃️",
		text: "召喚時：ランダムな敵ユニット1体を次のターン攻撃不能にする",
		play: (g, c) => {
			const r = g.pick(g.units(opp(c)));
			if (r) g.freeze(r);
		},
	},
	{
		id: "mg_meteor",
		name: "降りそそぐ星晶",
		cls: "mg",
		type: "spell",
		cost: 5,
		rarity: "SR",
		icon: "☄️",
		text: "ランダムな敵1体に1ダメージを7回",
		play: (g, c) => {
			for (let k = 0; k < 7; k++) {
				const r = randomEnemy(g, c, true);
				if (r) g.dmg(r, 1);
				g.resolve();
			}
		},
	},
	{
		id: "mg_inferno",
		name: "エンマグラ",
		cls: "mg",
		type: "spell",
		cost: 4,
		rarity: "SR",
		icon: "🌋",
		target: "any",
		text: "5ダメージを与える",
		play: dmgTarget(5),
	},
	{
		id: "mg_archmage",
		name: "紫衣の大魔導",
		cls: "mg",
		type: "unit",
		kin: "human",
		cost: 7,
		rarity: "LR",
		atk: 5,
		hp: 6,
		icon: "🔮",
		text: "召喚時：敵ユニット全員に1ダメージ。カードを1枚引く",
		play: (g, c) => {
			dmgAllEnemyUnits(g, c, 1);
			g.draw(c.side, 1);
		},
	},
	{
		id: "mg_wisp",
		name: "さまよう頭骨",
		cls: "mg",
		type: "unit",
		kin: "undead",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "💀",
		text: "死亡時：ランダムな敵1体に2ダメージ",
		aiValue: 1,
		death: (g, c) => {
			const r = randomEnemy(g, c, true);
			if (r) g.dmg(r, 1);
		},
	},
	{
		id: "mg_blizzard",
		name: "氷雨",
		cls: "mg",
		type: "spell",
		cost: 6,
		rarity: "SR",
		icon: "🌨️",
		text: "敵ユニット全員に2ダメージを与え、次のターン攻撃不能にする",
		play: (g, c) => {
			for (const r of g.units(opp(c))) {
				g.dmg(r, 2);
				g.freeze(r);
			}
		},
	},
	{
		id: "mg_djinn",
		name: "ランプの魔人",
		cls: "mg",
		type: "unit",
		kin: "demon",
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 5,
		icon: "🧞",
		text: "召喚時：コスト0の「エンラ」を3枚手札に加える",
		play: (g, c) => {
			for (let k = 0; k < 3; k++) g.giveHand(c.side, "mg_fireball");
		},
	},

	// ───────────── 僧侶（回復とにおうだち。HPが高く攻撃が低い） ─────────────
	{
		id: "pr_light",
		name: "ユアミ",
		cls: "pr",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "✨",
		target: "any",
		text: "HPを5回復",
		play: healTarget(5),
	},
	{
		id: "pr_acolyte",
		name: "蓑ぼうず",
		cls: "pr",
		type: "unit",
		kin: "none",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 3,
		ratioOk: "僧侶の1コストの壁。攻撃1なので相手のユニットを倒しにくい",
		icon: "🙏",
	},
	{
		id: "pr_holyshield",
		name: "生きた大盾",
		cls: "pr",
		type: "spell",
		cost: 2,
		rarity: "R",
		icon: "🔰",
		target: "allyUnit",
		text: "味方ユニット1体に+1/+3とにおうだち",
		play: (g, c) => {
			if (!c.target) return;
			g.buff(c.target, 1, 3);
			g.addKw(c.target, "taunt");
		},
	},
	{
		id: "pr_nun",
		name: "蓮の守り花",
		cls: "pr",
		type: "unit",
		kin: "plant",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 3,
		icon: "📿",
		text: "自分のターン終了時：自分のリーダーを2回復",
		aiValue: 1,
		turnEnd: (g, c) => g.heal(leader(c.side), 2),
	},
	{
		id: "pr_purify",
		name: "封じの鏡",
		cls: "mk",
		type: "spell",
		cost: 2,
		rarity: "R",
		icon: "🕊️",
		target: "enemyUnit",
		text: "敵ユニット1体を封印する",
		play: (g, c) => {
			if (c.target) g.silence(c.target);
		},
	},
	{
		id: "pr_templar",
		name: "聖なるユニコーン",
		cls: "pr",
		type: "unit",
		kin: "beast",
		cost: 4,
		rarity: "R",
		atk: 2,
		hp: 6,
		kw: ["taunt"],
		icon: "⛪",
	},
	{
		id: "pr_bless",
		name: "ペガサスの祝福",
		cls: "pr",
		type: "spell",
		cost: 3,
		rarity: "R",
		icon: "💖",
		target: "allyUnit",
		text: "味方ユニット1体に+2/+4",
		play: buffTarget(2, 4),
	},
	{
		id: "pr_judgement",
		name: "ダンザ",
		cls: "pr",
		type: "spell",
		cost: 5,
		rarity: "SR",
		icon: "🌩️",
		target: "anyUnit",
		text: "ユニット1体を倒す",
		play: (g, c) => {
			if (c.target) g.kill(c.target);
		},
	},
	{
		id: "pr_doom",
		name: "終わりの鐘",
		cls: "mk",
		type: "spell",
		cost: 8,
		rarity: "SR",
		icon: "☀️",
		text: "すべてのユニットを倒す",
		play: (g) => {
			for (const s of [0, 1] as const) for (const r of g.units(s)) g.kill(r);
		},
	},
	{
		id: "pr_seraph",
		name: "聖獣キリン",
		cls: "pr",
		type: "unit",
		kin: "beast",
		cost: 8,
		rarity: "LR",
		atk: 7,
		hp: 6,
		icon: "👼",
		text: "召喚時：自分のリーダーを10回復",
		play: (g, c) => g.heal(leader(c.side), 10),
	},
	{
		id: "pr_baku",
		name: "夢喰いバク",
		cls: "pr",
		type: "unit",
		kin: "beast",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 4,
		kw: ["taunt"],
		icon: "🐘",
	},
	{
		id: "pr_tiger",
		name: "西方の白虎",
		cls: "pr",
		type: "unit",
		kin: "beast",
		cost: 7,
		rarity: "LR",
		atk: 4,
		hp: 7,
		kw: ["taunt"],
		icon: "🐅",
		text: "召喚時：味方ユニット全員を全回復し+0/+2",
		play: (g, c) => {
			for (const r of g.units(c.side)) {
				g.heal(r, 99);
				g.buff(r, 0, 2);
			}
		},
	},

	// ───────────── 武闘家（安い特技を続けて使い、拳でおす。攻撃が高い） ─────────────
	{
		id: "bt_jab",
		name: "はやての拳",
		cls: "bt",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "👊",
		target: "enemyUnit",
		text: "敵ユニット1体に1ダメージ。カードを1枚引く",
		play: (g, c) => {
			if (c.target) g.dmg(c.target, 1);
			g.draw(c.side, 1);
		},
	},
	{
		id: "bt_focus",
		name: "気合いため",
		cls: "bt",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "💢",
		target: "allyUnit",
		text: "味方ユニット1体に+2/+1。テンション+1",
		play: (g, c) => {
			if (c.target) g.buff(c.target, 2, 1);
			g.gainTension(c.side, 1);
		},
	},
	{
		id: "bt_frog",
		name: "カエル拳士",
		cls: "bt",
		type: "unit",
		kin: "water",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🐸",
		text: "召喚時：「気功弾」を1枚手札に加える",
		play: (g, c) => giveKi(g, c, 1),
	},
	{
		id: "bt_kappa",
		name: "すもうカッパ",
		cls: "bt",
		type: "unit",
		kin: "water",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🥋",
		text: "自分が特技を使うたび：自分に+1/+0",
		aiValue: 1,
		onSpell: (g, c) => {
			const r = self(g, c);
			if (r) g.buff(r, 1, 0);
		},
	},
	{
		id: "bt_kick",
		name: "旋風脚",
		cls: "bt",
		type: "spell",
		cost: 2,
		rarity: "R",
		icon: "🦶",
		text: "敵の前列のユニット全員に2ダメージ",
		play: (g, c) => {
			for (const r of g.units(opp(c))) if (r.i < 3) g.dmg(r, 2);
		},
	},
	{
		id: "bt_weasel",
		name: "かまいたち",
		cls: "bt",
		type: "unit",
		kin: "beast",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 2,
		kw: ["double"],
		icon: "🌪️",
	},
	{
		id: "bt_seiken",
		name: "正拳突き",
		cls: "bt",
		type: "spell",
		cost: 2,
		rarity: "N",
		icon: "👊",
		target: "frontUnit",
		text: "前列のユニット1体に4ダメージ",
		play: (g, c) => {
			if (c.target) g.dmg(c.target, 4);
		},
	},
	{
		id: "bt_pull",
		name: "たぐり寄せの縄",
		cls: "bt",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "🪢",
		text: "敵の後列のユニットすべてを、空いている前のマスへ引き出す。そのあと敵の前列のユニット全員に1ダメージ",
		play: (g, c) => {
			g.pullForward(opp(c));
			for (const r of g.units(opp(c))) if (r.i < 3) g.dmg(r, 1);
		},
	},
	{
		id: "bt_sweep_leg",
		name: "足払い",
		cls: "bt",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "🦵",
		target: "enemyUnit",
		text: "敵ユニット1体を、同じ列の前列と後列で入れかえ、1ダメージを与える",
		play: (g, c) => {
			if (!c.target) return;
			const u = g.unitAt(c.target);
			g.swapLane(c.target);
			const r = u && g.findUid(u.uid);
			if (r) g.dmg(r, 1);
		},
	},
	{
		id: "bt_palmbeat",
		name: "掌打ちの拍子番",
		cls: "bt",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🖐️",
		text: "召喚時：「掌底」を1枚手札に加える",
		play: (g, c) => g.giveHand(c.side, "t_palm"),
	},
	{
		id: "bt_tampknuckle",
		name: "つちこぶしのふんばり",
		cls: "bt",
		type: "unit",
		kin: "none",
		cost: 4,
		rarity: "R",
		atk: 4,
		hp: 3,
		icon: "🌱",
		text: "攻撃時：敵の前列のユニット全員に1ダメージ",
		onAttack: (g, c) => {
			for (const r of g.units(opp(c))) if (r.i < 3) g.dmg(r, 1);
		},
	},
	{
		id: "bt_lanecrusher",
		name: "沈み頭の車線潰し",
		cls: "bt",
		type: "unit",
		kin: "none",
		cost: 5,
		rarity: "SR",
		atk: 5,
		hp: 4,
		icon: "🪨",
		text: "召喚時：前列に出したなら、正面の敵ユニットに4ダメージ",
		play: (g, c) => {
			if (c.slot === undefined || c.slot >= 3) return;
			const f = g.facing(c.side, c.slot);
			if (f) g.dmg(f, 4);
		},
	},
	{
		id: "bt_finisher",
		name: "百裂拳",
		cls: "bt",
		type: "spell",
		cost: 2,
		rarity: "SR",
		icon: "💥",
		target: "enemy",
		text: "敵1体に2ダメージ。このターンにこれより前に使った特技1枚につき、さらに2ダメージ",
		liveText: (g, s) =>
			g.p[s].spells
				? { swap: ["2ダメージ", `${2 + g.p[s].spells * 2}ダメージ`] }
				: null,
		play: (g, c) => {
			if (c.target) g.dmg(c.target, 2 + g.p[c.side].spells * 2);
		},
	},
	{
		id: "bt_kangaroo",
		name: "拳闘カンガルー",
		cls: "bt",
		type: "unit",
		kin: "beast",
		cost: 4,
		rarity: "SR",
		atk: 4,
		hp: 4,
		icon: "🦘",
		text: "召喚時：手札の特技すべてのコスト-1",
		play: (g, c) => g.discount(c.side, 1, (d) => d.type === "spell"),
	},
	{
		id: "bt_gorilla",
		name: "大ゴリラ",
		cls: "bt",
		type: "unit",
		kin: "beast",
		cost: 4,
		rarity: "N",
		atk: 5,
		hp: 4,
		icon: "🦍",
	},
	{
		id: "bt_boarman",
		name: "ワーボアの拳士",
		cls: "bt",
		type: "unit",
		kin: "beast",
		cost: 5,
		rarity: "R",
		atk: 4,
		hp: 4,
		kw: ["haste"],
		icon: "🐗",
		text: "召喚時：「気功弾」を2枚手札に加える",
		play: (g, c) => giveKi(g, c, 2),
	},
	{
		id: "bt_tengu",
		name: "烏天狗",
		cls: "bt",
		type: "unit",
		kin: "bird",
		cost: 6,
		rarity: "LR",
		atk: 4,
		hp: 4,
		kw: ["haste"],
		icon: "🪶",
		text: "自分が特技を使うたび：ランダムな敵1体に1ダメージ",
		aiValue: 2,
		onSpell: (g, c) => {
			const r = randomEnemy(g, c, true);
			if (r) g.dmg(r, 2);
		},
	},
	{
		id: "bt_ettin",
		name: "双頭の巨人",
		cls: "bt",
		type: "unit",
		kin: "giant",
		cost: 8,
		rarity: "LR",
		atk: 8,
		hp: 8,
		kw: ["double"],
		icon: "👥",
		ratioOk:
			"巨人の系統は 攻撃+HP がコスト×2以上。2回攻撃を2点と数えると1点こえるが、重い効果なしのユニットは弱め（ライバルズのおにこんぼう）なので認める",
	},

	// ───────────── 魔剣士（最大MPをふやし、重いユニットを早く出す） ─────────────
	{
		id: "mk_spark",
		name: "火打ちの小鬼",
		cls: "mk",
		type: "spell",
		cost: 0,
		rarity: "N",
		icon: "🔥",
		text: "このターン、MP+1",
		play: (g, c) => g.gainMana(c.side, 1),
	},
	{
		id: "mk_skeleton",
		name: "骨の剣士",
		cls: "mk",
		type: "unit",
		kin: "undead",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "💀",
		// ライバルズの魔剣士のがいこつ（1コスト 1/2・死亡時：ランダムな敵ユニット1体を-1/-1）
		text: "死亡時：ランダムな敵ユニット1体を-1/-1",
		death: (g, c) => {
			const r = randomEnemy(g, c, false);
			if (r) g.buff(r, -1, -1);
		},
	},
	{
		id: "mk_offering",
		name: "生贄の燭台",
		cls: "mk",
		type: "spell",
		cost: 1,
		rarity: "R",
		icon: "🕯️",
		target: "allyUnit",
		text: "味方ユニット1体を倒す。最大MP+1",
		play: (g, c) => {
			if (!c.target) return;
			g.kill(c.target);
			g.rampMana(c.side, 1);
		},
	},
	{
		id: "mk_zombie",
		name: "さまよう死者",
		cls: "mk",
		type: "unit",
		kin: "undead",
		cost: 2,
		rarity: "N",
		atk: 3,
		hp: 3,
		icon: "🧟",
		text: "死亡時：相手のテンション+1",
		death: (g, c) => g.gainTension(opp(c), 1),
		aiValue: -0.5,
		ratioOk:
			"ライバルズのはえおとこ（2コスト 3/3・死亡時：相手リーダーのテンション+1）とおなじ数字",
	},
	{
		id: "mk_imp",
		name: "契約のインプ",
		cls: "mk",
		type: "unit",
		kin: "demon",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "😈",
		text: "死亡時：最大MP+1",
		death: (g, c) => g.rampMana(c.side, 1),
	},
	{
		id: "mk_ghoul",
		name: "グール",
		cls: "mk",
		type: "unit",
		kin: "undead",
		cost: 4,
		rarity: "N",
		atk: 3,
		hp: 3,
		icon: "🦴",
		target: "allyUnit",
		text: "召喚時：ほかの味方ユニット1体を倒し、自分に+3/+3",
		play: (g, c) => {
			if (!c.target) return;
			g.kill(c.target);
			const r = self(g, c);
			if (r) g.buff(r, 3, 3);
		},
	},
	{
		id: "mk_bats",
		name: "血吸いコウモリ",
		cls: "mk",
		type: "spell",
		cost: 3,
		rarity: "N",
		icon: "🦇",
		target: "enemyUnit",
		text: "敵ユニット1体に3ダメージ。自分のリーダーを3回復",
		play: (g, c) => {
			if (c.target) g.dmg(c.target, 3);
			g.heal(leader(c.side), 3);
		},
	},
	{
		id: "mk_howl",
		name: "人狼の遠吠え",
		cls: "mk",
		type: "spell",
		cost: 3,
		rarity: "R",
		icon: "🌕",
		text: "2/2の「人狼」を2体出す",
		play: (g, c) => {
			g.summon(c.side, "t_wolf");
			g.summon(c.side, "t_wolf");
		},
	},
	{
		id: "mk_goat",
		name: "黒山羊の司祭",
		cls: "mk",
		type: "unit",
		kin: "demon",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 5,
		icon: "🐐",
		text: "召喚時：手札のユニットすべてのコスト-1",
		play: (g, c) => g.discount(c.side, 1, (d) => d.type === "unit"),
	},
	{
		id: "mk_mummy",
		name: "棺のマミー",
		cls: "mk",
		type: "unit",
		kin: "undead",
		cost: 5,
		rarity: "R",
		atk: 5,
		hp: 5,
		kw: ["taunt"],
		icon: "🧻",
	},
	{
		id: "mk_gate",
		name: "冥府の扉",
		cls: "mk",
		type: "spell",
		cost: 7,
		rarity: "SR",
		icon: "🚪",
		text: "山札からランダムなコスト6以上のユニット1体を出す",
		play: (g, c) => g.summonFromDeck(c.side, (d) => d.cost >= 6),
	},
	{
		id: "mk_nightmare",
		name: "ナイトメア",
		cls: "mk",
		type: "unit",
		kin: "demon",
		cost: 8,
		rarity: "SR",
		atk: 4,
		hp: 5,
		icon: "🐴",
		text: "召喚時：手札のいちばんコストが高いユニットを出す",
		play: (g, c) => g.summonFromHand(c.side),
	},
	{
		id: "mk_lord",
		name: "骨の巨王",
		cls: "mk",
		type: "unit",
		kin: "undead",
		cost: 8,
		rarity: "LR",
		atk: 6,
		hp: 6,
		kw: ["taunt"],
		icon: "☠️",
		text: "死亡時：敵ユニット全員に3ダメージ",
		aiValue: 3,
		death: (g, c) => dmgAllEnemyUnits(g, c, 3),
	},
	{
		id: "mk_dragon",
		name: "根喰いの黒竜",
		cls: "mk",
		type: "unit",
		kin: "dragon",
		cost: 10,
		rarity: "LR",
		atk: 7,
		hp: 7,
		kw: ["pierce"],
		icon: "🐉",
		text: "召喚時：敵ユニット全員に4ダメージ",
		play: (g, c) => dmgAllEnemyUnits(g, c, 4),
	},

	// ───────────── 商人（道具を手札に加え、コストのわりに強いユニットでおす） ─────────────
	{
		id: "mc_gnoll",
		name: "ノールの荒くれ",
		cls: "mc",
		type: "unit",
		kin: "human",
		cost: 1,
		rarity: "N",
		atk: 2,
		hp: 1,
		icon: "🪓",
		text: "死亡時：ランダムな味方ユニット1体に+1/+1",
		aiValue: 0.6,
		death: (g, c) => {
			const r = g.pick(g.units(c.side));
			if (r) g.buff(r, 1, 1);
		},
	},
	{
		id: "mc_feed",
		name: "ごちそうの木",
		cls: "mc",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "🍖",
		target: "allyUnit",
		text: "味方ユニット1体に+2/+1",
		play: buffTarget(2, 1),
	},
	{
		id: "mc_scale",
		name: "市の天秤",
		cls: "mc",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "⚖️",
		text: "ランダムな道具を2枚手札に加える",
		play: (g, c) => giveItem(g, c, 2),
	},
	{
		id: "mc_box",
		name: "荷運びの石箱",
		cls: "mc",
		type: "unit",
		kin: "golem",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 3,
		icon: "📦",
		text: "召喚時：ランダムな道具を1枚手札に加える",
		play: (g, c) => giveItem(g, c, 1),
	},
	{
		id: "mc_bugbear",
		name: "バグベアの用心棒",
		cls: "mc",
		type: "unit",
		kin: "giant",
		cost: 3,
		rarity: "N",
		atk: 4,
		hp: 3,
		icon: "🐻",
	},
	{
		id: "mc_camel",
		name: "隊商のラクダ",
		cls: "mc",
		type: "unit",
		kin: "beast",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "🐪",
		text: "召喚時：ランダムな道具を2枚手札に加える",
		play: (g, c) => giveItem(g, c, 2),
	},
	{
		id: "mc_troll",
		name: "トロールの傭兵",
		cls: "mc",
		type: "unit",
		kin: "giant",
		cost: 4,
		rarity: "R",
		atk: 4,
		hp: 5,
		icon: "👹",
	},
	{
		id: "mc_fox",
		name: "三尾の妖狐",
		cls: "mc",
		type: "unit",
		kin: "beast",
		cost: 4,
		rarity: "SR",
		atk: 2,
		hp: 2,
		icon: "🐺",
		text: "召喚時：ほかの味方ユニット全員に+1/+1",
		play: (g, c) => {
			for (const r of g.units(c.side))
				if (g.unitAt(r)?.uid !== c.uid) g.buff(r, 1, 1);
		},
	},
	{
		id: "mc_griffin",
		name: "グリフォン",
		cls: "mc",
		type: "unit",
		kin: "bird",
		cost: 5,
		rarity: "SR",
		atk: 5,
		hp: 4,
		kw: ["haste"],
		icon: "🦅",
	},
	{
		id: "mc_hippo",
		name: "大カバ",
		cls: "mc",
		type: "unit",
		kin: "beast",
		cost: 6,
		rarity: "R",
		atk: 6,
		hp: 7,
		icon: "🦛",
	},
	{
		id: "mc_elephant",
		name: "隊商の大ゾウ",
		cls: "mc",
		type: "unit",
		kin: "beast",
		cost: 7,
		rarity: "LR",
		atk: 6,
		hp: 7,
		icon: "🐘",
		text: "召喚時：ランダムな道具を2枚手札に加え、ほかの味方ユニット全員に+1/+1",
		play: (g, c) => {
			giveItem(g, c, 2);
			for (const r of g.units(c.side))
				if (g.unitAt(r)?.uid !== c.uid) g.buff(r, 1, 1);
		},
	},
	{
		id: "mc_chimera",
		name: "キマイラ",
		cls: "mc",
		type: "unit",
		kin: "beast",
		cost: 9,
		rarity: "LR",
		atk: 6,
		hp: 7,
		kw: ["haste"],
		icon: "🦁",
		text: "召喚時：ランダムな道具を3枚手札に加え、そのコストを0にする",
		play: (g, c) => giveItem(g, c, 3, -9),
	},

	// ───────────── 盗賊（ぬすむ・ステルス・毒。重いユニットは少し弱い） ─────────────
	{
		id: "th_viper",
		name: "赤まだらヘビ",
		cls: "mk",
		type: "unit",
		kin: "dragon",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		kw: ["poison"],
		icon: "🐍",
	},
	{
		id: "th_rat",
		name: "大ネズミ",
		cls: "th",
		type: "unit",
		kin: "beast",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🐀",
		text: "召喚時：ぬすむ",
		play: (g, c) => g.steal(c.side),
	},
	{
		id: "th_swallow",
		name: "矢羽ツバメ",
		cls: "th",
		type: "unit",
		kin: "bird",
		cost: 2,
		rarity: "N",
		atk: 3,
		hp: 1,
		kw: ["haste"],
		icon: "🦅",
	},
	{
		id: "th_trap",
		name: "トラばさみ",
		cls: "th",
		type: "spell",
		cost: 2,
		rarity: "N",
		icon: "🪤",
		target: "enemyUnit",
		text: "敵ユニット1体に3ダメージ",
		play: dmgTarget(3),
	},
	{
		id: "th_raven",
		name: "夜ガラス",
		cls: "th",
		type: "unit",
		kin: "bird",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		kw: ["stealth"],
		icon: "🐦‍⬛",
		text: "召喚時：ぬすむ",
		play: (g, c) => g.steal(c.side),
	},
	{
		id: "th_skunk",
		name: "けむりスカンク",
		cls: "th",
		type: "unit",
		kin: "beast",
		cost: 2,
		rarity: "R",
		atk: 1,
		hp: 3,
		kw: ["stealth"],
		icon: "🦨",
	},
	{
		id: "th_hand",
		name: "忍びよる手",
		cls: "th",
		type: "spell",
		cost: 2,
		rarity: "R",
		icon: "✋",
		text: "ぬすむを2回",
		play: (g, c) => {
			g.steal(c.side);
			g.steal(c.side);
		},
	},
	{
		id: "th_shade",
		name: "ラットマンの盗賊",
		cls: "th",
		type: "unit",
		kin: "beast",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 3,
		kw: ["stealth"],
		icon: "🥷",
		text: "召喚時：ぬすむ",
		play: (g, c) => g.steal(c.side),
	},
	{
		id: "th_scorpion",
		name: "大サソリ",
		cls: "mk",
		type: "unit",
		kin: "bug",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 3,
		kw: ["poison"],
		icon: "🦂",
	},
	{
		id: "th_doppel",
		name: "ドッペルゲンガー",
		cls: "th",
		type: "unit",
		kin: "none",
		cost: 5,
		rarity: "SR",
		atk: 2,
		hp: 3,
		icon: "👤",
		target: "enemyUnit",
		text: "召喚時：敵ユニット1体と同じ攻撃力とHPになる",
		play: (g, c) => {
			const t = c.target ? g.unitAt(c.target) : null;
			const r = self(g, c);
			const u = r ? g.unitAt(r) : null;
			if (t && r && u) g.buff(r, t.atk - u.atk, t.hp - u.hp);
		},
	},
	{
		id: "th_mantis",
		name: "首狩りカマキリ",
		cls: "th",
		type: "unit",
		kin: "bug",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 4,
		target: "damagedEnemyUnit",
		icon: "🦗",
		// ライバルズの盗賊のスノーベビー（2コスト 3/2・ダメージを受けている敵ユニット1体に2ダメージ）
		text: "召喚時：ダメージを受けている敵ユニット1体に3ダメージ",
		play: dmgTarget(3),
	},
	{
		id: "th_jackal",
		name: "ジャッカルの番人",
		cls: "th",
		type: "unit",
		kin: "beast",
		cost: 5,
		rarity: "SR",
		atk: 5,
		hp: 6,
		icon: "🐕",
	},
	{
		id: "th_manticore",
		name: "マンティコア",
		cls: "th",
		type: "unit",
		kin: "beast",
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 5,
		kw: ["haste"],
		icon: "🦁",
		// ライバルズの盗賊のワイバーンドッグ（7コスト 7/7・ダメージを受けている敵ユニット全員に3ダメージ）
		text: "召喚時：ダメージを受けている敵ユニット全員に2ダメージ",
		play: (g, c) => {
			for (const r of g.targets(c.side, "damagedEnemyUnit")) g.dmg(r, 2);
		},
	},
	{
		id: "th_nue",
		name: "夜鳴きの鵺",
		cls: "th",
		type: "unit",
		kin: "beast",
		cost: 7,
		rarity: "LR",
		atk: 5,
		hp: 6,
		kw: ["haste"],
		icon: "🐯",
		text: "召喚時：相手の手札から2回ぬすむ",
		play: (g, c) => {
			g.stealHand(c.side);
			g.stealHand(c.side);
		},
	},

	// ───────────── 占い師（占いでゆさぶる。占いつきは少し強い） ─────────────
	{
		id: "as_reader",
		name: "星ホタル",
		cls: "as",
		type: "unit",
		kin: "bug",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🔭",
		text: "召喚時：占い（カードを1枚引く／ランダムな敵1体に2ダメージ）",
		play: (g, c) =>
			g.fortune(c, draw(1), (g2, c2) => {
				const r = randomEnemy(g2, c2, true);
				if (r) g2.dmg(r, 2);
			}),
	},
	{
		id: "as_crystal",
		name: "黒曜の水晶",
		cls: "as",
		type: "spell",
		cost: 2,
		rarity: "N",
		icon: "🔮",
		text: "占い（敵ユニット全員に1ダメージ／味方ユニット全員に+1/+1）",
		play: (g, c) =>
			g.fortune(
				c,
				(g2, c2) => dmgAllEnemyUnits(g2, c2, 1),
				(g2, c2) => {
					for (const r of g2.units(c2.side)) g2.buff(r, 1, 1);
				},
			),
	},
	{
		id: "as_child",
		name: "ほしひよこ",
		cls: "as",
		type: "unit",
		kin: "bird",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 3,
		icon: "⭐",
		text: "召喚時：占い（カードを1枚引く／ランダムな敵1体に2ダメージ）",
		play: (g, c) =>
			g.fortune(c, draw(1), (g2, c2) => {
				const r = randomEnemy(g2, c2, true);
				if (r) g2.dmg(r, 2);
			}),
	},
	{
		id: "as_fate",
		name: "運命の羅針盤",
		cls: "as",
		type: "spell",
		cost: 2,
		rarity: "R",
		icon: "🃏",
		// ライバルズの占い師のチャネリング（デッキの占いカードを1枚手札に加え、コスト-1）
		text: "占い（カードを2枚引く／山札から占いのカードを1枚引き、そのコスト-1）",
		play: (g, c) =>
			g.fortune(c, draw(2), (g2, c2) => drawFortune(g2, c2.side, -1)),
	},
	{
		id: "as_miko",
		name: "月夜のバンシー",
		cls: "as",
		type: "unit",
		kin: "undead",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 3,
		icon: "🌙",
		text: "自分のターン終了時：占い（ランダムな敵1体に2ダメージ／自分のリーダーを2回復）",
		aiValue: 1.5,
		turnEnd: (g, c) =>
			g.fortune(
				c,
				(g2, c2) => {
					const r = randomEnemy(g2, c2, true);
					if (r) g2.dmg(r, 2);
				},
				(g2, c2) => g2.heal(leader(c2.side), 2),
			),
	},
	{
		id: "as_keeper",
		name: "北天の玄亀",
		cls: "as",
		type: "unit",
		kin: "water",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 4,
		kw: ["taunt"],
		icon: "🪐",
	},
	{
		id: "as_omen",
		name: "凶星の眼",
		cls: "as",
		type: "spell",
		cost: 4,
		rarity: "SR",
		icon: "🌑",
		target: "enemyUnit",
		text: "占い（敵ユニット1体を倒す／敵ユニット1体に4ダメージ）",
		play: (g, c) =>
			g.fortune(
				c,
				(g2, c2) => {
					if (c2.target) g2.kill(c2.target);
				},
				dmgTarget(4),
			),
	},
	{
		id: "as_titan",
		name: "大地の巨人",
		cls: "as",
		type: "unit",
		kin: "giant",
		cost: 5,
		rarity: "R",
		atk: 5,
		hp: 6,
		icon: "🌍",
	},
	{
		id: "as_collapse",
		name: "落ちる魔岩",
		cls: "as",
		type: "spell",
		cost: 6,
		rarity: "SR",
		icon: "🌌",
		text: "占い（敵ユニット全員に4ダメージ／すべてのユニットに3ダメージ）",
		play: (g, c) =>
			g.fortune(
				c,
				(g2, c2) => dmgAllEnemyUnits(g2, c2, 4),
				(g2) => {
					for (const s of [0, 1] as const)
						for (const r of g2.units(s)) g2.dmg(r, 3);
				},
			),
	},
	{
		id: "as_starlord",
		name: "東天の青龍",
		cls: "as",
		type: "unit",
		kin: "dragon",
		cost: 8,
		rarity: "LR",
		atk: 6,
		hp: 6,
		icon: "🌟",
		text: "召喚時：敵ユニット全員に2ダメージ。自分のリーダーを5回復",
		play: (g, c) => {
			dmgAllEnemyUnits(g, c, 2);
			g.heal(leader(c.side), 5);
		},
	},
	{
		id: "as_nightwalker",
		name: "夢帳の夜歩き",
		cls: "as",
		type: "unit",
		kin: "dragon",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 4,
		icon: "🌃",
	},
	{
		id: "as_sphinx",
		name: "スフィンクス",
		cls: "as",
		type: "unit",
		kin: "beast",
		cost: 5,
		rarity: "SR",
		atk: 4,
		hp: 6,
		icon: "🦁",
		text: "召喚時：占い（カードを2枚引く／ランダムな敵ユニット1体を次のターン攻撃不能にする）",
		play: (g, c) =>
			g.fortune(c, draw(2), (g2, c2) => {
				const r = g2.pick(g2.units(opp(c2)));
				if (r) g2.freeze(r);
			}),
	},
	{
		id: "as_zhuque",
		name: "南天の朱雀",
		cls: "as",
		type: "unit",
		kin: "bird",
		cost: 7,
		rarity: "LR",
		atk: 6,
		hp: 5,
		icon: "🐦",
		text: "召喚時：占い（敵ユニット全員に3ダメージ／自分のリーダーを8回復し、カードを1枚引く）",
		play: (g, c) =>
			g.fortune(
				c,
				(g2, c2) => dmgAllEnemyUnits(g2, c2, 3),
				(g2, c2) => {
					g2.heal(leader(c2.side), 8);
					g2.draw(c2.side, 1);
				},
			),
	},
	// 相手に引かせて手札をあふれさせ、手札の多さで決める
	{
		id: "as_sheep",
		name: "夢見ヒツジ",
		cls: "as",
		type: "unit",
		kin: "beast",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🐑",
		// ライバルズの占い師のスキッパー（デッキの一番上のカードのコストが奇数ならそのカードを手札に加える）
		text: "召喚時：山札のいちばん上のカードがユニットなら、そのカードを引く",
		play: (g, c) => {
			const top = g.p[c.side].deck[0];
			if (top && CARDS[top]?.type === "unit") g.draw(c.side, 1);
		},
	},
	{
		id: "as_baku",
		name: "夢吐きの獏",
		cls: "as",
		type: "unit",
		kin: "beast",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 4,
		kw: ["taunt"],
		icon: "💭",
	},
	{
		id: "as_flood",
		name: "あふれる夢",
		cls: "as",
		type: "spell",
		cost: 3,
		rarity: "SR",
		icon: "🌊",
		text: "ランダムな敵1体に1ダメージを4回",
		play: (g, c) => {
			for (let n = 0; n < 4; n++) {
				const r = randomEnemy(g, c, true);
				if (r) g.dmg(r, 1);
			}
		},
	},
	{
		id: "as_stargazer",
		name: "終の星読み",
		cls: "as",
		type: "unit",
		kin: "none",
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 6,
		icon: "🌠",
		// ライバルズの占い師の二者択一（デッキの上から2枚見て1枚を手札に、残りをデッキの下へ）を大きくした
		text: "召喚時：山札の上から3枚のうち、コストのいちばん高いカードを引き、残りを山札の下へ",
		play: (g, c) => {
			const deck = g.p[c.side].deck;
			const top = deck.splice(0, 3);
			if (!top.length) return;
			let best = 0;
			for (let i = 1; i < top.length; i++)
				if (CARDS[top[i]].cost > CARDS[top[best]].cost) best = i;
			const [pick] = top.splice(best, 1);
			deck.unshift(pick);
			deck.push(...top);
			g.draw(c.side, 1);
		},
	},

	// ───────────── ひねった仕掛けのカード（共通・盗賊） ─────────────
	// 数字や単純な効果ではなく、盤面のルールを変えて相手に対処をせまるカード。
	// 両者に得・次のターンに全滅・コストを変える・手札に戻す・変身・MPを減らす・前後を入れかえ・攻撃しない壁
	{
		id: "n_dandelion",
		name: "綿玉タンポポ",
		cls: "neutral",
		type: "unit",
		kin: "plant",
		cost: 2,
		rarity: "LR",
		atk: 1,
		hp: 3,
		icon: "🌼",
		text: "どちらのターンでも、ターンを終えたプレイヤーはカードを1枚引く",
		anyTurnEnd: (g) => g.draw(g.cur, 1),
	},
	{
		id: "n_knell",
		name: "静か球の弔鐘",
		cls: "neutral",
		type: "unit",
		kin: "golem",
		cost: 4,
		rarity: "LR",
		atk: 2,
		hp: 3,
		kw: ["metal"],
		icon: "🔔",
		text: "自分のターン開始時：ほかのユニットをすべて倒す（1度だけ）",
		once: true,
		aiWipe: true,
		turnStart: (g, c) => {
			for (const s of [0, 1] as const)
				for (const r of g.units(s)) if (g.unitAt(r)?.uid !== c.uid) g.kill(r);
		},
	},
	{
		id: "n_mask",
		name: "呪いの仮面",
		cls: "neutral",
		type: "unit",
		kin: "golem",
		cost: 2,
		rarity: "R",
		atk: 2,
		hp: 3,
		icon: "👺",
		text: "前列にいる間：おたがいの特技のコスト+1",
		tax: { spell: 1 },
	},
	{
		id: "th_cuttlefish",
		name: "墨紗コウイカ",
		cls: "th",
		type: "unit",
		kin: "water",
		cost: 3,
		rarity: "SR",
		atk: 1,
		hp: 2,
		icon: "🦑",
		target: "anyUnit",
		text: "召喚時：ほかのユニット1体を持ち主の手札に戻す",
		play: (g, c) => {
			if (c.target) g.bounce(c.target);
		},
	},
	{
		id: "n_cocoon",
		name: "裏法の繭",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "SR",
		atk: 1,
		hp: 3,
		icon: "🥚",
		text: "自分のターン開始時：前列にいれば「弧骨の夜翼」（6/6）に変わる",
		aiFront: 3,
		turnStart: (g, c) => {
			const r = self(g, c);
			if (r && r.i < 3) g.transform(r, "t_nightwing");
		},
	},
	{
		id: "t_nightwing",
		name: "弧骨の夜翼",
		cls: "neutral",
		type: "unit",
		cost: 6,
		atk: 6,
		hp: 6,
		icon: "🦇",
		token: true,
	},
	{
		id: "n_fan",
		name: "眠風の首振り",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 2,
		icon: "🌬️",
		text: "召喚時：相手の次のターンのMP-1",
		play: (g, c) => g.manaDown(opp(c), 1),
	},
	{
		id: "n_gyre",
		name: "縦渦の瀬主",
		cls: "neutral",
		type: "unit",
		kin: "water",
		cost: 3,
		rarity: "SR",
		atk: 3,
		hp: 3,
		icon: "🌀",
		text: "召喚時：敵ユニットの前列と後列を入れかえる",
		play: (g, c) => g.swapRows(opp(c)),
	},
	{
		id: "n_sleeper",
		name: "眠り巨像",
		cls: "neutral",
		type: "unit",
		kin: "golem",
		cost: 5,
		rarity: "LR",
		atk: 6,
		hp: 6,
		icon: "🐢",
		text: "HPが減っていない間は攻撃できない。自分のターン終了時：敵ユニットすべてと敵リーダーに1ダメージ",
		calm: true,
		ratioOk: "HPが減るまで攻撃できないので、数字を1高くした",
		turnEnd: (g, c) => {
			for (const r of g.units(opp(c))) g.dmg(r, 1);
			g.dmg(leader(opp(c)), 1);
		},
	},

	// ───────────── 0コストのユニット（ライバルズのスライム・せみもぐら・まほうおばば・未熟なベビーサタンにあたる） ─────────────
	{
		id: "n_pudding",
		name: "ぷるぷる三つ足",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 0,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🍮",
		ratioOk: "0コストの最小の数字。ライバルズのスライム（0コスト 1/1）とおなじ",
	},
	{
		id: "n_mole",
		name: "穴ぐらモグラ",
		cls: "neutral",
		type: "unit",
		kin: "beast",
		cost: 0,
		rarity: "N",
		atk: 0,
		hp: 1,
		kw: ["taunt"],
		icon: "🕳️",
		ratioOk:
			"攻撃0の壁。ライバルズのせみもぐら（0コスト 0/1 におうだち）とおなじ",
	},
	{
		id: "as_toad",
		name: "雨読みのガマ",
		cls: "as",
		type: "unit",
		kin: "water",
		cost: 0,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🐸",
		text: "召喚時：山札のいちばん上のカードのコストが奇数なら、そのカードを山札のいちばん下へ。偶数なら自分のリーダーを1回復",
		ratioOk: "ライバルズのまほうおばば（0コスト 1/1・同じ効果）とおなじ",
		play: (g, c) => {
			const deck = g.p[c.side].deck;
			const top = deck[0] && CARDS[deck[0]];
			if (!top) return;
			if (top.cost % 2 === 1) {
				deck.push(deck.shift() as string);
				g.say("雨読み…山札のいちばん上を下へ");
			} else g.heal(leader(c.side), 1);
		},
	},
	{
		id: "as_tanuki",
		name: "見習い化け狸",
		cls: "as",
		type: "unit",
		kin: "beast",
		cost: 0,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🦝",
		text: "占い：「大魔法を唱える？」か「自爆を唱える？」（どちらも化けそこねて何も起きない）",
		ratioOk:
			"効果は占いを数えるだけ。ライバルズの未熟なベビーサタン（0コスト 1/1）とおなじ",
		play: (g, c) =>
			g.fortune(
				c,
				(g2) => g2.say("大魔法…のつもりが、葉っぱが1枚落ちただけ"),
				(g2) => g2.say("自爆…はこわくなってやめた"),
			),
	},

	// ───────────── 淫夢拡張パック（set: "inmu"。カードパックの「淫夢拡張パック」からだけ出る） ─────────────
	// クッキー☆のキャラとネタだけをクッキー☆パックに入れ、それ以外のネタ（エア本さん・ビリー・ニコニコ本社・KIRINくんなど）は淫夢パックに入れる
	// キャラの役どころは research/battle-cookie-inmu.md（バトル淫夢での扱い）にあわせた
	// 真夏の夜の淫夢のOPに出てくる謎の生き物
	{
		id: "im_inmukun",
		name: "淫夢くん",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "beast",
		rarity: "N",
		cost: 1,
		atk: 1,
		hp: 2,
		icon: "🐒",
	},
	{
		id: "im_tdn",
		name: "TDN",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "rikkyo",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		kw: ["taunt"],
		icon: "⚽",
	},
	{
		id: "im_kmr",
		name: "KMR",
		set: "inmu",
		chara: "kmr",
		cls: "bt",
		type: "unit",
		kin: "karate",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🥋",
		text: "死亡時：「迫真空手」を1枚手札に加える",
		death: (g, c) => g.giveHand(c.side, "im_karate"),
	},
	{
		id: "im_mur",
		name: "MUR",
		set: "inmu",
		chara: "mur",
		cls: "bt",
		type: "unit",
		kin: "karate",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 3,
		icon: "👦",
	},
	{
		id: "im_hide",
		name: "ひで",
		set: "inmu",
		chara: "hide",
		cls: "mk",
		type: "unit",
		kin: "kuzu",
		cost: 3,
		rarity: "N",
		atk: 2,
		hp: 3,
		kw: ["metal"],
		icon: "🧒",
	},
	{
		id: "im_karate",
		cutin: true,
		name: "迫真空手",
		set: "inmu",
		cls: "bt",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "👊",
		target: "enemyFrontUnit",
		text: "敵の前列のユニット1体に3ダメージ。味方に迫真空手部がいれば4ダメージ",
		liveText: (g, s) =>
			g.units(s).some((r) => KARATE_CLUB.includes(g.unitAt(r)?.id ?? ""))
				? { swap: ["3ダメージ", "4ダメージ"] }
				: null,
		play: (g, c) => {
			if (!c.target) return;
			const club = g
				.units(c.side)
				.some((r) => KARATE_CLUB.includes(g.unitAt(r)?.id ?? ""));
			g.dmg(c.target, club ? 4 : 3);
		},
	},
	// 真夏の夜の淫夢 第一章の暴力団員。二次創作では殺し屋（CRNとの「殺し屋CRNの逃走」）
	{
		id: "im_tnok",
		name: "TNOK",
		set: "inmu",
		cls: "th",
		type: "unit",
		kin: "none",
		rarity: "R",
		cost: 3,
		atk: 3,
		hp: 2,
		kw: ["haste"],
		icon: "🔫",
	},
	{
		id: "im_cyclops",
		name: "サイクロップス先輩",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 4,
		rarity: "R",
		atk: 2,
		hp: 3,
		kw: ["metal"],
		icon: "🥽",
		target: "enemy",
		text: "召喚時：敵1体に2ダメージ",
		play: dmgTarget(2),
	},
	{
		id: "im_cyberz",
		name: "超人サイバーZ",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "hero",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 4,
		kw: ["metal"],
		icon: "🦸",
	},
	{
		id: "im_kbtit",
		name: "KBTIT",
		set: "inmu",
		cls: "sw",
		type: "unit",
		kin: "sadist",
		cost: 4,
		rarity: "LR",
		atk: 3,
		hp: 4,
		icon: "🕶️",
		text: "攻撃時：自分に+1/+0。自分のターン終了時：HPが減っていれば「KBTIT（卍解）」（5/5）に変身し、ダメージを受けている敵ユニットをすべて倒す",
		aiValue: 2,
		onAttack: (g, c) => {
			const me = self(g, c);
			if (me) g.buff(me, 1, 0);
		},
		turnEnd: (g, c) => {
			const me = self(g, c);
			const u = me && g.unitAt(me);
			if (!me || !u || u.hp >= u.maxHp) return;
			g.transform(me, "im_kbtit2");
			for (const r of g.units(c.side === 0 ? 1 : 0)) {
				const e = g.unitAt(r);
				if (e && e.hp < e.maxHp) g.kill(r);
			}
		},
	},
	// BB（淫夢の切り抜き素材）が多いほど強くなる
	{
		id: "im_bb",
		name: "BBの数だけ強くなる",
		set: "inmu",
		cls: "bt",
		type: "spell",
		rarity: "R",
		cost: 1,
		icon: "📼",
		target: "allyUnit",
		text: "味方ユニット1体に+2/+1。さらに、味方の淫夢拡張パックのユニット1体につき+1/+1",
		liveText: (g, s) => {
			const n = g
				.units(s)
				.filter((r) => CARDS[g.unitAt(r)?.id ?? ""]?.set === "inmu").length;
			return n ? { swap: ["+2/+1", `+${n + 2}/+${n + 1}`] } : null;
		},
		play: (g, c) => {
			if (!c.target) return;
			const n = g
				.units(c.side)
				.filter((r) => CARDS[g.unitAt(r)?.id ?? ""]?.set === "inmu").length;
			g.buff(c.target, n + 2, n + 1);
		},
	},
	{
		id: "im_akys",
		name: "AKYS",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "karate",
		cost: 6,
		rarity: "LR",
		atk: 6,
		hp: 4,
		kw: ["metal"],
		icon: "🥋",
		text: "召喚時：「迫真空手」を1枚手札に加える。ほかの味方の迫真空手部すべてに+2/+2",
		play: (g, c) => {
			g.giveHand(c.side, "im_karate");
			for (const r of g.units(c.side)) {
				const u = g.unitAt(r);
				if (u && u.uid !== c.uid && KARATE_CLUB.includes(u.id)) g.buff(r, 2, 2);
			}
		},
	},
	{
		id: "im_ojisan",
		name: "虐待おじさん",
		set: "inmu",
		chara: "ojisan",
		cls: "sw",
		type: "unit",
		kin: "sadist",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 3,
		icon: "😁",
		text: "召喚時：「淫夢之一太刀」（2/2）を装備する",
		play: (g, c) => g.equip(c.side, "im_ichitachi"),
	},
	// YMN姉貴の「淫夢の人たち」から。語録に漢字を当てた剣の総称でもあるので、何回か振って壊れると、そのどれか（真の姿）になる。虐待おじさんが召喚時に装備する
	{
		id: "im_ichitachi",
		name: "淫夢之一太刀",
		set: "inmu",
		cls: "sw",
		type: "weapon",
		cost: 3,
		rarity: "R",
		atk: 2,
		dur: 2,
		icon: "🗡️",
		text: "死亡時：真の姿を現す。淫夢拡張パックのランダムな剣を装備する",
		// 次に出る剣のぶん
		aiValue: 2.5,
		death: (g, c) => {
			g.equip(c.side, g.pick(INMU_SWORDS) as string);
		},
	},
	{
		id: "im_pinky",
		name: "ピンキー",
		set: "inmu",
		cls: "th",
		type: "unit",
		kin: "kuzu",
		cost: 4,
		rarity: "LR",
		atk: 2,
		hp: 3,
		icon: "💉",
		// 見た者に絶望をあたえる顔芸「デデドン！（絶望）」。ライバルズのゴールデンスライム（共通 LR 4コスト 2/3 メタルボディ・
		// 自分のターン開始時に自分以外の全ユニットを死亡させる）に、見る敵が2体以上という条件をつけた（RESEARCH.md）
		text: "自分のターン開始時：敵ユニットが2体以上いれば「ピンキー（デデドン）」に変身し、ほかのユニットをすべて倒す",
		aiWipe: (g, s) => g.units(s === 0 ? 1 : 0).length >= 2,
		turnStart: (g, c) => {
			const me = self(g, c);
			if (!me || g.units(opp(c)).length < 2) return;
			g.transform(me, "im_pinky2");
			const uid = g.unitAt(me)?.uid;
			for (const s of [0, 1] as const)
				for (const r of g.units(s)) if (g.unitAt(r)?.uid !== uid) g.kill(r);
		},
	},
	{
		id: "im_pinky2",
		name: "ピンキー（デデドン）",
		cutin: true,
		set: "inmu",
		cls: "th",
		type: "unit",
		cost: 4,
		rarity: "LR",
		token: true,
		atk: 2,
		hp: 3,
		kw: ["poison"],
		icon: "😱",
	},
	{
		id: "im_ondisk",
		name: "ONDISK",
		set: "inmu",
		cls: "mg",
		type: "unit",
		kin: "sadist",
		cost: 3,
		rarity: "SR",
		atk: 2,
		hp: 3,
		icon: "⏱️",
		text: "召喚時：敵ユニット全員を次のターン攻撃不能にする",
		play: (g, c) => {
			for (const r of g.units(opp(c))) g.freeze(r);
		},
	},
	{
		id: "im_hirano",
		name: "平野源五郎",
		set: "inmu",
		cls: "mc",
		type: "unit",
		kin: "sadist",
		cost: 5,
		rarity: "SR",
		atk: 4,
		hp: 5,
		icon: "🛒",
		text: "召喚時：ランダムな道具を2枚手札に加える",
		play: (g, c) => giveItem(g, c, 2),
	},
	{
		id: "im_yajuu",
		name: "野獣先輩",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "yajuu",
		cost: 5,
		rarity: "LR",
		atk: 2,
		hp: 4,
		icon: "🐗",
		text: "召喚時：敵ユニット1体を眠らせ、「迫真空手」を1枚手札に加える。自分が特技を使うたび：自分に+1/+1。攻撃力が8以上になると2回攻撃",
		aiValue: 2,
		target: "enemyUnit",
		play: (g, c) => {
			if (c.target) g.sleep(c.target);
			g.giveHand(c.side, "im_karate");
		},
		onSpell: (g, c) => {
			const me = self(g, c);
			if (!me) return;
			g.buff(me, 1, 1);
			const u = g.unitAt(me);
			if (u && u.atk >= 8 && !u.kw.includes("double")) g.addKw(me, "double");
		},
	},
	{
		id: "im_go",
		name: "GO",
		set: "inmu",
		cls: "pr",
		type: "unit",
		kin: "kuzu",
		cost: 9,
		rarity: "LR",
		atk: 8,
		hp: 7,
		icon: "👼",
		text: "召喚時：自分のリーダーを5回復。ほかの味方ユニット全員を全回復し+2/+2",
		play: (g, c) => {
			g.heal(leader(c.side), 5);
			for (const r of g.units(c.side)) {
				if (g.unitAt(r)?.uid === c.uid) continue;
				g.heal(r, 99);
				g.buff(r, 2, 2);
			}
		},
	},
	{
		id: "im_tono",
		name: "遠野",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "kagami",
		cost: 2,
		rarity: "N",
		atk: 0,
		hp: 4,
		kw: ["taunt"],
		icon: "🍵",
	},
	{
		id: "im_itten",
		name: "一転攻勢",
		set: "inmu",
		cls: "sw",
		type: "spell",
		cost: 2,
		rarity: "N",
		icon: "🔄",
		target: "allyUnit",
		text: "味方ユニット1体に+1/+1。自分のリーダーのHPが相手より少なければ、かわりに+3/+3",
		liveText: (g, s) =>
			g.p[s].hp < g.p[s === 0 ? 1 : 0].hp ? { swap: ["+1/+1", "+3/+3"] } : null,
		play: (g, c) => {
			if (!c.target) return;
			const n = g.p[c.side].hp < g.p[opp(c)].hp ? 3 : 1;
			g.buff(c.target, n, n);
		},
	},
	{
		id: "im_dokata",
		name: "変態糞土方",
		set: "inmu",
		cls: "th",
		type: "unit",
		kin: "kuso",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 3,
		icon: "💩",
		text: "召喚時：ランダムな敵ユニット1体に1ダメージ",
		play: (g, c) => {
			const r = randomEnemy(g, c, false);
			if (r) g.dmg(r, 1);
		},
	},
	{
		id: "im_imada",
		name: "今田耕司先輩",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "none",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 4,
		kw: ["haste"],
		icon: "👕",
	},
	{
		id: "im_megadeath",
		name: "メガデス怪人",
		set: "inmu",
		cls: "mk",
		type: "unit",
		kin: "kuzu",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 4,
		icon: "👹",
		text: "死亡時：ランダムな敵ユニット1体に3ダメージ",
		death: (g, c) => {
			const r = randomEnemy(g, c, false);
			if (r) g.dmg(r, 3);
		},
	},
	{
		id: "im_mnr",
		name: "MNR",
		set: "inmu",
		cls: "th",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 2,
		kw: ["stealth"],
		target: "damagedEnemyUnit",
		icon: "🍡",
		text: "召喚時：ダメージを受けている敵ユニット1体に2ダメージ",
		play: dmgTarget(2),
	},
	{
		id: "im_kmr2",
		name: "覚醒KMR",
		set: "inmu",
		chara: "kmr",
		cls: "bt",
		type: "unit",
		kin: "karate",
		cost: 3,
		rarity: "SR",
		atk: 2,
		hp: 2,
		icon: "🕶️",
		text: "召喚時：手札の特技1枚につき自分に+1/+1（2回まで）",
		liveText: (g, s) => {
			const n = Math.min(
				2,
				g.p[s].hand.filter((h) => CARDS[h.id]?.type === "spell").length,
			);
			return n ? { now: `+${n}/+${n}` } : null;
		},
		play: (g, c) => {
			const me = self(g, c);
			const n = g.p[c.side].hand.filter(
				(h) => CARDS[h.id]?.type === "spell",
			).length;
			if (me && n) g.buff(me, Math.min(n, 2), Math.min(n, 2));
		},
	},
	// 畳みかける責めで「二度と逆らえない」ようにする調教師（ニコニコ大百科「ヒゲクマ調教師」）
	{
		id: "im_higekuma",
		name: "ヒゲクマ調教師",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "sadist",
		rarity: "SR",
		cost: 5,
		atk: 4,
		hp: 4,
		kw: ["double"],
		icon: "🐻",
		text: "攻撃時：攻撃する敵ユニットを次のターン攻撃不能にする（二度と逆らえない）",
		onAttack: (g, c) => {
			if (c.target && c.target.i >= 0) g.freeze(c.target);
		},
	},
	{
		id: "im_murkakka",
		name: "MUR閣下",
		set: "inmu",
		chara: "mur",
		cls: "bt",
		type: "unit",
		kin: "karate",
		cost: 5,
		rarity: "SR",
		atk: 3,
		hp: 3,
		icon: "🎖️",
		text: "召喚時：「迫真空手」を2枚手札に加える。自分が特技を使うたび：ランダムな敵ユニット1体に1ダメージ",
		aiValue: 1,
		play: (g, c) => {
			g.giveHand(c.side, "im_karate");
			g.giveHand(c.side, "im_karate");
		},
		onSpell: (g, c) => {
			const r = randomEnemy(g, c, false);
			if (r) g.dmg(r, 1);
		},
	},
	{
		id: "im_thanatos",
		name: "タナトスひで",
		set: "inmu",
		chara: "hide",
		cls: "mk",
		type: "unit",
		kin: "none",
		cost: 7,
		rarity: "LR",
		atk: 2,
		hp: 3,
		icon: "⚰️",
		text: "召喚時：ほかの味方ユニットを全員倒し、1体につき自分に+2/+3",
		liveText: (g, s) => {
			const n = g.units(s).length;
			return n ? { now: `+${2 * n}/+${3 * n}` } : null;
		},
		aiValue: 1,
		// 倒す味方が2体そろうまで出さない
		aiWait: (g, s) => g.units(s).filter((r) => !g.unitAt(r)?.bld).length < 2,
		play: (g, c) => {
			let n = 0;
			for (const r of g.units(c.side)) {
				if (g.unitAt(r)?.uid === c.uid) continue;
				g.kill(r);
				n++;
			}
			const me = self(g, c);
			if (me && n) g.buff(me, 2 * n, 3 * n);
		},
	},
	{
		id: "im_htn",
		name: "HTN",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "rikkyo",
		cost: 1,
		rarity: "N",
		atk: 2,
		hp: 1,
		icon: "😬",
	},
	{
		id: "im_emt",
		name: "EMTくん",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "hero",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🧥",
	},
	{
		id: "im_aok",
		name: "AOK",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "kuzu",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 3,
		icon: "🙇",
	},
	{
		id: "im_siy",
		name: "SIY",
		set: "inmu",
		cls: "th",
		type: "unit",
		kin: "kagami",
		cost: 2,
		rarity: "N",
		atk: 3,
		hp: 1,
		kw: ["stealth"],
		icon: "🧢",
	},
	{
		id: "im_majime",
		name: "マジメくん",
		set: "inmu",
		cls: "pr",
		type: "unit",
		kin: "kuso",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🙂",
		text: "召喚時：自分のリーダーを2回復",
		play: (g, c) => g.heal(leader(c.side), 2),
	},
	{
		id: "im_nakano",
		name: "中野くん",
		set: "inmu",
		cls: "mc",
		type: "unit",
		kin: "kagami",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "👨‍🍳",
		text: "召喚時：味方ユニット1体に+1/+1",
		target: "allyUnit",
		play: buffTarget(1, 1),
	},
	// KBTITに調教されて奴隷になった（ニコニコ大百科「ポイテーロ」）
	{
		id: "im_poitero",
		name: "ポイテーロ",
		set: "inmu",
		cls: "sw",
		type: "unit",
		kin: "none",
		rarity: "N",
		cost: 2,
		atk: 2,
		hp: 2,
		icon: "😤",
		text: "召喚時：味方の場にKBTITがいれば、+2/+2（堕ちたな）",
		liveText: litIf("味方の場にKBTITがいれば、+2/+2", (g, s) =>
			has(g, s, "im_kbtit", "im_kbtit2"),
		),
		play: (g, c) => {
			const kb = g
				.units(c.side)
				.some((r) => ["im_kbtit", "im_kbtit2"].includes(g.unitAt(r)?.id ?? ""));
			const me = self(g, c);
			if (kb && me) g.buff(me, 2, 2);
		},
	},
	// 寿司の配達に来て、睡眠薬を飲まされた（13秒で落ちる）（ニコニコ大百科「いなり男」）
	{
		id: "im_inari",
		name: "いなり男",
		set: "inmu",
		cls: "mc",
		type: "unit",
		kin: "kuzu",
		rarity: "N",
		cost: 1,
		atk: 2,
		hp: 2,
		icon: "🍣",
		text: "召喚時：このユニットを眠らせる（睡眠薬）",
		ratioOk: "出たターンの次も攻撃できない代償のぶん、1点高い",
		play: (g, c) => {
			const me = self(g, c);
			if (me) g.sleep(me);
		},
	},
	{
		id: "im_hnd",
		name: "HND△",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "kuzu",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 4,
		icon: "🍻",
	},
	{
		id: "im_kanto",
		name: "関東クレーマー",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "kuzu",
		cost: 3,
		rarity: "N",
		atk: 1,
		hp: 5,
		kw: ["taunt"],
		icon: "😭",
	},
	{
		id: "im_kyn",
		name: "KYN",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 3,
		icon: "🕴️",
		text: "召喚時：敵ユニット1体を封印する",
		target: "enemyUnit",
		play: (g, c) => {
			if (c.target) g.silence(c.target);
		},
	},
	{
		id: "im_tty",
		name: "TTY",
		set: "inmu",
		cls: "th",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "R",
		atk: 4,
		hp: 2,
		icon: "🕶️",
	},
	{
		id: "im_yajuuzoku",
		name: "野獣兄",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "yajuu",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 2,
		icon: "🍶",
		text: "召喚時：敵ユニット1体を眠らせる",
		target: "enemyUnit",
		play: (g, c) => {
			if (c.target) g.sleep(c.target);
		},
	},
	{
		id: "im_kansai",
		name: "関西クレーマー",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "kuzu",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "🗣️",
		text: "召喚時：味方に関東クレーマーがいれば、敵1体に2ダメージ",
		liveText: litIf("味方に関東クレーマーがいれば、敵1体に2ダメージ", (g, s) =>
			has(g, s, "im_kanto"),
		),
		target: "enemy",
		play: (g, c) => {
			if (
				c.target &&
				g.units(c.side).some((r) => g.unitAt(r)?.id === "im_kanto")
			)
				g.dmg(c.target, 2);
		},
	},
	// 『マッチョ狩り』で、ホモコロリ入りのコーヒーを飲ませた（ニコニコ大百科「二千ドル男」）
	{
		id: "im_2000",
		name: "二千ドル男",
		set: "inmu",
		cls: "mc",
		type: "unit",
		kin: "none",
		rarity: "R",
		cost: 3,
		atk: 3,
		hp: 3,
		icon: "☕",
		target: "enemyUnit",
		text: "召喚時：敵ユニット1体を眠らせる（ホモコロリ入りのコーヒー）",
		play: (g, c) => {
			if (c.target) g.sleep(c.target);
		},
	},
	{
		id: "im_akagi",
		name: "赤城",
		set: "inmu",
		cls: "mc",
		type: "unit",
		kin: "kagami",
		cost: 3,
		rarity: "R",
		atk: 4,
		hp: 3,
		icon: "🏢",
	},
	{
		id: "im_893",
		name: "イニ義893",
		set: "inmu",
		cls: "sw",
		type: "unit",
		kin: "none",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 5,
		kw: ["taunt"],
		icon: "🔫",
	},
	{
		id: "im_ofera",
		name: "おフェラ座の怪人",
		set: "inmu",
		cls: "th",
		type: "unit",
		kin: "none",
		cost: 4,
		rarity: "R",
		atk: 4,
		hp: 4,
		kw: ["stealth"],
		icon: "🎭",
	},
	{
		id: "im_cyberz2",
		name: "サイバーZ02",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "hero",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 3,
		kw: ["metal"],
		icon: "🦾",
		text: "召喚時：味方に超人サイバーZがいれば、自分に+2/+2",
		liveText: litIf("味方に超人サイバーZがいれば、自分に+2/+2", (g, s) =>
			has(g, s, "im_cyberz"),
		),
		play: (g, c) => {
			const me = self(g, c);
			if (me && g.units(c.side).some((r) => g.unitAt(r)?.id === "im_cyberz"))
				g.buff(me, 2, 2);
		},
	},
	{
		id: "im_ikusa",
		name: "軍畑先輩",
		set: "inmu",
		cls: "sw",
		type: "unit",
		kin: "kuzu",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 4,
		icon: "🏉",
		text: "召喚時：ほかの味方ユニット全員に+1/+1",
		play: (g, c) => {
			for (const r of g.units(c.side))
				if (g.unitAt(r)?.uid !== c.uid) g.buff(r, 1, 1);
		},
	},
	{
		id: "im_incho",
		name: "院長",
		set: "inmu",
		cls: "pr",
		type: "unit",
		kin: "none",
		cost: 4,
		rarity: "SR",
		atk: 4,
		hp: 3,
		icon: "🩺",
		text: "召喚時：自分のリーダーとほかの味方ユニット全員を3回復",
		play: (g, c) => {
			g.heal(leader(c.side), 3);
			for (const r of g.units(c.side))
				if (g.unitAt(r)?.uid !== c.uid) g.heal(r, 3);
		},
	},
	// Acceed の男優。SMシーンでは手加減せず加虐する（ニコニコ大百科「じゅんぺい」）
	{
		id: "im_junpei",
		name: "じゅんぺい",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "sadist",
		rarity: "R",
		cost: 5,
		atk: 4,
		hp: 5,
		icon: "🐯",
		text: "攻撃時：攻撃する敵ユニットに2ダメージ（手加減しない）",
		onAttack: (g, c) => {
			if (c.target && c.target.i >= 0) g.dmg(c.target, 2);
		},
	},
	{
		id: "im_snj",
		name: "SNJ",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "kuzu",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 3,
		icon: "👔",
	},
	{
		id: "im_db",
		name: "DB",
		set: "inmu",
		cls: "sw",
		type: "unit",
		kin: "rikkyo",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		kw: ["taunt"],
		icon: "😐",
	},
	{
		id: "im_aknm",
		name: "AKNM",
		set: "inmu",
		cls: "sw",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 3,
		kw: ["stealth"],
		icon: "🏈",
	},
	{
		id: "im_homocop",
		name: "ホモコップ",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "kuzu",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 1,
		icon: "👮",
		text: "召喚時：敵ユニット1体を次のターン攻撃不能にする",
		target: "enemyUnit",
		play: (g, c) => {
			if (c.target) g.freeze(c.target);
		},
	},
	{
		id: "im_unteian",
		name: "うんち提案おじさん",
		set: "inmu",
		cls: "mc",
		type: "unit",
		kin: "kuso",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🍽️",
		text: "召喚時：ランダムな道具を1枚手札に加える",
		play: (g, c) => giveItem(g, c, 1),
	},
	// 早稲田・サントリーのラガーマン（ニコニコ大百科「POPO」）。突進
	{
		id: "im_popo",
		name: "POPO",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "none",
		rarity: "N",
		cost: 2,
		atk: 2,
		hp: 2,
		kw: ["haste"],
		icon: "🏉",
	},
	{
		id: "im_heitei",
		name: "閉廷おじさん",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "kuzu",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 4,
		icon: "⚖️",
		text: "召喚時：敵ユニット1体を封印する",
		target: "enemyUnit",
		play: (g, c) => {
			if (c.target) g.silence(c.target);
		},
	},
	{
		id: "im_kbs",
		name: "KBSトリオ",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "kuzu",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 3,
		icon: "🕶️",
		text: "召喚時：このユニットを消滅させ、「金」「暴力」「SEX」を出す",
		play: (g, c) => {
			const me = self(g, c);
			if (!me) return;
			g.transform(me, "t_im_kbs_k");
			g.summon(c.side, "t_im_kbs_b");
			g.summon(c.side, "t_im_kbs_s");
		},
	},
	{
		id: "im_mahiro",
		name: "まひろ",
		set: "inmu",
		cls: "as",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "👼",
		text: "召喚時：占い（カードを1枚引く／テンション+1）",
		play: (g, c) =>
			g.fortune(
				c,
				(g2, c2) => g2.draw(c2.side, 1),
				(g2, c2) => g2.gainTension(c2.side, 1),
			),
	},
	{
		id: "im_saber",
		name: "セイバー姉貴",
		set: "inmu",
		cls: "sw",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "N",
		atk: 2,
		hp: 4,
		kw: ["pierce"],
		icon: "🗡️",
	},
	{
		id: "im_genba",
		name: "現場監督",
		set: "inmu",
		cls: "sw",
		type: "unit",
		kin: "debu",
		cost: 4,
		rarity: "N",
		atk: 3,
		hp: 5,
		kw: ["taunt"],
		icon: "🦺",
	},
	{
		id: "im_gaba",
		name: "ガバ穴ダディー",
		set: "inmu",
		cls: "mk",
		type: "unit",
		kin: "debu",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 4,
		icon: "🕳️",
		text: "死亡時：カードを1枚引く",
		death: draw(1),
	},
	{
		id: "im_hori",
		name: "ホリ・トオル",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "karate",
		cost: 2,
		rarity: "N",
		atk: 3,
		hp: 2,
		icon: "✌️",
	},
	{
		id: "im_yusaku",
		name: "ゆうさく",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🎸",
	},
	{
		id: "im_futomara",
		name: "敏感ふとまら君",
		set: "inmu",
		cls: "pr",
		type: "unit",
		kin: "debu",
		cost: 3,
		rarity: "N",
		atk: 4,
		hp: 3,
		icon: "😳",
	},
	{
		id: "im_ketsudeka",
		name: "ケツデカ課長",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "debu",
		cost: 4,
		rarity: "N",
		atk: 3,
		hp: 6,
		icon: "🍑",
	},
	{
		id: "im_kacho",
		name: "課長",
		set: "inmu",
		cls: "mg",
		type: "unit",
		kin: "debu",
		cost: 3,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🤪",
		text: "死亡時：敵ユニット全員に1ダメージ",
		death: (g, c) => dmgAllEnemyUnits(g, c, 1),
	},
	{
		id: "im_genji",
		name: "東山源次",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "fuhyo",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🧥",
		text: "召喚時：ほかの味方ユニット1体に+1/+1",
		target: "allyUnit",
		play: buffTarget(1, 1),
	},
	{
		id: "im_homogaki",
		name: "ホモガキ",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "fuhyo",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "👦",
		text: "召喚時：「ホモガキ」をもう1体出す",
		play: (g, c) => void g.summon(c.side, "im_homogaki"),
	},
	{
		id: "im_tsuuka",
		name: "一般通過爺",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "fuhyo",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		kw: ["stealth"],
		icon: "🚲",
	},
	// 164cm・胸囲120cmのボディビルダー（ニコニコ大百科「肉体派おじゃる丸」）。体で受けとめる
	{
		id: "im_nikuoja",
		name: "肉体派おじゃる丸",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "none",
		rarity: "R",
		cost: 3,
		atk: 2,
		hp: 4,
		kw: ["taunt"],
		icon: "💪",
	},
	{
		id: "im_yajuuchichi",
		name: "野獣父",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "yajuu",
		cost: 4,
		rarity: "R",
		atk: 4,
		hp: 4,
		icon: "🧔",
		text: "召喚時：ランダムな敵ユニット2体を眠らせる",
		play: (g, c) => {
			const es = [...g.units(opp(c))];
			for (let k = 0; k < 2 && es.length; k++) {
				const r = g.pick(es) as Ref;
				es.splice(es.indexOf(r), 1);
				g.sleep(r);
			}
		},
	},
	// 「拒むことを知らない種壷野郎」（ニコニコ大百科「ドラゴン田中」）。攻撃を拒まず受けとめる
	{
		id: "im_dragon",
		name: "ドラゴン田中",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "dragon",
		rarity: "R",
		cost: 4,
		atk: 3,
		hp: 5,
		kw: ["taunt"],
		icon: "🐉",
	},
	{
		id: "im_batman",
		name: "バットマン（淫夢）",
		set: "inmu",
		cls: "th",
		type: "unit",
		kin: "hero",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 4,
		kw: ["stealth"],
		icon: "🦇",
		text: "召喚時：ぬすむ",
		play: (g, c) => g.steal(c.side),
	},
	{
		id: "im_devilhide",
		name: "デビルひで",
		set: "inmu",
		chara: "hide",
		cls: "mk",
		type: "unit",
		kin: "demon",
		cost: 5,
		rarity: "SR",
		atk: 2,
		hp: 3,
		icon: "😈",
		target: "enemyUnit",
		text: "召喚時：自分のリーダーに2ダメージ。敵ユニット1体に4ダメージ",
		play: (g, c) => {
			g.dmg(leader(c.side), 2);
			if (c.target) g.dmg(c.target, 4);
		},
	},
	{
		id: "im_symdb",
		name: "シンメトリーDB",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "rikkyo",
		cost: 4,
		rarity: "SR",
		atk: 2,
		hp: 3,
		icon: "🪞",
		text: "召喚時：「シンメトリーDB」をもう1体出す",
		play: (g, c) => void g.summon(c.side, "im_symdb"),
	},
	{
		id: "im_billy",
		name: "ビリー",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "none",
		cost: 5,
		rarity: "LR",
		atk: 5,
		hp: 5,
		icon: "🤼",
		text: "召喚時：敵ユニット1体と、たがいの攻撃力ぶんのダメージを与えあう。倒したら自分に+2/+2",
		target: "enemyUnit",
		play: (g, c) => {
			const me = self(g, c);
			const t = c.target;
			const m = me && g.unitAt(me);
			const u = t && g.unitAt(t);
			if (!me || !t || !m || !u) return;
			const ua = u.atk;
			g.dmg(t, m.atk, m.uid);
			g.dmg(me, ua, u.uid);
			if ((g.unitAt(t)?.hp ?? 0) <= 0 && (g.unitAt(me)?.hp ?? 0) > 0)
				g.buff(me, 2, 2);
		},
	},
	{
		id: "im_eahon",
		name: "エア本さん",
		set: "inmu",
		cls: "mg",
		type: "unit",
		kin: "none",
		cost: 6,
		rarity: "LR",
		atk: 3,
		hp: 4,
		icon: "💥",
		text: "召喚時：敵ユニット全員に2ダメージ",
		play: (g, c) => {
			dmgAllEnemyUnits(g, c, 2);
		},
	},
	{
		id: "im_tkgw",
		name: "TKGW",
		set: "inmu",
		cls: "mk",
		type: "unit",
		kin: "kuso",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🍛",
		text: "召喚時：ほかの味方ユニット1体を倒し、自分に+2/+2",
		target: "allyUnit",
		play: (g, c) => {
			const me = self(g, c);
			if (!c.target || g.unitAt(c.target)?.uid === c.uid) return;
			g.kill(c.target);
			if (me) g.buff(me, 2, 2);
		},
	},
	{
		id: "im_kanyo",
		name: "観葉植物くん",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "plant",
		cost: 1,
		rarity: "N",
		atk: 0,
		hp: 2,
		kw: ["taunt"],
		icon: "🪴",
		noAttack: true,
		text: "攻撃できない。死亡時：カードを1枚引く",
		death: (g, c) => g.draw(c.side, 1),
	},
	{
		id: "im_uekibachi",
		name: "植木鉢くん",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "plant",
		cost: 2,
		rarity: "SR",
		atk: 0,
		hp: 2,
		icon: "🏺",
		noAttack: true,
		text: "攻撃できない。となりのマスに味方ユニットが出るたび：自分に1ダメージ。死亡時：「虐待おじさん」（3/3）を出す",
		allySummon: (g, c) => {
			const me = self(g, c);
			if (!me || !c.target) return;
			const a = me.i;
			const b = c.target.i;
			const sameRow = a < 3 === b < 3;
			const near = sameRow
				? Math.abs((a % 3) - (b % 3)) === 1
				: a % 3 === b % 3;
			if (near) g.dmg(me, 1);
		},
		death: (g, c) => void g.summon(c.side, "t_im_ojisan", c.slot),
	},
	{
		id: "im_hagger",
		name: "ハガー市長",
		set: "inmu",
		cls: "bt",
		type: "unit",
		kin: "none",
		cost: 5,
		rarity: "SR",
		atk: 5,
		hp: 5,
		icon: "💪",
		text: "召喚時：敵ユニット1体を持ち主の手札に戻す",
		target: "enemyUnit",
		play: (g, c) => {
			if (c.target) g.bounce(c.target);
		},
	},
	{
		id: "im_kbtit2",
		name: "KBTIT（卍解）",
		cutin: true,
		set: "inmu",
		cls: "sw",
		type: "unit",
		cost: 6,
		atk: 5,
		hp: 5,
		icon: "⚔️",
		rarity: "LR",
		token: true,
		text: "攻撃時：自分に+1/+0",
		onAttack: (g, c) => {
			const me = self(g, c);
			if (me) g.buff(me, 1, 0);
		},
	},
	{
		id: "t_im_kbs_k",
		name: "金",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		cost: 1,
		atk: 1,
		hp: 2,
		icon: "💰",
		token: true,
	},
	{
		id: "t_im_kbs_b",
		name: "暴力",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		cost: 1,
		atk: 2,
		hp: 1,
		icon: "👊",
		token: true,
	},
	{
		id: "t_im_kbs_s",
		name: "SEX",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		cost: 1,
		atk: 1,
		hp: 1,
		icon: "💋",
		token: true,
	},
	// 淫夢三大ウェポンのうちの2つ。由来はばらばらで、邪剣「夜」は野獣先輩の「じゃけん夜行きましょうね」、聖剣「月」はAKYSの「正拳突き」から
	{
		id: "im_jaken",
		name: "邪剣「夜」",
		set: "inmu",
		cls: "sw",
		type: "weapon",
		cost: 2,
		rarity: "SR",
		atk: 2,
		dur: 2,
		icon: "🌙",
		text: "攻撃後：ランダムな敵ユニット1体を眠らせる",
		afterAttack: (g, c) => {
			const r = g.pick(g.units(opp(c)));
			if (r) g.sleep(r);
		},
	},
	// 邪剣「夜」の全部の名前。ネットのネタでは「夜」は夜だけ働き、「逝」は刃にふれた者が逝く。値段は1145141919810円
	{
		id: "im_jaken_full",
		name: "邪剣・夜逝魔衝音",
		set: "inmu",
		cls: "sw",
		type: "weapon",
		cost: 8,
		rarity: "LR",
		atk: 4,
		dur: 3,
		icon: "🌑",
		text: "攻撃後：攻撃した敵ユニットを倒し、敵ユニット全員を眠らせる",
		afterAttack: (g, c) => {
			if (c.target && c.target.i >= 0) {
				const u = g.unitAt(c.target);
				if (u && u.hp > 0) g.kill(c.target);
			}
			for (const r of g.units(opp(c))) g.sleep(r);
		},
	},
	{
		id: "im_seiken",
		name: "聖剣「月」",
		set: "inmu",
		cls: "sw",
		type: "weapon",
		cost: 4,
		rarity: "SR",
		atk: 3,
		dur: 2,
		icon: "🌕",
		text: "攻撃後：ランダムな敵の前列のユニット1体に2ダメージ",
		afterAttack: (g, c) => {
			const r = g.pick(g.units(opp(c)).filter((x) => x.i < 3));
			if (r) g.dmg(r, 2);
		},
	},
	// 淫夢之一太刀シリーズ（語録に漢字を当てて刀の名前にするネタ）。ひでの「やめちくり」。ダメージを負い悶絶するたびに切れ味を増す
	{
		id: "im_chiguri",
		name: "夜雨『血繰』",
		set: "inmu",
		cls: "sw",
		type: "weapon",
		cost: 2,
		rarity: "SR",
		atk: 1,
		dur: 3,
		icon: "🩸",
		text: "自分のリーダーがダメージを受けるたび：この武器の攻撃力+1",
		leaderHurt: (g, c) => {
			const w = g.p[c.side].weapon;
			if (w) w.atk++;
		},
	},
	// AKYSの「エンジン全開」。炎熱系最強で、近くにいるだけで灰になる
	{
		id: "im_zenkai",
		name: "炎刃『漸灰』",
		set: "inmu",
		cls: "sw",
		type: "weapon",
		cost: 5,
		rarity: "SR",
		atk: 4,
		dur: 2,
		icon: "🔥",
		text: "攻撃時：攻撃する敵ユニットと、そのとなりの敵ユニットに2ダメージ",
		// 1回の攻撃で何体も焼くぶん（ないとCPUは手札に抱えたままにする）
		aiValue: 4,
		onAttack: (g, c) => {
			const t = c.target;
			if (!t || t.i < 0) return;
			for (const r of g.units(t.s)) {
				const lane = Math.abs((r.i % 3) - (t.i % 3));
				const row = r.i < 3 === t.i < 3 ? 0 : 1;
				if (lane + row <= 1) g.dmg(r, 2);
			}
		},
	},
	// MURの「そうだよ（便乗）」。相方と一緒に打つ
	{
		id: "im_souda",
		name: "双打『陽』",
		set: "inmu",
		cls: "sw",
		type: "weapon",
		cost: 3,
		rarity: "SR",
		atk: 2,
		dur: 2,
		icon: "☀️",
		text: "攻撃後：味方ユニットがいれば、同じ相手にもう1度、リーダーの攻撃力ぶんのダメージ",
		afterAttack: (g, c) => {
			if (!c.target || !g.units(c.side).length) return;
			g.dmg(c.target, g.leaderAtk(c.side));
		},
	},
	// 淫夢之一太刀のハズレ。「ぼくひで」の当て字で、本物の刀にまじる木刀
	{
		id: "t_im_bokuto",
		name: "木刀「秀」",
		set: "inmu",
		cls: "sw",
		type: "weapon",
		cost: 1,
		atk: 1,
		dur: 1,
		icon: "🪵",
		token: true,
	},
	{
		id: "t_im_ojisan",
		name: "虐待おじさん",
		set: "inmu",
		chara: "ojisan",
		cls: "neutral",
		type: "unit",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 3,
		icon: "😁",
		token: true,
	},

	// ───────────── クッキー☆拡張パック（set: "cookie"。カードパックの「クッキー☆拡張パック」からだけ出る） ─────────────
	// キャラの役どころは research/battle-cookie-inmu.md（バトルクッキー☆での扱い）にあわせた。
	// 絵は静画素材パックに顔のあるキャラだけ（scripts/expansion-art.py）。ALC は HNS姉貴の絵
	{
		id: "ck_sik",
		name: "SIK",
		set: "cookie",
		cls: "sw",
		type: "unit",
		kin: "yajuu",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🍶",
		text: "攻撃時：攻撃する相手のほかの、ランダムな敵ユニット1体を眠らせる",
		onAttack: (g, c) => {
			const r = g.pick(
				g
					.units(opp(c))
					.filter((x) => !(x.s === c.target?.s && x.i === c.target?.i)),
			);
			if (r) g.sleep(r);
		},
	},
	{
		id: "ck_ri",
		name: "RI姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "udk",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🐑",
	},
	{
		id: "ck_bnkrg",
		name: "BNKRG姉貴",
		set: "cookie",
		cls: "th",
		type: "unit",
		kin: "rim",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		kw: ["haste"],
		icon: "🔫",
	},
	// みかんなど、食べた物で髪の色と能力が変わる（バトルクッキー☆）
	{
		id: "ck_azs",
		name: "AZS姉貴",
		set: "cookie",
		cls: "mc",
		type: "unit",
		kin: "udk",
		rarity: "N",
		cost: 2,
		atk: 2,
		hp: 3,
		icon: "🍊",
		text: "召喚時：におうだち・速攻・貫通・ねらい撃ち・2回攻撃・ステルス・毒のうち、ランダムに1つを得る",
		play: (g, c) => {
			const me = self(g, c);
			const k = g.pick<Kw>([
				"taunt",
				"haste",
				"pierce",
				"snipe",
				"double",
				"stealth",
				"poison",
			]);
			if (me && k) g.addKw(me, k);
		},
	},
	{
		id: "ck_rest",
		name: "休憩の日",
		set: "cookie",
		cls: "pr",
		type: "spell",
		cost: 2,
		rarity: "N",
		icon: "🍵",
		text: "自分のリーダーを4回復し、カードを1枚引く",
		play: (g, c) => {
			g.heal(leader(c.side), 4);
			g.draw(c.side, 1);
		},
	},
	{
		id: "ck_ru",
		name: "RU姉貴",
		set: "cookie",
		cls: "pr",
		type: "unit",
		kin: "rim",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "⛩️",
		text: "召喚時：自分のリーダーを3回復",
		play: (g, c) => g.heal(leader(c.side), 3),
	},
	{
		id: "ck_udk",
		name: "UDK姉貴",
		set: "cookie",
		cls: "mg",
		type: "unit",
		kin: "udk",
		cost: 2,
		rarity: "R",
		atk: 1,
		hp: 2,
		icon: "🧹",
		text: "死亡時：「マスタースパーク」を1枚手札に加える",
		death: (g, c) => g.giveHand(c.side, "ck_mspark"),
	},
	{
		id: "ck_nyn",
		name: "NYN姉貴",
		set: "cookie",
		cls: "mc",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 2,
		icon: "🧀",
		text: "召喚時：ランダムな道具を2枚手札に加える",
		play: (g, c) => giveItem(g, c, 2),
	},
	{
		id: "ck_mz",
		name: "MZ姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "udk",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 4,
		kw: ["taunt"],
		icon: "🧙",
		text: "攻撃されると、自分のターン開始時までにおうだちを失う（ガバガバ）",
		attacked: (g, c) => {
			const u = g.unitAt({ s: c.side, i: c.slot ?? 0 });
			if (u) u.kw = u.kw.filter((k) => k !== "taunt");
		},
		turnStart: (g, c) => {
			if (c.slot !== undefined) g.addKw({ s: c.side, i: c.slot }, "taunt");
		},
	},
	{
		id: "ck_icg",
		name: "ICG姉貴",
		set: "cookie",
		cls: "mg",
		type: "unit",
		kin: "alc",
		cost: 2,
		rarity: "R",
		atk: 1,
		hp: 2,
		icon: "🍓",
		text: "召喚時：ランダムな敵1体に2ダメージ",
		play: (g, c) => {
			const r = randomEnemy(g, c, true);
			if (r) g.dmg(r, 2);
		},
	},
	{
		id: "ck_snnn",
		name: "SNNN姉貴",
		set: "cookie",
		cls: "mg",
		type: "unit",
		kin: "rim",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 5,
		kw: ["taunt"],
		icon: "🪄",
		text: "相手の特技が味方ユニットをねらうと、かわりに自分がねらわれる。特技でねらわれるたび、相手のリーダーに2ダメージ",
		ratioOk: "相手の除去の特技をみな引きうけてしまうので、数字を1高くした",
		magnet: true,
		spellHit: (g, c) => {
			g.dmg({ s: c.side === 0 ? 1 : 0, i: -1 }, 2);
		},
	},
	{
		id: "ck_sz",
		name: "SZ姉貴",
		set: "cookie",
		cls: "th",
		type: "unit",
		kin: "udk",
		cost: 3,
		rarity: "SR",
		atk: 3,
		hp: 2,
		icon: "🪚",
		text: "召喚時：HPが2以下の敵ユニットをランダムに1体倒す",
		play: (g, c) => {
			const r = g.pick(
				g.units(opp(c)).filter((x) => (g.unitAt(x)?.hp ?? 0) <= 2),
			);
			if (r) g.kill(r);
		},
	},
	{
		id: "ck_rrm",
		name: "RRM姉貴",
		set: "cookie",
		chara: "rrm",
		cls: "as",
		type: "unit",
		kin: "rim",
		cost: 5,
		rarity: "SR",
		atk: 3,
		hp: 4,
		icon: "💔",
		text: "召喚時：占い（敵ユニット全員に2ダメージ／味方ユニット全員に+1/+1）",
		play: (g, c) =>
			g.fortune(
				c,
				(g2, c2) => dmgAllEnemyUnits(g2, c2, 2),
				(g2, c2) => {
					for (const r of g2.units(c2.side)) g2.buff(r, 1, 1);
				},
			),
	},
	// 日本刀を持ったRRM姉貴（怒らせると怖い女性剣豪）
	{
		id: "ck_rrm2",
		name: "RRM姉貴（お覚悟を。）",
		set: "cookie",
		chara: "rrm",
		cls: "sw",
		type: "unit",
		kin: "rim",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 4,
		icon: "🗡️",
		text: "はじめてダメージを受けて生き残ったとき：「本刀『日本刀』」（3/2）を装備する",
		aiValue: 1,
		hurt: (g, c) => {
			const u = g.p[c.side].field[c.slot ?? -1];
			if (!u || u.used) return;
			u.used = true;
			g.equip(c.side, "ck_katana");
		},
	},
	{
		id: "ck_diyusi",
		name: "DIYUSI",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 4,
		icon: "🚦",
		text: "召喚時：ランダムな交通標識（止まれ・車両進入禁止・落石注意）を2枚手札に加える",
		play: (g, c) => {
			for (let k = 0; k < 2; k++) g.giveHand(c.side, g.pick(SIGNS) as string);
		},
	},
	{
		id: "ck_knn",
		name: "KNN姉貴",
		set: "cookie",
		chara: "knn",
		cls: "bt",
		type: "unit",
		kin: "rim",
		cost: 7,
		rarity: "LR",
		atk: 5,
		hp: 5,
		icon: "👊",
		target: "enemyFrontUnit",
		text: "召喚時：敵の前列のユニット1体に5ダメージ。死亡時：次の自分のターンのはじめに「KNN姉貴」を1枚手札に加える",
		play: dmgTarget(5),
		death: (g, c) => g.giveLater(c.side, "ck_knn"),
	},
	{
		id: "ck_alc",
		name: "怒りの日の奏者と化したALC",
		set: "cookie",
		cls: "mk",
		type: "unit",
		kin: "alc",
		cost: 6,
		rarity: "LR",
		atk: 4,
		hp: 4,
		icon: "🔪",
		text: "召喚時：ほかのユニット全員に2ダメージ。これで倒れたユニット1体につき自分に+1/+1",
		play: (g, c) => {
			const hit = [0, 1].flatMap((s) =>
				g.units(s as 0 | 1).filter((r) => g.unitAt(r)?.uid !== c.uid),
			);
			let n = 0;
			for (const r of hit) {
				g.dmg(r, 2);
				if ((g.unitAt(r)?.hp ?? 0) <= 0) n++;
			}
			const me = self(g, c);
			if (me && n) g.buff(me, n, n);
		},
	},
	{
		id: "ck_mgr",
		name: "MGR姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "udk",
		cost: 1,
		rarity: "N",
		atk: 2,
		hp: 1,
		icon: "🐺",
	},
	{
		id: "ck_rma",
		name: "RMA",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🎸",
		text: "召喚時：味方にMURかMUR閣下がいれば、自分に+1/+1",
		liveText: litIf("味方にMURかMUR閣下がいれば、自分に+1/+1", (g, s) =>
			has(g, s, "im_mur", "im_murkakka"),
		),
		play: (g, c) => {
			const me = self(g, c);
			const bro = g
				.units(c.side)
				.some((r) => ["im_mur", "im_murkakka"].includes(g.unitAt(r)?.id ?? ""));
			if (me && bro) g.buff(me, 1, 1);
		},
	},
	{
		id: "ck_joker",
		name: "JOKER姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		kw: ["stealth"],
		icon: "🃏",
	},
	// 近ごろは口から火を吹いて暴れ回るキャラにされている（ニコニコ大百科「HSI姉貴」）
	{
		id: "ck_hsi",
		name: "HSI姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "hsi",
		rarity: "R",
		cost: 3,
		atk: 2,
		hp: 3,
		icon: "🔥",
		text: "召喚時：敵の前列のユニット全員に1ダメージ（口から火を吹く）",
		play: (g, c) => {
			for (const r of g.units(opp(c))) if (r.i < 3) g.dmg(r, 1);
		},
	},
	{
		id: "ck_blackknn",
		name: "黒KNN",
		set: "cookie",
		chara: "knn",
		cls: "bt",
		type: "unit",
		kin: "rim",
		cost: 8,
		rarity: "LR",
		atk: 5,
		hp: 5,
		kw: ["double"],
		icon: "🖤",
		text: "召喚時：正面の敵ユニットを倒す",
		play: (g, c) => {
			if (c.slot === undefined) return;
			const f = g.facing(c.side, c.slot);
			if (f) g.kill(f);
		},
	},
	{
		id: "ck_metalhsi",
		name: "メタルHSI",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "hsi",
		cost: 6,
		rarity: "SR",
		atk: 5,
		hp: 5,
		kw: ["metal"],
		icon: "🤖",
		target: "enemy",
		text: "召喚時：敵1体に3ダメージ",
		play: dmgTarget(3),
	},
	{
		id: "ck_kohsi",
		name: "こどもHSI",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "hsi",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		kw: ["snipe"],
		icon: "🎸",
	},
	{
		id: "ck_yzy",
		name: "YZY姉貴",
		set: "cookie",
		cls: "th",
		type: "unit",
		kin: "none",
		cost: 1,
		rarity: "N",
		atk: 2,
		hp: 1,
		icon: "🙌",
	},
	{
		id: "ck_yuh",
		name: "YUH姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "udk",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🧹",
		text: "自分のターン開始時：手札が6枚以上なら「ばけものYUH姉貴」（5/5）に変身し、ほかのユニット全員に1ダメージ",
		turnStart: (g, c) => {
			const me = self(g, c);
			if (!me || g.p[c.side].hand.length < 6) return;
			g.transform(me, "ck_bakeyuh");
			const uid = g.unitAt(me)?.uid;
			for (const s of [0, 1] as const)
				for (const r of g.units(s)) if (g.unitAt(r)?.uid !== uid) g.dmg(r, 1);
		},
	},
	{
		id: "ck_nisenyn",
		name: "偽NYN",
		set: "cookie",
		cls: "mc",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 2,
		kw: ["metal"],
		icon: "🐭",
	},
	{
		id: "ck_krkntn",
		name: "KRKNTN",
		set: "cookie",
		cls: "mg",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "N",
		atk: 2,
		hp: 3,
		icon: "🧊",
		text: "召喚時：敵ユニット1体を次のターン攻撃不能にする",
		target: "enemyUnit",
		play: (g, c) => {
			if (c.target) g.freeze(c.target);
		},
	},
	{
		id: "ck_esk",
		name: "ESK姉貴",
		set: "cookie",
		cls: "sw",
		type: "unit",
		kin: "yum",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "🗡️",
		text: "召喚時：装備している武器の攻撃力+1、回数+1",
		// 武器がなければ、CPUはなるべく持っておく
		aiValue: -0.5,
		play: (g, c) => {
			const w = g.p[c.side].weapon;
			if (!w) return;
			w.atk++;
			w.dur++;
			g.ev({ k: "weapon", side: c.side, id: w.id });
		},
	},
	{
		id: "ck_ornhsi",
		name: "ORNHSI",
		set: "cookie",
		cls: "mg",
		type: "unit",
		kin: "hsi",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 3,
		icon: "🔥",
		text: "召喚時：山札から特技を1枚引く",
		play: (g, c) => g.drawSpell(c.side),
	},
	{
		id: "ck_kofji",
		name: "kofji姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 3,
		icon: "🎷",
		text: "召喚時：ほかの味方ユニット全員に+1/+0",
		play: (g, c) => {
			for (const r of g.units(c.side).filter((r) => g.unitAt(r)?.uid !== c.uid))
				g.buff(r, 1, 0);
		},
	},
	// 上海出身、中国語・日本語・英語の三ヶ国語を話す（ニコニコ大百科「VVAN姉貴」）
	{
		id: "ck_vvan",
		name: "VVAN姉貴",
		set: "cookie",
		cls: "th",
		type: "unit",
		kin: "none",
		rarity: "R",
		cost: 3,
		atk: 2,
		hp: 3,
		icon: "🀄",
		text: "召喚時：ほかの職業のランダムな特技を1枚手札に加える（三ヶ国語）",
		play: (g, c) => {
			const cls = g.p[c.side].cls;
			const pool = list.filter(
				(d) =>
					d.type === "spell" &&
					!d.token &&
					d.cls !== "neutral" &&
					d.cls !== cls,
			);
			const d = g.pick(pool);
			if (d) g.giveHand(c.side, d.id);
		},
	},
	{
		id: "ck_snk",
		name: "SNK姉貴",
		set: "cookie",
		cls: "mg",
		type: "unit",
		kin: "udk",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 4,
		icon: "🌟",
		text: "自分が特技を使うたび：自分に+1/+1",
		onSpell: (g, c) => {
			const me = self(g, c);
			if (me) g.buff(me, 1, 1);
		},
	},
	{
		id: "ck_hayakuchi",
		name: "超早口おばさん",
		set: "cookie",
		cls: "bt",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 1,
		kw: ["haste"],
		icon: "🌻",
		text: "相手の特技でねらわれたとき：その特技のコピーを1枚手札に加える",
		spellHit: (g, c) => {
			if (c.spell) g.giveHand(c.side, c.spell);
		},
	},
	{
		id: "ck_zrkl",
		name: "ZRKL",
		set: "cookie",
		cls: "mc",
		type: "unit",
		kin: "none",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "🎅",
		text: "召喚時：ランダムな道具を2枚手札に加える",
		play: (g, c) => giveItem(g, c, 2),
	},
	{
		id: "ck_darkri",
		name: "闇堕ちRI姉貴",
		set: "cookie",
		cls: "mk",
		type: "unit",
		kin: "udk",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 4,
		icon: "🌑",
		text: "召喚時：ランダムなほかの味方ユニット1体を倒し、自分に+3/+3",
		play: (g, c) => {
			const r = g.pick(
				g.units(c.side).filter((r) => g.unitAt(r)?.uid !== c.uid),
			);
			const me = self(g, c);
			if (!r || !me) return;
			g.kill(r);
			g.buff(me, 3, 3);
		},
	},
	{
		id: "ck_hns",
		name: "HNS姉貴",
		set: "cookie",
		cls: "mc",
		type: "unit",
		kin: "alc",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 4,
		icon: "🍪",
		text: "召喚時：「クッキー」を2枚手札に加える",
		play: (g, c) => {
			g.giveHand(c.side, "t_ck_cookie");
			g.giveHand(c.side, "t_ck_cookie");
		},
	},
	{
		id: "ck_osni",
		name: "OSNI姉貴",
		set: "cookie",
		cls: "bt",
		type: "unit",
		kin: "none",
		cost: 5,
		rarity: "R",
		atk: 5,
		hp: 4,
		kw: ["haste"],
		icon: "👹",
	},
	{
		id: "ck_ndk",
		name: "NDK姉貴",
		set: "cookie",
		cls: "mg",
		type: "unit",
		kin: "none",
		cost: 5,
		rarity: "SR",
		atk: 4,
		hp: 5,
		icon: "☀️",
		text: "召喚時：手札の特技すべてのコスト-1",
		play: (g, c) => g.discount(c.side, 1, (d) => d.type === "spell"),
	},
	{
		id: "ck_shrine",
		name: "神社閉店",
		set: "cookie",
		cls: "pr",
		type: "spell",
		cost: 3,
		rarity: "R",
		icon: "⛩️",
		text: "敵ユニット1体に2ダメージ。自分のリーダーを3回復し、カードを1枚引く",
		target: "enemyUnit",
		play: (g, c) => {
			if (c.target) g.dmg(c.target, 2);
			g.heal(leader(c.side), 3);
			g.draw(c.side, 1);
		},
	},
	{
		id: "ck_omiyage",
		name: "おみやげ",
		set: "cookie",
		cls: "mc",
		type: "spell",
		cost: 2,
		rarity: "N",
		icon: "🧺",
		text: "ランダムな道具を2枚手札に加える",
		play: (g, c) => giveItem(g, c, 2),
	},
	{
		id: "ck_otome",
		name: "恋する乙女のパワー",
		set: "cookie",
		cls: "mc",
		type: "spell",
		cost: 3,
		rarity: "R",
		icon: "💕",
		text: "味方ユニット1体に+2/+2。カードを1枚引く",
		target: "allyUnit",
		play: (g, c) => {
			if (c.target) g.buff(c.target, 2, 2);
			g.draw(c.side, 1);
		},
	},
	{
		id: "ck_psr",
		name: "PSR姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 3,
		kw: ["taunt"],
		icon: "🖕",
	},
	{
		id: "ck_ktk",
		name: "KTK姉貴",
		set: "cookie",
		cls: "mk",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🦇",
		// ライバルズの魔剣士の闇の束縛（2コスト・ユニット1体を-2/-2）
		text: "召喚時：敵ユニット1体を-2/-2",
		target: "enemyUnit",
		play: (g, c) => {
			if (c.target) g.buff(c.target, -2, -2);
		},
	},
	{
		// アリス役のTIS姉貴（クッキー☆☆一期の「アリス大佐」）。ALC一派の首領
		id: "ck_alctis",
		name: "ALCTIS",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "alc",
		cost: 4,
		rarity: "R",
		atk: 4,
		hp: 5,
		icon: "🪑",
		text: "召喚時：ほかのALC族の味方ユニット全員に+1/+1",
		play: (g, c) => {
			for (const r of g.units(c.side)) {
				const u = g.unitAt(r);
				if (u && u.uid !== c.uid && CARDS[u.id]?.kin === "alc") g.buff(r, 1, 1);
			}
		},
	},
	{
		id: "ck_tis",
		name: "TIS姉貴",
		set: "cookie",
		cls: "mg",
		type: "unit",
		kin: "none",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 5,
		icon: "📚",
		text: "ほかの味方ユニットがいる間、ダメージを受けない。自分のターン終了時：ランダムなほかの味方ユニット1体に1ダメージ",
		aiValue: 2,
		shield: (g, me, r) =>
			r.s === me.s && r.i === me.i && g.units(me.s).some((x) => x.i !== me.i)
				? 0
				: null,
		turnEnd: (g, c) => {
			const r = g.pick(
				g.units(c.side).filter((x) => g.unitAt(x)?.uid !== c.uid),
			);
			if (r) g.dmg(r, 1);
		},
	},
	{
		id: "ck_mspark",
		name: "マスタースパーク",
		set: "cookie",
		cls: "mg",
		type: "spell",
		cost: 5,
		rarity: "R",
		icon: "🌈",
		target: "enemyUnit",
		text: "敵ユニット1体に4ダメージ。相手のリーダーにも2ダメージ",
		play: (g, c) => {
			if (c.target) g.dmg(c.target, 4);
			g.dmg(leader(opp(c)), 2);
		},
	},
	{
		id: "ck_srmy",
		name: "SRMY姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "rim",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 3,
		icon: "💃",
	},
	{
		id: "ck_kglion",
		name: "KGライオン",
		set: "cookie",
		cls: "bt",
		type: "unit",
		kin: "udk",
		cost: 3,
		rarity: "N",
		atk: 4,
		hp: 2,
		icon: "🦁",
	},
	{
		id: "ck_shisou",
		name: "死相姉貴",
		set: "cookie",
		cls: "mk",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		kw: ["double"],
		icon: "💀",
		text: "召喚時：ランダムなほかの味方ユニット1体に死相をつける。死相のついたユニットは、次の自分のターンの終わりに倒れる",
		play: (g, c) => {
			const others = g
				.units(c.side)
				.filter((r) => g.unitAt(r)?.uid !== c.uid && !g.unitAt(r)?.bld);
			const r = g.pick(others);
			if (r) g.doom(r);
		},
	},
	{
		id: "ck_rk",
		name: "RK姉貴",
		set: "cookie",
		cls: "th",
		type: "unit",
		kin: "udk",
		cost: 2,
		rarity: "N",
		atk: 3,
		hp: 2,
		icon: "⭐",
	},
	{
		id: "ck_msrmznm",
		name: "MSRMZNM姉貴",
		set: "cookie",
		cls: "mc",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "N",
		atk: 3,
		hp: 2,
		icon: "🍲",
	},
	{
		id: "ck_aik",
		name: "AIK姉貴",
		set: "cookie",
		cls: "as",
		type: "unit",
		kin: "sky",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 3,
		icon: "🐰",
		text: "召喚時：占い（味方ユニット全員に+1/+0／カードを1枚引く）",
		play: (g, c) =>
			g.fortune(
				c,
				(g2, c2) => {
					for (const r of g2.units(c2.side)) g2.buff(r, 1, 0);
				},
				(g2, c2) => g2.draw(c2.side, 1),
			),
	},
	{
		id: "ck_atud",
		name: "ATUD",
		set: "cookie",
		cls: "pr",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🍳",
		// ライバルズの僧侶のともしびこぞう（4コスト 3/5・死亡時：ランダムな敵1体に2ダメージ）
		text: "死亡時：ランダムな敵1体に2ダメージ",
		death: (g, c) => {
			const r = randomEnemy(g, c, true);
			if (r) g.dmg(r, 2);
		},
	},
	{
		id: "ck_hzn",
		name: "HZN",
		set: "cookie",
		cls: "mg",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "N",
		atk: 1,
		hp: 3,
		icon: "🚬",
		text: "召喚時：敵ユニット1体に2ダメージを与え、次のターン攻撃不能にする",
		target: "enemyUnit",
		play: (g, c) => {
			if (!c.target) return;
			g.dmg(c.target, 2);
			g.freeze(c.target);
		},
	},
	{
		id: "ck_rudaikon",
		name: "RU大根",
		set: "cookie",
		cls: "pr",
		type: "unit",
		kin: "rim",
		cost: 4,
		rarity: "N",
		atk: 2,
		hp: 6,
		kw: ["taunt"],
		icon: "🥬",
	},
	{
		id: "ck_niwatori",
		name: "クッキー☆の中盤あたりに出てくるニワトリ",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🐔",
		text: "死亡時：ランダムな味方ユニット1体に+1/+1",
		death: (g, c) => {
			const r = g.pick(g.units(c.side));
			if (r) g.buff(r, 1, 1);
		},
	},
	{
		id: "ck_annyi",
		name: "ANNYI姉貴",
		set: "cookie",
		cls: "th",
		type: "unit",
		kin: "none",
		cost: 3,
		rarity: "N",
		atk: 2,
		hp: 4,
		icon: "🪼",
	},
	{
		id: "ck_maru",
		name: "maru姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "rim",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		kw: ["stealth"],
		// クッキー☆解説Wiki「Maru」：ゲンガーMARU姉貴の素材は背景色と同化しすぎる（ステルス）。
		// ニコニコでは Web姉貴・kofji姉貴の友達として出ることが多い
		icon: "👻",
		text: "召喚時：味方の場にWeb姉貴かkofji姉貴がいれば、+1/+1",
		liveText: litIf("味方の場にWeb姉貴かkofji姉貴がいれば、+1/+1", (g, s) =>
			has(g, s, "ck_web", "ck_kofji"),
		),
		play: (g, c) => {
			const friend = g
				.units(c.side)
				.some((r) => ["ck_web", "ck_kofji"].includes(g.unitAt(r)?.id ?? ""));
			const me = self(g, c);
			if (friend && me) g.buff(me, 1, 1);
		},
	},
	{
		id: "ck_agcl",
		name: "AGCL姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "rim",
		cost: 3,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🕳️",
		text: "召喚時：「AGCL姉貴」をもう2体出す",
		play: (g, c) => {
			g.summon(c.side, "ck_agcl");
			g.summon(c.side, "ck_agcl");
		},
	},
	{
		id: "ck_skrnbu",
		name: "SKRNBU姉貴",
		set: "cookie",
		cls: "mc",
		type: "unit",
		kin: "alc",
		cost: 3,
		rarity: "R",
		atk: 4,
		hp: 3,
		icon: "🎎",
	},
	{
		id: "ck_jgn",
		name: "JGN",
		set: "cookie",
		cls: "mk",
		type: "unit",
		kin: "alc",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "🔫",
		// ALC一派のガンマン。ライバルズの魔剣士のヘルバオム（ランダムな敵ユニット1体を-2/-2 を2回）
		text: "召喚時：ランダムな敵ユニット1体を-1/-1。これを2回くりかえす",
		play: (g, c) => {
			for (let n = 0; n < 2; n++) {
				const r = randomEnemy(g, c, false);
				if (r) g.buff(r, -1, -1);
			}
		},
	},
	{
		id: "ck_goodhsi",
		name: "偽物だがいいやつそうなHSIさん",
		set: "cookie",
		cls: "pr",
		type: "unit",
		kin: "hsi",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "😇",
		text: "召喚時：自分のリーダーとほかの味方ユニット全員を2回復",
		play: (g, c) => {
			g.heal(leader(c.side), 2);
			for (const r of g.units(c.side))
				if (g.unitAt(r)?.uid !== c.uid) g.heal(r, 2);
		},
	},
	{
		id: "ck_web",
		name: "Web姉貴",
		set: "cookie",
		cls: "sw",
		type: "unit",
		kin: "alc",
		cost: 4,
		rarity: "R",
		atk: 4,
		hp: 4,
		kw: ["pierce"],
		icon: "🗡️",
	},
	{
		id: "ck_bakeyuh",
		name: "ばけものYUH姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "udk",
		cost: 5,
		rarity: "SR",
		atk: 5,
		hp: 5,
		icon: "👹",
		token: true,
	},
	{
		id: "ck_astk",
		name: "ASTK姉貴",
		set: "cookie",
		cls: "mk",
		type: "unit",
		kin: "yum",
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 5,
		icon: "🌞",
		text: "召喚時：ほかのユニット全員（味方も）を「石像」（0/2・攻撃できない）に変える",
		play: (g, c) => {
			for (const side of [0, 1] as const)
				for (const r of g.units(side))
					if (g.unitAt(r)?.uid !== c.uid) g.transform(r, "t_ck_stone");
		},
	},
	{
		id: "ck_turikichi",
		name: "釣りキチおばさん",
		set: "cookie",
		cls: "th",
		type: "unit",
		kin: "sky",
		cost: 4,
		rarity: "R",
		atk: 2,
		hp: 3,
		icon: "🎣",
		text: "召喚時：2回ぬすむ",
		play: (g, c) => {
			g.steal(c.side);
			g.steal(c.side);
		},
	},
	{
		id: "ck_swk",
		name: "SWK様",
		set: "cookie",
		cls: "as",
		type: "unit",
		kin: "none",
		cost: 5,
		rarity: "LR",
		atk: 4,
		hp: 6,
		icon: "🐸",
		text: "場にいる間：回復はすべて、同じ数のダメージになる。召喚時：敵ユニット全員と敵リーダーを3回復",
		healHurts: true,
		play: (g, c) => {
			const o = c.side === 0 ? 1 : 0;
			for (const r of g.units(o)) g.heal(r, 3);
			g.heal({ s: o, i: -1 }, 3);
		},
	},
	{
		id: "ck_udk2",
		name: "覚醒UDK姉貴",
		set: "cookie",
		cls: "mg",
		type: "unit",
		kin: "udk",
		cost: 7,
		rarity: "LR",
		atk: 4,
		hp: 5,
		icon: "🌟",
		text: "召喚時：敵ユニット1体に5ダメージ。自分が特技を使うたび：敵リーダーに1ダメージ",
		target: "enemyUnit",
		play: dmgTarget(5),
		onSpell: (g, c) => void g.dmg(leader(opp(c)), 1),
	},
	{
		id: "ck_sakenomi",
		name: "サケノミ",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "rim",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🍶",
		text: "召喚時：味方にRU姉貴がいれば、自分に+1/+1",
		liveText: litIf("味方にRU姉貴がいれば、自分に+1/+1", (g, s) =>
			has(g, s, "ck_ru"),
		),
		play: (g, c) => {
			const me = self(g, c);
			if (me && g.units(c.side).some((r) => g.unitAt(r)?.id === "ck_ru"))
				g.buff(me, 1, 1);
		},
	},
	{
		id: "ck_hanaceleb",
		name: "鼻セレブ姉妹",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "rmla",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🤧",
		text: "召喚時：このユニットを消滅させ、「SKR姉貴」と「YN姉貴」を出す",
		play: (g, c) => {
			const me = self(g, c);
			if (!me) return;
			g.transform(me, "t_ck_skr");
			g.summon(c.side, "t_ck_yn");
		},
	},
	// 見返り美人図のパロディ。「ホモとノンケの力が合わさり」閲覧数50万を達成した（ニコニコ大百科「でりさくら」）
	{
		id: "ck_derisakura",
		name: "でりさくら",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		kin: "rmla",
		rarity: "N",
		cost: 3,
		atk: 2,
		hp: 3,
		icon: "🌸",
		text: "召喚時：味方の場に淫夢拡張パックのユニットがいれば、カードを2枚引く",
		liveText: litIf(
			"味方の場に淫夢拡張パックのユニットがいれば、カードを2枚引く",
			(g, s) =>
				g.units(s).some((r) => CARDS[g.unitAt(r)?.id ?? ""]?.set === "inmu"),
		),
		play: (g, c) => {
			const inmu = g
				.units(c.side)
				.some((r) => CARDS[g.unitAt(r)?.id ?? ""]?.set === "inmu");
			if (inmu) g.draw(c.side, 2);
		},
	},
	// 妖怪を狂わせる能力をもつ悪戯狐（ニコニコ大百科「ミラミカルリラン」）
	{
		id: "ck_riran",
		name: "ミラミカルリラン",
		set: "cookie",
		cls: "th",
		type: "unit",
		kin: "none",
		rarity: "N",
		cost: 4,
		atk: 3,
		hp: 3,
		icon: "🦊",
		text: "召喚時：ランダムな敵ユニット1体が、ほかのランダムな敵ユニット1体に攻撃力ぶんのダメージを与える",
		play: (g, c) => {
			const es = g.units(opp(c));
			const a = g.pick(es);
			const ua = a ? g.unitAt(a) : null;
			const b = a ? g.pick(es.filter((r) => r.i !== a.i)) : undefined;
			if (ua && b) g.dmg(b, ua.atk);
		},
	},
	{
		id: "ck_sik2",
		name: "覚醒SIK",
		set: "cookie",
		cls: "sw",
		type: "unit",
		kin: "rim",
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 6,
		kw: ["pierce"],
		icon: "👹",
		text: "召喚時：「淫夢之一太刀」（3/2）を装備する",
		play: (g, c) => {
			g.equip(c.side, "im_ichitachi");
			const w = g.p[c.side].weapon;
			if (w) w.atk++;
		},
	},
	{
		id: "t_ck_skr",
		name: "SKR姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		cost: 1,
		atk: 1,
		hp: 2,
		icon: "🦇",
		token: true,
	},
	{
		id: "t_ck_yn",
		name: "YN姉貴",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		cost: 1,
		atk: 2,
		hp: 1,
		icon: "💎",
		token: true,
	},
	{
		id: "t_ck_stop",
		name: "止まれ",
		set: "cookie",
		cls: "neutral",
		type: "spell",
		cost: 1,
		icon: "🛑",
		token: true,
		target: "enemyUnit",
		text: "敵ユニット1体を次のターン攻撃不能にする",
		play: (g, c) => {
			if (c.target) g.freeze(c.target);
		},
	},
	{
		id: "t_ck_closed",
		name: "車両進入禁止",
		set: "cookie",
		cls: "neutral",
		type: "spell",
		cost: 1,
		icon: "🚧",
		token: true,
		target: "allyUnit",
		text: "味方ユニット1体に+0/+2とにおうだち",
		play: (g, c) => {
			if (!c.target) return;
			g.buff(c.target, 0, 2);
			g.addKw(c.target, "taunt");
		},
	},
	{
		id: "t_ck_rock",
		name: "落石注意",
		set: "cookie",
		cls: "neutral",
		type: "spell",
		cost: 1,
		icon: "🪨",
		token: true,
		target: "enemyUnit",
		text: "敵ユニット1体に2ダメージ",
		play: dmgTarget(2),
	},
	{
		id: "t_ck_stone",
		name: "石像",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		cost: 1,
		atk: 0,
		hp: 2,
		icon: "🗿",
		noAttack: true,
		text: "攻撃できない",
		token: true,
	},
	// 石☆（石（クッキー☆））。ALCが持って投げつける石。数字と効果はライバルズの戦士のはじゃのつるぎ（3コスト 2/2・召喚時：横1列にいる全ての敵ユニットに1ダメージ）とおなじ
	{
		id: "ck_stone",
		name: "石☆",
		set: "cookie",
		cls: "mk",
		type: "weapon",
		cost: 3,
		rarity: "SR",
		atk: 2,
		dur: 2,
		icon: "🪨",
		target: "enemyUnit",
		text: "装備したとき：えらんだ敵ユニットのいる列（前列か後列）の敵ユニット全員に1ダメージ",
		play: (g, c) => {
			if (!c.target) return;
			const front = c.target.i < 3;
			for (const r of g.units(c.target.s)) if (r.i < 3 === front) g.dmg(r, 1);
		},
	},
	// SZ姉貴のチェーンソー（殺人鬼になったSZ姉貴の武器）。数字と効果はライバルズの盗賊のブラッドナイフとおなじ
	{
		id: "ck_chainsaw",
		name: "SZ姉貴のチェーンソー",
		set: "cookie",
		cls: "th",
		type: "weapon",
		cost: 3,
		rarity: "R",
		atk: 1,
		dur: 3,
		icon: "🪚",
		guard: 1,
		text: "反撃ダメージ-1。敵ユニットを攻撃したあと：この武器の攻撃力+1",
		afterAttack: (g, c) => {
			const w = g.p[c.side].weapon;
			if (w && c.target && c.target.i >= 0) w.atk++;
		},
	},
	// 日本刀を持ったRRM姉貴（「本当に本当」から）。モデルのへし切長谷部は、棚ごと圧し切った刀なので貫通
	{
		id: "ck_katana",
		name: "本刀『日本刀』",
		set: "cookie",
		cls: "sw",
		type: "weapon",
		cost: 3,
		rarity: "SR",
		atk: 3,
		dur: 2,
		icon: "🗡️",
		text: "攻撃時：このターン、リーダーに貫通をつける",
		onAttack: (g, c) => {
			g.p[c.side].tempPierce = true;
		},
	},
	{
		id: "t_ck_chocolate",
		name: "板チョコ",
		set: "cookie",
		cls: "neutral",
		type: "spell",
		cost: 0,
		icon: "🍫",
		token: true,
		target: "any",
		text: "HPを2回復",
		play: (g, c) => {
			if (c.target) g.heal(c.target, 2);
		},
	},
	{
		id: "t_ck_cookie",
		name: "クッキー",
		set: "cookie",
		cls: "neutral",
		type: "spell",
		cost: 1,
		icon: "🍪",
		token: true,
		text: "味方ユニット1体に+1/+1。自分のリーダーを1回復",
		target: "allyUnit",
		play: (g, c) => {
			if (c.target) g.buff(c.target, 1, 1);
			g.heal(leader(c.side), 1);
		},
	},

	// ───────────── ライバルズのあとの弾のしくみ（テンション・地形・ヒーローなど。RESEARCH.md） ─────────────
	// 必殺技：テンションが3のときだけ使え、テンションを全部使う
	{
		// ライバルズの戦士の必殺技ミラクルブレイド（2コスト SR）とおなじ効果
		id: "sw_meteor_slash",
		name: "流星一閃",
		cls: "sw",
		type: "spell",
		cost: 2,
		rarity: "SR",
		finisher: true,
		icon: "🌠",
		target: "enemyUnit",
		text: "必殺技。敵ユニット1体に3ダメージ。この対戦でリーダーが攻撃した回数ぶん+1ダメージ。与えたダメージぶん自分のリーダーを回復",
		liveText: (g, s) => {
			const n = g.p[s].leaderAttackTotal ?? 0;
			return n ? { swap: ["3ダメージ", `${3 + n}ダメージ`] } : null;
		},
		play: (g, c) => {
			if (!c.target) return;
			const n = g.dmg(c.target, 3 + (g.p[c.side].leaderAttackTotal ?? 0));
			if (n > 0) g.heal(leader(c.side), n);
		},
	},
	{
		id: "n_heaven_judge",
		name: "天の裁き",
		cls: "pr",
		type: "spell",
		cost: 6,
		rarity: "LR",
		finisher: true,
		icon: "⚖️",
		text: "必殺技。敵すべてに3ダメージ",
		play: (g, c) => {
			for (const r of g.units(opp(c))) g.dmg(r, 3);
			g.dmg(leader(opp(c)), 3);
		},
	},
	{
		id: "mg_mana_burst",
		name: "ホロビア",
		cls: "mg",
		type: "spell",
		cost: 10,
		rarity: "SR",
		finisher: true,
		icon: "💥",
		text: "必殺技。敵すべてに6ダメージ",
		play: (g, c) => {
			for (const r of g.units(opp(c))) g.dmg(r, 6);
			g.dmg(leader(opp(c)), 6);
		},
	},
	// おうえん：使うとテンション+1
	{
		id: "n_cheer_cat",
		name: "おうえん栗坊",
		cls: "neutral",
		type: "unit",
		kin: "plant",
		cost: 2,
		rarity: "R",
		atk: 2,
		hp: 2,
		cheer: true,
		icon: "🌰",
		text: "おうえん",
	},
	{
		id: "n_watch_gargoyle",
		name: "横拳の見張り",
		cls: "neutral",
		type: "unit",
		kin: "golem",
		cost: 4,
		rarity: "N",
		atk: 4,
		hp: 3,
		kw: ["snipe"],
		cheer: true,
		icon: "🗿",
		text: "おうえん",
	},
	// テンションリンク：味方リーダーのテンションが上がるたび
	{
		id: "n_hype_imp",
		name: "はしゃぎヒヨコ",
		cls: "neutral",
		type: "unit",
		kin: "bird",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "😆",
		text: "テンションリンク：攻撃力+1",
		tensionLink: (g, c) => {
			const r = self(g, c);
			if (r) g.buff(r, 1, 0);
		},
		aiValue: 1,
	},
	{
		id: "n_hype_mage",
		name: "高ぶる雷叉の精",
		cls: "neutral",
		type: "unit",
		kin: "spirit",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 4,
		icon: "🔮",
		text: "テンションリンク：ランダムな敵1体に2ダメージ",
		tensionLink: (g, c) => {
			const r = randomEnemy(g, c, true);
			if (r) g.dmg(r, 2);
		},
		aiValue: 1.5,
	},
	// スキルリンク：味方リーダーがテンションスキルを使うたび
	{
		id: "n_rival_blade",
		name: "宿命の尾剣ガニ",
		cls: "neutral",
		type: "unit",
		kin: "water",
		cost: 5,
		rarity: "LR",
		atk: 5,
		hp: 5,
		icon: "🗡️",
		text: "スキルリンク：敵リーダーに3ダメージ",
		skillLink: (g, c) => void g.dmg(leader(opp(c)), 3),
		aiValue: 2,
	},
	// スキルブースト：テンションスキルを使った回数ぶん強い
	{
		id: "n_braid_kid",
		name: "組ひも童",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🧶",
		text: "スキルブースト：1回につき、召喚時の攻撃力+1",
		boostAtk: 1,
		boostNow: (n) => `+${n}`,
		play: (g, c) => {
			const r = self(g, c);
			const n = g.p[c.side].skillCount;
			if (r && n) g.buff(r, n, 0);
		},
	},
	{
		id: "pr_dawn_bird",
		name: "暁のクジャク",
		cls: "pr",
		type: "unit",
		kin: "bird",
		cost: 6,
		rarity: "R",
		atk: 5,
		hp: 5,
		icon: "🕊️",
		text: "召喚時：ほかの味方ユニット全員を+1/+1。スキルブースト：1回につき、さらにHP+1",
		boostText: (n) => ["+1/+1", `+1/+${1 + n}`],
		play: (g, c) => {
			const n = 1 + g.p[c.side].skillCount;
			for (const r of g.units(c.side)) {
				if ((g.unitAt(r) as Unit).uid === c.uid) continue;
				g.buff(r, 1, n);
			}
		},
	},
	// テンションを一気に3増やす
	{
		id: "pr_dawn_maiden",
		name: "暁のとばり",
		cls: "pr",
		type: "unit",
		kin: "none",
		cost: 8,
		rarity: "LR",
		atk: 2,
		hp: 6,
		boostCost: 1,
		boostNow: (n) => `-${n}`,
		icon: "👸",
		text: "召喚時＆自分のターン開始時：テンション+3、カードを1枚引く。スキルブースト：1回につき、手札のこのカードのコスト-1",
		play: (g, c) => {
			g.gainTension(c.side, 3);
			g.draw(c.side, 1);
		},
		turnStart: (g, c) => {
			g.gainTension(c.side, 3);
			g.draw(c.side, 1);
		},
		aiValue: 5,
	},
	// テンションスキルを変える
	{
		id: "sw_general",
		name: "雷槌の将軍",
		cls: "sw",
		type: "unit",
		kin: "none",
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 5,
		cheer: true,
		icon: "🎖️",
		text: "おうえん。召喚時：ほかの味方ユニット全員を+1/+1。自分のテンションスキルを「将軍の号令」（味方ユニット全員を+1/+1）に変える",
		play: (g, c) => {
			for (const r of g.units(c.side))
				if ((g.unitAt(r) as Unit).uid !== c.uid) g.buff(r, 1, 1);
			g.p[c.side].skill = "general";
		},
		aiValue: 3,
	},
	// 超貫通・先制・ハードメタルボディ・消滅
	{
		id: "n_magma_drake",
		name: "壁尾の大竜",
		cls: "neutral",
		type: "unit",
		kin: "dragon",
		cost: 7,
		rarity: "SR",
		atk: 6,
		hp: 7,
		kw: ["superPierce"],
		icon: "🌋",
	},
	{
		id: "n_rush_kid",
		name: "とっしんペンギン",
		cls: "neutral",
		type: "unit",
		kin: "bird",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		kw: ["rush"],
		icon: "🐗",
	},
	{
		id: "bt_hunter_fly",
		name: "狩人ナナフシ",
		cls: "bt",
		type: "unit",
		kin: "bug",
		cost: 4,
		rarity: "SR",
		atk: 4,
		hp: 3,
		kw: ["rush"],
		icon: "🐝",
		text: "死亡時：テンション+1",
		death: (g, c) => g.gainTension(c.side, 1),
	},
	{
		id: "mc_diamond_slime",
		name: "金剛の結晶主",
		cls: "mc",
		type: "unit",
		kin: "golem",
		cost: 7,
		rarity: "LR",
		atk: 5,
		hp: 6,
		kw: ["hardMetal"],
		icon: "💎",
	},
	{
		id: "mk_devour",
		name: "はらわた喰らい",
		cls: "mk",
		type: "spell",
		cost: 4,
		rarity: "N",
		icon: "🫀",
		target: "enemyUnit",
		text: "敵ユニット1体を消滅させる",
		play: (g, c) => {
			if (c.target) g.exile(c.target);
		},
	},
	// 氷塊（魔法使い）
	{
		id: "mg_snowman",
		name: "腰壁の走り竜",
		cls: "mg",
		type: "unit",
		kin: "dragon",
		cost: 2,
		rarity: "R",
		atk: 2,
		hp: 2,
		icon: "⛄",
	},
	{
		id: "mg_ice_cage",
		name: "凍てつく檻",
		cls: "mg",
		type: "spell",
		cost: 2,
		rarity: "R",
		icon: "🧊",
		text: "敵ユニット全員に1ダメージ。敵のランダムな空きマス2つに氷塊を出す",
		play: (g, c) => {
			for (const r of g.units(opp(c))) g.dmg(r, 1);
			iceBlocks(g, c, 2);
		},
	},
	{
		id: "mg_frost_wyvern",
		name: "リンドブルム",
		cls: "mg",
		type: "unit",
		kin: "dragon",
		cost: 4,
		rarity: "N",
		atk: 4,
		hp: 4,
		icon: "🐉",
	},
	// 建物：マスを使うが攻撃せず、攻撃も効果も受けない。自分のターン終了時に耐久値が1へる
	{
		id: "n_star_library",
		name: "白紙の印字機",
		cls: "neutral",
		type: "unit",
		building: true,
		cost: 2,
		rarity: "R",
		atk: 0,
		hp: 2,
		icon: "📚",
		text: "建物。自分のターン終了時：カードを1枚引く。耐久値-1",
		turnEnd: (g, c) => {
			g.draw(c.side, 1);
			const r = self(g, c);
			if (r) g.wear(r, 1);
		},
		aiValue: 2,
	},
	{
		id: "bt_fist_dojo",
		name: "鼓舞の音孔塔",
		cls: "bt",
		type: "unit",
		building: true,
		cost: 2,
		rarity: "R",
		atk: 0,
		hp: 3,
		icon: "🥋",
		text: "建物。自分のターン終了時：「気功弾」を1枚手札に加える。耐久値-1",
		turnEnd: (g, c) => {
			g.giveHand(c.side, "t_ki");
			const r = self(g, c);
			if (r) g.wear(r, 1);
		},
		aiValue: 1.5,
	},

	{
		id: "im_yajuutei",
		name: "野獣邸",
		set: "inmu",
		cls: "bt",
		type: "unit",
		building: true,
		cost: 3,
		rarity: "SR",
		atk: 0,
		hp: 3,
		icon: "🏠",
		text: "建物。自分のターン終了時：「ホモガキ」（1/2）を出す。耐久値-1",
		turnEnd: (g, c) => {
			g.summon(c.side, "im_homogaki");
			const r = self(g, c);
			if (r) g.wear(r, 1);
		},
		aiValue: 1.5,
	},
	// 職場淫猥白書9の赤城不動産編（家賃14万3千円の物件）。コストは14で、売れ残るほど安くなる
	{
		id: "im_akagi_realty",
		name: "赤城不動産",
		set: "inmu",
		cls: "mc",
		type: "unit",
		building: true,
		handShrink: 1,
		cost: 14,
		rarity: "SR",
		atk: 0,
		hp: 3,
		icon: "🏘️",
		text: "建物。手札で自分のターン終了時：このカードのコスト-1。場で自分のターン終了時：手札のカードすべてのコスト-2。耐久値-1",
		turnEnd: (g, c) => {
			g.discount(c.side, 2, () => true);
			const r = self(g, c);
			if (r) g.wear(r, 1);
		},
		aiValue: 3,
	},
	// 淫夢の聖地
	{
		id: "im_shimokita",
		name: "下北沢",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		building: true,
		cost: 3,
		rarity: "R",
		atk: 0,
		hp: 3,
		icon: "🚉",
		text: "建物。自分のターン終了時：淫夢拡張パックのランダムなユニットを1枚手札に加える。耐久値-1",
		turnEnd: (g, c) => {
			const pool = CARD_LIST.filter(
				(d) => d.set === "inmu" && d.type === "unit" && !d.token && !d.building,
			);
			const d = g.pick(pool);
			if (d) g.giveHand(c.side, d.id);
			const r = self(g, c);
			if (r) g.wear(r, 1);
		},
		aiValue: 1.5,
	},
	{
		id: "im_shinjuku_center",
		name: "新宿調教センター",
		set: "inmu",
		cls: "sw",
		type: "unit",
		building: true,
		cost: 3,
		rarity: "R",
		atk: 0,
		hp: 3,
		icon: "🏢",
		text: "建物。自分のターン終了時：ランダムなほかの味方ユニット1体に+1/+1。耐久値-1",
		turnEnd: (g, c) => {
			const a = g.pick(g.units(c.side).filter((r) => !g.unitAt(r)?.bld));
			if (a) g.buff(a, 1, 1);
			const r = self(g, c);
			if (r) g.wear(r, 1);
		},
		aiValue: 1.5,
	},
	{
		id: "im_nico_hq",
		name: "ニコニコ本社",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		building: true,
		cost: 2,
		rarity: "SR",
		atk: 0,
		hp: 2,
		icon: "💥",
		text: "建物。自分のターン終了時：耐久値-1。壊れたとき：ほかのユニット全員に4ダメージ",
		// 爆発は味方も巻きこむので、敵のユニットのほうが多いときだけ出す
		aiWait: (g, s) => {
			const n = (x: 0 | 1) =>
				g.units(x).filter((r) => !g.unitAt(r)?.bld).length;
			return n(s === 0 ? 1 : 0) <= n(s);
		},
		turnEnd: (g, c) => {
			const r = self(g, c);
			if (r) g.wear(r, 1);
		},
		death: (g) => {
			for (const s of [0, 1] as const)
				for (const r of g.units(s)) if (!g.unitAt(r)?.bld) g.dmg(r, 4);
		},
	},
	// ニコニコ本社の向かいのKIRINの看板。走って逃げるので本社の爆発に巻きこまれない
	{
		id: "im_kirin",
		name: "KIRINくん",
		set: "inmu",
		cls: "neutral",
		type: "unit",
		kin: "none",
		cost: 2,
		rarity: "R",
		atk: 2,
		hp: 2,
		icon: "🍺",
		combatOnly: true,
		text: "戦闘以外のダメージを受けない",
	},
	// クッキー☆のお菓子作りの材料屋さん（店員はNYN姉貴）。お菓子の材料を売っているはずが、たいてい「ないです」。
	// 「チョコレート★」ではほとんど売り切れで、残っていた板チョコ2枚だけが買えた
	{
		id: "ck_okashi_shop",
		name: "お菓子作りの材料屋さん",
		set: "cookie",
		cls: "mc",
		type: "unit",
		building: true,
		cost: 1,
		rarity: "R",
		atk: 0,
		hp: 2,
		icon: "🧁",
		text: "建物。自分のターン終了時：耐久値-1。壊れたとき：「板チョコ」を2枚手札に加える",
		turnEnd: (g, c) => {
			const r = self(g, c);
			if (r) g.wear(r, 1);
		},
		death: (g, c) => {
			g.giveHand(c.side, "t_ck_chocolate");
			g.giveHand(c.side, "t_ck_chocolate");
		},
		aiValue: 1.5,
	},
	// クッキー☆では紅魔館がこう呼ばれている
	{
		id: "ck_rikkyo",
		name: "立教大学",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		building: true,
		cost: 3,
		rarity: "R",
		atk: 0,
		hp: 3,
		icon: "🏛️",
		text: "建物。自分のターン終了時：カードを1枚引く。耐久値-1",
		turnEnd: (g, c) => {
			g.draw(c.side, 1);
			const r = self(g, c);
			if (r) g.wear(r, 1);
		},
		aiValue: 1.5,
	},
	{
		id: "ck_honobono_shrine",
		name: "ほのぼの神社",
		set: "cookie",
		cls: "neutral",
		type: "unit",
		building: true,
		cost: 2,
		rarity: "R",
		atk: 0,
		hp: 4,
		icon: "⛩️",
		text: "建物。自分のターン終了時：自分のリーダーと味方ユニット全員を1回復。耐久値-1",
		turnEnd: (g, c) => {
			g.heal(leader(c.side), 1);
			for (const r of g.units(c.side)) if (!g.unitAt(r)?.bld) g.heal(r, 1);
			const r = self(g, c);
			if (r) g.wear(r, 1);
		},
		aiValue: 1.5,
	},

	// ───────────── 効果で出るユニット・手札に加わるカード（デッキには入らない） ─────────────
	// 常闇の魔王が相手の山札に置く
	// 魔法使いが敵の空きマスに出す
	{
		id: "t_ice",
		name: "氷塊",
		cls: "mg",
		type: "unit",
		cost: 1,
		atk: 0,
		hp: 5,
		icon: "🧊",
		token: true,
		noAttack: true,
		noGuard: true,
		text: "攻撃できない。ブロック・ウォールにならない。おたがいのターン終了時：このユニットに1ダメージ",
		anyTurnEnd: (g, c) => {
			const r = self(g, c);
			if (r) g.dmg(r, 1);
		},
		aiValue: -3,
	},

	{
		id: "t_wolf",
		cutin: true,
		name: "人狼",
		cls: "neutral",
		type: "unit",
		cost: 2,
		atk: 2,
		hp: 2,
		icon: "🐺",
		rarity: "LR",
		token: true,
	},
	{
		id: "t_ki",
		name: "気功弾",
		cls: "bt",
		type: "spell",
		cost: 0,
		icon: "🌀",
		token: true,
		target: "any",
		text: "1ダメージを与える",
		play: dmgTarget(1),
	},
	{
		id: "t_palm",
		name: "掌底",
		cls: "bt",
		type: "spell",
		cost: 0,
		icon: "🖐️",
		token: true,
		target: "anyUnit",
		text: "ユニット1体を、同じ列の前列と後列で入れかえる",
		play: (g, c) => {
			if (c.target) g.swapLane(c.target);
		},
	},
	{
		id: "t_breath",
		name: "息吹",
		cls: "bt",
		type: "spell",
		cost: 1,
		icon: "🌬️",
		token: true,
		text: "カードを1枚引く",
		play: (g, c) => g.draw(c.side, 1),
	},
	{
		id: "t_boneknight",
		name: "塚守りの死者",
		cls: "mk",
		type: "unit",
		cost: 2,
		atk: 3,
		hp: 2,
		icon: "💀",
		token: true,
	},
	{
		id: "t_knife",
		name: "くすねの小刀",
		cls: "th",
		type: "weapon",
		cost: 1,
		atk: 1,
		dur: 2,
		guard: 1,
		icon: "🔪",
		token: true,
		text: "反撃ダメージ-1。壊れたとき：カードを1枚引く",
		aiValue: 1,
		death: draw(1),
	},
	{
		id: "t_bonedog",
		name: "骨の犬",
		cls: "mk",
		type: "unit",
		cost: 1,
		atk: 1,
		hp: 1,
		icon: "🦴",
		token: true,
	},
	// 商人の道具（効果で手札に加わる安い特技）
	{
		id: "t_anvil",
		name: "鍛えの金床",
		cls: "mc",
		type: "spell",
		cost: 0,
		icon: "🔨",
		token: true,
		target: "allyUnit",
		text: "味方ユニット1体の攻撃力+1",
		play: buffTarget(1, 0),
	},
	{
		id: "t_bell",
		name: "守りの鈴",
		cls: "mc",
		type: "spell",
		cost: 0,
		icon: "🔔",
		token: true,
		target: "allyUnit",
		text: "味方ユニット1体のHP+1",
		play: buffTarget(0, 1),
	},
	{
		id: "t_guard_gem",
		name: "とらわれの宝玉",
		cls: "neutral",
		type: "spell",
		cost: 1,
		icon: "💎",
		token: true,
		text: "テンション+3",
		play: (g, c) => g.gainTension(c.side, 3),
	},
	{
		id: "t_pot",
		name: "秘伝の大鍋",
		cls: "mc",
		type: "spell",
		cost: 1,
		icon: "🍲",
		token: true,
		target: "allyUnit",
		text: "味方ユニット1体に+1/+1",
		play: buffTarget(1, 1),
	},
];

for (const d of list) d.legend = d.rarity === "LR";

/**
 * 系統：モンスターの大きななかま分け（ライバルズのドラゴン系・ゾンビ系のようなもの）。
 * 札に「竜系」のように出て、「ほかの竜」「不死の味方」のように名指しする効果がある。
 * 新しいユニットは見た目で入れる。どれにも当たらなければ "none"。
 * 数字の決まりがあるのは巨人だけ（scripts/check-cards.ts が調べる）。
 */
export const KIN: Record<string, { name: string; trait: string }> = {
	dragon: { name: "竜", trait: "竜・蛇・トカゲ。名指しする効果が多い" },
	undead: { name: "不死", trait: "骨・屍・幽霊・吸血鬼" },
	demon: { name: "悪魔", trait: "悪魔・鬼・魔神" },
	beast: { name: "獣", trait: "けもの・聖獣・合成獣" },
	bird: { name: "鳥", trait: "鳥" },
	bug: { name: "虫", trait: "虫・クモ・サソリ" },
	plant: { name: "植物", trait: "草木・キノコ" },
	water: { name: "水", trait: "水辺の生きもの" },
	golem: { name: "物質", trait: "像・人形・石・仮面・箱" },
	spirit: { name: "精霊", trait: "精霊・妖精" },
	giant: { name: "巨人", trait: "数字が大きい（攻撃+HP ≥ コスト×2）" },
	human: { name: "人型", trait: "ゴブリン・ドワーフ・エルフ・術者" },
	yajuu: { name: "野獣", trait: "敵を眠らせる" },
	karate: { name: "空手", trait: "淫夢：迫真空手部（まりストのTYPE）" },
	sadist: {
		name: "サディスト",
		trait: "淫夢：責める側の男優（まりストのTYPE）",
	},
	debu: { name: "デブ", trait: "淫夢：中年・野郎系の男優（まりストのTYPE）" },
	kuso: { name: "糞", trait: "淫夢：糞の出る作品・投稿（まりストのTYPE）" },
	rikkyo: { name: "立教", trait: "淫夢：第一章の3人（まりストのTYPE）" },
	kuzu: { name: "屑", trait: "淫夢：ひどいことをする役（まりストのTYPE）" },
	kagami: { name: "鑑", trait: "淫夢：人間の鑑（まりストのTYPE）" },
	hero: { name: "ヒーロー", trait: "淫夢：サイバーZなど（まりストのTYPE）" },
	fuhyo: {
		name: "風評被害",
		trait: "淫夢：ホモビと関係ないのに巻きこまれた人（まりストのTYPE）",
	},
	rim: { name: "RIM族", trait: "クッキー☆：霊夢役（RIM一族）" },
	udk: { name: "UDK族", trait: "クッキー☆：魔理沙役（UDK一族）" },
	alc: { name: "ALC族", trait: "クッキー☆：アリス役（ALC一派）" },
	hsi: { name: "HSI族", trait: "クッキー☆：HSI姉貴とその派生（HSI一族）" },
	sky: { name: "SKY族", trait: "クッキー☆：咲夜役（893組）" },
	yum: { name: "YUM族", trait: "クッキー☆：妖夢役（YUM兄妹）" },
	rmla: { name: "RMLA族", trait: "クッキー☆：レミリア役" },
	none: { name: "なし", trait: "どのなかまにも当たらない" },
};

/** テンションスキルを変えるカードで使うスキル（Player.skill。「cls:職業」はその職業のスキル） */
export const EXTRA_SKILLS: Record<string, SkillDef> = {
	general: {
		name: "将軍の号令",
		text: "味方ユニット全員を+1/+1",
		run: (g, c) => {
			for (const r of g.units(c.side)) g.buff(r, 1, 1);
		},
	},
};

export const CARDS: Record<string, CardDef> = Object.fromEntries(
	list.map((c) => [c.id, c]),
);
export const CARD_LIST = list;

/** テンションスキル。名前はオリジナル、効果は元のゲームの各職業のものにあわせた（RESEARCH.md） */
export const SKILLS: Record<Cls, SkillDef> = {
	sw: {
		name: "烈風",
		text: "このターン、リーダーの攻撃力+3と貫通",
		run: (g, c) => {
			g.p[c.side].tempAtk += 3;
			g.p[c.side].tempPierce = true;
		},
	},
	mg: {
		name: "魔弾",
		text: "敵1体に3ダメージ",
		target: "enemy",
		run: dmgTarget(3),
	},
	pr: {
		name: "大いなる祈り",
		text: "自分のリーダーと味方ユニット全員を3回復",
		run: (g, c) => {
			g.heal(leader(c.side), 3);
			for (const r of g.units(c.side)) g.heal(r, 3);
		},
	},
	bt: {
		name: "気功",
		text: "カードを1枚引き、ランダムな武術を1枚手札に加える",
		run: (g, c) => {
			g.draw(c.side, 1);
			giveArt(g, c, 1);
		},
	},
	mk: {
		name: "死者の呼び声",
		text: "3/2の「塚守りの死者」を出す",
		run: (g, c) => void g.summon(c.side, "t_boneknight"),
	},
	mc: {
		name: "品出し",
		text: "ランダムな道具を3枚手札に加える",
		run: (g, c) => giveItem(g, c, 3),
	},
	th: {
		name: "かすめとる",
		text: "「くすねの小刀」（1/2・反撃ダメージ-1・壊れたときカードを1枚引く）を装備する",
		run: (g, c) => g.equip(c.side, "t_knife"),
	},
	as: {
		name: "星のみちびき",
		text: "山札から特技を1枚引き、そのコスト-1",
		run: (g, c) => g.drawSpell(c.side, -1),
	},
};

export interface LeaderDef {
	cls: Cls;
	job: string;
	name: string;
	icon: string;
	color: string;
	style: string;
}

export const LEADERS: LeaderDef[] = [
	{
		cls: "sw",
		job: "戦士",
		name: "カイル",
		icon: "🗡️",
		color: "#e8604c",
		style: "武器を持ち、リーダー自身も斬りこむ",
	},
	{
		cls: "mg",
		job: "魔法使い",
		name: "リラ",
		icon: "🔥",
		color: "#4c8be8",
		style: "特技でユニットを焼きはらい、最後はリーダーを直接ねらう",
	},
	{
		cls: "pr",
		job: "僧侶",
		name: "セシル",
		icon: "✨",
		color: "#e8d24c",
		style: "回復とにおうだちで耐え、大きなカードでひっくり返す",
	},
	{
		cls: "bt",
		job: "武闘家",
		name: "ガルド",
		icon: "👊",
		color: "#5cc46a",
		style: "安い特技を続けて使い、特技で強くなるユニットと拳でおす",
	},
	{
		cls: "mk",
		job: "魔剣士",
		name: "ゼノ",
		icon: "🗝️",
		color: "#c2407a",
		style: "最大MPをふやし、重いユニットを早く出す。味方を倒して力にする",
	},
	{
		cls: "mc",
		job: "商人",
		name: "マルコ",
		icon: "💰",
		color: "#36b8b0",
		style: "コストのわりに強いユニットと、手札に加わる道具で押しきる",
	},
	{
		cls: "as",
		job: "占い師",
		name: "ミラ",
		icon: "🌙",
		color: "#b070e0",
		style: "占い（2つの効果のどちらかが起きる）で戦う",
	},
	{
		cls: "th",
		job: "盗賊",
		name: "ジン",
		icon: "🗡️",
		color: "#8a94b8",
		style: "相手のカードをぬすみ、ステルスと毒でかき回す",
	},
];

export const leaderOf = (cls: Cls): LeaderDef =>
	LEADERS.find((l) => l.cls === cls) as LeaderDef;

/** 組みこみのデッキ（30枚。レジェンドレアは1枚・ほかは2枚まで）。CPUがつかう完成デッキ */
export const DECKS: Record<Cls, string[]> = {
	sw: [
		"sw_squire",
		"sw_squire",
		"sw_slash",
		"sw_slash",
		"sw_steel",
		"sw_steel",
		"sw_smith",
		"sw_execute",
		"sw_execute",
		"sw_warcry",
		"sw_shieldknight",
		"sw_shieldknight",
		"sw_rhino",
		"sw_sweep",
		"sw_great",
		"sw_great",
		"sw_charger",
		"sw_charger",
		"sw_master",
		"sw_dullahan",
		"sw_oni",
		"sw_oni",
		"sw_fang",
		"sw_whet",
		"sw_whet",
		"sw_chronicle",
		"sw_chronicle",
		"n_boar",
		"n_archer",
		"n_beast",
	],
	mg: [
		"mg_fireball",
		"mg_fireball",
		"mg_icebolt",
		"mg_icebolt",
		"mg_wisp",
		"mg_wisp",
		"mg_apprentice",
		"mg_apprentice",
		"mg_tome",
		"mg_salamander",
		"mg_salamander",
		"mg_storm",
		"mg_storm",
		"mg_icewarden",
		"mg_icewarden",
		"mg_meteor",
		"mg_inferno",
		"mg_blizzard",
		"mg_archmage",
		"mg_djinn",
		"n_imp",
		"n_bard",
		"n_bard",
		"n_doll",
		"n_knight",
		"n_hexer",
		"n_vampire",
		"n_mimic",
		"n_medusa",
		"n_sage",
	],
	pr: [
		"pr_light",
		"pr_light",
		"pr_acolyte",
		"pr_acolyte",
		"pr_holyshield",
		"pr_nun",
		"pr_nun",
		"pr_holyshield",
		"pr_templar",
		"pr_templar",
		"pr_bless",
		"pr_judgement",
		"pr_judgement",
		"pr_dawn_bird",
		"pr_seraph",
		"pr_tiger",
		"pr_baku",
		"pr_baku",
		"n_straw",
		"n_fairy",
		"n_knight",
		"n_knight",
		"n_hexer",
		"n_hexer",
		"n_guardian",
		"n_guardian",
		"n_sage",
		"n_colossus",
		"n_colossus",
		"n_firedrake",
	],
	bt: [
		"bt_jab",
		"bt_jab",
		"bt_focus",
		"bt_focus",
		"bt_frog",
		"bt_frog",
		"bt_kappa",
		"bt_kappa",
		"bt_kick",
		"bt_kick",
		"bt_weasel",
		"bt_weasel",
		"bt_finisher",
		"bt_finisher",
		"bt_kangaroo",
		"bt_kangaroo",
		"bt_gorilla",
		"bt_gorilla",
		"bt_boarman",
		"bt_boarman",
		"bt_tengu",
		"bt_ettin",
		"n_dwarf",
		"n_dwarf",
		"n_boar",
		"n_boar",
		"n_windsword",
		"n_windsword",
		"n_lancer",
		"n_beast",
	],
	mk: [
		"mk_spark",
		"mk_spark",
		"mk_skeleton",
		"mk_skeleton",
		"mk_offering",
		"mk_offering",
		"mk_zombie",
		"mk_zombie",
		"mk_imp",
		"mk_imp",
		"mk_ghoul",
		"mk_bats",
		"mk_bats",
		"mk_howl",
		"mk_goat",
		"mk_goat",
		"mk_mummy",
		"mk_mummy",
		"mk_gate",
		"mk_gate",
		"mk_nightmare",
		"mk_nightmare",
		"mk_lord",
		"mk_dragon",
		"th_viper",
		"th_viper",
		"th_scorpion",
		"n_colossus",
		"n_colossus",
		"n_serpent",
	],
	mc: [
		"mc_gnoll",
		"mc_gnoll",
		"mc_feed",
		"mc_feed",
		"mc_scale",
		"mc_scale",
		"mc_box",
		"mc_box",
		"mc_bugbear",
		"mc_bugbear",
		"mc_camel",
		"mc_camel",
		"mc_troll",
		"mc_troll",
		"mc_fox",
		"mc_fox",
		"mc_griffin",
		"mc_hippo",
		"mc_hippo",
		"mc_elephant",
		"mc_chimera",
		"n_dwarf",
		"n_dwarf",
		"n_boar",
		"n_boar",
		"n_cavalry",
		"n_cavalry",
		"n_captain",
		"n_beast",
		"n_beast",
	],
	as: [
		"as_reader",
		"as_reader",
		"as_crystal",
		"as_crystal",
		"as_child",
		"as_child",
		"as_fate",
		"as_fate",
		"as_miko",
		"as_miko",
		"as_keeper",
		"as_keeper",
		"as_omen",
		"as_omen",
		"as_titan",
		"as_titan",
		"as_collapse",
		"as_starlord",
		"as_zhuque",
		"as_sphinx",
		"as_nightwalker",
		"as_sheep",
		"as_sheep",
		"as_baku",
		"as_baku",
		"as_flood",
		"as_stargazer",
		"n_hexer",
		"n_vampire",
		"n_sage",
	],
	th: [
		"th_bronze_knife",
		"th_bronze_knife",
		"th_rat",
		"th_rat",
		"th_swallow",
		"th_swallow",
		"th_trap",
		"th_trap",
		"th_raven",
		"th_raven",
		"th_skunk",
		"th_hand",
		"th_hand",
		"th_shade",
		"th_shade",
		"th_cuttlefish",
		"th_skunk",
		"th_doppel",
		"th_doppel",
		"th_mantis",
		"th_mantis",
		"th_jackal",
		"th_manticore",
		"th_nue",
		"n_spider",
		"n_spider",
		"n_imp",
		"n_archer",
		"n_archer",
		"n_vampire",
	],
};
