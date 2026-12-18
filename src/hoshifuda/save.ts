// プレイヤーの記録：ゴールド・持っているカード・デッキ・ランク・カードパック。localStorage に1つのJSONでのこす。
// 画面にかかわらない計算だけを置く（パックの中身・錬金石・ランクの上がり下がり・おまかせデッキ）。

import type { ArenaRun } from "./arena";
import { CARD_LIST, DECKS, LEADERS } from "./cards";
import {
	type CardDef,
	type CardSet,
	type Cls,
	card,
	type Rarity,
} from "./engine";

export const RARITY_NAME: Record<Rarity, string> = {
	N: "コモン",
	R: "レア",
	SR: "スーパーレア",
	LR: "レジェンドレア",
};
/** レアリティの短い名前（コモン＝C） */
export const RARITY_LABEL: Record<Rarity, string> = {
	N: "C",
	R: "R",
	SR: "SR",
	LR: "LR",
};
/** レアリティの星の数（コモンはなし・レア★・スーパーレア★★・レジェンドレア★★★） */
export const RARITY_STARS: Record<Rarity, number> = {
	N: 0,
	R: 1,
	SR: 2,
	LR: 3,
};
export const RARITY_ORDER: Rarity[] = ["N", "R", "SR", "LR"];

export const DECK_SIZE = 30;
/** 編成中は40枚まで入れられる（対戦で使えるのは DECK_SIZE ちょうどのときだけ） */
export const DECK_MAX = 40;
/** デッキの枠の数。枠ごとに職業をえらんでデッキを組む */
export const DECK_SLOTS = 9;

export interface Deck {
	cls: Cls;
	name: string;
	cards: string[];
}
/** 1パック6枚（6枚目はレア以上） */
export const PACK_SIZE = 6;
/** ライバルズとおなじ 240G */
export const PACK_PRICE = 240;
/** この数だけつづけてレジェンドレアが出なければ、つぎのパックで1枚確定（レジェンドレア・チャージ。パックの種類ごとに数える） */
export const CHARGE_MAX = 30;
/** 1枚ごとに光るカード（プレミアム）になる確率（ライバルズは5%くらいとブログにあった） */
export const PREMIUM_RATE = 0.05;
/** 勝ったときのゴールド */
export const WIN_GOLD = { rank: 100, free: 50 } as const;
/** 1枚ごとの出る確率（ふつうの枠／6枚目のレア以上確定枠。ライバルズの提供割合） */
export const RATES: Record<"normal" | "sure", Record<Rarity, number>> = {
	normal: { N: 0.65, R: 0.28, SR: 0.06, LR: 0.01 },
	sure: { N: 0, R: 0.93, SR: 0.06, LR: 0.01 },
};

export const collectible = (): CardDef[] => CARD_LIST.filter((d) => !d.token);

/** カードパックの種類。base は拡張パックでないカード（set なし）が出る */
export type PackKind = "base" | CardSet;
export const PACKS: { kind: PackKind; name: string; desc: string }[] = [
	{ kind: "base", name: "星札パック", desc: "基本のカードが出る" },
	{
		kind: "inmu",
		name: "淫夢拡張パック",
		desc: "迫真空手部・Acceed三銃士・COAT四天王・GO などが出る",
	},
	{
		kind: "cookie",
		name: "クッキー☆拡張パック",
		desc: "RU・UDK・ALC・DIYUSI・KNN などが出る",
	},
];
/** そのパックから出るカード */
/** パックごとの無料チケットの枚数 */
export type Tickets = Record<PackKind, number>;
const noTickets = (): Tickets => ({ base: 0, inmu: 0, cookie: 0 });
/** 「○○無料チケット」 */
export const ticketName = (kind: PackKind): string =>
	`${PACKS.find((p) => p.kind === kind)?.name ?? ""}無料チケット`;
export const ticketTotal = (t: Tickets): number =>
	Object.values(t).reduce((a, b) => a + b, 0);
/** ランクが上がったときのチケット：星札パックをランクの数だけ、拡張パックを1枚ずつ */
const rankTickets = (tier: number): Tickets => ({
	base: tier,
	inmu: 1,
	cookie: 1,
});

export const packCards = (kind: PackKind): CardDef[] =>
	collectible().filter((d) => (d.set ?? "base") === kind);
export const maxCopies = (d: CardDef): number => (d.legend ? 1 : 2);

// ───────── 錬金石（分解と生成） ─────────

