// カードの見た目（対戦画面・図鑑・デッキ・カードパックでつかう）。
// 枠の色と右上の星はレアリティ（コモン＝鉄・星なし／レア＝銅・★／スーパーレア＝銀・★★／レジェンドレア＝金・★★★）、
// 名前の帯の色はリーダー（職業）の色。

import { artImg } from "./art";
import { CARD_LIST, CARD_POOLS, KIN, leaderOf } from "./cards";
import {
	type CardDef,
	card,
	KW_HELP,
	KW_ICON,
	KW_NAME,
	type Game,
	type Kw,
	type Side,
	type Unit,
} from "./engine";
import { gi } from "./icons";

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

const KW_RE = new RegExp(
	Object.values(KW_NAME)
		.sort((a, b) => b.length - a.length)
		.join("|"),
	"g",
);
/**
 * 効果の文（キーワードと「召喚時：」のような条件に色をつける）
 * 録画のカードは、条件とキーワードの名前だけだいだい色で、ほかは白い字
 */
export const richText = (kwList: Kw[], body: string): string => {
	const kw = (s: string) => `<b class="kw">${s}</b>`;
	const kws = kwList.map((k) => kw(KW_NAME[k])).join("・");
	const text = esc(body)
		.replace(
			/(^|。|／|（)([^：。／（）]{1,24})：/g,
			(_, a, b) => `${a}${kw(b)}：`,
		)
		.replace(/(<b class="kw">[^<]*<\/b>)|([^<]+)/g, (_, tag, plain) =>
			tag ? tag : (plain as string).replace(KW_RE, (m) => kw(m)),
		);
	return [kws, text].filter(Boolean).join("。") || "（効果なし）";
};
export const cardTextHtml = (d: CardDef): string =>
	richText(d.kw ?? [], d.text ?? "");

/**
 * スキルブーストでいま変わっている数字（skill は持ち主がテンションスキルを使った回数）。
 * 対戦の外（skill なし）では出さない。1回でも使っていれば緑
 */
const boostNow = (d: CardDef, skill?: number): string => {
	const s = skill === undefined ? "" : (d.boostNow?.(skill) ?? "");
	return s ? `（いま<b class="num${skill ? " up" : ""}">${esc(s)}</b>）` : "";
};

/** 手札のカードの、いまの場（だれの手札か） */
export type Live = [g: Game, s: Side];
const UP = (s: string): string => `\u0001${s}\u0002`;
/**
 * 効果の文の数字を、いまの数字にする（緑）。スキルブースト・場の条件（liveText）・特技ダメージ+N。
 * 「さらに○ダメージ」「+○ダメージ」は足すぶんの説明なので、特技ダメージ+N を足さない
 */
const nowBody = (d: CardDef, kw: Kw[], skill?: number, live?: Live): string => {
	let text = d.text ?? "";
	if (skill && d.boostText) {
		const [from, to] = d.boostText(skill);
		text = text.replace(from, () => UP(to));
	}
	const swap = live && d.liveText?.(...live)?.swap;
	if (swap) text = text.replace(swap[0], () => UP(swap[1]));
	const pow = live && d.type === "spell" ? live[0].spellPower(live[1]) : 0;
	if (pow)
		text = text.replace(/(?<!さらに|\+|\d)(\d+)(?=ダメージ)/g, (_, n) =>
			UP(`${Number(n) + pow}`),
		);
	return richText(kw, text)
		.replaceAll("\u0001", '<b class="num up">')
		.replaceAll("\u0002", "</b>");
};
/** 文のうしろの「（いま…）」 */
const liveNow = (d: CardDef, live?: Live): string => {
	const s = live && d.liveText?.(...live)?.now;
	return s ? `（いま<b class="num up">${esc(s)}</b>）` : "";
};

/** 大きなカードの効果の文（長い文は字を小さくする） */
const bcText = (
	d: CardDef,
	html = cardTextHtml(d),
	len = cardText(d).length,
	now = "",
): string =>
	`<span class="bc-text${len + (now ? 6 : 0) > 44 ? " long" : ""}">${html}${now}</span>`;

