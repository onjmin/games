// 星札デュエルのユニットが、マナレシオと職業の特徴（src/hoshifuda/RESEARCH.md の表）にあっているかを調べる。
//   node scripts/check-cards.ts
// pnpm check・pnpm build でも走る。はずれたカードがあると失敗する。
// わざと基準を外すカードは、カードに ratioOk（理由）を書く。
//
// 点の数え方：攻撃+HP+キーワード − (コスト×2+1)。キーワードは1点（速攻1.5・メタルボディ2・超貫通2・ハードメタルボディ3）。おうえんも1点。建物は調べない。
// 上限は職業によらず0（効果つきの重いユニットは EFFECT_MAX まで）。代償つき（自分のリーダーへのダメージ・相手が引く・
// 味方に死相・攻撃できない）は+2。どちらもライバルズの全カード一覧（gameconductor）でたしかめた（RESEARCH.md）。
// 速攻の0.5点ぶんは見のがす。
// 同じキャラ（chara）のユニットは攻撃力・HPをそろえ、コストの差は効果で出す。
// 生け贄（ほかの味方1体を倒して自分を強くする）は、強くなったあとの数字が基準+3まで（倒す味方がランダムなら+4まで）。
// 効果が名指しする札（「味方の場にKBTITがいれば」など）は、同じデッキに入る職業（同じ職業か共通）にする。
// 系統（kin）：トークン以外のユニットは系統が必須で、系統ごとの特徴（cards.ts の KIN）をもつこと。
//   効果のないユニット（数字だけ・キーワードだけ）は特徴がなくてよい。
// シンプルなカード：効果のないユニット（数字だけ・キーワードだけ。「特技ダメージ+1」のようないつも効いている能力も入れる）を、基本カードは職業ごとに、
//   拡張パックはパックごとに、ユニットの SIMPLE_MIN 以上おく（遊びやすさのため）。

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { CARD_LIST, CARDS, KIN } from "../src/hoshifuda/cards.ts";
import type { CardDef } from "../src/hoshifuda/engine.ts";

const KW_PT: Record<string, number> = {
	haste: 1.5,
	metal: 2,
	double: 2,
	superPierce: 2,
	hardMetal: 3,
};

/** 代償つきか（自分のリーダーへのダメージ・相手にカードを引かせる・味方に死相をつける・攻撃できない） */
const hasCost = (c: CardDef): boolean =>
	!!c.noAttack ||
	/自分のリーダーに\d+ダメージ|相手はカードを|味方ユニット1体に死相|攻撃できない/.test(
		c.text ?? "",
	);

/**
 * 効果つきユニットの上限（コスト別）。ライバルズの効果つきユニットの基準からの差の中央値
 * （1:0、2〜4:-1、5:-2、6:-3、7:-4、8:-5、9〜10:-7）より少しゆるくした
 */
const EFFECT_MAX = (cost: number): number =>
	cost <= 4 ? 0 : cost <= 6 ? -1 : cost <= 7 ? -2 : cost <= 8 ? -3 : -4;

const kw = (c: CardDef, k: string): boolean => !!c.kw?.includes(k as never);
const text = (c: CardDef): string => c.text ?? "";

/** 系統の特徴をもっているか（cards.ts の KIN と同じ並び） */
const KIN_TEST: Record<string, (c: CardDef) => boolean> = {
	dragon: (c) => /召喚時：.*ダメージ/.test(text(c)),
	bone: (c) => !!c.death,
	corpse: (c) =>
		!!c.death ||
		/自分のリーダーに\d+ダメージ|味方ユニット1体を倒し/.test(text(c)),
	wolf: (c) => /出す/.test(text(c)),
	shishin: (c) => /回復/.test(text(c)),
	baku: (c) => kw(c, "taunt"),
	bird: (c) => kw(c, "haste"),
	crow: (c) => /カードを\d+枚引く|ぬすむ/.test(text(c)),
	bug: (c) => kw(c, "poison"),
	snake: (c) => kw(c, "poison"),
	spirit: (c) => !!c.play && /^召喚時：/.test(text(c)),
	demon: (c) => /MP|コスト/.test(text(c)),
	holy: (c) => /自分のリーダーを\d+回復/.test(text(c)),
	rat: (c) => /ぬすむ/.test(text(c)),
	giant: (c) => (c.atk ?? 0) + (c.hp ?? 0) >= c.cost * 2,
	oni: (c) => !!c.onAttack || kw(c, "haste") || kw(c, "snipe"),
	goblin: (c) => kw(c, "haste") || /\+\d+\/\+\d+/.test(text(c)),
	charge: (c) => kw(c, "haste") || kw(c, "rush"),
	chimera: (c) => kw(c, "haste"),
	golem: (c) => kw(c, "taunt"),
	caravan: (c) => /道具/.test(text(c)),
	plant: (c) => !!c.turnEnd && /回復/.test(text(c)),
	vampire: (c) => /自分のリーダーを\d+回復/.test(text(c)),
	caster: (c) => /ダメージ/.test(text(c)),
	star: (c) => /占い/.test(text(c)),
	yokai: (c) => !!c.onSpell || kw(c, "double"),
	yajuu: (c) => /眠らせ/.test(text(c)),
	none: () => true,
};
for (const k of Object.keys(KIN))
	if (!KIN_TEST[k]) throw new Error(`KIN_TEST に ${k} がない`);

