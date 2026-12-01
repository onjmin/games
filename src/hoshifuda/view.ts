// カードの 見た目（対戦画面・図鑑・デッキ・カードパックで つかう）。
// 枠の 色は レアリティ（ノーマル＝鉄・レア＝銀・スーパーレア＝金と紫・レジェンドレア＝金と にじ）、
// 名前の 帯の 色は リーダー（職業）の 色。

import { artImg } from "./art";
import { leaderOf } from "./cards";
import { type CardDef, KW_NAME } from "./engine";

export const esc = (s: string): string =>
	s.replace(
		/[&<>"]/g,
		(c) =>
			({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string,
	);

export const cardText = (d: CardDef): string => {
	const kws = (d.kw ?? []).map((k) => KW_NAME[k]).join("・");
	return [kws, d.text].filter(Boolean).join("。");
};

export const typeName = (d: CardDef) =>
	d.type === "unit" ? "ユニット" : d.type === "spell" ? "特技" : "武器";

export const clsColor = (d: CardDef) =>
	d.cls === "neutral" ? "#9aa0b4" : leaderOf(d.cls).color;

export const clsName = (d: CardDef) =>
	d.cls === "neutral" ? "共通" : leaderOf(d.cls).job;

const RAR_LABEL = { N: "N", R: "R", SR: "SR", LR: "LR" } as const;

const statsHtml = (d: CardDef): string =>
	d.type === "unit"
		? `<span class="c-atk">${d.atk}</span><span class="c-hp">${d.hp}</span>`
		: d.type === "weapon"
			? `<span class="c-atk">${d.atk}</span><span class="c-dur">${d.dur}</span>`
			: "";

/** 手札・図鑑・デッキの カード */
export const cardHtml = (
	d: CardDef,
	cost = d.cost,
	extra = "",
	attrs = "",
): string => {
	const r = d.rarity ?? "N";
	return `<div class="card t-${d.type} r-${r}${d.legend ? " legend" : ""} ${extra}" style="--cc:${clsColor(d)}" ${attrs}>
		<span class="c-art">${artImg(d.id, "c-img")}</span>
		<span class="c-cost${cost < d.cost ? " down" : ""}">${cost}</span>
		<span class="c-gem" title="${RAR_LABEL[r]}"></span>
		<span class="c-name">${esc(d.name)}</span>
		${statsHtml(d)}
	</div>`;
};

/** 大きな カード（相手の 特技の 見せ場・手札の 拡大・開封） */
export const bigCardHtml = (d: CardDef, cost = d.cost): string => {
	const r = d.rarity ?? "N";
	return `<div class="card big t-${d.type} r-${r}${d.legend ? " legend" : ""}" style="--cc:${clsColor(d)}">
		<span class="bc-art">${artImg(d.id, "bc-img", !!d.legend)}</span>
		<span class="c-cost${cost < d.cost ? " down" : ""}">${cost}</span>
		<span class="c-gem"></span>
		<span class="bc-name">${esc(d.name)}</span>
		<span class="bc-type">${clsName(d)}・${typeName(d)}${d.rarity ? `・<b class="rt rt-${r}">${RAR_LABEL[r]}</b>` : ""}</span>
		<span class="bc-text">${esc(cardText(d) || "（効果なし）")}</span>
		${statsHtml(d)}
	</div>`;
};
