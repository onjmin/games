// カードとリーダーの絵（public/hoshifuda/ に置いた WebP）。
// 絵は「無料モンスター素材屋」の素材を切りぬき・縮小したもの（利用条件は public/hoshifuda/MONSTER_MATERIAL_README.txt・READMEの「素材提供」）。

import { CARDS } from "./cards";
import { type CardDef, type Cls, card } from "./engine";

const BASE = `${import.meta.env.BASE_URL}hoshifuda/`;

/** カードの絵（256px） */
export const artUrl = (id: string): string =>
	CARDS[id]?.art ?? `${BASE}card/${id}.webp`;
/** 大きな絵（レジェンドレアは512px。カットイン・開封の見せ場） */
export const bigArtUrl = (d: CardDef): string =>
	d.bigArt ?? d.art ?? (d.legend ? `${BASE}big/${d.id}.webp` : artUrl(d.id));
export const leaderUrl = (cls: Cls): string => `${BASE}leader/${cls}.webp`;

/** 絵の <img> */
export const artImg = (id: string, cls = "art", big = false): string => {
	const src = big ? bigArtUrl(card(id)) : artUrl(id);
	return `<img class="${cls}" src="${src}" alt="" draggable="false" decoding="async">`;
};

/** 対戦のまえに絵を読みこんでおく（はじめての召喚で絵が遅れないように） */
export const warmArt = (ids: string[]): void => {
	for (const id of new Set(ids)) {
		new Image().src = artUrl(id);
		if (card(id).legend) new Image().src = bigArtUrl(card(id));
	}
};
