// プレイヤーの 記録：ゴールド・持っている カード・デッキ・ランク・カードパック。localStorage に 1つの JSON で のこす。
// 画面に かかわらない 計算だけを 置く（パックの 中身・ランクの 上がり下がり・おまかせデッキ）。

import { CARD_LIST, DECKS } from "./cards";
import { type CardDef, type Cls, card, type Rarity } from "./engine";

export const RARITY_NAME: Record<Rarity, string> = {
	N: "ノーマル",
	R: "レア",
	SR: "スーパーレア",
	LR: "レジェンドレア",
};
export const RARITY_ORDER: Rarity[] = ["N", "R", "SR", "LR"];

export const DECK_SIZE = 30;
/** 1パック 6枚（6枚目は レア以上） */
export const PACK_SIZE = 6;
export const PACK_PRICE = 100;
/** この 数だけ つづけて レジェンドレアが 出なければ、つぎの パックで 1枚 確定（レジェンドレア・チャージ） */
export const CHARGE_MAX = 30;
/** 勝った ときの ゴールド */
export const WIN_GOLD = { rank: 100, free: 50 } as const;
/** 持てる 上限を こえた カードは ゴールドに かわる */
export const DUP_GOLD: Record<Rarity, number> = {
	N: 5,
	R: 20,
	SR: 80,
	LR: 300,
};
/** 1枚ごとの 出る 確率（ふつうの 枠 ／ 6枚目の レア以上 確定枠） */
export const RATES: Record<"normal" | "sure", Record<Rarity, number>> = {
	normal: { N: 0.68, R: 0.24, SR: 0.065, LR: 0.015 },
	sure: { N: 0, R: 0.75, SR: 0.21, LR: 0.04 },
};

export const collectible = (): CardDef[] => CARD_LIST.filter((d) => !d.token);
export const maxCopies = (d: CardDef): number => (d.legend ? 1 : 2);

// ───────── ランク ─────────

export interface TierDef {
	name: string;
	color: string;
	/** 1段 上がるのに 要る 星 */
	stars: number;
}
export const TIERS: TierDef[] = [
	{ name: "ブロンズ", color: "#d08a52", stars: 2 },
	{ name: "シルバー", color: "#cfd8e6", stars: 3 },
	{ name: "ゴールド", color: "#ffcf4c", stars: 3 },
	{ name: "プラチナ", color: "#7ee6cf", stars: 4 },
	{ name: "ダイヤモンド", color: "#86b8ff", stars: 5 },
	{ name: "レジェンド", color: "#ff7ad9", stars: 0 },
];
export const LEGEND_TIER = TIERS.length - 1;
/** 各ランクの 段（3 → 2 → 1 の 順に 上がる） */
export const SUBS = 3;
/** この 連勝から 星が 1つ 多く もらえる（ダイヤモンドまで） */
export const STREAK_BONUS = 3;

export interface Rank {
	tier: number;
	/** 段（3・2・1。1 の つぎは 上の ランク） */
	sub: number;
	stars: number;
	streak: number;
	/** レジェンドに なってからの 勝ち数 */
	legendWins: number;
}

export const rankLabel = (r: Rank): string =>
	r.tier >= LEGEND_TIER
		? TIERS[LEGEND_TIER].name
		: `${TIERS[r.tier].name} ${r.sub}`;

/** ランクごとの CPU：つよさ（ai の Level）と、完成デッキを つかうか */
export const cpuFor = (r: Rank): { level: 0 | 1 | 2; full: boolean } => ({
	level: r.tier === 0 ? 0 : r.tier <= 2 ? 1 : 2,
	full: r.tier >= 2,
});

export interface RankResult {
	before: Rank;
	after: Rank;
	/** ふえた（へった）星の 数 */
	delta: number;
	/** 段・ランクが 上がった／下がった */
	up: boolean;
	down: boolean;
	/** 新しい ランク（ブロンズ → シルバー など）に なった */
	tierUp: boolean;
	reward: { gold: number; tickets: number };
}

// ───────── 記録 ─────────

export interface Profile {
	v: 1;
	gold: number;
	/** パック券（ランクが 上がると もらえる） */
	tickets: number;
	/** 持っている 枚数 */
	coll: Record<string, number>;
	/** リーダーごとの デッキ */
	decks: Partial<Record<Cls, string[]>>;
	rank: Rank;
	/** いちばん 高かった ランク */
	best: number;
	/** 無料パックを ひいた 日（YYYY-MM-DD） */
	freeDay: string;
	/** レジェンドレアが 出ないまま あけた パックの 数 */
	charge: number;
	packs: number;
	win: number;
	lose: number;
	/** まだ デッキ画面で 見ていない 新しい カード */
	fresh: string[];
}

