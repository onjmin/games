// いざないの闘技場（ライバルズのドラフト。MTG のリミテッドのように、その場でえらんだカードで戦う）
//
// - 参加費 300G。3つの職業から1つえらぶ。
// - 扉を6つ通り、1つの扉で5回、3枚から1枚をえらぶ（30枚のデッキになる）。
//   最初の「旅立ちの扉」と最後の「決意の扉」はえらべない。あいだの4つは3つの扉から1つえらぶ。
// - 持っていないカードも使える。同じカードを何枚入れてもいい。
// - 10勝か3敗でおわり。とちゅうでやめても、おわる（リタイア）まで記録はのこる。
// - 勝った数で、パックの無料チケットとゴールドがもらえる（ライバルズのメダルは星札にないので、1枚6Gとしてゴールドに足した）。
// - ライバルズでは相手もほかの闘技場の人だった。星札はCPUが同じやり方でデッキを作る。

import { leaderUrl } from "./art";
import { CARDS, KIN, LEADERS, leaderOf } from "./cards";
import { type CardDef, type Cls, card } from "./engine";
import { gi } from "./icons";
import {
	alchemyOk,
	collectible,
	type Profile,
	rewardGifts,
	sendGifts,
} from "./save";
import { se } from "./sound";
import { bigCardHtml, esc } from "./view";
import { openCardInfo } from "./wiki";

export const ARENA_PRICE = 300;
export const ARENA_WINS = 10;
export const ARENA_LOSSES = 3;
const DOORS = 6;
const PER_DOOR = 5;
export const ARENA_SIZE = DOORS * PER_DOOR;

/** 勝った数ごとの報酬（パックの無料チケット・ゴールド）。ライバルズの表から作った */
export const ARENA_REWARD: { packs: number; gold: number }[] = [
	{ packs: 1, gold: 10 },
	{ packs: 1, gold: 20 },
	{ packs: 1, gold: 40 },
	{ packs: 1, gold: 80 },
	{ packs: 1, gold: 130 },
	{ packs: 1, gold: 170 },
	{ packs: 1, gold: 260 },
	{ packs: 1, gold: 300 },
	{ packs: 1, gold: 370 },
	{ packs: 1, gold: 660 },
	{ packs: 2, gold: 890 },
];

export type DoorKind =
	| "start"
	| "travel"
	| "small"
	| "big"
	| "mp1"
	| "mp2"
	| "mp3"
	| "cls"
	| "weapon"
	| "kin"
	| "joy"
	| "happy"
	| "brave"
	| "moshas"
	| "end";

export interface Door {
	kind: DoorKind;
	/** 系統の扉の系統 */
	kin?: string;
}

export interface ArenaRun {
	clsOpts: Cls[];
	cls: Cls | null;
	picks: string[];
	/** いまの扉（null なら扉をえらぶところ） */
	door: Door | null;
	doorOpts: Door[] | null;
	/** いま出ている3枚 */
	offer: string[] | null;
	wins: number;
	losses: number;
	/** 対戦のとちゅう（ページを閉じたら負けにする） */
	playing?: boolean;
}

export const DOOR_INFO: Record<DoorKind, { name: string; desc: string }> = {
	start: { name: "旅立ちの扉", desc: "なんでも出る" },
	travel: { name: "旅の扉", desc: "なんでも出る" },
	small: { name: "小さな扉", desc: "コスト4以下のカード" },
	big: { name: "大きな扉", desc: "コスト5以上のカード" },
	mp1: { name: "MP1の扉", desc: "コスト1のカード" },
	mp2: { name: "MP2の扉", desc: "コスト2のカード" },
	mp3: { name: "MP3の扉", desc: "コスト3のカード" },
	cls: { name: "職業の扉", desc: "自分の職業のカード" },
	weapon: { name: "武器と特技の扉", desc: "武器と特技" },
	kin: { name: "系統の扉", desc: "1つの系統のユニット" },
	joy: { name: "よろこびの扉", desc: "5回目はスーパーレア" },
	happy: { name: "しあわせの扉", desc: "5回目はレジェンドレア" },
	brave: { name: "勇気の扉", desc: "カードは伏せてある。スーパーレア以上" },
	moshas: { name: "モシャスの扉", desc: "もうえらんだカードのコピー" },
	end: { name: "決意の扉", desc: "なんでも出る" },
};

const doorName = (d: Door): string =>
	d.kind === "kin" && d.kin
		? `${KIN[d.kin]?.name ?? ""}の扉`
		: DOOR_INFO[d.kind].name;