/** 1枚分解してもらえる錬金石（ライバルズとおなじ） */
export const DUST: Record<Rarity, number> = { N: 10, R: 40, SR: 160, LR: 700 };
/** 光るカード（プレミアム）を分解したとき。プレミアムは生成できない */
export const DUST_PREMIUM: Record<Rarity, number> = {
	N: 50,
	R: 140,
	SR: 600,
	LR: 2400,
};
/** 持っているうちの光るカードの枚数 */
export const premium = (p: Profile, id: string): number => p.prem[id] ?? 0;
/** 1枚生成するのに要る錬金石（分解の10倍ほどで、分解してつくりなおすと損をする） */
export const CRAFT: Record<Rarity, number> = {
	N: 60,
	R: 200,
	SR: 800,
	LR: 3000,
};
/** オリカ（custom.ts の x_ で始まるカード）はいつも最大枚数持っているので、分解・生成しない */
export const alchemyOk = (d: CardDef): boolean =>
	!d.token && !d.id.startsWith("x_");
/** デッキに入れられる数をこえて持っているぶん */
export const extra = (p: Profile, id: string): number =>
	Math.max(0, owned(p, id) - maxCopies(card(id)));

/** 1枚分解する（ふつうのカードから。ふつうのがなければ光るカード）。持っている数より多く入っているデッキからはそのぶん外す */
export const dismantle = (p: Profile, id: string): boolean => {
	const d = card(id);
	if (!alchemyOk(d) || owned(p, id) <= 0) return false;
	const prem = owned(p, id) <= premium(p, id);
	p.coll[id] = owned(p, id) - 1;
	if (!p.coll[id]) delete p.coll[id];
	if (prem) {
		p.prem[id] = premium(p, id) - 1;
		if (!p.prem[id]) delete p.prem[id];
	}
	p.stones += (prem ? DUST_PREMIUM : DUST)[d.rarity ?? "N"];
	for (const dk of p.decks) {
		const deck = dk?.cards;
		if (!deck) continue;
		while (deck.filter((x) => x === id).length > owned(p, id))
			deck.splice(deck.lastIndexOf(id), 1);
	}
	return true;
};

/** デッキに入れられる数をこえたぶんをまとめて分解する */
export const dismantleExtra = (
	p: Profile,
): { cards: number; stones: number } => {
	const before = p.stones;
	let cards = 0;
	for (const d of collectible())
		while (alchemyOk(d) && extra(p, d.id) > 0) {
			dismantle(p, d.id);
			cards++;
		}
	return { cards, stones: p.stones - before };
};

/** 引換券で1枚もらう（デッキに入れられる数まで持っているカードには使えない） */
export const canRedeem = (p: Profile, id: string): boolean => {
	const d = card(id);
	return alchemyOk(d) && p.vouchers > 0 && owned(p, id) < maxCopies(d);
};
export const redeem = (p: Profile, id: string): boolean => {
	if (!canRedeem(p, id)) return false;
	p.vouchers--;
	p.coll[id] = owned(p, id) + 1;
	return true;
};

/** 1枚生成する（ふつうのカード） */
export const craft = (p: Profile, id: string): boolean => {
	const d = card(id);
	const cost = CRAFT[d.rarity ?? "N"];
	if (!alchemyOk(d) || p.stones < cost) return false;
	p.stones -= cost;
	p.coll[id] = owned(p, id) + 1;
	return true;
};

// ───────── ランク ─────────

export interface TierDef {
	name: string;
	color: string;
	/** 1段上がるのに要る星 */
	stars: number;
}
/** 1段上がるのに要る星はライバルズとおなじ（ダイヤモンドは分からなかったので5） */
export const TIERS: TierDef[] = [
	{ name: "ブロンズ", color: "#d08a52", stars: 1 },
	{ name: "シルバー", color: "#cfd8e6", stars: 3 },
	{ name: "ゴールド", color: "#ffcf4c", stars: 4 },
	{ name: "プラチナ", color: "#7ee6cf", stars: 5 },
	{ name: "ダイヤモンド", color: "#86b8ff", stars: 5 },
	{ name: "レジェンド", color: "#ff7ad9", stars: 0 },
];
export const LEGEND_TIER = TIERS.length - 1;
const SILVER_TIER = 1;
const GOLD_TIER = 2;
const PLATINUM_TIER = 3;
const DIAMOND_TIER = 4;
/** レジェンドのポイント（はじめ・勝ち・負け。ライバルズの数字は分からなかった） */
export const LEGEND_PT = { start: 1500, win: 25, lose: 20 } as const;
/** 各ランクの段（3→2→1の順に上がる） */
export const SUBS = 3;
/** 連勝ボーナスの星（ブロンズ〜ゴールドだけ）。3連勝目から1勝ごとに+1 */
export const streakBonus = (streak: number, tier: number): number =>
	tier <= GOLD_TIER && streak >= 3 ? 1 : 0;

export interface Rank {
	tier: number;
	/** 段（3・2・1。1のつぎは上のランク） */
	sub: number;
	stars: number;
	streak: number;
	/** レジェンドになってからの勝ち数 */
	legendWins: number;
	/** レジェンドのポイント（星のかわり） */
	pts: number;
	/** このシーズン（YYYY-MM。毎月かわる） */
	season: string;
	/** このシーズンに上がったいちばん上のランク（それより下のランクには落ちない。ダイヤモンドはのぞく） */
	top: number;
	/** このシーズンのランクマッチの勝ち・負け（シーズンの結果発表に出す。0勝0敗なら結果発表はしない） */
	sWin: number;
	sLose: number;
	/** このシーズンにとどいたいちばん上の段（rankOrd。シーズン報酬はこれで決まる） */
	peak: number;
}

