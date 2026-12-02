// 図鑑・ルール（ゲームの中の wiki）。カードの一覧は cards.ts から作るので、いつも中身と一致する。

import { leaderUrl } from "./art";
import { CARD_LIST, LEADERS, SKILLS } from "./cards";
import {
	type CardDef,
	HAND_MAX,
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
<h3>勝ち負け</h3>
<p>相手リーダーのHP（最初は${START_HP}）を0にすれば勝ち。${TURN_LIMIT}ターンで決着がつかなければ引き分け。</p>
<h3>デッキと手札</h3>
<ul>
<li>デッキは30枚。同じカードは2枚まで、レジェンドレアは1枚まで。</li>
<li>最初の手札は先攻3枚・後攻4枚。1回だけ好きな枚数を引き直せる（マリガン）。</li>
<li>自分のターンの最初に1枚引く。手札は${HAND_MAX}枚まで。</li>
<li>山札が切れると、引くたびに1、2、3…とダメージを受ける。</li>
</ul>
<h3>MP</h3>
<p>最大MPは1から始まり、自分のターンごとに1増えて全回復する（最大${MAX_MANA}）。カード左上の数字が必要なMP。</p>
<ul>
<li><b>このターン、MP+1</b>：そのターンだけ使えるMPが増える（金色の玉）。</li>
<li><b>最大MP+1</b>：最大MPがずっと1増える。増えたぶんは次のターンから使える。</li>
</ul>
<h3>テンション</h3>
<ul>
<li>1ターンに1回、1MPでテンションを1ためられる。</li>
<li>${MAX_TENSION}たまるとテンションスキルが使える（1ターンに1回）。MPは不要で、使うとテンションは0に戻る。ためたターンにそのまま使ってもよく、使ったあとにまたためてもよい。</li>
<li>後攻はテンション2から始まる。</li>
</ul>
<h3>カードの種類</h3>
<ul>
<li><b>ユニット</b>：マスに出して戦う。出したターンは攻撃できない。</li>
<li><b>特技</b>：使うと効果が起きてなくなる。</li>
<li><b>武器</b>：リーダーが装備して、1ターンに1回攻撃できる。右下は残りの回数。</li>
</ul>
<p>ユニットどうしは攻撃力のぶんだけダメージを与え合う。武器でユニットを攻撃すると、リーダーも反撃を受ける。</p>
<h3>効果の言葉</h3>
<ul>
<li><b>召喚時</b>：手札から出したとき</li>
<li><b>死亡時</b>：倒れたとき</li>
<li><b>自分のターン終了時</b>：自分のターンが終わるたび</li>
<li><b>攻撃時</b>：攻撃するたび</li>
<li><b>正面</b>：同じ列の敵ユニット（前列を優先）</li>
<li><b>こおらせる</b>：次の自分のターンに攻撃できない</li>
<li><b>封印</b>：キーワードと効果を消す</li>
<li><b>占い</b>：2つの効果のどちらかがランダムで起きる</li>
<li><b>自分が特技を使うたび</b>：特技を使って、その効果が終わったあと</li>
<li><b>山札から出す・手札から出す</b>：コストを払わずに出す。召喚時の効果は起きない</li>
<li><b>ぬすむ</b>：相手の山札のランダムなカード1枚のコピーを手札に加える</li>
<li><b>うばう</b>：相手の手札のカードを自分の手札に移す</li>
<li><b>道具</b>：商人のカードで手札に加わる安い特技（きずぐすり・鍛えの金床・火の実・守りの鈴）</li>
<li><b>気功弾</b>：武闘家のカードで手札に加わる、0コストで敵1体に1ダメージの特技</li>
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

const kwHtml = () =>
	`<dl class="kw-list">${(Object.keys(KW_NAME) as Kw[])
		.map((k) => `<dt>${KW_NAME[k]}</dt><dd>${esc(KW_HELP[k])}</dd>`)
		.join("")}</dl>`;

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