/** 1枚ごとのレアリティ（闘技場はパックより少し高い） */
const RARITY_W: [NonNullable<CardDef["rarity"]>, number][] = [
	["N", 0.55],
	["R", 0.3],
	["SR", 0.11],
	["LR", 0.04],
];

const pickOne = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

/** 職業 cls で使えるカード */
const poolOf = (cls: Cls): CardDef[] =>
	collectible().filter(
		(d) => alchemyOk(d) && (d.cls === cls || d.cls === "neutral"),
	);

const fits = (d: CardDef, door: Door, cls: Cls): boolean => {
	switch (door.kind) {
		case "small":
			return d.cost <= 4;
		case "big":
			return d.cost >= 5;
		case "mp1":
			return d.cost === 1;
		case "mp2":
			return d.cost === 2;
		case "mp3":
			return d.cost === 3;
		case "cls":
			return d.cls === cls;
		case "weapon":
			return d.type === "weapon" || d.type === "spell";
		case "kin":
			return d.type === "unit" && d.kin === door.kin;
		default:
			return true;
	}
};

const rollRarity = (door: Door, n: number) => {
	if (door.kind === "joy" && n === PER_DOOR - 1) return "SR";
	if (door.kind === "happy" && n === PER_DOOR - 1) return "LR";
	if (door.kind === "brave") return Math.random() < 0.25 ? "LR" : "SR";
	let r = Math.random();
	for (const [k, w] of RARITY_W) {
		r -= w;
		if (r < 0) return k;
	}
	return "N";
};

/** 扉 door の n 回目（0〜4）に出る3枚 */
const makeOffer = (
	cls: Cls,
	door: Door,
	n: number,
	picks: string[],
): string[] => {
	if (door.kind === "moshas" && picks.length) {
		const have = [...new Set(picks)];
		const out: string[] = [];
		while (out.length < 3)
			out.push(
				have.length >= 3
					? pickOne(have.filter((id) => !out.includes(id)))
					: pickOne(have),
			);
		return out;
	}
	const pool = poolOf(cls);
	const out: string[] = [];
	for (let k = 0; k < 3; k++) {
		const r = rollRarity(door, n);
		const ok = (d: CardDef) => !out.includes(d.id) && fits(d, door, cls);
		const cands =
			[
				pool.filter((d) => ok(d) && d.rarity === r),
				pool.filter(ok),
				pool.filter((d) => !out.includes(d.id) && d.rarity === r),
				pool,
			].find((a) => a.length) ?? pool;
		out.push(pickOne(cands).id);
	}
	return out;
};

/** 系統の扉に出せる系統（その職業で6枚以上あるもの） */
const kinsOf = (cls: Cls): string[] => {
	const n = new Map<string, number>();
	for (const d of poolOf(cls))
		if (d.type === "unit" && d.kin && d.kin !== "none")
			n.set(d.kin, (n.get(d.kin) ?? 0) + 1);
	return [...n].filter(([, c]) => c >= 6).map(([k]) => k);
};

/** あいだの扉のえらびかた（3つ） */
const doorChoices = (cls: Cls, picks: string[]): Door[] => {
	const common: DoorKind[] = [
		"travel",
		"small",
		"big",
		"mp1",
		"mp2",
		"mp3",
		"cls",
		"weapon",
	];
	const rare: DoorKind[] = ["joy", "happy", "brave"];
	if (picks.length >= PER_DOOR) rare.push("moshas");
	const kins = kinsOf(cls);
	if (kins.length) common.push("kin");
	const out: Door[] = [];
	while (out.length < 3) {
		const kind = Math.random() < 0.22 ? pickOne(rare) : pickOne(common);
		if (out.some((d) => d.kind === kind)) continue;
		out.push(kind === "kin" ? { kind, kin: pickOne(kins) } : { kind });
	}
	return out;
};

/** 扉を決めて最初の3枚を出す */
const enterDoor = (run: ArenaRun, door: Door) => {
	run.door = door;
	run.doorOpts = null;
	run.offer = makeOffer(run.cls as Cls, door, 0, run.picks);
};

/** つぎの扉へ（最初と最後はえらべない） */
const nextDoor = (run: ArenaRun) => {
	const k = run.picks.length / PER_DOOR;
	run.door = null;
	run.offer = null;
	if (run.picks.length >= ARENA_SIZE) return;
	if (k === 0) enterDoor(run, { kind: "start" });
	else if (k === DOORS - 1) enterDoor(run, { kind: "end" });
	else run.doorOpts = doorChoices(run.cls as Cls, run.picks);
};

