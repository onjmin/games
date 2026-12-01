// カードの 見た目（対戦画面と 図鑑で つかう）。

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

/** 手札・図鑑の カード */
export const cardHtml = (
	d: CardDef,
	cost = d.cost,
	extra = "",
	attrs = "",
): string => {
	const stats =
		d.type === "unit"
			? `<span class="c-atk">${d.atk}</span><span class="c-hp">${d.hp}</span>`
			: d.type === "weapon"
				? `<span class="c-atk">${d.atk}</span><span class="c-dur">${d.dur}</span>`
				: "";
	const costCls = cost < d.cost ? " down" : "";
	return `<div class="card t-${d.type}${d.legend ? " legend" : ""} ${extra}" style="--cc:${clsColor(d)}" ${attrs}>
		<span class="c-cost${costCls}">${cost}</span>
		<span class="c-icon">${d.icon}</span>
		<span class="c-name">${esc(d.name)}</span>
		${stats}
	</div>`;
};

/** 大きな カード（相手の 特技の 見せ場・手札の 拡大） */
export const bigCardHtml = (d: CardDef, cost = d.cost): string => {
	const stats =
		d.type === "unit"
			? `<span class="c-atk">${d.atk}</span><span class="c-hp">${d.hp}</span>`
			: d.type === "weapon"
				? `<span class="c-atk">${d.atk}</span><span class="c-dur">${d.dur}</span>`
				: "";
	return `<div class="card big t-${d.type}${d.legend ? " legend" : ""}" style="--cc:${clsColor(d)}">
		<span class="c-cost${cost < d.cost ? " down" : ""}">${cost}</span>
		<span class="bc-art"><span class="c-icon">${d.icon}</span></span>
		<span class="bc-name">${esc(d.name)}</span>
		<span class="bc-type">${typeName(d)}${d.legend ? "・★レジェンド" : ""}</span>
		<span class="bc-text">${esc(cardText(d) || "（効果なし）")}</span>
		${stats}
	</div>`;
};