/** ランクの高さ（段もふくめる。ブロンズ3が0、レジェンドがいちばん大きい） */
export const rankOrd = (tier: number, sub: number): number =>
	tier >= LEGEND_TIER ? LEGEND_TIER * SUBS : tier * SUBS + (SUBS - sub);

/** シーズンは1か月ごと（ライバルズとおなじく1日0:00〜月末23:59。そのあとにホームを開くと結果発表） */
export const seasonOf = (d = new Date()): string =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
/** 「2026年12月」 */
export const seasonName = (s: string): string => {
	const [y, m] = s.split("-").map(Number);
	return `${y}年${m}月`;
};
/** a から b まで何か月か */
const monthsBetween = (a: string, b: string): number => {
	const [ay, am] = a.split("-").map(Number);
	const [by, bm] = b.split("-").map(Number);
	return (by - ay) * 12 + (bm - am);
};

/**
 * 新しいシーズンのはじまりのランク（ライバルズの2018年3月〜2020年8月とおなじ。RESEARCH.md）。
 * おわったときのランクで決まる：レジェンド・ダイヤモンドはプラチナのいちばん下の段から。
 * それより下は、いちばん下の段でおえたら1つ下のランクのいちばん下の段から、そうでなければ同じランクのいちばん下の段から。
 * シルバーのいちばん下の段より下はそのまま
 */
export const seasonStart = (
	tier: number,
	sub: number,
): { tier: number; sub: number } => {
	if (tier >= DIAMOND_TIER) return { tier: PLATINUM_TIER, sub: SUBS };
	if (rankOrd(tier, sub) <= rankOrd(SILVER_TIER, SUBS)) return { tier, sub };
	return sub === SUBS ? { tier: tier - 1, sub: SUBS } : { tier, sub: SUBS };
};

/**
 * シーズン報酬：そのシーズンにとどいたいちばん上の段で決まる（ライバルズの2019年の表。RESEARCH.md）。
 * ライバルズの小さなメダルは星札にないので、闘技場とおなじく1枚6Gとしてゴールドにした。
 * 段はライバルズの5・3・1段目を星札の3・2・1段目にあてた。順に rankOrd（ブロンズ3〜レジェンド）
 */
const SEASON_MEDALS = [
	0, 3, 5, 25, 27, 30, 32, 36, 40, 60, 64, 68, 80, 90, 100, 120,
];
const MEDAL_GOLD = 6;
/** シルバー1から上は闘技場チケットもついた。星札にはないので、闘技場の参加費（300G）をゴールドで渡す */
const SEASON_ARENA_GOLD = 300;
/** そのシーズンにとどいたいちばん上の段（rankOrd） */
export const seasonPeak = (r: Rank): number =>
	Math.max(r.peak ?? 0, rankOrd(r.tier, r.sub), rankOrd(r.top, SUBS));
/** rankOrd のランク（TIERS の番号） */
export const ordTier = (ord: number): number =>
	Math.min(LEGEND_TIER, Math.floor(ord / SUBS));
/** rankOrd を「ダイヤモンド 2」「レジェンド」に（rankLabel と同じ書き方） */
export const ordLabel = (ord: number): string =>
	ord >= LEGEND_TIER * SUBS
		? TIERS[LEGEND_TIER].name
		: `${TIERS[ordTier(ord)].name} ${SUBS - (ord % SUBS)}`;
export const seasonReward = (last: Rank): GiftItem[] => {
	const peak = seasonPeak(last);
	const gold =
		SEASON_MEDALS[peak] * MEDAL_GOLD +
		(peak >= rankOrd(SILVER_TIER, 1) ? SEASON_ARENA_GOLD : 0);
	return rewardGifts(gold, {});
};

/** シーズンのおわり（結果発表に出すもの） */
export interface SeasonEnd {
	/** おわったシーズン（YYYY-MM） */
	season: string;
	/** おわったときのランク（勝ち負け・いちばん上のランクもここ） */
	last: Rank;
	/** 新しいシーズンのはじまりのランク */
	next: Rank;
	/** 結果発表をするか（そのシーズンにランクマッチを遊んでいたら） */
	played: boolean;
	/** プレゼントに送った報酬 */
	gifts: GiftItem[];
}

