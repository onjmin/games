// カードとリーダーの絵（public/hoshifuda/ に置いた WebP）。
// 絵は「無料モンスター素材屋」の素材を切りぬき・縮小したもの（利用条件は public/hoshifuda/MONSTER_MATERIAL_README.txt・READMEの「素材提供」）。
// 特技と武器も、合うモンスターがいれば素材の絵（scripts/spell-monster-art.py）。まだのものは手描きの絵（public/hoshifuda/spell/*.svg）。
// 別のカードに同じ絵はつかわない（scripts/check-cards.ts が調べる）。

import { CARDS, SPELL_WEBP } from "./cards";
import { type CardDef, type Cls, card } from "./engine";

const BASE = `${import.meta.env.BASE_URL}hoshifuda/`;

/** カードの絵（ユニットは256pxのWebP、特技・武器はSVG） */
export const artUrl = (id: string): string => {
	const d = CARDS[id];
	if (d?.art) return d.art;
	// 拡張パックのカードは特技も素材の絵（WebP）
	if (d?.set || SPELL_WEBP.has(id)) return `${BASE}card/${id}.webp`;
	return d && d.type !== "unit"
		? `${BASE}spell/${id}.svg`
		: `${BASE}card/${id}.webp`;
};
/** 大きな絵（レジェンドレアは512px。カットイン・開封の見せ場） */
export const bigArtUrl = (d: CardDef): string =>
	d.bigArt ?? d.art ?? (d.legend ? `${BASE}big/${d.id}.webp` : artUrl(d.id));
export const leaderUrl = (cls: Cls): string => `${BASE}leader/${cls}.webp`;

/** 絵の <img> */
export const artImg = (id: string, cls = "art", big = false): string => {
	const d = card(id);
	const src = big ? bigArtUrl(d) : artUrl(id);
	return `<img class="${cls}" src="${src}" alt="" draggable="false" decoding="async">`;
};

/** 対戦のまえに絵を読みこんでおく（はじめての召喚で絵が遅れないように） */
export const warmArt = (ids: string[]): void => {
	for (const id of new Set(ids)) {
		const d = card(id);
		new Image().src = artUrl(id);
		if (d.legend) new Image().src = bigArtUrl(d);
	}
};