export const newRun = (): ArenaRun => {
	const all = LEADERS.map((l) => l.cls).sort(() => Math.random() - 0.5);
	return {
		clsOpts: all.slice(0, 3),
		cls: null,
		picks: [],
		door: null,
		doorOpts: null,
		offer: null,
		wins: 0,
		losses: 0,
	};
};

/**
 * 消えたカードが闘技場の記録に残っていたら直す（カードを消したあとの古いセーブ）。
 * 選んだカードは、同じ職業で出るカードにとりかえる。出ている3枚に消えたカードがあれば出しなおす
 */
const repairRun = (run: ArenaRun): boolean => {
	if (!run.cls) return false;
	const cls = run.cls;
	const ok = (id: string) => !!CARDS[id];
	let fixed = false;
	run.picks = run.picks.map((id) => {
		if (ok(id)) return id;
		fixed = true;
		return makeOffer(cls, { kind: "start" }, 0, run.picks)[0];
	});
	if (run.offer?.some((id) => !ok(id)) && run.door) {
		run.offer = makeOffer(
			cls,
			run.door,
			run.picks.length % PER_DOOR,
			run.picks,
		);
		fixed = true;
	}
	return fixed;
};

const chooseCls = (run: ArenaRun, cls: Cls) => {
	run.cls = cls;
	nextDoor(run);
};

const choosePick = (run: ArenaRun, id: string) => {
	if (!run.door) return;
	run.picks.push(id);
	const n = run.picks.length % PER_DOOR;
	if (n === 0) nextDoor(run);
	else run.offer = makeOffer(run.cls as Cls, run.door, n, run.picks);
};

/** CPU のデッキ：同じ扉をくぐって、コストのつりあいとレアリティで3枚から1枚をえらぶ */
export const arenaCpu = (
	run: ArenaRun,
): { cls: Cls; deck: string[]; level: 1 | 2 } => {
	const cls = pickOne(LEADERS.map((l) => l.cls));
	const r: ArenaRun = { ...newRun(), cls, clsOpts: [cls] };
	nextDoor(r);
	const W = { N: 1, R: 1.5, SR: 2.2, LR: 3 };
	const want = (c: number) => (c <= 1 ? 4 : c <= 3 ? 7 : c <= 5 ? 5 : 3);
	while (r.picks.length < ARENA_SIZE) {
		if (r.doorOpts) enterDoor(r, pickOne(r.doorOpts));
		const offer = r.offer as string[];
		let best = offer[0];
		let bv = -Infinity;
		for (const id of offer) {
			const d = card(id);
			const c = Math.min(d.cost, 7);
			const have = r.picks.filter(
				(x) => Math.min(card(x).cost, 7) === c,
			).length;
			const v =
				W[d.rarity ?? "N"] +
				(d.type === "unit" ? 0.3 : 0) -
				Math.max(0, have - want(c)) * 0.6 +
				Math.random() * 0.3;
			if (v > bv) [best, bv] = [id, v];
		}
		choosePick(r, best);
	}
	return { cls, deck: r.picks, level: run.wins >= 3 ? 2 : 1 };
};

/** 対戦の結果を記録する。おわったら報酬をわたして run を消し、報酬を返す */
export const recordArena = (
	p: Profile,
	win: boolean,
): { packs: number; gold: number; wins: number; losses: number } | null => {
	const run = p.arena;
	if (!run) return null;
	if (win) run.wins++;
	else run.losses++;
	if (run.wins < ARENA_WINS && run.losses < ARENA_LOSSES) return null;
	return finishArena(p);
};

/** 対戦のとちゅうでページを閉じていたら負けにする */
export const staleArena = (
	p: Profile,
): ReturnType<typeof finishArena> | undefined => {
	if (!p.arena?.playing) return undefined;
	p.arena.playing = false;
	return recordArena(p, false) ?? undefined;
};

/** 闘技場をおえて報酬をわたす */
export const finishArena = (
	p: Profile,
): { packs: number; gold: number; wins: number; losses: number } | null => {
	const run = p.arena;
	if (!run) return null;
	const rw = ARENA_REWARD[Math.min(run.wins, ARENA_WINS)];
	sendGifts(
		p,
		`闘技場 ${run.wins}勝${run.losses}敗`,
		rewardGifts(rw.gold, { base: rw.packs }),
	);
	p.arena = null;
	p.arenaBest = Math.max(p.arenaBest ?? 0, run.wins);
	return { ...rw, wins: run.wins, losses: run.losses };
};