/** 起きる効果をもつか（キーワードや「特技ダメージ+1」のような、いつも効いているだけの能力は数えない） */
const hasEffect = (c: CardDef): boolean =>
	!!(
		c.play ||
		c.death ||
		c.turnEnd ||
		c.turnStart ||
		c.anyTurnEnd ||
		c.tax ||
		c.calm ||
		c.attacked ||
		c.shield ||
		c.healHurts ||
		c.magnet ||
		c.spellHit ||
		c.onAttack ||
		c.onSpell ||
		c.cheer ||
		c.tensionLink ||
		c.skillLink ||
		c.boostCost
	);

const bad: string[] = [];
const skipped: string[] = [];
// id がかぶると、あとのカードが前のカードを黙って上書きする（CARDS）
const idSeen = new Map<string, string>();
for (const c of CARD_LIST) {
	const prev = idSeen.get(c.id);
	if (prev) bad.push(`${c.name}（${c.id}）：id が ${prev} とかぶっている`);
	idSeen.set(c.id, c.name);
}
for (const c of CARD_LIST) {
	if (c.type !== "unit" || c.token || c.building) continue;
	const tag = `${c.name}（${c.id}）${c.cost}コスト ${c.atk}/${c.hp}`;
	if (!c.kin || !KIN[c.kin])
		bad.push(`${tag}：系統（kin）がない。cards.ts の KIN から選ぶ`);
	else if (c.text && !KIN_TEST[c.kin](c))
		bad.push(
			`${tag}：系統「${KIN[c.kin].name}」の特徴（${KIN[c.kin].trait}）がない`,
		);
	if (c.ratioOk) {
		skipped.push(`${tag}：${c.ratioOk}`);
		continue;
	}
	const kw =
		(c.kw ?? []).reduce((s, k) => s + (KW_PT[k] ?? 1), 0) + (c.cheer ? 1 : 0);
	const diff = (c.atk ?? 0) + (c.hp ?? 0) + kw - (c.cost * 2 + 1);
	const effect = hasEffect(c);
	let max = 0;
	// 重いユニットは数字より効果で勝負する（ライバルズの効果つきユニットは高いほど数字が低い）
	if (effect) max = Math.min(max, EFFECT_MAX(c.cost));
	if (hasCost(c)) max += 2;
	if (diff > max + 0.5) bad.push(`${tag}：基準より ${diff} 点（上限 ${max}）`);
	// 生け贄：味方1枚を失うぶん、強くなったあとは基準+3まで（ランダムなら+4まで）
	const sac = /ほかの味方ユニット1体を倒し、自分に\+(\d+)\/\+(\d+)/.exec(
		c.text ?? "",
	);
	if (sac) {
		const after = diff + Number(sac[1]) + Number(sac[2]);
		const cap = (c.text ?? "").includes("ランダムなほかの味方ユニット1体を倒し")
			? 4
			: 3;
		if (after > cap)
			bad.push(`${tag}：生け贄のあと基準より ${after} 点（上限 ${cap}）`);
	}
}