export const typeName = (d: CardDef) =>
	d.building
		? "建物"
		: d.type === "unit"
			? "ユニット"
			: d.type === "spell"
				? "特技"
				: "武器";

/** 種別のしぼりこみ（図鑑・デッキ）。カードにある種別だけを出す */
export const KINDS = ["ユニット", "特技", "武器", "建物"];
export const kindsIn = (list: CardDef[]): string[] =>
	KINDS.filter((k) => list.some((d) => typeName(d) === k));

export const clsColor = (d: CardDef) =>
	d.cls === "neutral" ? "#9aa0b4" : leaderOf(d.cls).color;

export const clsName = (d: CardDef) =>
	d.cls === "neutral" ? "共通" : leaderOf(d.cls).job;

const RAR_LABEL = { N: "C", R: "R", SR: "SR", LR: "LR" } as const;
const STARS = { N: 0, R: 1, SR: 2, LR: 3 } as const;
/** レアリティの星（コモンは出さない） */
const starsHtml = (r: keyof typeof STARS): string =>
	STARS[r]
		? `<span class="c-stars" title="${RAR_LABEL[r]}">${"★".repeat(STARS[r])}</span>`
		: "";

const statsHtml = (d: CardDef, skill = 0): string =>
	d.type === "unit"
		? `<span class="c-atk${skill && d.boostAtk ? " up" : ""}">${(d.atk ?? 0) + skill * (d.boostAtk ?? 0)}</span><span class="c-hp">${d.hp}</span>`
		: d.type === "weapon"
			? `<span class="c-atk">${d.atk}</span><span class="c-dur">${d.dur}</span>`
			: "";

/** 手札・図鑑・デッキのカード（skill は対戦中、持ち主がテンションスキルを使った回数） */
export const cardHtml = (
	d: CardDef,
	cost = d.cost,
	extra = "",
	attrs = "",
	skill?: number,
): string => {
	const r = d.rarity ?? "N";
	return `<div class="card t-${d.type} r-${r}${d.legend ? " legend" : ""} ${extra}" style="--cc:${clsColor(d)}" ${attrs}>
		<span class="c-art">${artImg(d.id, "c-img")}</span>
		<span class="c-cost${cost < d.cost ? " down" : cost > d.cost ? " up" : ""}">${cost}</span>
		${starsHtml(r)}
		<span class="c-name">${esc(d.name)}</span>
		${statsHtml(d, skill)}
	</div>`;
};

/** 大きなカードの名前の下の行（職業・レアリティ） */
const bcTypeHtml = (d: CardDef): string => {
	const r = d.rarity ?? "N";
	return `<span class="bc-type">${clsName(d)}${d.rarity ? `・<b class="rt rt-${r}">${RAR_LABEL[r]}</b>` : ""}</span>`;
};

/** 大きなカードの下の種別の札。武器・特技・建物は種別、ユニットは系統があるときだけ「○○系」（クッキー☆は「○○族」） */
const kindName = (d: CardDef): string =>
	d.type !== "unit" || d.building
		? typeName(d)
		: d.kin && d.kin !== "none" && KIN[d.kin]
			? KIN[d.kin].name.endsWith("族")
				? KIN[d.kin].name
				: `${KIN[d.kin].name}系`
			: "";
const kindHtml = (d: CardDef): string => {
	const k = kindName(d);
	return k ? `<span class="bc-kind">${esc(k)}</span>` : "";
};

/** 大きなカード（相手の特技の見せ場・手札の拡大・開封） */
export const bigCardHtml = (
	d: CardDef,
	cost = d.cost,
	skill?: number,
	live?: Live,
): string => {
	const r = d.rarity ?? "N";
	return `<div class="card big t-${d.type} r-${r}${d.legend ? " legend" : ""}" style="--cc:${clsColor(d)}">
		<span class="bc-art">${artImg(d.id, "bc-img", !!d.legend)}</span>
		<span class="c-cost${cost < d.cost ? " down" : cost > d.cost ? " up" : ""}">${cost}</span>
		${starsHtml(r)}
		<span class="bc-name">${esc(d.name)}</span>
		${bcTypeHtml(d)}
		${bcText(d, nowBody(d, d.kw ?? [], skill, live), undefined, boostNow(d, skill) + liveNow(d, live))}
		${kindHtml(d)}
		${statsHtml(d, skill)}
	</div>`;
};