const KEY = "hoshifuda:profile";
const OLD_RECORD_KEY = "hoshifuda:record";

/** はじめの 持ちもの：ノーマル 2枚ずつ・レア 1枚ずつ */
const starter = (): Record<string, number> => {
	const c: Record<string, number> = {};
	for (const d of collectible()) {
		if (d.rarity === "N") c[d.id] = 2;
		else if (d.rarity === "R") c[d.id] = 1;
	}
	return c;
};

const fresh = (): Profile => ({
	v: 1,
	gold: 300,
	tickets: 0,
	coll: starter(),
	decks: {},
	rank: { tier: 0, sub: SUBS, stars: 0, streak: 0, legendWins: 0 },
	best: 0,
	freeDay: "",
	charge: 0,
	packs: 0,
	win: 0,
	lose: 0,
	fresh: [],
});

export const loadProfile = (): Profile => {
	const p = fresh();
	try {
		const s = localStorage.getItem(KEY);
		if (s) {
			const o = JSON.parse(s) as Partial<Profile>;
			Object.assign(p, o);
			p.rank = { ...fresh().rank, ...o.rank };
			// 消えた カードは 捨てる
			for (const id of Object.keys(p.coll))
				if (!CARD_LIST.some((d) => d.id === id)) delete p.coll[id];
		} else {
			// まえの 版の 勝ち負けを ひきつぐ
			const old = localStorage.getItem(OLD_RECORD_KEY);
			if (old) {
				const r = JSON.parse(old) as { win?: number; lose?: number };
				p.win = r.win ?? 0;
				p.lose = r.lose ?? 0;
			}
		}
	} catch {}
	return p;
};

export const saveProfile = (p: Profile): void => {
	try {
		localStorage.setItem(KEY, JSON.stringify(p));
	} catch {}
};

export const resetProfile = (): Profile => {
	const p = fresh();
	saveProfile(p);
	return p;
};

