// 対戦のリプレイの記録（画面は channel.ts、再生は main.ts の watchReplay）。
// ライバルズのバトルチャンネル（ランクマッチのリプレイ観戦・デッキの確認とコピー・リプレイの共有・直近の自分の対戦）にならう。
//
// しくみ：ルール（engine.ts）は乱数の種と打った手だけで同じ対戦になるので、
// 種・両者のデッキ・最初の手札の交換・打った手の列を記録し、再生のときに同じ手をもう一度打つ（再生は main.ts の watchReplay）。
// カードの数字や効果が変わると同じ対戦にならないので、記録したときのカードのしるし（cardsHash）をのこし、
// 再生のとちゅうで打てない手が出たらそこで止める。
// 「みんなの対戦」は相手がいないので、CPU（つよい）同士の対戦をこの場で作って見せる（1時間ごとに入れかわる）。

import { chooseAction, chooseMulligan } from "./ai";
import { CARD_LIST, DECKS, LEADERS } from "./cards";
import {
	type Action,
	type Cls,
	card,
	Game,
	type Ref,
	type Side,
} from "./engine";
import { TIERS } from "./save";

export type ReplayKind = "rank" | "free" | "arena" | "story" | "cpu";

export interface Replay {
	v: 1;
	id: string;
	/** 対戦がおわった時刻 */
	at: number;
	kind: ReplayKind;
	/** 0＝画面の下側（手札が見える側）・1＝上側 */
	cls: [Cls, Cls];
	decks: [string[], string[]];
	names: [string, string];
	/** 名前の下に出すランクなど（なければ空） */
	ranks: [string, string];
	/** ストーリーの敵の絵（カードのID） */
	foe?: string;
	seed: number;
	first: Side;
	/** 最初の手札の交換（もどした手札の番号） */
	mull: [number[], number[]];
	acts: Action[];
	/** 下側がこうさんしておわった */
	resign?: boolean;
	winner: 0 | 1 | 2 | 3;
	turns: number;
	/** 記録したときのカードのしるし（いまとちがえば、同じ対戦にならないかもしれない） */
	cards: string;
	/** コードから読みこんだ（ほかの人の）リプレイ */
	shared?: boolean;
}

export const KIND_NAME: Record<ReplayKind, string> = {
	rank: "ランクマッチ",
	free: "フリー対戦",
	arena: "闘技場",
	story: "ストーリー",
	cpu: "CPU同士",
};

/** カードの数字と文のしるし（変わったらリプレイがずれるかもしれない） */
let hashMemo = "";
export const cardsHash = (): string => {
	if (hashMemo) return hashMemo;
	let h = 2166136261;
	for (const d of CARD_LIST) {
		const s = `${d.id}|${d.cost}|${d.atk ?? ""}|${d.hp ?? ""}|${d.text ?? ""}`;
		for (let i = 0; i < s.length; i++)
			h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	}
	hashMemo = (h >>> 0).toString(36);
	return hashMemo;
};

const newId = (): string =>
	`${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 4).toString(36)}`;

/** 対戦のはじめに作る記録（手は対戦しながら足す。おわったら saveMine） */
export const newReplay = (
	init: Pick<
		Replay,
		"kind" | "cls" | "decks" | "names" | "ranks" | "foe" | "seed" | "first"
	>,
): Replay => ({
	v: 1,
	id: newId(),
	at: Date.now(),
	...init,
	decks: [[...init.decks[0]], [...init.decks[1]]],
	mull: [[], []],
	acts: [],
	winner: 2,
	turns: 0,
	cards: cardsHash(),
});

// ───────── 保存 ─────────

const KEY = "hoshifuda:replays";
/** のこす自分の対戦の数（古いものから消える） */
export const MINE_MAX = 20;
/** 職業ごとの「みんなの対戦」の数 */
const CPU_PER_CLS = 3;
export const HOUR_MS = 60 * 60 * 1000;