/** 効果の種類のアイコン（盤面のユニットにつける） */
export const EFFECT_MARKS: {
	icon: string;
	name: string;
	help: string;
	has: (d: CardDef) => boolean;
}[] = [
	{
		icon: gi("tombstone"),
		name: "死亡時",
		help: "倒れたときに効果が起きる",
		has: (d) => !!d.death,
	},
	{
		icon: gi("lightning-slashes"),
		name: "攻撃時",
		help: "攻撃するたびに効果が起きる（武器はリーダーが攻撃するたび）",
		has: (d) => !!d.onAttack || !!d.afterAttack,
	},
	{
		icon: gi("infinity"),
		name: "常在",
		help: "場にいるあいだ、ターン終了時や特技を使ったときなどに効果が起きる",
		has: (d) =>
			!!(
				d.turnEnd ||
				d.turnStart ||
				d.anyTurnEnd ||
				d.onSpell ||
				d.allySummon ||
				d.leaderHurt ||
				d.hurt ||
				d.tax
			),
	},
	{
		icon: gi("night-sleep"),
		name: "深い眠り",
		help: "条件がそろうまで攻撃できない",
		has: (d) => !!d.calm || !!d.needFacing,
	},
	{
		icon: gi("crystal-ball"),
		name: "特技ダメージ+",
		help: "場にいる間、自分の特技で与えるダメージが増える",
		has: (d) => !!d.spellPower,
	},
	{
		icon: gi("fog"),
		name: "効果の対象にならない",
		help: "特技や効果でえらぶ相手にならない（ランダムや全体の効果は受ける）",
		has: (d) => !!d.elusive,
	},
	{
		icon: gi("bow-arrow"),
		name: "後列から反撃なし",
		help: "後列から攻撃すると反撃を受けない",
		has: (d) => !!d.backShot,
	},
	{
		icon: gi("magic-shield"),
		name: "戦闘以外のダメージを受けない",
		help: "攻撃と反撃のダメージだけ受ける（特技・効果・毒のダメージは受けない）",
		has: (d) => !!d.combatOnly,
	},
	{
		icon: gi("broken-shield"),
		name: "受けるダメージ2倍",
		help: "受けるダメージが2倍になる",
		has: (d) => !!d.vuln,
	},
	{
		icon: gi("cancel"),
		name: "攻撃できない",
		help: "このユニットは攻撃できない",
		has: (d) => !!d.noAttack,
	},
	{
		icon: gi("shield-impact"),
		name: "攻撃されたとき",
		help: "攻撃されたとき（生きていれば）に効果が起きる",
		has: (d) => !!d.attacked,
	},
	{
		icon: gi("surrounded-shield"),
		name: "守り",
		help: "場にいる間、条件にあう味方が受けるダメージを減らす",
		has: (d) => !!d.shield,
	},
	{
		icon: gi("health-decrease"),
		name: "回復が毒",
		help: "場にいる間、おたがいの回復は、回復するはずだった数のダメージになる",
		has: (d) => !!d.healHurts,
	},
	{
		icon: gi("magnet"),
		name: "特技よせ",
		help: "相手の特技が味方ユニットをねらうと、かわりにこのユニットがねらわれる",
		has: (d) => !!d.magnet,
	},
	{
		icon: gi("targeted"),
		name: "特技でねらわれたとき",
		help: "相手の特技でねらわれたときに効果が起きる",
		has: (d) => !!d.spellHit,
	},
	{
		icon: gi("flame"),
		name: "テンションリンク",
		help: "場にいる間、味方リーダーのテンションが上がるたびに効果が起きる",
		has: (d) => !!d.tensionLink,
	},
	{
		icon: gi("vortex"),
		name: "スキルリンク",
		help: "場にいる間、味方リーダーがテンションスキルを使うたびに効果が起きる",
		has: (d) => !!d.skillLink,
	},
	{
		icon: gi("house"),
		name: "建物",
		help: "マスを使うが攻撃しない。攻撃も、ほとんどの効果も受けない。ブロック・ウォールにならない。自分のターン終了時に耐久値が1へる",
		has: (d) => !!d.building,
	},
];

