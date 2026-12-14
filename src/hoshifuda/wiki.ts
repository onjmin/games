// 図鑑・ルール（ゲームの中の wiki）。カードの一覧は cards.ts から作るので、いつも中身と一致する。

import { leaderUrl } from "./art";
import { CARD_LIST, LEADERS, SKILLS } from "./cards";
import {
	type CardDef,
	KW_HELP,
	KW_ICON,
	KW_NAME,
	type Kw,
	MAX_MANA,
	MAX_TENSION,
	START_HP,
	TURN_LIMIT,
} from "./engine";
import {
	CHARGE_MAX,
	CRAFT,
	DUST,
	PACK_PRICE,
	PACK_SIZE,
	PACKS,
	RARITY_LABEL,
	RARITY_NAME,
	RARITY_ORDER,
	TIERS,
	WIN_GOLD,
} from "./save";
import {
	bigCardHtml,
	bindSort,
	cardHtml,
	cardText,
	clsColor,
	clsName,
	compareCards,
	EFFECT_MARKS,
	esc,
	kwHelpHtml,
	relatedHtml,
	sortBarHtml,
	typeName,
} from "./view";
import { hasVoice, previewVoice } from "./voice";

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
<p>1MPでためられる（1ターンに1回）。${MAX_TENSION}たまるとリーダーごとの強いスキルが使える。後攻は手札が多く、テンションも少したまった状態から始まる。</p>
<h3>そのほか</h3>
<ul>
<li>最初の手札は、1回だけ引き直せる。</li>
<li>山札がなくなると、引くたびにダメージを受ける。</li>
<li>${TURN_LIMIT}ターンで決着がつかなければ引き分け。</li>
</ul>`;

const FIELD = `
<p>ユニットは、前列3マス・後列3マスのどこに出すかを選べる。置き方しだいで、仲間やリーダーを守れる。</p>
<pre class="field-pic">
 相手 後列  [ ][ ][ ]
 相手 前列  [ ][ ][ ]
 ─────────────────
 自分 前列  [ ][ ][ ]
 自分 後列  [ ][ ][ ]
        左列 中列 右列</pre>
<h3>前列が後列を守る</h3>
<p>前列にユニットがいると、その後ろのユニットは攻撃されない（ブロック）。弱いユニットや大事なユニットは後列に置くとよい。</p>
<h3>3列そろえてリーダーを守る 🧱</h3>
<p>左・中・右のどの列にもユニットがいると、リーダーは攻撃されない（ウォール）。</p>
<h3>におうだち</h3>
<p>前列ににおうだちのユニットがいると、相手はそのユニットから倒すしかない。</p>
<h3>守りが効かないもの</h3>
<p>守れるのは攻撃だけ。特技のダメージは後列にもリーダーにも届く。ねらい撃ちのユニットは、守りを無視して好きな相手を攻撃できる。</p>`;

const PACK = () => `
<h3>カードを集める</h3>
<p>対戦に勝つとゴールドがもらえる（ランクマッチ${WIN_GOLD.rank}G・フリー対戦${WIN_GOLD.free}G）。ゴールドでカードパックを買って、デッキを強くしていく。</p>
<ul>
<li>1パック${PACK_SIZE}枚で${PACK_PRICE}G。1枚はレア以上が入っている。</li>
<li>1日1回、無料で引ける。</li>
<li>レジェンドレアがしばらく出ないと、${CHARGE_MAX}パック目で必ず出る。</li>
</ul>
<h3>錬金石</h3>
<p>デッキ画面でカードをタッチすると、カードを分解して錬金石にしたり、錬金石でカードを生成したりできる。デッキに入れられる数をこえたカードは、上の錬金石のボタンからまとめて分解できる。</p>
<p>${RARITY_ORDER.map((r) => `<b class="rt rt-${r}">${RARITY_LABEL[r]}</b> 分解+${DUST[r]}・生成${CRAFT[r]}`).join("<br>")}</p>
<p>レアリティ：${RARITY_ORDER.map((r) => `<b class="rt rt-${r}">${RARITY_LABEL[r]}</b> ${RARITY_NAME[r]}`).join("　")}</p>
<h3>ランクマッチ</h3>
<p>勝つと星が増え、星がたまるとランクが上がる。連勝すると連勝ボーナスで星が多くもらえる（2連勝目から+1、4連勝目から+2）。負けると星が1つへる。${TIERS.map((t) => t.name).join("→")}の順に上がっていく。</p>
<p>ランクが上がるとゴールドとパック券がもらえる。上のランクほど相手のCPUは強くなる。</p>`;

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
		.map(
			(k) => `<dt>${KW_ICON[k]} ${KW_NAME[k]}</dt><dd>${esc(KW_HELP[k])}</dd>`,
		)
		.join("")}</dl>
	<h3>効果のアイコン</h3><p>場のユニットには、キーワードのほかに効果の種類のアイコンもつく。</p><dl class="kw-list">${EFFECT_MARKS.map((e) => `<dt>${e.icon} ${e.name}</dt><dd>${esc(e.help)}</dd>`).join("")}</dl>
	<h3>カードの言葉</h3><dl class="kw-list">${WORDS.map(([w, h]) => `<dt>${w}</dt><dd>${h}</dd>`).join("")}</dl>`;