/** シーズンがかわっていたらランクをもどし、報酬をプレゼントに送る。何か月もあいていたら、その月の数だけもどす */
export const newSeason = (p: Profile): SeasonEnd | null => {
	const now = seasonOf();
	const r = p.rank;
	if (r.season === now) return null;
	const last = { ...r };
	const first = !r.season;
	r.season = now;
	if (first) return null;
	const months = Math.max(1, Math.min(12, monthsBetween(last.season, now)));
	for (let k = 0; k < months; k++) Object.assign(r, seasonStart(r.tier, r.sub));
	// ランクがかわったら星は0から（シルバー3より下でそのままのときは星ものこる）
	if (r.tier !== last.tier || r.sub !== last.sub) r.stars = 0;
	r.streak = 0;
	r.top = r.tier;
	r.peak = rankOrd(r.tier, r.sub);
	r.legendWins = 0;
	r.pts = LEGEND_PT.start;
	r.sWin = 0;
	r.sLose = 0;
	const played = last.sWin + last.sLose > 0;
	const gifts = played ? seasonReward(last) : [];
	sendGifts(p, `${seasonName(last.season)}シーズンの報酬`, gifts);
	const end = { season: last.season, last, next: { ...r }, played, gifts };
	// 遊んでいなかったシーズンは結果発表を出さない（前の月の見ていない結果発表も古くなるので消す）
	p.seasonEnd = played ? end : null;
	return end;
};

export const rankLabel = (r: Rank): string =>
	r.tier >= LEGEND_TIER
		? `${TIERS[LEGEND_TIER].name} ${r.pts}pt`
		: `${TIERS[r.tier].name} ${r.sub}`;

/** ランクごとの CPU：つよさ（ai の Level）と、完成デッキをつかうか */
export const cpuFor = (r: Rank): { level: 0 | 1 | 2; full: boolean } => ({
	level: r.tier === 0 ? 0 : r.tier <= 2 ? 1 : 2,
	full: r.tier >= 2,
});

export interface RankResult {
	before: Rank;
	after: Rank;
	/** ふえた（へった）星の数 */
	delta: number;
	/** 段・ランクが上がった／下がった */
	up: boolean;
	down: boolean;
	/** 新しいランク（ブロンズ→シルバーなど）になった */
	tierUp: boolean;
	reward: { gold: number; tickets: Tickets; vouchers: number };
}

// ───────── 記録 ─────────

export interface Profile {
	v: 1;
	gold: number;
	/** 錬金石（カードを分解するとたまり、カードの生成につかう） */
	stones: number;
	/** パックごとの無料チケット（ログインボーナスで1日1枚・ランクが上がったとき・ストーリーの報酬でもらえる） */
	tickets: Tickets;
	/** 引換券（好きなカード1枚と交換できる。その月にはじめてレジェンドに上がったときと、ストーリーの最終章をはじめてクリアしたときにもらえる） */
	vouchers: number;
	/** プレゼント（報酬はここに届き、受け取ると持ちものにふえる。受け取らないまま GIFT_DAYS 日たつと消える） */
	gifts: Gift[];
	/** クリアしたストーリーの章（story.ts の chapterKey） */
	story: string[];
	/** ログインボーナスをもらった日数 */
	loginDays: number;
	/** 持っている枚数 */
	coll: Record<string, number>;
	/** そのうち光るカード（プレミアム）の枚数 */
	prem: Record<string, number>;
	/** デッキの枠（DECK_SLOTS 個。空きは null） */
	decks: (Deck | null)[];
	/** 使用デッキの枠（ランクマッチ・フリー対戦で使う。デッキ画面でえらぶ） */
	main: number;
	rank: Rank;
	/** いちばん高かったランク */
	best: number;
	/** 無料パックをひいた日（YYYY-MM-DD） */
	/** ログインボーナスをもらった日 */
	freeDay: string;
	/** レジェンドレアが出ないままあけたパックの数（パックの種類ごと） */
	charge: Record<PackKind, number>;
	packs: number;
	win: number;
	lose: number;
	/** まだデッキ画面で見ていない新しいカード */
	fresh: string[];
	/** はじめの持ちものを配った版（職業がふえたら配りなおす） */
	starterV?: number;
	/** 闘技場のとちゅうの記録（参加していなければ null） */
	arena: ArenaRun | null;
	/** 闘技場のいちばんの勝ち数 */
	arenaBest?: number;
	/** まだ見せていないシーズンの結果発表（見せたら null。とちゅうで閉じても次に開いたときに出す） */
	seasonEnd?: SeasonEnd | null;
	/** 職業ごとのレベルと経験値（まだ使っていない職業は入っていない） */
	jobs?: Partial<Record<Cls, Job>>;
}

/** 職業レベル（xp はいまのレベルでためた経験値） */
export interface Job {
	lv: number;
	xp: number;
}