export const today = (): string => {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const canFree = (p: Profile): boolean => p.freeDay !== today();

// ───────── デッキ ─────────

export const owned = (p: Profile, id: string): number => p.coll[id] ?? 0;

/** デッキに 入れられる 残りの 枚数 */
export const room = (p: Profile, deck: string[], id: string): number => {
	const d = card(id);
	const inDeck = deck.filter((x) => x === id).length;
	return Math.min(maxCopies(d), owned(p, id)) - inDeck;
};

export const deckProblem = (
	p: Profile,
	cls: Cls,
	deck: string[] | undefined,
): string | null => {
	if (!deck) return "デッキが ない";
	if (deck.length !== DECK_SIZE)
		return `カードが ${deck.length}/${DECK_SIZE} 枚`;
	const cnt: Record<string, number> = {};
	for (const id of deck) {
		const d = card(id);
		if (d.token || (d.cls !== "neutral" && d.cls !== cls))
			return `${d.name} は 入れられない`;
		cnt[id] = (cnt[id] ?? 0) + 1;
		if (cnt[id] > maxCopies(d)) return `${d.name} が 多すぎる`;
		if (cnt[id] > owned(p, id)) return `${d.name} が たりない`;
	}
	return null;
};

const rarityRank = (r: Rarity | undefined): number =>
	RARITY_ORDER.indexOf(r ?? "N");

export const sortCards = (ids: string[]): string[] =>
	[...ids].sort((a, b) => {
		const x = card(a);
		const y = card(b);
		return x.cost - y.cost || x.name.localeCompare(y.name, "ja");
	});

/** おまかせ：組みこみデッキの うち 持っている カードを 入れ、たりない ぶんを 強そうな 順に 足す */
export const autoBuild = (coll: Record<string, number>, cls: Cls): string[] => {
	const deck: string[] = [];
	const left = (id: string) =>
		Math.min(maxCopies(card(id)), coll[id] ?? 0) -
		deck.filter((x) => x === id).length;
	for (const id of DECKS[cls]) if (left(id) > 0) deck.push(id);
	const pool = collectible()
		.filter((d) => d.cls === cls || d.cls === "neutral")
		.sort(
			(a, b) =>
				(b.cls === cls ? 1 : 0) - (a.cls === cls ? 1 : 0) ||
				rarityRank(b.rarity) - rarityRank(a.rarity) ||
				Math.abs(a.cost - 3.5) - Math.abs(b.cost - 3.5),
		);
	for (const d of pool) {
		while (deck.length < DECK_SIZE && left(d.id) > 0) deck.push(d.id);
		if (deck.length >= DECK_SIZE) break;
	}
	return sortCards(deck);
};

/** 対戦で つかう デッキ（こわれていたら おまかせで つくりなおす） */
export const playDeck = (p: Profile, cls: Cls): string[] => {
	const d = p.decks[cls];
	if (d && !deckProblem(p, cls, d)) return d;
	const auto = autoBuild(p.coll, cls);
	p.decks[cls] = auto;
	return auto;
};

/** ランクの 低い CPU が つかう デッキ（はじめの 持ちものだけで くんだ もの） */
export const starterDeck = (cls: Cls): string[] => autoBuild(starter(), cls);

// ───────── カードパック ─────────

export interface Pull {
	id: string;
	rarity: Rarity;
	/** はじめて 手に 入れた */
	isNew: boolean;
	/** 持てる 上限を こえて ゴールドに かわった */
	gold: number;
}

const roll = (table: Record<Rarity, number>): Rarity => {
	let r = Math.random();
	for (const k of ["LR", "SR", "R", "N"] as Rarity[]) {
		r -= table[k];
		if (r < 0) return k;
	}
	return "N";
};

/** 1パック あける（記録も かきかえる） */
export const openPack = (p: Profile): Pull[] => {
	const force = p.charge >= CHARGE_MAX - 1;
	const list = collectible();
	const out: Pull[] = [];
	for (let k = 0; k < PACK_SIZE; k++) {
		const sure = k === PACK_SIZE - 1;
		const rarity: Rarity =
			sure && force ? "LR" : roll(sure ? RATES.sure : RATES.normal);
		const cands = list.filter((d) => d.rarity === rarity);
		const d = cands[Math.floor(Math.random() * cands.length)];
		const have = owned(p, d.id);
		const pull: Pull = { id: d.id, rarity, isNew: have === 0, gold: 0 };
		if (have < maxCopies(d)) {
			p.coll[d.id] = have + 1;
			if (have === 0 && !p.fresh.includes(d.id)) p.fresh.push(d.id);
		} else {
			pull.gold = DUP_GOLD[rarity];
			p.gold += pull.gold;
		}
		out.push(pull);
	}
	p.charge = out.some((x) => x.rarity === "LR") ? 0 : p.charge + 1;
	p.packs++;
	// 確定枠が いつも 同じ 場所に ならないよう、めくる 順は ばらばらに する
	return out.sort(() => Math.random() - 0.5);
};

// ───────── 対戦の 結果 ─────────

const promote = (r: Rank): boolean => {
	r.stars = 0;
	if (r.sub > 1) {
		r.sub--;
		return false;
	}
	r.tier++;
	r.sub = SUBS;
	return true;
};

/** ランクマッチの 勝ち負けで 星を うごかす */
export const applyRank = (p: Profile, win: boolean): RankResult => {
	const before = { ...p.rank };
	const r = p.rank;
	const res: RankResult = {
		before,
		after: r,
		delta: 0,
		up: false,
		down: false,
		tierUp: false,
		reward: { gold: 0, tickets: 0 },
	};
	if (r.tier >= LEGEND_TIER) {
		if (win) r.legendWins++;
		return res;
	}
	if (win) {
		r.streak++;
		const gain = 1 + (r.streak >= STREAK_BONUS ? 1 : 0);
		for (let k = 0; k < gain && r.tier < LEGEND_TIER; k++) {
			r.stars++;
			res.delta++;
			if (r.stars >= TIERS[r.tier].stars) {
				res.up = true;
				if (promote(r)) {
					res.tierUp = true;
					res.reward.tickets += r.tier;
					res.reward.gold += 200 * r.tier;
				}
			}
		}
	} else {
		r.streak = 0;
		if (r.stars > 0) {
			r.stars--;
			res.delta = -1;
		} else if (r.sub < SUBS) {
			// 段は 下がるが、ランク（ブロンズ・シルバー…）を またいでは 下がらない
			r.sub++;
			r.stars = TIERS[r.tier].stars - 1;
			res.delta = -1;
			res.down = true;
		}
	}
	p.best = Math.max(p.best, r.tier);
	p.gold += res.reward.gold;
	p.tickets += res.reward.tickets;
	return res;
};