interface Store {
	mine: Replay[];
	/** みんなの対戦（slot の1時間だけ） */
	slot: number;
	cpu: Partial<Record<Cls, Replay[]>>;
}

const loadStore = (): Store => {
	try {
		const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Store | null;
		if (s && Array.isArray(s.mine))
			return { mine: s.mine, slot: s.slot ?? 0, cpu: s.cpu ?? {} };
	} catch {
		// こわれていたら空から
	}
	return { mine: [], slot: 0, cpu: {} };
};

const saveStore = (s: Store): void => {
	try {
		localStorage.setItem(KEY, JSON.stringify(s));
	} catch {
		// いっぱいなら、みんなの対戦をすててもう一度
		try {
			localStorage.setItem(KEY, JSON.stringify({ ...s, cpu: {} }));
		} catch {
			// あきらめる
		}
	}
};

/** 自分の対戦（とコードから読みこんだリプレイ）を新しい順にのこす */
export const saveMine = (rp: Replay): void => {
	const s = loadStore();
	s.mine = [rp, ...s.mine.filter((x) => x.id !== rp.id)].slice(0, MINE_MAX);
	saveStore(s);
};

export const loadMine = (): Replay[] => loadStore().mine;

export const removeMine = (id: string): void => {
	const s = loadStore();
	s.mine = s.mine.filter((x) => x.id !== id);
	saveStore(s);
};

// ───────── 再生のたしかめ ─────────

const sameRef = (a?: Ref, b?: Ref): boolean =>
	(!a && !b) || (!!a && !!b && a.s === b.s && a.i === b.i);

/** 記録した手が、いまの盤面で打てるか（打てなければ、カードが変わってずれている） */
export const canApply = (g: Game, a: Action): boolean => {
	const hand = g.p[g.cur].hand;
	return g.legal().some((b) => {
		if (a.t !== b.t) return false;
		if (a.t === "play" && b.t === "play") {
			// legal() は同じカードを1つにまとめるので、手札の番号ではなく中身でくらべる
			const x = hand[a.h];
			const y = hand[b.h];
			return (
				!!x &&
				x.id === y.id &&
				x.cost === y.cost &&
				a.slot === b.slot &&
				sameRef(a.target, b.target)
			);
		}
		if (a.t === "attack" && b.t === "attack")
			return a.from === b.from && sameRef(a.to, b.to);
		if (a.t === "tension" && b.t === "tension")
			return sameRef(a.target, b.target);
		return true;
	});
};

// ───────── 共有コード ─────────

const CODE_HEAD = "HFR1.";

const pipe = async (
	bytes: Uint8Array,
	t: CompressionStream | DecompressionStream,
): Promise<Uint8Array> => {
	const out = new Response(
		new Blob([bytes as BlobPart]).stream().pipeThrough(t),
	);
	return new Uint8Array(await out.arrayBuffer());
};

/** リプレイを1行のコードにする（ほかの人にわたして読みこんでもらう） */
export const encodeReplay = async (rp: Replay): Promise<string> => {
	const { shared: _shared, ...rest } = rp;
	const raw = new TextEncoder().encode(JSON.stringify(rest));
	const z = await pipe(raw, new CompressionStream("deflate-raw"));
	let bin = "";
	for (const b of z) bin += String.fromCharCode(b);
	return (
		CODE_HEAD +
		btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
	);
};

const isInt = (x: unknown, lo: number, hi: number): x is number =>
	typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi;

const cleanRef = (x: unknown): Ref | null => {
	const r = x as Ref | undefined;
	return r && isInt(r.s, 0, 1) && isInt(r.i, -1, 5)
		? { s: r.s as Side, i: r.i }
		: null;
};

