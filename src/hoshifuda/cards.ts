/**
 * カードと テンションスキル。名前・絵・効果は ぜんぶ この ソフトの オリジナル。
 * text は 画面と 図鑑に そのまま 出る（キーワードは 自動で 前に つく）。
 */

import type { CardDef, Cls, Ctx, Effect, Game, Ref, SkillDef } from "./engine";

const opp = (c: Ctx) => (c.side === 0 ? 1 : 0) as 0 | 1;
const leader = (s: 0 | 1): Ref => ({ s, i: -1 });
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

const list: CardDef[] = [
	// ───────────── 共通（どの リーダーでも つかえる） ─────────────
	{
		id: "n_recruit",
		name: "あおゼリー",
		cls: "neutral",
		type: "unit",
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
		cost: 1,
		rarity: "N",
		atk: 2,
		hp: 1,
		icon: "🧔",
	},
	{
		id: "n_imp",
		name: "いたずらピクシー",
		cls: "neutral",
		type: "unit",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🧚",
		target: "enemy",
		text: "とうじょう：敵1体に 1ダメージ",
		play: dmgTarget(1),
	},
	{
		id: "n_straw",
		name: "かかし",
		cls: "neutral",
		type: "unit",
		cost: 1,
		rarity: "N",
		atk: 0,
		hp: 3,
		kw: ["taunt"],
		icon: "🪆",
	},
	{
		id: "n_bard",
		name: "知らせガラス",
		cls: "neutral",
		type: "unit",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🪕",
		text: "とうじょう：カードを 1枚 引く",
		play: draw(1),
	},
	{
		id: "n_spider",
		name: "網張りの大グモ",
		cls: "neutral",
		type: "unit",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 2,
		kw: ["poison"],
		icon: "🕷️",
	},
	{
		id: "n_archer",
		name: "闇エルフの弓手",
		cls: "neutral",
		type: "unit",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 1,
		icon: "🏹",
		text: "とうじょう：正面の 敵ユニットに 2ダメージ",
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
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "🌸",
		target: "ally",
		text: "とうじょう：味方1体を 3回復",
		play: healTarget(3),
	},
	{
		id: "n_doll",
		name: "木の人形",
		cls: "neutral",
		type: "unit",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🤖",
		text: "さいご：カードを 1枚 引く",
		death: draw(1),
		aiValue: 0.8,
	},
	{
		id: "n_knight",
		name: "鉄鎧のオーク",
		cls: "neutral",
		type: "unit",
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
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 2,
		icon: "🧙",
		target: "enemyUnit",
		text: "とうじょう：敵ユニット1体に 2ダメージ",
		play: dmgTarget(2),
	},
	{
		id: "n_windsword",
		name: "大スズメバチ",
		cls: "neutral",
		type: "unit",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 3,
		kw: ["double"],
		icon: "🌀",
	},
	{
		id: "n_shade",
		name: "覆面の盗賊",
		cls: "neutral",
		type: "unit",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 2,
		kw: ["stealth"],
		icon: "🥷",
	},
	{
		id: "n_lancer",
		name: "リザードマンの槍兵",
		cls: "neutral",
		type: "unit",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 3,
		kw: ["pierce"],
		icon: "🔱",
	},
	{
		id: "n_captain",
		name: "ホブゴブリンの隊長",
		cls: "neutral",
		type: "unit",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "🎖️",
		text: "とうじょう：となりの 列の 味方ユニット全員に +1/+1",
		play: (g, c) => {
			if (c.slot === undefined) return;
			for (const r of g.neighbors(c.side, c.slot)) g.buff(r, 1, 1);
		},
	},
	{
		id: "n_alchemist",
		name: "テッポウエビ",
		cls: "neutral",
		type: "unit",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 4,
		icon: "💣",
		text: "とうじょう：前列に 出したなら、正面の 敵ユニットに 4ダメージ",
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
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 2,
		icon: "👯",
		text: "とうじょう：3/2 の「双子の片われ」を 出す",
		play: (g, c) => {
			g.summon(c.side, "t_twin");
		},
	},
	{
		id: "n_vampire",
		name: "ヴァンパイア",
		cls: "neutral",
		type: "unit",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 4,
		icon: "🧛",
		text: "攻撃するとき：自分の リーダーを 2回復",
		aiValue: 1,
		onAttack: (g, c) => g.heal(leader(c.side), 2),
	},
	{
		id: "n_cavalry",
		name: "ケンタウロス",
		cls: "neutral",
		type: "unit",
		cost: 4,
		rarity: "N",
		atk: 4,
		hp: 5,
		icon: "🐴",
	},
	{
		id: "n_guardian",
		name: "トレント",
		cls: "neutral",
		type: "unit",
		cost: 5,
		rarity: "R",
		atk: 4,
		hp: 6,
		kw: ["taunt"],
		icon: "🌳",
		text: "ターン終了時：自分を 2回復",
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
		cost: 5,
		rarity: "R",
		atk: 5,
		hp: 3,
		kw: ["haste"],
		icon: "👹",
	},
	{
		id: "n_giant",
		name: "オーガ",
		cls: "neutral",
		type: "unit",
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
		cost: 6,
		rarity: "SR",
		atk: 4,
		hp: 5,
		icon: "⏳",
		text: "とうじょう：カードを 2枚 引く",
		play: draw(2),
	},
	{
		id: "n_colossus",
		name: "苔むすゴーレム",
		cls: "neutral",
		type: "unit",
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
		cost: 8,
		rarity: "LR",
		atk: 7,
		hp: 7,
		icon: "🐉",
		text: "とうじょう：敵ユニット全員に 2ダメージ",
		play: (g, c) => dmgAllEnemyUnits(g, c, 2),
	},
	{
		id: "n_blackdrake",
		name: "骨の古竜",
		cls: "neutral",
		type: "unit",
		cost: 9,
		rarity: "LR",
		atk: 8,
		hp: 8,
		kw: ["pierce"],
		icon: "🐲",
		text: "とうじょう：敵リーダーに 3ダメージ",
		play: (g, c) => g.dmg(leader(opp(c)), 3),
	},

	// ───────────── 剣士（武器と リーダーの 攻撃） ─────────────
	{
		id: "sw_steel",
		name: "赤目の魔剣",
		cls: "sw",
		type: "weapon",
		cost: 2,
		rarity: "N",
		atk: 3,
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
		cost: 1,
		rarity: "N",
		atk: 2,
		hp: 1,
		kw: ["haste"],
		icon: "👦",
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
		text: "敵ユニット1体に 2ダメージ",
		play: dmgTarget(2),
	},
	{
		id: "sw_warcry",
		name: "三管のつのぶえ",
		cls: "sw",
		type: "spell",
		cost: 2,
		rarity: "R",
		icon: "📯",
		text: "味方ユニット全員に +1/+1",
		play: (g, c) => {
			for (const r of g.units(c.side)) g.buff(r, 1, 1);
		},
	},
	{
		id: "sw_smith",
		name: "鍛冶のドワーフ",
		cls: "sw",
		type: "unit",
		cost: 2,
		rarity: "R",
		atk: 1,
		hp: 3,
		icon: "🔨",
		text: "とうじょう：装備している 武器に 攻撃+1・回数+1",
		play: (g, c) => {
			const w = g.p[c.side].weapon;
			if (w) {
				w.atk++;
				w.dur++;
			}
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
		text: "ダメージを 受けている 敵ユニット1体を 倒す",
		play: (g, c) => {
			if (c.target) g.kill(c.target);
		},
	},
	{
		id: "sw_shieldknight",
		name: "盾の戦乙女",
		cls: "sw",
		type: "unit",
		cost: 3,
		rarity: "N",
		atk: 3,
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
		text: "敵の 前列の ユニット全員に 3ダメージ",
		play: (g, c) => {
			for (const r of g.units(opp(c))) if (r.i < 3) g.dmg(r, 3);
		},
	},
	{
		id: "sw_charger",
		name: "突進バイソン",
		cls: "sw",
		type: "unit",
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
		cost: 7,
		rarity: "LR",
		atk: 6,
		hp: 6,
		kw: ["haste", "pierce", "shield"],
		icon: "🤺",
	},

	// ───────────── 魔導士（特技で 焼きはらう） ─────────────
	{
		id: "mg_fireball",
		name: "青い鬼火",
		cls: "mg",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "🔥",
		target: "enemy",
		text: "敵1体に 2ダメージ",
		play: dmgTarget(2),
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
		text: "敵ユニット1体に 3ダメージ。こおらせる（つぎの ターン 攻撃できない）",
		play: (g, c) => {
			if (!c.target) return;
			g.dmg(c.target, 3);
			g.freeze(c.target);
		},
	},
	{
		id: "mg_apprentice",
		name: "ホムンクルス",
		cls: "mg",
		type: "unit",
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 3,
		icon: "🧑‍🎓",
		text: "ターン終了時：ランダムな 敵1体に 1ダメージ",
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
		text: "カードを 2枚 引く",
		play: draw(2),
	},
	{
		id: "mg_salamander",
		name: "サラマンダー",
		cls: "mg",
		type: "unit",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 2,
		icon: "🦎",
		text: "とうじょう：敵リーダーに 2ダメージ",
		play: (g, c) => g.dmg(leader(opp(c)), 2),
	},
	{
		id: "mg_storm",
		name: "雷雲",
		cls: "mg",
		type: "spell",
		cost: 4,
		rarity: "R",
		icon: "⚡",
		text: "敵ユニット全員に 2ダメージ",
		play: (g, c) => dmgAllEnemyUnits(g, c, 2),
	},
	{
		id: "mg_icewarden",
		name: "氷の精霊",
		cls: "mg",
		type: "unit",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 6,
		kw: ["taunt"],
		icon: "☃️",
	},
	{
		id: "mg_meteor",
		name: "降りそそぐ星晶",
		cls: "mg",
		type: "spell",
		cost: 5,
		rarity: "SR",
		icon: "☄️",
		text: "ランダムな 敵1体に 1ダメージを 7回",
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
		name: "溶岩の怒り",
		cls: "mg",
		type: "spell",
		cost: 6,
		rarity: "SR",
		icon: "🌋",
		target: "enemy",
		text: "敵1体に 6ダメージ",
		play: dmgTarget(6),
	},
	{
		id: "mg_archmage",
		name: "紫衣の大魔導",
		cls: "mg",
		type: "unit",
		cost: 7,
		rarity: "LR",
		atk: 5,
		hp: 6,
		icon: "🔮",
		text: "とうじょう：敵ユニット全員に 1ダメージ。カードを 1枚 引く",
		play: (g, c) => {
			dmgAllEnemyUnits(g, c, 1);
			g.draw(c.side, 1);
		},
	},

	// ───────────── 聖職者（回復と 長期戦） ─────────────
	{
		id: "pr_light",
		name: "いやしの泉",
		cls: "pr",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "✨",
		target: "ally",
		text: "味方1体を 5回復",
		play: healTarget(5),
	},
	{
		id: "pr_acolyte",
		name: "蓑ぼうず",
		cls: "pr",
		type: "unit",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 3,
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
		text: "味方ユニット1体に +1/+3 と まもり",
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
		cost: 2,
		rarity: "N",
		atk: 1,
		hp: 4,
		icon: "📿",
		text: "ターン終了時：自分の リーダーを 2回復",
		aiValue: 1,
		turnEnd: (g, c) => g.heal(leader(c.side), 2),
	},
	{
		id: "pr_purify",
		name: "封じの鏡",
		cls: "pr",
		type: "spell",
		cost: 2,
		rarity: "R",
		icon: "🕊️",
		target: "enemyUnit",
		text: "敵ユニット1体を 封印する（キーワードと 効果を すべて 消す）",
		play: (g, c) => {
			if (c.target) g.silence(c.target);
		},
	},
	{
		id: "pr_templar",
		name: "聖なるユニコーン",
		cls: "pr",
		type: "unit",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 5,
		kw: ["taunt"],
		icon: "⛪",
		text: "とうじょう：自分の リーダーを 3回復",
		play: (g, c) => g.heal(leader(c.side), 3),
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
		text: "味方ユニット1体に +2/+4",
		play: buffTarget(2, 4),
	},
	{
		id: "pr_judgement",
		name: "裁きの天秤",
		cls: "pr",
		type: "spell",
		cost: 5,
		rarity: "SR",
		icon: "🌩️",
		target: "enemyUnit",
		text: "敵ユニット1体を 倒す",
		play: (g, c) => {
			if (c.target) g.kill(c.target);
		},
	},
	{
		id: "pr_doom",
		name: "終わりの鐘",
		cls: "pr",
		type: "spell",
		cost: 7,
		rarity: "SR",
		icon: "☀️",
		text: "すべての ユニットを 倒す",
		play: (g) => {
			for (const s of [0, 1] as const) for (const r of g.units(s)) g.kill(r);
		},
	},
	{
		id: "pr_seraph",
		name: "聖獣キリン",
		cls: "pr",
		type: "unit",
		cost: 8,
		rarity: "LR",
		atk: 6,
		hp: 8,
		kw: ["shield"],
		icon: "👼",
		text: "とうじょう：自分の リーダーを 10回復",
		play: (g, c) => g.heal(leader(c.side), 10),
	},

	// ───────────── 獣使い（群れで おす） ─────────────
	{
		id: "bt_pup",
		name: "子オオカミ",
		cls: "bt",
		type: "unit",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "🐶",
		text: "とうじょう：1/1 の「子オオカミ」を もう1体 出す",
		play: (g, c) => void g.summon(c.side, "t_pup"),
	},
	{
		id: "bt_viper",
		name: "赤まだらヘビ",
		cls: "bt",
		type: "unit",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		kw: ["poison"],
		icon: "🐍",
	},
	{
		id: "bt_hawk",
		name: "矢羽ツバメ",
		cls: "bt",
		type: "unit",
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 1,
		kw: ["haste"],
		icon: "🦅",
	},
	{
		id: "bt_feed",
		name: "ごちそうの木",
		cls: "bt",
		type: "spell",
		cost: 1,
		rarity: "N",
		icon: "🍖",
		target: "allyUnit",
		text: "味方ユニット1体に +2/+2",
		play: buffTarget(2, 2),
	},
	{
		id: "bt_trap",
		name: "トラばさみ",
		cls: "bt",
		type: "spell",
		cost: 2,
		rarity: "N",
		icon: "🪤",
		target: "enemyUnit",
		text: "敵ユニット1体に 3ダメージ",
		play: dmgTarget(3),
	},
	{
		id: "bt_call",
		name: "人狼の遠吠え",
		cls: "bt",
		type: "spell",
		cost: 3,
		rarity: "R",
		icon: "🌕",
		text: "2/2 の「オオカミ」を 2体 出す",
		play: (g, c) => {
			g.summon(c.side, "t_wolf");
			g.summon(c.side, "t_wolf");
		},
	},
	{
		id: "bt_boar",
		name: "突進サイ",
		cls: "bt",
		type: "unit",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 4,
		kw: ["pierce"],
		icon: "🐖",
	},
	{
		id: "bt_alpha",
		name: "三尾の妖狐",
		cls: "bt",
		type: "unit",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 3,
		icon: "🐺",
		text: "とうじょう：ほかの 味方ユニット全員に +1/+1",
		play: (g, c) => {
			for (const r of g.units(c.side))
				if (g.unitAt(r)?.uid !== c.uid) g.buff(r, 1, 1);
		},
	},
	{
		id: "bt_bear",
		name: "大ぐま",
		cls: "bt",
		type: "unit",
		cost: 5,
		rarity: "R",
		atk: 5,
		hp: 6,
		kw: ["taunt"],
		icon: "🐻",
	},
	{
		id: "bt_king",
		name: "枷断ちの大狼",
		cls: "bt",
		type: "unit",
		cost: 8,
		rarity: "LR",
		atk: 7,
		hp: 7,
		icon: "🦌",
		text: "とうじょう：空いている マス すべてに 2/2 の「オオカミ」を 出す",
		play: (g, c) => {
			for (const i of g.emptySlots(c.side)) g.summon(c.side, "t_wolf", i);
		},
	},

	// ───────────── 占星術師（占いで ゆさぶる） ─────────────
	{
		id: "as_reader",
		name: "星ホタル",
		cls: "as",
		type: "unit",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 2,
		icon: "🔭",
		text: "とうじょう：占い（カードを 1枚 引く ／ ランダムな 敵1体に 2ダメージ）",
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
		text: "占い（敵ユニット全員に 1ダメージ ／ 味方ユニット全員に +1/+1）",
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
		cost: 2,
		rarity: "N",
		atk: 2,
		hp: 2,
		icon: "⭐",
		text: "さいご：占い（カードを 1枚 引く ／ 自分の リーダーを 4回復）",
		aiValue: 0.8,
		death: (g, c) =>
			g.fortune(c, draw(1), (g2, c2) => g2.heal(leader(c2.side), 4)),
	},
	{
		id: "as_fate",
		name: "運命の羅針盤",
		cls: "as",
		type: "spell",
		cost: 2,
		rarity: "R",
		icon: "🃏",
		text: "占い（カードを 2枚 引く ／ カードを 1枚 引き、自分の リーダーを 4回復）",
		play: (g, c) =>
			g.fortune(c, draw(2), (g2, c2) => {
				g2.draw(c2.side, 1);
				g2.heal(leader(c2.side), 4);
			}),
	},
	{
		id: "as_miko",
		name: "月夜のバンシー",
		cls: "as",
		type: "unit",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 4,
		icon: "🌙",
		text: "ターン終了時：占い（ランダムな 敵1体に 2ダメージ ／ 自分の リーダーを 2回復）",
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
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 5,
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
		text: "占い（敵ユニット1体を 倒す ／ 敵ユニット1体に 4ダメージ）",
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
		cost: 5,
		rarity: "R",
		atk: 5,
		hp: 5,
		icon: "🌍",
		text: "とうじょう：占い（+2/+2 ／ まもり を 得る）",
		play: (g, c) =>
			g.fortune(
				c,
				(g2, c2) => {
					const r = self(g2, c2);
					if (r) g2.buff(r, 2, 2);
				},
				(g2, c2) => {
					const r = self(g2, c2);
					if (r) g2.addKw(r, "taunt");
				},
			),
	},
	{
		id: "as_collapse",
		name: "落ちる魔岩",
		cls: "as",
		type: "spell",
		cost: 6,
		rarity: "SR",
		icon: "🌌",
		text: "占い（敵ユニット全員に 4ダメージ ／ すべての ユニットに 3ダメージ）",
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
		cost: 8,
		rarity: "LR",
		atk: 7,
		hp: 7,
		icon: "🌟",
		text: "とうじょう：敵ユニット全員に 2ダメージ。自分の リーダーを 5回復",
		play: (g, c) => {
			dmgAllEnemyUnits(g, c, 2);
			g.heal(leader(c.side), 5);
		},
	},

	// ───────────── 第2弾（カードパックで ふえた カード） ─────────────
	{
		id: "n_cyclops",
		name: "サイクロプス",
		cls: "neutral",
		type: "unit",
		cost: 5,
		rarity: "N",
		atk: 5,
		hp: 5,
		icon: "👁️",
	},
	{
		id: "n_mimic",
		name: "宝箱ミミック",
		cls: "neutral",
		type: "unit",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 3,
		icon: "🧰",
		text: "さいご：カードを 2枚 引く",
		death: draw(2),
		aiValue: 1.5,
	},
	{
		id: "n_gargoyle",
		name: "ガーゴイル",
		cls: "neutral",
		type: "unit",
		cost: 4,
		rarity: "R",
		atk: 3,
		hp: 4,
		kw: ["taunt", "shield"],
		icon: "🗿",
	},
	{
		id: "n_wyvern",
		name: "ワイバーン",
		cls: "neutral",
		type: "unit",
		cost: 5,
		rarity: "R",
		atk: 4,
		hp: 5,
		icon: "🦇",
		target: "enemyUnit",
		text: "とうじょう：敵ユニット1体に 2ダメージ",
		play: dmgTarget(2),
	},
	{
		id: "n_medusa",
		name: "メデューサ",
		cls: "neutral",
		type: "unit",
		cost: 4,
		rarity: "SR",
		atk: 3,
		hp: 4,
		icon: "🐍",
		target: "enemyUnit",
		text: "とうじょう：敵ユニット1体に 2ダメージ。こおらせる",
		play: (g, c) => {
			if (!c.target) return;
			g.dmg(c.target, 2);
			g.freeze(c.target);
		},
	},
	{
		id: "n_phoenix",
		name: "不死鳥",
		cls: "neutral",
		type: "unit",
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 4,
		kw: ["haste"],
		icon: "🐦‍🔥",
		text: "さいご：ランダムな 敵1体に 4ダメージ",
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
		cost: 7,
		rarity: "LR",
		atk: 5,
		hp: 7,
		kw: ["double"],
		icon: "🐉",
		text: "ターン終了時：自分を 3回復",
		aiValue: 1.5,
		turnEnd: (g, c) => {
			const r = self(g, c);
			if (r) g.heal(r, 3);
		},
	},
	{
		id: "n_serpent",
		name: "海巻きの大蛇",
		cls: "neutral",
		type: "unit",
		cost: 10,
		rarity: "LR",
		atk: 10,
		hp: 10,
		kw: ["taunt"],
		icon: "🌊",
		text: "とうじょう：ほかの ユニット全員に 3ダメージ",
		play: (g, c) => {
			for (const s of [0, 1] as const)
				for (const r of g.units(s)) if (g.unitAt(r)?.uid !== c.uid) g.dmg(r, 3);
		},
	},
	{
		id: "sw_oni",
		name: "灰色の鬼",
		cls: "sw",
		type: "unit",
		cost: 3,
		rarity: "R",
		atk: 3,
		hp: 3,
		icon: "👹",
		text: "攻撃するとき：自分に +1/+0",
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
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 5,
		kw: ["pierce"],
		icon: "🪓",
		text: "とうじょう：武器を もっていれば 攻撃+2・回数+1。なければ「赤目の魔剣」を 装備する",
		play: (g, c) => {
			const p = g.p[c.side];
			if (p.weapon) {
				p.weapon.atk += 2;
				p.weapon.dur += 1;
			} else p.weapon = { id: "sw_steel", atk: 3, dur: 2 };
			g.ev({ k: "weapon", side: c.side, id: p.weapon.id });
		},
	},
	{
		id: "mg_wisp",
		name: "さまよう頭骨",
		cls: "mg",
		type: "unit",
		cost: 1,
		rarity: "N",
		atk: 1,
		hp: 1,
		icon: "💀",
		text: "さいご：ランダムな 敵1体に 2ダメージ",
		aiValue: 1,
		death: (g, c) => {
			const r = randomEnemy(g, c, true);
			if (r) g.dmg(r, 2);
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
		text: "敵ユニット全員に 2ダメージ。こおらせる",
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
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 5,
		icon: "🧞",
		text: "とうじょう：「青い鬼火」を 2枚 手札に 加える（コスト 0）",
		play: (g, c) => {
			g.giveHand(c.side, "mg_fireball", -1);
			g.giveHand(c.side, "mg_fireball", -1);
		},
	},
	{
		id: "pr_baku",
		name: "夢喰いバク",
		cls: "pr",
		type: "unit",
		cost: 3,
		rarity: "R",
		atk: 2,
		hp: 5,
		kw: ["taunt"],
		icon: "🐘",
		text: "ターン終了時：ランダムな 味方1体を 2回復",
		aiValue: 1,
		turnEnd: (g, c) => {
			const r = g.pick([...g.units(c.side), leader(c.side)]);
			if (r) g.heal(r, 2);
		},
	},
	{
		id: "pr_tiger",
		name: "西方の白虎",
		cls: "pr",
		type: "unit",
		cost: 7,
		rarity: "LR",
		atk: 5,
		hp: 7,
		kw: ["taunt", "shield"],
		icon: "🐅",
		text: "とうじょう：味方ユニット全員を 全回復し +0/+2",
		play: (g, c) => {
			for (const r of g.units(c.side)) {
				g.heal(r, 99);
				g.buff(r, 0, 2);
			}
		},
	},
	{
		id: "bt_gorilla",
		name: "大ゴリラ",
		cls: "bt",
		type: "unit",
		cost: 4,
		rarity: "N",
		atk: 4,
		hp: 5,
		icon: "🦍",
	},
	{
		id: "bt_griffin",
		name: "グリフォン",
		cls: "bt",
		type: "unit",
		cost: 5,
		rarity: "SR",
		atk: 4,
		hp: 4,
		kw: ["haste"],
		icon: "🦅",
		text: "とうじょう：ほかの 味方ユニット全員に はやて",
		play: (g, c) => {
			for (const r of g.units(c.side))
				if (g.unitAt(r)?.uid !== c.uid) g.addKw(r, "haste");
		},
	},
	{
		id: "bt_manticore",
		name: "マンティコア",
		cls: "bt",
		type: "unit",
		cost: 6,
		rarity: "LR",
		atk: 5,
		hp: 5,
		kw: ["haste", "poison"],
		icon: "🦁",
		text: "とうじょう：ほかの 味方ユニット全員に どく",
		play: (g, c) => {
			for (const r of g.units(c.side))
				if (g.unitAt(r)?.uid !== c.uid) g.addKw(r, "poison");
		},
	},
	{
		id: "as_nightwalker",
		name: "夢帳の夜歩き",
		cls: "as",
		type: "unit",
		cost: 3,
		rarity: "N",
		atk: 3,
		hp: 3,
		icon: "🌃",
		text: "さいご：占い（カードを 1枚 引く ／ 敵リーダーに 2ダメージ）",
		aiValue: 1,
		death: (g, c) =>
			g.fortune(c, draw(1), (g2, c2) => g2.dmg(leader(opp(c2)), 2)),
	},
	{
		id: "as_sphinx",
		name: "スフィンクス",
		cls: "as",
		type: "unit",
		cost: 5,
		rarity: "SR",
		atk: 4,
		hp: 6,
		icon: "🦁",
		text: "とうじょう：占い（カードを 2枚 引く ／ ランダムな 敵ユニット1体を こおらせる）",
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
		cost: 7,
		rarity: "LR",
		atk: 6,
		hp: 5,
		icon: "🐦",
		text: "とうじょう：占い（敵ユニット全員に 3ダメージ ／ 自分の リーダーを 8回復し、カードを 1枚 引く）",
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
	// ───────────── 効果で 出る ユニット（デッキには 入らない） ─────────────
	{
		id: "t_twin",
		name: "門番の うしろ顔",
		cls: "neutral",
		type: "unit",
		cost: 4,
		atk: 3,
		hp: 2,
		icon: "👤",
		token: true,
	},
	{
		id: "t_pup",
		name: "子オオカミ",
		cls: "bt",
		type: "unit",
		cost: 1,
		atk: 1,
		hp: 1,
		icon: "🐶",
		token: true,
	},
	{
		id: "t_wolf",
		name: "オオカミ",
		cls: "bt",
		type: "unit",
		cost: 2,
		atk: 2,
		hp: 2,
		icon: "🐺",
		token: true,
	},
	{
		id: "t_forestwolf",
		name: "森オオカミ",
		cls: "bt",
		type: "unit",
		cost: 3,
		atk: 3,
		hp: 2,
		icon: "🐺",
		token: true,
	},
];

for (const d of list) d.legend = d.rarity === "LR";

export const CARDS: Record<string, CardDef> = Object.fromEntries(
	list.map((c) => [c.id, c]),
);
export const CARD_LIST = list;

export const SKILLS: Record<Cls, SkillDef> = {
	sw: {
		name: "烈風",
		text: "この ターン、リーダーの 攻撃力 +3 と つらぬき",
		run: (g, c) => {
			g.p[c.side].tempAtk += 3;
			g.p[c.side].tempPierce = true;
		},
	},
	mg: {
		name: "魔弾",
		text: "敵1体に 3ダメージ",
		target: "enemy",
		run: dmgTarget(3),
	},
	pr: {
		name: "大いなる祈り",
		text: "自分の リーダーと 味方ユニット全員を 4回復",
		run: (g, c) => {
			g.heal(leader(c.side), 4);
			for (const r of g.units(c.side)) g.heal(r, 4);
		},
	},
	bt: {
		name: "群れの声",
		text: "3/2 の「森オオカミ」を 出す",
		run: (g, c) => void g.summon(c.side, "t_forestwolf"),
	},
	as: {
		name: "星のみちびき",
		text: "カードを 2枚 引く",
		run: draw(2),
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
		job: "剣士",
		name: "カイル",
		icon: "🗡️",
		color: "#e8604c",
		style: "武器を もち、リーダー自身も 斬りこむ。速攻むき",
	},
	{
		cls: "mg",
		job: "魔導士",
		name: "リラ",
		icon: "🔥",
		color: "#4c8be8",
		style: "特技で ユニットを 焼きはらい、さいごは 直接 焼く",
	},
	{
		cls: "pr",
		job: "聖職者",
		name: "セシル",
		icon: "✨",
		color: "#e8d24c",
		style: "回復と まもりで 耐え、大きな カードで ひっくり返す",
	},
	{
		cls: "bt",
		job: "獣使い",
		name: "ガルド",
		icon: "🐺",
		color: "#5cc46a",
		style: "小さな けものを 並べ、まとめて 強化して おしきる",
	},
	{
		cls: "as",
		job: "占星術師",
		name: "ミラ",
		icon: "🌙",
		color: "#b070e0",
		style: "占い（2つの うち どちらかが 起きる）で ゆさぶる",
	},
];

export const leaderOf = (cls: Cls): LeaderDef =>
	LEADERS.find((l) => l.cls === cls) as LeaderDef;

/** 組みこみの デッキ（30枚。レジェンドレアは 1枚・ほかは 2枚まで）。CPU が つかう 完成デッキ */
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
		"sw_sweep",
		"sw_great",
		"sw_great",
		"sw_charger",
		"sw_charger",
		"sw_master",
		"sw_dullahan",
		"sw_oni",
		"sw_oni",
		"n_dwarf",
		"n_dwarf",
		"n_boar",
		"n_boar",
		"n_archer",
		"n_lancer",
		"n_lancer",
		"n_beast",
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
		"pr_purify",
		"pr_templar",
		"pr_templar",
		"pr_bless",
		"pr_judgement",
		"pr_judgement",
		"pr_doom",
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
		"bt_pup",
		"bt_pup",
		"bt_viper",
		"bt_viper",
		"bt_hawk",
		"bt_hawk",
		"bt_feed",
		"bt_feed",
		"bt_trap",
		"bt_trap",
		"bt_call",
		"bt_call",
		"bt_boar",
		"bt_boar",
		"bt_alpha",
		"bt_alpha",
		"bt_bear",
		"bt_king",
		"bt_manticore",
		"bt_griffin",
		"bt_gorilla",
		"n_recruit",
		"n_dwarf",
		"n_imp",
		"n_spider",
		"n_archer",
		"n_captain",
		"n_captain",
		"n_twin",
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
		"n_imp",
		"n_fairy",
		"n_doll",
		"n_hexer",
		"n_shade",
		"n_shade",
		"n_vampire",
		"n_sage",
		"n_blackdrake",
	],
};