const COST_MAX = 7;
const curveHtml = (ids: string[]): string => {
	const n = Array.from({ length: COST_MAX + 1 }, () => 0);
	for (const id of ids) n[Math.min(card(id).cost, COST_MAX)]++;
	const top = Math.max(1, ...n);
	return `<div class="ar-curve">${n
		.map(
			(c, i) =>
				`<span><i style="height:${(c / top) * 100}%"></i><b>${c || ""}</b><small>${i === COST_MAX ? `${i}+` : i}</small></span>`,
		)
		.join("")}</div>`;
};

const recordHtml = (run: ArenaRun): string =>
	`<div class="ar-record"><span class="ar-wins">${Array.from({ length: ARENA_WINS }, (_, k) => `<i class="${k < run.wins ? "on" : ""}">★</i>`).join("")}</span><span class="ar-loss">${Array.from({ length: ARENA_LOSSES }, (_, k) => `<i class="${k < run.losses ? "on" : ""}">✕</i>`).join("")}</span></div>`;

/** 闘技場の画面 */
export const renderArena = (
	app: HTMLElement,
	prof: Profile,
	save: () => void,
	back: () => void,
	fight: () => void,
	result?: { packs: number; gold: number; wins: number; losses: number },
) => {
	let sure = false;
	let reveal: string | null = null;
	if (prof.arena && repairRun(prof.arena)) save();
	const draw = () => {
		const run = prof.arena;
		let body = "";
		if (result) {
			body = `<div class="ar-done">
				<h2>闘技場おわり</h2>
				<p class="ar-big">${result.wins}勝${result.losses}敗</p>
				<p>報酬：パックの無料チケット${result.packs}枚・${result.gold}G<br><small>ホームのプレゼントに届きました</small></p>
				<button class="big-btn" id="ok">OK</button>
			</div>`;
		} else if (!run) {
			body = `<div class="ar-intro">
				<p>3つの職業から1つをえらび、扉をくぐりながら3枚から1枚ずつカードをえらんで、30枚のデッキを作る。持っていないカードも使え、同じカードを何枚入れてもいい。</p>
				<p>${ARENA_WINS}勝するか${ARENA_LOSSES}敗するまで戦える（とちゅうでホームにもどってもつづきから遊べる）。勝った数で報酬がもらえる。</p>
				<table class="ar-table"><tr><th>勝ち</th>${ARENA_REWARD.map((_, i) => `<td>${i}</td>`).join("")}</tr><tr><th>チケット</th>${ARENA_REWARD.map((r) => `<td>${r.packs}</td>`).join("")}</tr><tr><th>G</th>${ARENA_REWARD.map((r) => `<td>${r.gold}</td>`).join("")}</tr></table>
				${prof.arenaBest ? `<p class="small">いちばんの記録：${prof.arenaBest}勝</p>` : ""}
				<button class="big-btn" id="join" ${prof.gold < ARENA_PRICE ? "disabled" : ""}>参加する<small>${ARENA_PRICE}G（持っているのは${prof.gold}G）</small></button>
			</div>`;
		} else if (!run.cls) {
			body = `<h3 class="ar-step">職業をえらんでください</h3>
			<div class="ar-cls">${run.clsOpts
				.map((c) => {
					const l = leaderOf(c);
					return `<button class="ar-leader" data-cls="${c}" style="--lc:${l.color}"><img src="${leaderUrl(c)}" alt=""><b>${l.job}</b><small>${esc(l.style)}</small></button>`;
				})
				.join("")}</div>`;
		} else if (run.picks.length < ARENA_SIZE) {
			const k = Math.floor(run.picks.length / PER_DOOR) + 1;
			if (run.doorOpts) {
				body = `<h3 class="ar-step">${k}つめの扉をえらんでください</h3>
				<div class="ar-doors">${run.doorOpts
					.map(
						(d, i) =>
							`<button class="ar-door d-${d.kind}" data-door="${i}"><span class="ar-door-ic">${gi("wooden-door")}</span><b>${esc(doorName(d))}</b><small>${esc(DOOR_INFO[d.kind].desc)}</small></button>`,
					)
					.join("")}</div>`;
			} else if (run.door && run.offer) {
				const brave = run.door.kind === "brave";
				body = `<h3 class="ar-step">${esc(doorName(run.door))}　${run.picks.length + 1}/${ARENA_SIZE}枚目<small>${esc(DOOR_INFO[run.door.kind].desc)}</small></h3>
				<div class="ar-offer">${run.offer
					.map((id, i) =>
						brave
							? `<button class="ar-card back" data-pick="${i}"><span class="ob-frame"></span><span class="ob-star">？</span></button>`
							: `<button class="ar-card" data-pick="${i}">${bigCardHtml(card(id))}</button>`,
					)
					.join("")}</div>
				${reveal ? `<p class="ar-reveal">えらんだカード：<b>${esc(card(reveal).name)}</b></p>` : ""}`;
			}
		} else {
			body = `${recordHtml(run)}
			<button class="big-btn" id="fight">対戦する<small>${leaderOf(run.cls).job}・${run.wins}勝${run.losses}敗</small></button>
			<button class="btn${sure ? " warn" : ""}" id="retire">${sure ? "本当にリタイアする" : "リタイア"}</button>`;
		}
		const deck =
			run?.cls && run.picks.length
				? `<div class="ar-deck"><p>デッキ ${run.picks.length}/${ARENA_SIZE}枚</p>${curveHtml(run.picks)}<div class="ar-list">${[
						...new Set(run.picks),
					]
						.sort((a, b) => card(a).cost - card(b).cost || a.localeCompare(b))
						.map((id) => {
							const n = run.picks.filter((x) => x === id).length;
							const d = card(id);
							return `<span class="ar-item r-${d.rarity ?? "N"}" data-info="${id}" role="button" tabindex="0"><i>${d.cost}</i>${esc(d.name)}${n > 1 ? `<b>×${n}</b>` : ""}</span>`;
						})
						.join("")}</div></div>`
				: "";
		app.innerHTML = `<div class="arena-page">
			<header class="shop-top">
				<button class="mini" id="back">◀ ホーム</button>
				<b class="ar-title">いざないの闘技場</b>
				<span class="money"><i class="coin-ic"></i><b>${prof.gold}</b>G</span>
			</header>
			${body}
			${deck}
		</div><div id="overlay"></div>`;
		const q = (s: string) => app.querySelector(s) as HTMLElement | null;
		const on = (s: string, f: () => void) => {
			const el = q(s);
			if (el) el.onclick = f;
		};
		on("#back", back);
		on("#ok", () => {
			result = undefined;
			draw();
		});
		on("#join", () => {
			if (prof.gold < ARENA_PRICE) return;
			prof.gold -= ARENA_PRICE;
			prof.arena = newRun();
			save();
			se.coin();
			draw();
		});
		app.querySelectorAll<HTMLElement>("[data-cls]").forEach((el) => {
			el.onclick = () => {
				if (!prof.arena) return;
				chooseCls(prof.arena, el.dataset.cls as Cls);
				save();
				se.pick();
				draw();
			};
		});
		app.querySelectorAll<HTMLElement>("[data-door]").forEach((el) => {
			el.onclick = () => {
				const r = prof.arena;
				if (!r?.doorOpts) return;
				enterDoor(r, r.doorOpts[Number(el.dataset.door)]);
				save();
				se.pick();
				draw();
			};
		});
		// 選んだカードの詳しい中身
		app.querySelectorAll<HTMLElement>("[data-info]").forEach((el) => {
			el.onclick = () => openCardInfo(el.dataset.info as string);
		});
		let flipping = false;
		app.querySelectorAll<HTMLElement>("[data-pick]").forEach((el) => {
			el.onclick = async () => {
				const r = prof.arena;
				if (!r?.offer || flipping) return;
				const id = r.offer[Number(el.dataset.pick)];
				const brave = r.door?.kind === "brave";
				reveal = brave ? id : null;
				if (brave) {
					// 勇気の扉：選んだカードだけめくって見せる
					flipping = true;
					for (const o of app.querySelectorAll<HTMLElement>("[data-pick]"))
						if (o !== el) o.classList.add("ar-dim");
					se.pick();
					await el.animate(
						[{ transform: "rotateY(0)" }, { transform: "rotateY(90deg)" }],
						{ duration: 180, easing: "ease-in", fill: "forwards" },
					).finished;
					el.classList.remove("back");
					el.innerHTML = bigCardHtml(card(id));
					const lr = card(id).rarity === "LR";
					(lr ? se.legend : se.buff)();
					el.classList.add(lr ? "ar-got-lr" : "ar-got");
					await el.animate(
						[
							{ transform: "rotateY(90deg)" },
							{ transform: "rotateY(0) scale(1.08)" },
							{ transform: "scale(1)" },
						],
						{ duration: 420, easing: "ease-out", fill: "forwards" },
					).finished;
					await new Promise((ok) => setTimeout(ok, 1100));
				}
				choosePick(r, id);
				save();
				if (!brave) se.pick();
				draw();
			};
		});
		on("#fight", () => {
			save();
			fight();
		});
		on("#retire", () => {
			if (!sure) {
				sure = true;
				return draw();
			}
			const rw = finishArena(prof);
			save();
			if (rw) result = rw;
			sure = false;
			draw();
		});
	};
	draw();
};