const KEY = "hoshifuda:profile";
/** はじめの持ちものの版。魔剣士・商人・盗賊を足したときに2、戦士と占い師のカードを足したときに3、無料チケットをパック別にしたときに4にした */
const STARTER_V = 4;
/** 職業の整理で名前（ID）がかわったカード */
const RENAMED: Record<string, string> = {
	ck_ichitachi: "im_ichitachi",
	n_meteor_slash: "sw_meteor_slash",
	ck_nico_hq: "im_nico_hq",
	ck_kirin: "im_kirin",
	bt_pup: "n_pup",
	bt_bear: "n_bear",
	bt_king: "n_wolfking",
	bt_boar: "sw_rhino",
	bt_call: "mk_howl",
	bt_viper: "th_viper",
	bt_hawk: "th_swallow",
	bt_trap: "th_trap",
	bt_manticore: "th_manticore",
	bt_feed: "mc_feed",
	bt_alpha: "mc_fox",
	bt_griffin: "mc_griffin",
	n_shade: "th_shade",
	// 拡張パックで、静画素材のないキャラを素材のあるキャラにかえた
	ck_rma: "ck_ri",
	ck_crn: "ck_bnkrg",
	ck_hsi: "ck_mz",
	ck_hayakuchi: "ck_snnn",
	ck_nel: "ck_rrm",
	// SIK姉貴と同じ人なので、SIK姉貴にまとめた
	ck_ymn: "ck_sik",
	// 同じ人なので、超早口おばさんにまとめた
	ck_hayauchi: "ck_hayakuchi",
	ck_battou: "ck_hayakuchi",
	// 元ネタに☆つきの別の技はないので、マスタースパークにまとめた
	ck_spark: "ck_mspark",
};
/** 名前を変えたカード。いまもある id（あとで足しなおしたカード）は置きかえない */
const renamed = (): Record<string, string> =>
	Object.fromEntries(
		Object.entries(RENAMED).filter(
			([from]) => !CARD_LIST.some((d) => d.id === from),
		),
	);
const OLD_RECORD_KEY = "hoshifuda:record";

/** はじめの持ちもの：コモン2枚ずつ・レア1枚ずつ */
const starter = (): Record<string, number> => {
	const c: Record<string, number> = {};
	for (const d of packCards("base")) {
		if (d.rarity === "N") c[d.id] = 2;
		else if (d.rarity === "R") c[d.id] = 1;
	}
	return c;
};

const emptySlots = (): (Deck | null)[] =>
	Array.from({ length: DECK_SLOTS }, () => null);

const fresh = (): Profile => ({
	v: 1,
	gold: 300,
	stones: 0,
	tickets: noTickets(),
	vouchers: 0,
	gifts: [],
	story: [],
	loginDays: 0,
	coll: starter(),
	prem: {},
	decks: emptySlots(),
	main: 0,
	rank: {
		tier: 0,
		sub: SUBS,
		stars: 0,
		streak: 0,
		legendWins: 0,
		pts: LEGEND_PT.start,
		season: "",
		top: 0,
		sWin: 0,
		sLose: 0,
		peak: 0,
	},
	best: 0,
	freeDay: "",
	charge: noTickets(),
	packs: 0,
	win: 0,
	lose: 0,
	fresh: [],
	starterV: STARTER_V,
	arena: null,
});

/** まえの版の記録をいまのカードにあわせる */
const migrate = (p: Profile): void => {
	const ren = renamed();
	for (const [from, to] of Object.entries(ren)) {
		if (p.coll[from]) p.coll[to] = (p.coll[to] ?? 0) + p.coll[from];
		delete p.coll[from];
	}
	// 前は職業ごとにデッキが1つだった。いまはデッキの枠に職業をえらんで組む
	if (!Array.isArray(p.decks)) {
		const old = p.decks as Partial<Record<Cls, string[]>>;
		const oldMain = p.main as unknown as Cls | undefined;
		const slots = emptySlots();
		let k = 0;
		p.main = 0;
		for (const l of LEADERS) {
			const cards = old[l.cls];
			if (!cards || k >= DECK_SLOTS) continue;
			if (l.cls === oldMain) p.main = k;
			slots[k++] = { cls: l.cls, name: `${l.job}デッキ`, cards };
		}
		p.decks = slots;
	}
	p.decks = [...p.decks, ...emptySlots()].slice(0, DECK_SLOTS);
	if (typeof p.main !== "number") p.main = 0;
	for (const dk of p.decks)
		if (dk) dk.cards = dk.cards.map((id) => ren[id] ?? id);
	p.fresh = p.fresh.map((id) => ren[id] ?? id);
	if (p.arena) {
		p.arena.picks = p.arena.picks.map((id) => ren[id] ?? id);
		if (p.arena.offer) p.arena.offer = p.arena.offer.map((id) => ren[id] ?? id);
	}
	// 消えたカードと、効果で出るだけになったカード（トークン）は捨てる
	const alive = (id: string) => CARD_LIST.some((d) => d.id === id && !d.token);
	for (const id of Object.keys(p.coll)) if (!alive(id)) delete p.coll[id];
	for (const dk of p.decks) if (dk) dk.cards = dk.cards.filter(alive);
	p.fresh = p.fresh.filter(alive);
	// 新しい職業のカードなど、はじめの持ちものにたりないぶんを配る
	// パック券（どのパックにも使えた）は星札パックの無料チケットにする
	const old = p.tickets as unknown;
	if (typeof old === "number") p.tickets = { ...noTickets(), base: old };
	p.tickets = { ...noTickets(), ...p.tickets };
	// レジェンドレアチャージは前はパックの種類によらず共通だった
	const ch = p.charge as unknown;
	if (typeof ch === "number") p.charge = { ...noTickets(), base: ch };
	p.charge = { ...noTickets(), ...p.charge };
	p.prem ??= {};
	for (const id of Object.keys(p.prem))
		if (!p.coll[id]) delete p.prem[id];
		else p.prem[id] = Math.min(p.prem[id], p.coll[id]);
	p.rank.top = Math.max(p.rank.top ?? 0, p.rank.tier);
	if ((p.starterV ?? 1) < STARTER_V) {
		for (const [id, n] of Object.entries(starter()))
			if ((p.coll[id] ?? 0) < n) {
				if (!p.coll[id]) p.fresh.push(id);
				p.coll[id] = n;
			}
		p.starterV = STARTER_V;
	}
};