/** 手を、きまった形のものだけ作りなおす（コードは人からもらうので、中身を信じない） */
const cleanAct = (x: unknown): Action | null => {
	const a = x as Record<string, unknown> | undefined;
	if (!a || typeof a !== "object") return null;
	const target = a.target === undefined ? undefined : cleanRef(a.target);
	if (target === null) return null;
	switch (a.t) {
		case "end":
			return { t: "end" };
		case "seisui":
			return { t: "seisui" };
		case "tension":
			return { t: "tension", ...(target && { target }) };
		case "attack": {
			const to = cleanRef(a.to);
			return to && isInt(a.from, -1, 5)
				? { t: "attack", from: a.from, to }
				: null;
		}
		case "play": {
			if (!isInt(a.h, 0, 20)) return null;
			if (a.slot !== undefined && !isInt(a.slot, 0, 5)) return null;
			return {
				t: "play",
				h: a.h,
				...(a.slot !== undefined && { slot: a.slot as number }),
				...(target && { target }),
			};
		}
	}
	return null;
};

const isCls = (x: unknown): x is Cls => LEADERS.some((l) => l.cls === x);
const cleanDeck = (x: unknown): string[] | null => {
	if (!Array.isArray(x) || x.length > 60) return null;
	for (const id of x) {
		if (typeof id !== "string") return null;
		try {
			card(id);
		} catch {
			return null;
		}
	}
	return [...x] as string[];
};
const cleanMull = (x: unknown): number[] | null =>
	Array.isArray(x) && x.length <= 3 && x.every((i) => isInt(i, 0, 2))
		? [...new Set(x as number[])]
		: null;
const text = (x: unknown, n: number): string =>
	typeof x === "string" ? x.slice(0, n) : "";

/** 読みこんだものを、きまった形のリプレイに作りなおす（だめなら null） */
export const cleanReplay = (x: unknown): Replay | null => {
	const o = x as Record<string, unknown> | null;
	if (!o || typeof o !== "object" || o.v !== 1) return null;
	const cls = o.cls as unknown[];
	const decks = o.decks as unknown[];
	const names = o.names as unknown[];
	const ranks = o.ranks as unknown[];
	const mull = o.mull as unknown[];
	if (
		![cls, decks, names, mull].every((a) => Array.isArray(a) && a.length === 2)
	)
		return null;
	if (!isCls(cls[0]) || !isCls(cls[1])) return null;
	const d0 = cleanDeck(decks[0]);
	const d1 = cleanDeck(decks[1]);
	const m0 = cleanMull(mull[0]);
	const m1 = cleanMull(mull[1]);
	if (!d0 || !d1 || !m0 || !m1) return null;
	if (!Array.isArray(o.acts) || o.acts.length > 3000) return null;
	const acts: Action[] = [];
	for (const a of o.acts) {
		const c = cleanAct(a);
		if (!c) return null;
		acts.push(c);
	}
	if (!isInt(o.seed, 0, 2 ** 32 - 1) || !isInt(o.first, 0, 1)) return null;
	if (!isInt(o.winner, 0, 3)) return null;
	const kind = (Object.keys(KIND_NAME) as ReplayKind[]).find(
		(k) => k === o.kind,
	);
	if (!kind) return null;
	let foe: string | undefined;
	if (typeof o.foe === "string") {
		try {
			foe = card(o.foe).id;
		} catch {
			foe = undefined;
		}
	}
	return {
		v: 1,
		id: /^[a-z0-9]{1,24}$/.test(String(o.id)) ? String(o.id) : newId(),
		at: isInt(o.at, 0, 1e14) ? o.at : Date.now(),
		kind,
		cls: [cls[0], cls[1]],
		decks: [d0, d1],
		names: [text(names[0], 16) || "プレイヤー", text(names[1], 16) || "CPU"],
		ranks: [text(ranks?.[0], 20), text(ranks?.[1], 20)],
		...(foe && { foe }),
		seed: o.seed,
		first: o.first as Side,
		mull: [m0, m1],
		acts,
		...(o.resign === true && { resign: true }),
		winner: o.winner as Replay["winner"],
		turns: isInt(o.turns, 0, 999) ? o.turns : 0,
		cards: text(o.cards, 12),
	};
};