if (skipped.length) {
	console.log("基準外として認めているカード：");
	for (const s of skipped) console.log(`  ${s}`);
}
// 同じキャラ（chara）のユニットは攻撃力・HPをそろえる（コストの差は効果で出す）
const charaStat = new Map<string, { name: string; stat: string }>();
for (const c of CARD_LIST) {
	if (c.type !== "unit" || !c.chara) continue;
	const stat = `${c.atk}/${c.hp}`;
	const first = charaStat.get(c.chara);
	if (!first) charaStat.set(c.chara, { name: c.name, stat });
	else if (first.stat !== stat)
		bad.push(
			`${c.name}（${c.id}）：同じキャラの${first.name}（${first.stat}）と攻撃力・HPがちがう（${stat}）`,
		);
}

// 効果が名指しする札（「味方の場にKBTITがいれば」など）は同じデッキに入る職業にする。
// デッキに入るのは1つの職業と共通のカードだけ
for (const c of Object.values(CARDS)) {
	if (c.cls === "neutral") continue;
	const src = Object.values(c)
		.filter((v) => typeof v === "function")
		.join("\n");
	for (const [, id] of src.matchAll(/["'`]([a-z0-9_]+)["'`]/g)) {
		const d = CARDS[id];
		if (d && !d.token && d.cls !== "neutral" && d.cls !== c.cls)
			bad.push(
				`${c.name}（${c.id}）：効果で名指しする${d.name}（${d.id}）は職業がちがうので、同じデッキに入らない`,
			);
	}
}

// シンプルなカードの割合
const SIMPLE_MIN = 0.2;
const groups = new Map<string, { n: number; simple: number }>();
for (const c of CARD_LIST) {
	if (c.type !== "unit" || c.token || c.building) continue;
	const key = c.set ? `拡張パック「${c.set}」` : `基本カードの職業「${c.cls}」`;
	const g = groups.get(key) ?? { n: 0, simple: 0 };
	g.n++;
	if (!hasEffect(c)) g.simple++;
	groups.set(key, g);
}
for (const [key, g] of groups)
	if (g.simple < g.n * SIMPLE_MIN)
		bad.push(
			`${key}：効果のないユニット（数字だけ・キーワードだけ）が ${g.simple}/${g.n} 枚。${Math.ceil(g.n * SIMPLE_MIN)} 枚以上にする`,
		);

if (bad.length) {
	console.error("マナレシオ・職業・系統の特徴にあっていないカード：");
	for (const b of bad) console.error(`  ${b}`);
	console.error(
		"数字や効果を直す。マナレシオをわざと外すときだけ ratioOk に理由を書く（基準は src/hoshifuda/RESEARCH.md）",
	);
	process.exit(1);
}
// 絵：カードごとに専用の絵があり、別のカードと同じ絵をつかっていないこと
// （public/hoshifuda/card/<id>.webp）
const artBad: string[] = [];
const artBy = new Map<string, string>();
for (const c of Object.values(CARDS)) {
	if (c.art) continue;
	const f = `public/hoshifuda/card/${c.id}.webp`;
	if (!existsSync(f)) {
		artBad.push(`${c.id}（${c.name}）：絵がない（${f}）`);
		continue;
	}
	const h = createHash("md5").update(readFileSync(f)).digest("hex");
	const same = artBy.get(h);
	if (same) artBad.push(`${c.id}（${c.name}）：${same} と同じ絵`);
	else artBy.set(h, `${c.id}（${c.name}）`);
	// レジェンドレアは詳細とカットインに大きな絵をつかう（src/hoshifuda/art.ts の bigArtUrl）
	const big = `public/hoshifuda/big/${c.id}.webp`;
	if (c.legend && !c.token && !c.bigArt && !existsSync(big))
		artBad.push(
			`${c.id}（${c.name}）：レジェンドレアの大きな絵がない（${big}）`,
		);
}
if (artBad.length) {
	console.error("絵がない・ほかのカードと同じ絵のカード：");
	for (const b of artBad) console.error(`  ${b}`);
	process.exit(1);
}
const byKin = new Map<string, string[]>();
for (const c of CARD_LIST)
	if (c.kin && c.kin !== "none")
		byKin.set(c.kin, [...(byKin.get(c.kin) ?? []), c.name]);
if (process.argv.includes("--kin"))
	for (const [k, names] of byKin)
		console.log(`${KIN[k].name}（${KIN[k].trait}）：${names.join("・")}`);
console.log("カードのマナレシオと系統：OK");