export const loadProfile = (): Profile => {
	const p = fresh();
	try {
		const s = localStorage.getItem(KEY);
		if (s) {
			const o = JSON.parse(s) as Partial<Profile>;
			Object.assign(p, o);
			p.rank = { ...fresh().rank, ...o.rank };
			if (!o.starterV) p.starterV = 1;
			migrate(p);
		} else {
			// まえの版の勝ち負けをひきつぐ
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
/** ログインボーナスの7日分（7日目のつぎは1日目にもどる）。1日1枚 */
export const LOGIN_REWARDS: { kind: PackKind; n: number }[] = [
	{ kind: "base", n: 1 },
	{ kind: "inmu", n: 1 },
	{ kind: "cookie", n: 1 },
	{ kind: "base", n: 1 },
	{ kind: "inmu", n: 1 },
	{ kind: "cookie", n: 1 },
	{ kind: "base", n: 1 },
];

/**
 * ログインボーナス：1日1回、パックの無料チケット。ログインした日数で LOGIN_REWARDS をめぐる。
 * もらえたら何日目（0から）か、もうもらっていたら null
 */
export const loginBonus = (p: Profile): number | null => {
	const t = today();
	if (p.freeDay === t) return null;
	p.freeDay = t;
	const day = p.loginDays % LOGIN_REWARDS.length;
	p.loginDays++;
	const r = LOGIN_REWARDS[day];
	sendGifts(p, `ログインボーナス ${day + 1}日目`, [
		{ type: "ticket", pack: r.kind, n: r.n },
	]);
	return day;
};

// ───────── プレゼント ─────────

/** プレゼントの中身 */
export type GiftItem =
	| { type: "gold"; n: number }
	| { type: "ticket"; pack: PackKind; n: number }
	| { type: "voucher"; n: number };
export interface Gift {
	id: number;
	item: GiftItem;
	/** どこからのプレゼントか（「ランクアップ ダイヤモンド」など） */
	from: string;
	/** 届いた時刻（ミリ秒） */
	at: number;
}
/** 受け取らないまま、届いてからこの日数たつと消える */
export const GIFT_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
/** 消える時刻 */
export const giftLimit = (g: Gift): number => g.at + GIFT_DAYS * DAY_MS;

export const giftName = (it: GiftItem): string =>
	it.type === "gold"
		? `${it.n}G`
		: it.type === "ticket"
			? `${ticketName(it.pack)} ${it.n}枚`
			: `引換券 ${it.n}枚`;

/** ゴールド・チケット・引換券をプレゼントにする（0のものは送らない） */
export const rewardGifts = (
	gold: number,
	tickets: Partial<Tickets>,
	vouchers = 0,
): GiftItem[] => {
	const out: GiftItem[] = [];
	if (gold > 0) out.push({ type: "gold", n: gold });
	for (const pk of PACKS) {
		const n = tickets[pk.kind] ?? 0;
		if (n > 0) out.push({ type: "ticket", pack: pk.kind, n });
	}
	if (vouchers > 0) out.push({ type: "voucher", n: vouchers });
	return out;
};

/** プレゼントを届ける（中身1つごとに1通） */
export const sendGifts = (
	p: Profile,
	from: string,
	items: GiftItem[],
	now = Date.now(),
): void => {
	let id = p.gifts.reduce((m, g) => Math.max(m, g.id), 0);
	for (const item of items)
		if (item.n > 0) p.gifts.push({ id: ++id, item, from, at: now });
};

/** 期限の切れたプレゼントを消す。消した数を返す */
export const pruneGifts = (p: Profile, now = Date.now()): number => {
	const before = p.gifts.length;
	p.gifts = p.gifts.filter((g) => giftLimit(g) > now);
	return before - p.gifts.length;
};

const addItem = (p: Profile, it: GiftItem): void => {
	if (it.type === "gold") p.gold += it.n;
	else if (it.type === "ticket") p.tickets[it.pack] += it.n;
	else p.vouchers += it.n;
};

/** 1通受け取る（期限が切れていたら受け取れない） */
export const receiveGift = (
	p: Profile,
	id: number,
	now = Date.now(),
): Gift | null => {
	const g = p.gifts.find((x) => x.id === id);
	if (!g || giftLimit(g) <= now) return null;
	addItem(p, g.item);
	p.gifts = p.gifts.filter((x) => x !== g);
	return g;
};

/** ぜんぶ受け取る。受け取ったものを返す */
export const receiveAll = (p: Profile, now = Date.now()): Gift[] => {
	pruneGifts(p, now);
	const got = p.gifts;
	for (const g of got) addItem(p, g.item);
	p.gifts = [];
	return got;
};

// ───────── デッキ ─────────

export const owned = (p: Profile, id: string): number => p.coll[id] ?? 0;

/** デッキに入れられる残りの枚数 */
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
	if (!deck) return "デッキがない";
	if (deck.length !== DECK_SIZE) return `カードが${deck.length}/${DECK_SIZE}枚`;
	const cnt: Record<string, number> = {};
	for (const id of deck) {
		const d = card(id);
		if (d.token || (d.cls !== "neutral" && d.cls !== cls))
			return `${d.name}は入れられない`;
		cnt[id] = (cnt[id] ?? 0) + 1;
		if (cnt[id] > maxCopies(d)) return `${d.name}が多すぎる`;
		if (cnt[id] > owned(p, id)) return `${d.name}がたりない`;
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

/** おまかせ：組みこみデッキのうち持っているカードを入れ、たりないぶんを強そうな順に足す */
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

/** 使用デッキ。なければ職業 cls のおまかせデッキを空いている枠に作る */
export const usingDeck = (p: Profile, cls: Cls = "sw"): Deck => {
	const cur = p.decks[p.main];
	if (cur) return cur;
	let k = p.decks.indexOf(null);
	if (k < 0) k = 0;
	const job = LEADERS.find((l) => l.cls === cls)?.job ?? "";
	p.decks[k] = { cls, name: `${job}デッキ`, cards: autoBuild(p.coll, cls) };
	p.main = k;
	return p.decks[k] as Deck;
};

/** 対戦でつかうカード（30枚ちょうどでないデッキは、対戦のまえに止める） */
export const playDeck = (dk: Deck): string[] => [...dk.cards];

/** ランクの低いCPUがつかうデッキ（はじめの持ちものだけでくんだもの） */
export const starterDeck = (cls: Cls): string[] => autoBuild(starter(), cls);

// ───────── カードパック ─────────

export interface Pull {
	id: string;
	rarity: Rarity;
	/** はじめて手に入れた */
	isNew: boolean;
	/** 光るカード（プレミアム） */
	premium: boolean;
}

const roll = (table: Record<Rarity, number>): Rarity => {
	let r = Math.random();
	for (const k of ["LR", "SR", "R", "N"] as Rarity[]) {
		r -= table[k];
		if (r < 0) return k;
	}
	return "N";
};

/** 1パックあける（記録もかきかえる）。レジェンドレア・チャージはパックの種類ごと */
export const openPack = (p: Profile, kind: PackKind = "base"): Pull[] => {
	const force = p.charge[kind] >= CHARGE_MAX - 1;
	const list = packCards(kind);
	const out: Pull[] = [];
	for (let k = 0; k < PACK_SIZE; k++) {
		const sure = k === PACK_SIZE - 1;
		const rarity: Rarity =
			sure && force ? "LR" : roll(sure ? RATES.sure : RATES.normal);
		const cands = list.filter((d) => d.rarity === rarity);
		const d = cands[Math.floor(Math.random() * cands.length)];
		const have = owned(p, d.id);
		// 持てる数に上限はない（デッキに入れられる数だけ maxCopies で決まる）
		p.coll[d.id] = have + 1;
		const prem = Math.random() < PREMIUM_RATE;
		if (prem) p.prem[d.id] = premium(p, d.id) + 1;
		if (have === 0 && !p.fresh.includes(d.id)) p.fresh.push(d.id);
		out.push({ id: d.id, rarity, isNew: have === 0, premium: prem });
	}
	p.charge[kind] = out.some((x) => x.rarity === "LR") ? 0 : p.charge[kind] + 1;
	p.packs++;
	// 確定枠がいつも同じ場所にならないよう、めくる順はばらばらにする
	return out.sort(() => Math.random() - 0.5);
};

// ───────── 対戦の結果 ─────────

const promote = (r: Rank): boolean => {
	r.stars = 0;
	if (r.sub > 1) {
		r.sub--;
		return false;
	}
	r.tier++;
	r.sub = SUBS;
	r.top = Math.max(r.top, r.tier);
	if (r.tier >= LEGEND_TIER) r.pts = LEGEND_PT.start;
	return true;
};

/** ランクマッチの勝ち負けで星をうごかす */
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
		reward: { gold: 0, tickets: noTickets(), vouchers: 0 },
	};
	if (win) r.sWin++;
	else r.sLose++;
	if (r.tier >= LEGEND_TIER) {
		// レジェンドは星のかわりにポイントがふえへりする
		if (win) {
			r.pts += LEGEND_PT.win;
			res.delta = LEGEND_PT.win;
			r.legendWins++;
		} else {
			res.delta = -Math.min(r.pts, LEGEND_PT.lose);
			r.pts += res.delta;
		}
		r.peak = Math.max(r.peak, rankOrd(r.tier, r.sub));
		return res;
	}
	if (win) {
		r.streak++;
		const gain = 1 + streakBonus(r.streak, r.tier);
		for (let k = 0; k < gain && r.tier < LEGEND_TIER; k++) {
			r.stars++;
			res.delta++;
			if (r.stars >= TIERS[r.tier].stars) {
				res.up = true;
				const top = r.top;
				if (promote(r)) {
					res.tierUp = true;
					// 報酬は、そのシーズンにはじめて上がったときだけ（ダイヤモンドから落ちて戻ったときはなし）
					if (r.tier > top) {
						// 引換券はレジェンドに上がったときだけ（月に1枚）
						if (r.tier === LEGEND_TIER) res.reward.vouchers++;
						const t = rankTickets(r.tier);
						for (const k of Object.keys(t) as PackKind[])
							res.reward.tickets[k] += t[k];
						res.reward.gold += 200 * r.tier;
					}
				}
			}
		}
	} else {
		r.streak = 0;
		if (r.tier === 0) {
			// ブロンズは負けても星がへらない
		} else if (r.stars > 0) {
			r.stars--;
			res.delta = -1;
		} else if (r.sub < SUBS) {
			r.sub++;
			r.stars = TIERS[r.tier].stars - 1;
			res.delta = -1;
			res.down = true;
		} else if (r.tier === DIAMOND_TIER) {
			// ダイヤモンドだけは下のランク（プラチナ1）に落ちる。ほかはこのシーズンに上がったランクより下には落ちない
			r.tier = PLATINUM_TIER;
			r.sub = 1;
			r.stars = TIERS[r.tier].stars - 1;
			res.delta = -1;
			res.down = true;
		}
	}
	p.best = Math.max(p.best, r.tier);
	r.peak = Math.max(r.peak, rankOrd(r.tier, r.sub));
	sendGifts(
		p,
		`ランクアップ ${TIERS[r.tier].name}`,
		rewardGifts(res.reward.gold, res.reward.tickets, res.reward.vouchers),
	);
	return res;
};

// ───────── 職業レベル ─────────

export const JOB_LV_MAX = 99;
/** 次のレベルまでの経験値。録画ではレベル39から40までが3470P、38は残り2411Pでバーが3割ほど（どちらもレベル×89に合う） */
export const jobNeed = (lv: number): number => lv * 89;
/**
 * 1戦でもらえる経験値。録画では勝っても負けても142〜189Pだった。
 * 何で数字が変わるかは録画から読めなかったので、ここではターン数でふやしている（100〜200P）
 */
export const matchXp = (turns: number): number =>
	Math.min(200, 100 + Math.max(0, turns) * 10);
export const jobOf = (p: Profile, cls: Cls): Job =>
	p.jobs?.[cls] ?? { lv: 1, xp: 0 };
/** そのレベルにとどいたときの報酬（30G。10レベルごとに星札パックの無料チケット1枚） */
export const jobReward = (lv: number): GiftItem =>
	lv % 10 === 0
		? { type: "ticket", pack: "base", n: 1 }
		: { type: "gold", n: 30 };

export interface JobResult {
	cls: Cls;
	before: Job;
	after: Job;
	gain: number;
	/** 上がったレベルと、その報酬 */
	ups: { lv: number; item: GiftItem }[];
}

/** 対戦でつかった職業に経験値を入れる（レベルが上がったら報酬をプレゼントに届ける） */
export const applyJobXp = (p: Profile, cls: Cls, turns: number): JobResult => {
	const before = { ...jobOf(p, cls) };
	const j = { ...before };
	const gain = j.lv >= JOB_LV_MAX ? 0 : matchXp(turns);
	const ups: JobResult["ups"] = [];
	const job = LEADERS.find((l) => l.cls === cls)?.job ?? "";
	j.xp += gain;
	while (j.lv < JOB_LV_MAX && j.xp >= jobNeed(j.lv)) {
		j.xp -= jobNeed(j.lv);
		j.lv++;
		const item = jobReward(j.lv);
		ups.push({ lv: j.lv, item });
		sendGifts(p, `${job} レベル${j.lv}`, [item]);
	}
	if (j.lv >= JOB_LV_MAX) j.xp = 0;
	p.jobs = { ...p.jobs, [cls]: j };
	return { cls, before, after: j, gain, ups };
};