const mark = (icon: string, name: string, cls: string): string =>
	`<i class="mk ${cls}" title="${name}" aria-label="${name}">${icon}</i>`;

/** 盤面のユニットのアイコン（キーワードと、死亡時・攻撃時・常在の効果） */
export const unitMarksHtml = (d: CardDef, u: Unit): string =>
	u.silenced
		? ""
		: [
				...u.kw.map((k) => mark(KW_ICON[k], KW_NAME[k], `mk-${k}`)),
				...EFFECT_MARKS.filter((e) => e.has(d)).map((e) =>
					mark(e.icon, e.name, "mk-fx"),
				),
			].join("");

/** 説明や図鑑に出すアイコン（盤面と同じ色） */
export const kwIcon = (k: Kw): string =>
	`<i class="kw-ic mk-${k}">${KW_ICON[k]}</i>`;
export const fxIcon = (e: (typeof EFFECT_MARKS)[number]): string =>
	`<i class="kw-ic mk-fx">${e.icon}</i>`;

const kwHelp = (k: Kw): string =>
	`<p><b>${kwIcon(k)} ${KW_NAME[k]}</b>${esc(KW_HELP[k])}</p>`;
const fxHelp = (d: CardDef): string =>
	EFFECT_MARKS.filter((e) => e.has(d))
		.map((e) => `<p><b>${fxIcon(e)} ${e.name}</b>${esc(e.help)}</p>`)
		.join("");

/** 場のユニットの詳しい中身（タップで出す）：今の攻撃・体力のカードと、状態・キーワードの説明 */
export const unitPeekHtml = (
	d: CardDef,
	u: Unit,
	enemy: boolean,
	skill?: number,
): string => {
	const r = d.rarity ?? "N";
	const kw = u.silenced ? [] : u.kw;
	const text = u.silenced
		? "（封印されている）"
		: [kw.map((k) => KW_NAME[k]).join("・"), d.text].filter(Boolean).join("。");
	const st = [
		enemy ? "相手" : "味方",
		u.frozen ? "攻撃不能" : "",
		u.asleep ? "眠り" : "",
		u.doomAt !== undefined ? "死相（次の自分のターンの終わりに倒れる）" : "",
		u.vuln && !u.silenced ? "受けるダメージ2倍" : "",
		u.silenced ? "封印" : "",
		u.poisoned ? "毒状態" : "",
		u.sick && !kw.includes("haste") ? "出たばかり" : "",
	]
		.filter(Boolean)
		.map((x) => `<i>${x}</i>`)
		.join("");
	const base =
		u.atk !== d.atk || u.maxHp !== d.hp
			? `<p class="pk-base">元の攻撃${d.atk ?? 0}・体力${d.hp ?? 0}</p>`
			: "";
	const helps = kw.map(kwHelp).join("") + (u.silenced ? "" : fxHelp(d));
	const hpCls = u.hp < u.maxHp ? " hurt" : u.maxHp > (d.hp ?? 0) ? " up" : "";
	return `<div class="unit-peek">
		<div class="card big t-unit r-${r}${d.legend ? " legend" : ""}" style="--cc:${clsColor(d)}">
			<span class="bc-art">${artImg(d.id, "bc-img", !!d.legend)}</span>
			<span class="c-cost">${d.cost}</span>
			${starsHtml(r)}
			<span class="bc-name">${esc(d.name)}</span>
			${bcTypeHtml(d)}
			${bcText(d, u.silenced ? esc(text) : nowBody(d, kw, skill), text.length, u.silenced ? "" : boostNow(d, skill))}
			${kindHtml(d)}
			<span class="c-atk${u.atk > (d.atk ?? 0) ? " up" : u.atk < (d.atk ?? 0) ? " down" : ""}">${u.atk}</span>
			<span class="c-hp${hpCls}">${Math.max(0, u.hp)}</span>
		</div>
		<div class="pk-side">
			<div class="pk-st">${st}</div>
			<p class="pk-hp">体力 ${Math.max(0, u.hp)}／${u.maxHp}</p>
			${base}${helps}
		</div>
	</div>`;
};

