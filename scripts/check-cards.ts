// 星札デュエルのユニットが、マナレシオと職業の特徴（src/hoshifuda/RESEARCH.md の表）にあっているかを調べる。
//   node scripts/check-cards.ts
// pnpm check・pnpm build でも走る。はずれたカードがあると失敗する。
// わざと基準を外すカードは、カードに ratioOk（理由）を書く。
//
// 点の数え方：攻撃+HP+キーワード − (コスト×2+1)。キーワードは1点（速攻1.5・メタルボディ2）。
// 上限は職業ごとの許し幅。プラスの許し幅は数字だけのユニット向けで、効果つきは0まで（占いは占いのぶん+1）。
// 攻撃が低い壁（攻撃 ≤ HP−3）は+1。代償つき（自分のリーダーへのダメージ・相手が引く）は+1（魔剣士は+2）。
// 速攻の0.5点ぶんは見のがす。

import { CARD_LIST } from "../src/hoshifuda/cards.ts";
import type { CardDef } from "../src/hoshifuda/engine.ts";

const KW_PT: Record<string, number> = { haste: 1.5, metal: 2 };

/** 代償つきか（自分のリーダーへのダメージ・相手にカードを引かせる） */
const hasCost = (c: CardDef): boolean =>
	/自分のリーダーに\d+ダメージ|相手はカードを/.test(c.text ?? "");

/** 効果のない数字だけのユニットに許す、基準からの上ずれ */
const allow = (c: CardDef): number => {
	switch (c.cls) {
		case "mg":
			return -1;
		case "mk":
			return c.cost <= 2 ? -1 : c.cost >= 7 ? 1 : 0;
		case "mc":
			return 2;
		case "th":
			return c.cost >= 5 ? -1 : 0;
		case "as":
			return (c.text ?? "").includes("占い") ? 1 : 0;
		default:
			return 0;
	}
};

/** 職業の数字の傾向。はずれていれば理由を返す */
const shape = (c: CardDef): string | null => {
	const a = c.atk ?? 0;
	const h = c.hp ?? 0;
	if (c.cls === "pr" && a > h - 2) return "僧侶は 攻撃 ≤ HP−2";
	if (c.cls === "bt" && a < h) return "武闘家は 攻撃 ≥ HP";
	if (c.cls === "sw" && a > h && !c.kw?.includes("haste"))
		return "戦士は HP よりの数字（速攻つきは除く）";
	return null;
};

const bad: string[] = [];
const skipped: string[] = [];
for (const c of CARD_LIST) {
	if (c.type !== "unit" || c.token) continue;
	const tag = `${c.name}（${c.id}）${c.cost}コスト ${c.atk}/${c.hp}`;
	if (c.ratioOk) {
		skipped.push(`${tag}：${c.ratioOk}`);
		continue;
	}
	const kw = (c.kw ?? []).reduce((s, k) => s + (KW_PT[k] ?? 1), 0);
	const diff = (c.atk ?? 0) + (c.hp ?? 0) + kw - (c.cost * 2 + 1);
	const effect = !!(
		c.play ||
		c.death ||
		c.turnEnd ||
		c.turnStart ||
		c.onAttack ||
		c.onSpell
	);
	const fortune = c.cls === "as" && (c.text ?? "").includes("占い");
	let max = effect && !fortune ? Math.min(allow(c), 0) : allow(c);
	if ((c.atk ?? 0) <= (c.hp ?? 0) - 3) max += 1;
	if (hasCost(c)) max += c.cls === "mk" ? 2 : 1;
	if (diff > max + 0.5) bad.push(`${tag}：基準より ${diff} 点（上限 ${max}）`);
	const s = shape(c);
	if (s) bad.push(`${tag}：${s}`);
}

if (skipped.length) {
	console.log("基準外として認めているカード：");
	for (const s of skipped) console.log(`  ${s}`);
}
if (bad.length) {
	console.error("マナレシオか職業の特徴にあっていないカード：");
	for (const b of bad) console.error(`  ${b}`);
	console.error(
		"数字を直すか、わざとなら ratioOk に理由を書く（基準は src/hoshifuda/RESEARCH.md）",
	);
	process.exit(1);
}
console.log("カードのマナレシオ：OK");
