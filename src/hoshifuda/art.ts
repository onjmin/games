// カードと リーダーの 絵（public/hoshifuda/ に 置いた WebP）。
// 絵は「無料モンスター素材屋」の 素材を 切りぬき・縮小した もの（利用条件は public/hoshifuda/MONSTER_MATERIAL_README.txt・README の「素材提供」）。

import { type CardDef, type Cls, card } from "./engine";

const BASE = `${import.meta.env.BASE_URL}hoshifuda/`;

/** カードの 絵（256px） */
export const artUrl = (id: string): string => `${BASE}card/${id}.webp`;
/** 大きな 絵（レジェンドレアは 512px。カットイン・開封の 見せ場） */
export const bigArtUrl = (d: CardDef): string =>
	d.legend ? `${BASE}big/${d.id}.webp` : artUrl(d.id);
export const leaderUrl = (cls: Cls): string => `${BASE}leader/${cls}.webp`;

/** 絵の <img> */
export const artImg = (id: string, cls = "art", big = false): string => {
	const src = big ? bigArtUrl(card(id)) : artUrl(id);
	return `<img class="${cls}" src="${src}" alt="" draggable="false" decoding="async">`;
};

/** 対戦の まえに 絵を 読みこんで おく（はじめての 召喚で 絵が 遅れないように） */
export const warmArt = (ids: string[]): void => {
	for (const id of new Set(ids)) {
		new Image().src = artUrl(id);
		if (card(id).legend) new Image().src = bigArtUrl(card(id));
	}
};