/** 装備中の武器の中身（タップで出す）：今の攻撃・のこり回数のカードと、キーワードの説明 */
export const weaponPeekHtml = (
	d: CardDef,
	w: { atk: number; dur: number },
	enemy: boolean,
): string => {
	const r = d.rarity ?? "N";
	const base =
		w.atk !== d.atk || w.dur !== d.dur
			? `<p class="pk-base">元の攻撃${d.atk ?? 0}・耐久${d.dur ?? 0}</p>`
			: "";
	return `<div class="unit-peek">
		<div class="card big t-weapon r-${r}${d.legend ? " legend" : ""}" style="--cc:${clsColor(d)}">
			<span class="bc-art">${artImg(d.id, "bc-img", !!d.legend)}</span>
			<span class="c-cost">${d.cost}</span>
			${starsHtml(r)}
			<span class="bc-name">${esc(d.name)}</span>
			${bcTypeHtml(d)}
			${bcText(d)}
			${kindHtml(d)}
			<span class="c-atk${w.atk > (d.atk ?? 0) ? " up" : w.atk < (d.atk ?? 0) ? " down" : ""}">${w.atk}</span>
			<span class="c-dur">${w.dur}</span>
		</div>
		<div class="pk-side">
			<div class="pk-st"><i>${enemy ? "相手" : "味方"}の装備</i></div>
			<p class="pk-hp">のこり ${w.dur}回</p>
			${base}${kwHelpHtml(d)}${fxHelp(d)}
		</div>
	</div>`;
};

// ───────── カードのならべかえ（図鑑・デッキ。画面をまたいで同じえらび方をつかう） ─────────

export type SortKey = "cost" | "rarity" | "atk" | "hp" | "name";
const SORT_NAME: Record<SortKey, string> = {
	cost: "MP",
	rarity: "レア",
	atk: "攻撃",
	hp: "体力",
	name: "名前",
};
const RAR_RANK = { N: 0, R: 1, SR: 2, LR: 3 } as const;
/** 画面の選んだ条件（フィルタ・ならび）をこの端末にのこす。読めなければ def */
export const loadPref = <T>(name: string, def: T): T => {
	try {
		const s = localStorage.getItem(`hoshifuda:pref:${name}`);
		return s ? { ...def, ...JSON.parse(s) } : def;
	} catch {
		return def;
	}
};
export const savePref = (name: string, v: unknown): void => {
	try {
		localStorage.setItem(`hoshifuda:pref:${name}`, JSON.stringify(v));
	} catch {
		// のこせなくても動く
	}
};

export const cardSort: { key: SortKey; desc: boolean } = loadPref("sort", {
	key: "cost" as SortKey,
	desc: false,
});
if (!(cardSort.key in SORT_NAME)) cardSort.key = "cost";

const sortVal = (d: CardDef, k: SortKey): number =>
	k === "cost"
		? d.cost
		: k === "rarity"
			? RAR_RANK[d.rarity ?? "N"]
			: k === "atk"
				? (d.atk ?? -1)
				: k === "hp"
					? (d.hp ?? d.dur ?? -1)
					: 0;

/** えらんだ順でくらべる（同じならMP・レア・名前の昇順） */
export const compareCards = (a: CardDef, b: CardDef): number => {
	const { key, desc } = cardSort;
	const main =
		key === "name"
			? a.name.localeCompare(b.name, "ja")
			: sortVal(a, key) - sortVal(b, key);
	return (
		(desc ? -main : main) ||
		a.cost - b.cost ||
		sortVal(a, "rarity") - sortVal(b, "rarity") ||
		a.name.localeCompare(b.name, "ja")
	);
};