const leaderHtml = () =>
	LEADERS.map(
		(l) => `<div class="wl" style="--lc:${l.color}">
		<div class="wl-head"><img src="${leaderUrl(l.cls)}" alt=""><b>${l.job} ${l.name}</b></div>
		<p>${esc(l.style)}</p>
		<p>テンションスキル「<b>${esc(SKILLS[l.cls].name)}</b>」：${esc(SKILLS[l.cls].text)}</p>
	</div>`,
	).join("");

/** pack：all か PACKS の kind（基本パックは set のないカード） */
const cardsHtml = (filter: string, pack: string) => {
	const list = CARD_LIST.filter(
		(c) =>
			(filter === "token"
				? c.token
				: !c.token && (filter === "all" || c.cls === filter)) &&
			(pack === "all" || (c.set ?? "base") === pack),
	).sort(compareCards);
	const btn = (v: string, label: string, color = "#9aa0b4") =>
		`<button class="chip${v === filter ? " on" : ""}" data-f="${v}" style="--lc:${color}">${label}</button>`;
	const pbtn = (v: string, label: string) =>
		`<button class="chip${v === pack ? " on" : ""}" data-p="${v}" style="--lc:#e8c15a">${label}</button>`;
	return `<div class="chips">
		${pbtn("all", "全パック")}
		${PACKS.map((p) => pbtn(p.kind, p.name)).join("")}
	</div>
	<div class="chips">
		${btn("all", "すべて")}
		${LEADERS.map((l) => btn(l.cls, l.job, l.color)).join("")}
		${btn("neutral", "共通")}
		${btn("token", "効果で出る")}
	</div>
	${sortBarHtml()}
	<p class="count">${list.length}種</p>
	<div class="wcards">${list.map((d) => row(d)).join("")}</div>`;
};

const row = (d: CardDef) => `<div class="wcard" data-id="${d.id}">
	${cardHtml(d)}
	<div class="wc-text">
		<b style="color:${clsColor(d)}">${esc(d.name)}</b>${d.rarity ? ` <b class="rt rt-${d.rarity}">${d.rarity}</b>` : ""}
		<small>${d.cost}MP ${typeName(d)}${d.type === "unit" ? ` ${d.atk}/${d.hp}` : d.type === "weapon" ? ` 攻撃${d.atk}・${d.dur}回` : ""}</small>
		<p>${esc(cardText(d) || "（効果なし）")}</p>
	</div>
</div>`;

/** カードをタッチしたときの詳しい表示 */
const detailHtml = (d: CardDef) => {
	const stat =
		d.type === "unit"
			? `攻撃${d.atk}・体力${d.hp}`
			: d.type === "weapon"
				? `攻撃${d.atk}・${d.dur}回`
				: "";
	const pack = PACKS.find((p) => p.kind === (d.set ?? "base"))?.name ?? "";
	return `<div class="op-detail wk-detail">
		<button class="dd-x" aria-label="閉じる">×</button>
		<div class="dd-main">
			<div class="dd-card">${bigCardHtml(d)}</div>
			<div class="pk-side">
				<div class="pk-st"><i>${clsName(d)}</i><i>${typeName(d)}</i><i>${RARITY_NAME[d.rarity ?? "N"]}</i></div>
				<p class="pk-hp">${d.cost}MP${stat ? `・${stat}` : ""}</p>
				<p>${esc(cardText(d) || "（効果なし）")}</p>
				<p class="wk-pack">${d.token ? "効果で出るカード" : `収録：${esc(pack)}`}</p>
				${kwHelpHtml(d)}
				${hasVoice(d.id) ? `<button class="mini wk-voice">▶ ボイス</button>` : ""}
			</div>
		</div>
		${relatedHtml(d)}
		<p class="dd-close">まわりをタッチで戻る</p>
	</div>`;
};

/** カードの詳しい表示を上に重ねる。関連カードをタッチすると、その詳しい表示をさらに重ねる */
export const openCardInfo = (id: string) => {
	const d = CARD_LIST.find((c) => c.id === id);
	if (!d) return;
	document.body.insertAdjacentHTML("beforeend", detailHtml(d));
	const ov = document.body.lastElementChild as HTMLElement;
	ov.onclick = (e) => {
		const t = e.target as HTMLElement;
		const rel = t.closest<HTMLElement>("[data-rel]");
		if (rel) openCardInfo(rel.dataset.rel as string);
		else if (t.closest(".wk-voice")) previewVoice(d.id);
		else if (t.closest(".dd-x") || !t.closest(".dd-card, .pk-side"))
			ov.remove();
	};
};

export const renderWiki = (root: HTMLElement, onClose: () => void) => {
	let tab: Tab = "rule";
	let filter = "all";
	let pack = "all";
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
								: cardsHtml(filter, pack);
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
		root.querySelectorAll<HTMLElement>("[data-p]").forEach((b) => {
			b.onclick = () => {
				pack = b.dataset.p as string;
				draw();
			};
		});
		root.querySelectorAll<HTMLElement>(".wcard[data-id]").forEach((el) => {
			el.onclick = () => {
				openCardInfo(el.dataset.id as string);
			};
		});
		bindSort(root, draw);
		(root.querySelector("#wclose") as HTMLElement).onclick = onClose;
	};
	draw();
};
