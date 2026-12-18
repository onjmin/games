// カードとリーダーの絵（public/hoshifuda/ に置いた WebP）。
// 絵は「無料モンスター素材屋」の素材を切りぬき・縮小したもの（利用条件は public/hoshifuda/MONSTER_MATERIAL_README.txt・READMEの「素材提供」）。
// 特技は、その技を描いたアイコン（CraftPix.net の技のアイコン集・「Painterly Spell Icons」。scripts/spell-monster-art.py）。
// モンスターや物を切りぬいた絵は、ユニットや武器・防具の札に見えるので使わない。
// 武器は実物の写真（scripts/item-art.py）か、剣の形のモンスター・アイコン。獣や人の絵はユニットに見えるので使わない。
// 別のカードに同じ絵はつかわない（scripts/check-cards.ts が調べる）。

import { CARDS } from "./cards";
import { type CardDef, type Cls, card } from "./engine";

const BASE = `${import.meta.env.BASE_URL}hoshifuda/`;

/** カードの絵（256pxのWebP） */
export const artUrl = (id: string): string => {
	const d = CARDS[id];
	if (d?.art) return d.art;
	return `${BASE}card/${id}.webp`;
};
/** 大きな絵（レジェンドレアは512px。カットイン・開封の見せ場） */
export const bigArtUrl = (d: CardDef): string =>
	d.bigArt ??
	d.art ??
	(d.legend && !d.token ? `${BASE}big/${d.id}.webp` : artUrl(d.id));
/** ストーリーの立ち絵の表情ちがい（scripts/story-faces.py が作る） */
export const faceUrl = (id: string, emo: string): string =>
	`${BASE}face/${id}_${emo}.webp`;
export const leaderUrl = (cls: Cls): string => `${BASE}leader/${cls}.webp`;

/** 絵の <img> */
export const artImg = (id: string, cls = "art", big = false): string => {
	const d = card(id);
	const src = big ? bigArtUrl(d) : artUrl(id);
	return `<img class="${cls}" src="${src}" alt="" draggable="false" decoding="async">`;
};

/** 点の数がいちばん多い列（行）のこの割合に届かない端の列（行）は、細いはみ出しとして除く */
const THIN = 0.08;

/** 絵の中身があるところ（0〜1の割合）。読めない絵は null */
type Box = { x: number; y: number; w: number; h: number };
const boxCache = new Map<string, Box | null>();
const opaqueBox = (img: HTMLImageElement): Box | null => {
	const key = img.currentSrc || img.src;
	const hit = boxCache.get(key);
	if (hit !== undefined) return hit;
	let box: Box | null = null;
	try {
		const W = 128;
		const H = Math.max(
			1,
			Math.round((W * img.naturalHeight) / img.naturalWidth),
		);
		const cv = document.createElement("canvas");
		cv.width = W;
		cv.height = H;
		const g = cv.getContext("2d", { willReadFrequently: true });
		if (g) {
			g.drawImage(img, 0, 0, W, H);
			const a = g.getImageData(0, 0, W, H).data;
			// 列ごと・行ごとに透明でない点を数える
			const cols = new Array<number>(W).fill(0);
			const rows = new Array<number>(H).fill(0);
			for (let y = 0; y < H; y++)
				for (let x = 0; x < W; x++)
					if (a[(y * W + x) * 4 + 3] > 24) {
						cols[x]++;
						rows[y]++;
					}
			// 刀・棒・伸ばした腕のような細いはみ出しは数えない（原発姉貴の長い棒など）
			const span = (c: number[]): [number, number] | null => {
				const m = Math.max(...c);
				if (!m) return null;
				let i = 0;
				let j = c.length - 1;
				while (c[i] < m * THIN) i++;
				while (c[j] < m * THIN) j--;
				return [i, j + 1];
			};
			const sx = span(cols);
			const sy = span(rows);
			if (sx && sy)
				box = {
					x: sx[0] / W,
					y: sy[0] / H,
					w: (sx[1] - sx[0]) / W,
					h: (sy[1] - sy[0]) / H,
				};
		}
	} catch {
		box = null; // よその絵は読めない
	}
	boxCache.set(key, box);
	return box;
};

/** 高さが幅のこの倍をこえるユニットの絵は、上半身だけを映す（顔写真は1.15くらいなので映さない） */
const TALL = 1.3;
/** 上半身を映すとき、絵の高さのこの割合までは見せる */
const MIN_SHOW = 0.5;
/** 上半身を映すとき、頭の上にあける隙間（px） */
const TOP_GAP = 4;

/** 大きなカードの絵を、透明な余白を除いて枠いっぱいに広げる */
const fitBigArt = (img: HTMLImageElement): void => {
	const frame = img.parentElement;
	if (!frame || !img.naturalWidth) return;
	const fw = frame.clientWidth - 6;
	const fh = frame.clientHeight - 6;
	const b = opaqueBox(img);
	if (!b || fw <= 0 || fh <= 0) return;
	const iw = img.naturalWidth;
	const ih = img.naturalHeight;
	const base = Math.min(fw / iw, fh / ih); // ふつうに収めたときの倍率
	// 縦長の絵（立っている人など）は横幅に合わせて広げ、上半身を映す
	// 特技・武器の絵（剣や炎）は切らない
	const unit = !!img.closest(".t-unit");
	const tall = unit && b.h * ih > b.w * iw * TALL;
	const s = tall
		? Math.min(fw / (b.w * iw), fh / (b.h * ih * MIN_SHOW), base * 3)
		: Math.min(fw / (b.w * iw), fh / (b.h * ih), base * 2);
	const w = iw * s;
	const h = ih * s;
	const cut = b.h * h > fh;
	img.style.width = `${w}px`;
	img.style.height = `${h}px`;
	img.style.left = `${frame.clientWidth / 2 - (b.x + b.w / 2) * w}px`;
	img.style.top = cut
		? `${3 + TOP_GAP - b.y * h}px`
		: `${frame.clientHeight / 2 - (b.y + b.h / 2) * h}px`;
};
if (typeof document !== "undefined")
	document.addEventListener(
		"load",
		(e) => {
			const t = e.target;
			if (t instanceof HTMLImageElement && t.classList.contains("bc-img"))
				fitBigArt(t);
		},
		true,
	);

/** 対戦のまえに絵を読みこんでおく（はじめての召喚で絵が遅れないように） */
export const warmArt = (ids: string[]): void => {
	for (const id of new Set(ids)) {
		const d = card(id);
		new Image().src = artUrl(id);
		if (d.legend) new Image().src = bigArtUrl(d);
	}
};