/** ならべかえのボタン（同じキーをもう一度おすと昇順・降順が入れかわる） */
export const sortBarHtml = (): string =>
	`<div class="sort-bar"><span>ならび</span>${(
		Object.keys(SORT_NAME) as SortKey[]
	)
		.map((k) => {
			const on = k === cardSort.key;
			return `<button class="sb${on ? " on" : ""}" data-sort="${k}">${SORT_NAME[k]}${on ? (cardSort.desc ? " ▼" : " ▲") : ""}</button>`;
		})
		.join("")}</div>`;

/** ならべかえのボタンをつなぐ */
export const bindSort = (root: HTMLElement, redraw: () => void): void => {
	for (const b of root.querySelectorAll<HTMLElement>("[data-sort]"))
		b.onclick = () => {
			const k = b.dataset.sort as SortKey;
			if (k === cardSort.key) cardSort.desc = !cardSort.desc;
			else {
				cardSort.key = k;
				// レア・攻撃・体力は高いほうから見たいことが多い
				cardSort.desc = k === "rarity" || k === "atk" || k === "hp";
			}
			savePref("sort", cardSort);
			redraw();
		};
};

/** カードのキーワードの説明（詳しい中身の横に出す） */
export const kwHelpHtml = (d: CardDef): string =>
	(d.kw ?? []).map(kwHelp).join("") + (d.type === "unit" ? fxHelp(d) : "");

/** 効果で参照するカード（効果の中のカードID・説明の「名前」）と、このカードを参照するカード */
let refMap: Map<string, Set<string>> | undefined;
const refsOf = (): Map<string, Set<string>> => {
	if (refMap) return refMap;
	const ids = new Set(CARD_LIST.map((c) => c.id));
	const names = CARD_LIST.map((c) => [c.name, c.id] as const)
		.filter(([n]) => n.length >= 2)
		.sort((a, b) => b[0].length - a[0].length);
	const out = new Map<string, Set<string>>();
	for (const c of CARD_LIST) {
		const s = new Set<string>();
		const src = [
			c.play,
			c.death,
			c.turnEnd,
			c.turnStart,
			c.anyTurnEnd,
			c.onAttack,
			c.onSpell,
		]
			.filter(Boolean)
			.map(String)
			.join("\n");
		for (const m of src.matchAll(/["'`]([\w-]+)["'`]/g))
			if (ids.has(m[1])) s.add(m[1]);
		// 説明に出てくるカード名（長い名前から。「人狼の遠吠え」の中の「人狼」は数えない）
		let text = c.text ?? "";
		// 「ランダムな道具」のように、まとめて渡すカード
		for (const [word, pool] of CARD_POOLS)
			if (text.includes(word)) for (const id of pool) s.add(id);
		for (const [name, id] of names)
			if (text.includes(name)) {
				s.add(id);
				text = text.split(name).join("\u0000");
			}
		s.delete(c.id);
		out.set(c.id, s);
	}
	refMap = out;
	return out;
};

/** 関連カード（このカードが出す・手札に加えるカード、このカードを出すカード） */
export const relatedOf = (d: CardDef): CardDef[] => {
	const refs = refsOf();
	const ids = new Set(refs.get(d.id));
	for (const [from, s] of refs) if (s.has(d.id)) ids.add(from);
	return [...ids].map((id) => card(id));
};

/** カード詳細の下に出す関連カードの列（data-rel でタッチを拾う） */
export const relatedHtml = (d: CardDef): string => {
	const rel = relatedOf(d);
	if (!rel.length) return "";
	return `<div class="rel-cards"><p class="rel-head">関連カード</p><div class="rel-list">${rel
		.map((r) => `<div class="rel-card" data-rel="${r.id}">${cardHtml(r)}</div>`)
		.join("")}</div></div>`;
};
