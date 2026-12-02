// 図鑑・ルール（ゲームの中の wiki）。カードの一覧は cards.ts から作るので、いつも中身と一致する。

import { leaderUrl } from "./art";
import { CARD_LIST, LEADERS, SKILLS } from "./cards";
import {
	type CardDef,
	KW_HELP,
	KW_NAME,
	type Kw,
	MAX_MANA,
	MAX_TENSION,
	START_HP,
	TURN_LIMIT,
} from "./engine";
import {
	CHARGE_MAX,
	PACK_PRICE,
	PACK_SIZE,
	RARITY_NAME,
	RARITY_ORDER,
	TIERS,
	WIN_GOLD,
} from "./save";
import {
	bindSort,
	cardHtml,
	cardText,
	clsColor,
	compareCards,
	esc,
	sortBarHtml,
	typeName,
} from "./view";

type Tab = "rule" | "field" | "kw" | "leader" | "cards" | "pack";
const TABS: [Tab, string][] = [
	["rule", "きほん"],
	["field", "盤面"],
	["kw", "キーワード"],
	["leader", "リーダー"],
	["cards", "カード"],
	["pack", "パック・ランク"],
];

const RULE = `
<h3>目的</h3>
<p>相手リーダーのHP（${START_HP}）を0にしたら勝ち。</p>
<h3>ターンの流れ</h3>
<ol>
<li>カードを1枚引く。MPが1増えて満タンになる（最大${MAX_MANA}）。</li>
<li>MPを払ってカードを使う。必要なMPはカードの左上の数字。</li>
<li>場のユニットで攻撃する。光っているユニットが攻撃できる。</li>
<li>「ターン終了」を押す。</li>
</ol>
<h3>カード</h3>
<ul>
<li><b>ユニット</b>：場に出して戦う。出したターンは攻撃できない。</li>
<li><b>特技</b>：1回使うとなくなる。</li>
<li><b>武器</b>：リーダーが持って、自分で攻撃できるようになる。</li>
</ul>
<p>攻撃すると、おたがいの攻撃力のぶんだけダメージを受ける。</p>
<h3>テンション</h3>
<p>1MPでためられる（1ターンに1回）。${MAX_TENSION}たまるとリーダーごとの強いスキルが使える。後攻は少したまった状態から始まる。</p>
<h3>そのほか</h3>
<ul>
<li>最初の手札は、1回だけ引き直せる。</li>
<li>山札がなくなると、引くたびにダメージを受ける。</li>
<li>${TURN_LIMIT}ターンで決着がつかなければ引き分け。</li>
</ul>`;

const FIELD = `
<h3>マス</h3>
<p>おたがいに前列3マス・後列3マス。</p>
<pre class="field-pic">
 相手 後列  [ ][ ][ ]
 相手 前列  [ ][ ][ ]
 ─────────────────
 自分 前列  [ ][ ][ ]
 自分 後列  [ ][ ][ ]
        左列 中列 右列</pre>
<h3>ブロック</h3>
<p>前列にユニットがいる列では、後列のユニットは攻撃されない。</p>
<h3>ウォール 🧱</h3>
<p>左・中・右の3列すべてにユニットがいると、リーダーは攻撃されない。</p>
<h3>におうだち</h3>
<p>前列ににおうだちのユニットがいると、相手はそのユニットしか攻撃できない。</p>
<p>ブロック・ウォール・におうだちが防ぐのは攻撃だけで、特技などの効果は届く。ねらい撃ちを持つユニットはすべて無視して攻撃できる。</p>`;

const PACK = () => `
<h3>レアリティ</h3>
<p>${RARITY_ORDER.map((r) => `<b class="rt rt-${r}">${r}</b> ${RARITY_NAME[r]}`).join("　")}</p>
<p>レジェンドレアのユニットを出すとカットインが入る。</p>
<h3>カードパック</h3>
<ul>
<li>1パック${PACK_SIZE}枚・${PACK_PRICE}G。6枚目はレア以上が出る。</li>
<li>1日1回、無料で1パック引ける。</li>
<li>レジェンドレアが出ないまま${CHARGE_MAX - 1}パック開けると、次のパックで必ず出る。</li>
<li>持てる数を超えたカードはゴールドになる。</li>
</ul>
<h3>ランクマッチ</h3>
<ul>
<li>${TIERS.map((t) => t.name).join("→")}の順に上がる。</li>
<li>勝つと星が増え、たまると段が上がる。負けると星が1つ減る。</li>
<li>ランクが上がると、ゴールドとパック券がもらえる。</li>
<li>上のランクほどCPUが強い。</li>
</ul>
<p>ゴールドは対戦に勝つともらえる（ランクマッチ${WIN_GOLD.rank}G・フリー対戦${WIN_GOLD.free}G）。</p>`;