/** コードをリプレイにもどす（読めなければ null） */
export const decodeReplay = async (code: string): Promise<Replay | null> => {
	const c = code.trim();
	if (!c.startsWith(CODE_HEAD) || c.length > 200_000) return null;
	try {
		const bin = atob(
			c.slice(CODE_HEAD.length).replace(/-/g, "+").replace(/_/g, "/"),
		);
		const z = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
		const raw = await pipe(z, new DecompressionStream("deflate-raw"));
		if (raw.length > 400_000) return null;
		const rp = cleanReplay(JSON.parse(new TextDecoder().decode(raw)));
		if (!rp) return null;
		// 自分の対戦と区別する（「あなた」は読みこんだ人のことではない）
		rp.shared = true;
		if (rp.names[0] === "あなた") rp.names[0] = "プレイヤー";
		return rp;
	} catch {
		return null;
	}
};

// ───────── みんなの対戦（CPU同士） ─────────

const CPU_NAMES = [
	"名もなき旅人",
	"星を追う者",
	"夜ふかしの札使い",
	"通りすがりの勇者",
	"札の求道者",
	"うわさの新人",
	"山札の番人",
	"酒場の常連",
	"流れの決闘者",
	"星札の研究家",
];

const pickOf = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** CPU（つよい）同士で1戦して記録する。下側が cls */
export const simReplay = (cls: Cls): Replay => {
	const opp = pickOf(LEADERS.filter((l) => l.cls !== cls)).cls;
	const seed = (Math.random() * 2 ** 32) >>> 0;
	const g = new Game(cls, DECKS[cls], opp, DECKS[opp], seed);
	// 演出の出来事はいらない（試算とおなじく記録をへらす。結果はかわらない）
	g.quiet = true;
	g.setup();
	const n0 = pickOf(CPU_NAMES);
	const rp = newReplay({
		kind: "cpu",
		cls: [cls, opp],
		decks: [DECKS[cls], DECKS[opp]],
		names: [n0, pickOf(CPU_NAMES.filter((n) => n !== n0))],
		// 上のランクほどよく出るわけではなく、見た目のにぎやかし
		ranks: [pickOf(TIERS.slice(3)).name, pickOf(TIERS.slice(3)).name],
		seed,
		first: g.first,
	});
	// 交換の順は本番（main.ts の startMatch）とおなじ：上側→下側
	for (const s of [1, 0] as Side[]) {
		rp.mull[s] = chooseMulligan(g, s);
		g.mulligan(s, [...rp.mull[s]]);
	}
	g.start();
	for (let n = 0; g.winner === null && n < 3000; n++) {
		const a = structuredClone(chooseAction(g, 2));
		rp.acts.push(a);
		g.apply(a);
	}
	rp.winner = g.winner ?? 2;
	rp.turns = Math.ceil(g.turn / 2);
	rp.at = Date.now();
	return rp;
};

export const slotNow = (): number => Math.floor(Date.now() / HOUR_MS);

/** その職業の「みんなの対戦」。この1時間のぶんがまだなければ null（makeCpu で作る） */
export const cpuReplays = (cls: Cls): Replay[] | null => {
	const s = loadStore();
	if (s.slot !== slotNow()) return null;
	const list = s.cpu[cls];
	return list && list.length >= CPU_PER_CLS ? list : null;
};

/** 「みんなの対戦」を1戦ずつ作ってためる（作りおわったら true） */
export const makeCpu = (cls: Cls): boolean => {
	const s = loadStore();
	if (s.slot !== slotNow()) {
		s.slot = slotNow();
		s.cpu = {};
	}
	const list = s.cpu[cls] ?? [];
	if (list.length < CPU_PER_CLS) list.push(simReplay(cls));
	s.cpu[cls] = list;
	saveStore(s);
	return list.length >= CPU_PER_CLS;
};