/** カードの文に出てくる言葉（調べたいときに見る） */
const WORDS: [string, string][] = [
	["召喚時", "手札から出したとき"],
	["死亡時", "倒れたとき"],
	["攻撃時", "攻撃するたび"],
	["正面", "同じ列の敵ユニット（前列が先）"],
	["こおらせる", "次のターン、攻撃できなくする"],
	["封印", "キーワードと効果を消す"],
	["占い", "2つの効果のどちらかが起きる"],
	["ぬすむ", "相手の山札にあるカードのコピーを1枚もらう"],
	["うばう", "相手の手札のカードを1枚もらう"],
	["山札から出す", "MPを払わずに出す。召喚時の効果は起きない"],
	["道具", "商人のカードでもらえる安い特技"],
	["気功弾", "武闘家のカードでもらえる、敵1体に1ダメージの特技"],
];

const kwHtml = () =>
	`<h3>キーワード</h3><dl class="kw-list">${(Object.keys(KW_NAME) as Kw[])
		.map((k) => `<dt>${KW_NAME[k]}</dt><dd>${esc(KW_HELP[k])}</dd>`)
		.join("")}</dl>
	<h3>カードの言葉</h3><dl class="kw-list">${WORDS.map(([w, h]) => `<dt>${w}</dt><dd>${h}</dd>`).join("")}</dl>`;

const leaderHtml = () =>
	LEADERS.map(
		(l) => `<div class="wl" style="--lc:${l.color}">
		<div class="wl-head"><img src="${leaderUrl(l.cls)}" alt=""><b>${l.job} ${l.name}</b></div>
		<p>${esc(l.style)}</p>
		<p>テンションスキル「<b>${esc(SKILLS[l.cls].name)}</b>」：${esc(SKILLS[l.cls].text)}</p>
	</div>`,
	).join("");

const cardsHtml = (filter: string) => {
	const list = CARD_LIST.filter((c) =>
		filter === "token"
			? c.token
			: !c.token && (filter === "all" || c.cls === filter),
	).sort(compareCards);
	const btn = (v: string, label: string, color = "#9aa0b4") =>
		`<button class="chip${v === filter ? " on" : ""}" data-f="${v}" style="--lc:${color}">${label}</button>`;
	return `<div class="chips">
		${btn("all", "すべて")}
		${LEADERS.map((l) => btn(l.cls, l.job, l.color)).join("")}
		${btn("neutral", "共通")}
		${btn("token", "効果で出る")}
	</div>
	${sortBarHtml()}
	<p class="count">${list.length}種</p>
	<div class="wcards">${list.map((d) => row(d)).join("")}</div>`;
};

const row = (d: CardDef) => `<div class="wcard">
	${cardHtml(d)}
	<div class="wc-text">
		<b style="color:${clsColor(d)}">${esc(d.name)}</b>${d.rarity ? ` <b class="rt rt-${d.rarity}">${d.rarity}</b>` : ""}
		<small>${d.cost}MP ${typeName(d)}${d.type === "unit" ? ` ${d.atk}/${d.hp}` : d.type === "weapon" ? ` 攻撃${d.atk}・${d.dur}回` : ""}</small>
		<p>${esc(cardText(d) || "（効果なし）")}</p>
	</div>
</div>`;

export const renderWiki = (root: HTMLElement, onClose: () => void) => {
	let tab: Tab = "rule";
	let filter = "all";
	const draw = () => {
		const body =
			tab === "rule"
				? RULE
				: tab === "field"
					? FIELD
					: tab === "kw"
						? kwHtml()
						: tab === "leader"
							? leaderHtml()
							: tab === "pack"
								? PACK()
								: cardsHtml(filter);
		root.innerHTML = `<div class="wiki">
			<div class="wiki-head">
				<button class="mini" id="wclose">← 戻る</button>
				<h2>図鑑・ルール</h2>
			</div>
			<nav class="tabs">${TABS.map(([t, n]) => `<button class="tab${t === tab ? " on" : ""}" data-t="${t}">${n}</button>`).join("")}</nav>
			<div class="wiki-body">${body}</div>
		</div>`;
		root.querySelectorAll<HTMLElement>("[data-t]").forEach((b) => {
			b.onclick = () => {
				tab = b.dataset.t as Tab;
				draw();
			};
		});
		root.querySelectorAll<HTMLElement>("[data-f]").forEach((b) => {
			b.onclick = () => {
				filter = b.dataset.f as string;
				draw();
			};
		});
		bindSort(root, draw);
		(root.querySelector("#wclose") as HTMLElement).onclick = onClose;
	};
	draw();
};
