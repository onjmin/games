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
	TURN_MS,
} from "./engine";
import { gi } from "./icons";
import {
	CHARGE_MAX,
	CRAFT,
	DUST,
	DUST_PREMIUM,
	GIFT_DAYS,
	LEGEND_PT,
	loadProfile,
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
	cardTextHtml,
	clsColor,
	clsName,
	compareCards,
	EFFECT_MARKS,
	esc,
	fxIcon,
	kindsIn,
	kwHelpHtml,
	kwIcon,
	loadPref,
	relatedHtml,
	savePref,
	sortBarHtml,
	typeName,
} from "./view";
import { hasVoice, previewVoice } from "./voice";

type Tab = "rule" | "field" | "kw" | "leader" | "cards" | "pack";
const TABS: [Tab, string][] = [
	["rule", "きほん"],
	["field", "盤面"],
	["kw", "キーワード能力"],
	["leader", "リーダー"],
	["cards", "カード"],
	["pack", "パック・ランク"],
];

const RULE = `
<h3>目的</h3>
<p>相手リーダーのHP（${START_HP}）を0にしたら勝ち。</p>
<h3>ターンの流れ</h3>
<ol>
<li>MPが1増えて満タンになる（最大${MAX_MANA}）。「ターン開始時」の効果が起きてから、カードを1枚引く。</li>
<li>MPを払ってカードを使う。必要なMPはカードの左上の数字。</li>
<li>場のユニットで攻撃する。光っているユニットが攻撃できる。</li>
<li>「ターン終了」を押す。</li>
</ol>
<h3>カード</h3>
<ul>
<li><b>ユニット</b>：場に出して戦う。出したターンは攻撃できない。</li>
<li><b>特技</b>：1回使うとなくなる。</li>
<li><b>武器</b>：リーダーが持って、自分で攻撃できるようになる。</li>
<li><b>建物</b>：ユニットのようにマスに置くが、攻撃しない。攻撃も、ほとんどの効果も受けない。ブロック・ウォールにならない。自分のターン終了時に耐久値（HP）が1へる。</li>
</ul>
<p>攻撃すると、おたがいの攻撃力のぶんだけダメージを受ける。</p>
<h3>テンション</h3>
<p>1MPでためられる（1ターンに1回）。${MAX_TENSION}たまるとリーダーごとの強いスキルが使える。スキルを使うとテンションは0にもどるが、またたまっていれば1ターンに何回でも使える。</p>
<ul>
<li><b>必殺技</b>：テンションが${MAX_TENSION}のときだけ使えるカード。使うとテンションが0になる。</li>
<li><b>おうえん</b>：使うとテンションが1たまる。</li>
<li><b>テンションリンク</b>：場にいる間、味方リーダーのテンションが上がるたびに効果が起きる。</li>
<li><b>スキルリンク</b>：場にいる間、味方リーダーがテンションスキルを使うたびに効果が起きる。</li>
<li><b>スキルブースト</b>：この対戦で自分がテンションスキルを使った回数だけ強くなる。「1回につき」は、使った1回ごと。対戦中は、手札のカードの数字にも出る。</li>
</ul>
<h3>先攻と後攻</h3>
<p>手札はどちらも3枚から。後攻はテンション2から始まり、「まほうのせいすい」を1回だけ使える（そのターンだけMP+1。最大MPをこえてもよい。カードではないので特技には数えない）。</p>
<h3>そのほか</h3>
<ul>
<li>最初の手札は、1回だけ引き直せる。</li>
<li>山札がなくなると、引くたびにダメージを受ける。</li>
<li>1ターンの持ち時間は${TURN_MS / 60000}分（演出の間は止まる）。のこり30秒になると自分の欄の上のふちにのこり時間のバーが出て、ターン終了ボタンが赤くなり、1秒ごとに時計の音が鳴る（のこり10秒からは大きく高くなる）。0になると「時間切れ」が出てターンが終わる。</li>
<li>おたがいのリーダーのHPが同時に0になったら、両者敗北（どちらの負けにもなる）。</li>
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
<h3>3列そろえてリーダーを守る <span class="wall-badge">${gi("brick-wall")}</span></h3>
<p>左・中・右のどの列にもユニットがいると、リーダーは攻撃されない（ウォール）。</p>
<h3>におうだち</h3>
<p>前列ににおうだちのユニットがいると、相手はそのユニットから倒すしかない。効いているあいだは、盤面で石垣にかこまれる。</p>
<h3>守りが効かないもの</h3>
<p>守れるのは攻撃だけ。特技のダメージは後列にもリーダーにも届く。ねらい撃ちのユニットは、守りを無視して好きな相手を攻撃できる。</p>
<p>ステルスのユニットと建物は、ブロックにもウォールにもならない。</p>`;

const PACK = () => `
<h3>カードを集める</h3>
<p>対戦に勝つとゴールドがもらえる（ランクマッチ${WIN_GOLD.rank}G・フリー対戦${WIN_GOLD.free}G）。ゴールドでカードパックを買って、デッキを強くしていく。</p>
<ul>
<li>1パック${PACK_SIZE}枚で${PACK_PRICE}G。1枚はレア以上が入っている。</li>
<li>1日1回、無料で引ける。</li>
<li>レジェンドレアが${CHARGE_MAX - 1}パック続けて出ないと、${CHARGE_MAX}パック目で必ず出る（パックの種類ごとに数える）。</li>
<li>ときどき光るカード（プレミアム）が出る。ふつうのカードとおなじように使え、分解すると錬金石が多くもらえる。生成はできない。</li>
</ul>
<h3>プレゼント</h3>
<p>ログインボーナス・ランクアップ・シーズン・ストーリーの初クリア・闘技場の報酬は、ホーム右上のプレゼントに届く。1つずつか「一括受け取り」でまとめて受け取る。受け取らないまま${GIFT_DAYS}日たつと消える。</p>
<h3>錬金石</h3>
<p>デッキ画面でカードをタッチすると、カードを分解して錬金石にしたり、錬金石でカードを生成したりできる。デッキに入れられる数をこえたカードは、上の錬金石のボタンからまとめて分解できる。</p>
<p>${RARITY_ORDER.map((r) => `<b class="rt rt-${r}">${RARITY_LABEL[r]}</b> 分解+${DUST[r]}（プレミアム+${DUST_PREMIUM[r]}）・生成${CRAFT[r]}`).join("<br>")}</p>
<p>レアリティ：${RARITY_ORDER.map((r) => `<b class="rt rt-${r}">${RARITY_LABEL[r]}</b> ${RARITY_NAME[r]}`).join("　")}</p>
<h3>ランクマッチ</h3>
<p>勝つと星が増え、星がたまると段が上がる（各ランク3段。${TIERS.slice(0, -1)
	.map((t) => `${t.name}は星${t.stars}つ`)
	.join("・")}）。${TIERS.map((t) => t.name).join("→")}の順に上がっていく。</p>
<ul>
<li>ブロンズ〜ゴールドでは、3連勝目から1勝ごとに連勝ボーナスで星+1。</li>
<li>負けると星が1つへる（ブロンズはへらない）。星がないときに負けても、段やランクは下がらない。</li>
<li>レジェンドは星のかわりにポイントで競う（はじめ${LEGEND_PT.start}pt・勝つと+${LEGEND_PT.win}・負けると-${LEGEND_PT.lose}）。</li>
<li>シーズンは1か月ごと（1日0:00〜月末23:59）。新しいシーズンは、レジェンド・ダイヤモンドならプラチナ3から。それより下は、3段目でおえたら1つ下のランクの3段目から、そうでなければ同じランクの3段目から。シルバー3より下はそのまま。</li>
<li>シーズンがおわると、そのシーズンにとどいたいちばん上の段に応じたシーズン報酬がプレゼントに届き、結果発表がある（ランクマッチを遊ばなかったシーズンはない）。</li>
</ul>
<p>そのシーズンにはじめてランクが上がると、ゴールドとパックの無料チケットがもらえる。レジェンドに上がったときは、好きなカード1枚と交換できる引換券ももらえる。上のランクほど相手のCPUは強くなる。</p>`;

/** カードの文に出てくる言葉（調べたいときに見る） */
const WORDS: [string, string][] = [
	["召喚時", "手札から出したとき"],
	["死亡時", "倒れたとき"],
	["攻撃時", "攻撃するたび"],
	["攻撃後", "リーダーがその武器で攻撃したあと"],
	["となりのマス", "左右と前後のマス"],
	["正面", "同じ列の敵ユニット（前列が先）"],
	["攻撃不能", "次のターン、攻撃できなくする"],
	[
		"氷塊",
		"魔法使いが敵の空きマスに出す 0/5。攻撃できず、ブロック・ウォールにならない。おたがいのターン終了時に1ダメージを受ける",
	],
	["消滅", "場からいなくなる。死亡時の効果は起きない"],
	["封印", "キーワード能力と効果を消す"],
	["占い", "2つの効果のどちらかが起きる"],
	[
		"ぬすむ",
		"相手の山札（「手札から」とあれば手札）にあるカードのコピーを1枚もらう。相手のカードは減らない",
	],
	["山札から出す", "MPを払わずに出す。召喚時の効果は起きない"],
	["道具", "商人のカードでもらえる安い特技"],
	["気功弾", "武闘家のカードでもらえる、敵1体に1ダメージの特技"],
];

const kwHtml = () =>
	`<h3>キーワード能力</h3><dl class="kw-list">${(Object.keys(KW_NAME) as Kw[])
		.map(
			(k) => `<dt>${kwIcon(k)} ${KW_NAME[k]}</dt><dd>${esc(KW_HELP[k])}</dd>`,
		)
		.join("")}</dl>
	<h3>効果のアイコン</h3><p>場のユニットには、キーワード能力のほかに効果の種類のアイコンもつく。</p><dl class="kw-list">${EFFECT_MARKS.map((e) => `<dt>${fxIcon(e)} ${e.name}</dt><dd>${esc(e.help)}</dd>`).join("")}</dl>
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
/** own：all（すべて）・have（持っている）・miss（持っていない）。効果で出るカードは持てないので own で絞らない */
const cardsHtml = (filter: string, pack: string, kind: string, own: string) => {
	const coll = loadProfile().coll;
	const has = (d: CardDef) => !!d.token || (coll[d.id] ?? 0) > 0;
	const base = CARD_LIST.filter(
		(c) =>
			(filter === "token"
				? c.token
				: !c.token && (filter === "all" || c.cls === filter)) &&
			(pack === "all" || (c.set ?? "base") === pack),
	);
	// のこした種別がいまの条件のカードにないときは全種別にする
	if (kind !== "all" && !kindsIn(base).includes(kind)) kind = "all";
	const list = base
		.filter((c) => kind === "all" || typeName(c) === kind)
		.filter((c) => own === "all" || c.token || has(c) === (own === "have"))
		.sort(compareCards);
	const kbtn = (v: string, label: string) =>
		`<button class="chip${v === kind ? " on" : ""}" data-k="${v}" style="--lc:#8fd0ff">${label}</button>`;
	const btn = (v: string, label: string, color = "#9aa0b4") =>
		`<button class="chip${v === filter ? " on" : ""}" data-f="${v}" style="--lc:${color}">${label}</button>`;
	const obtn = (v: string, label: string) =>
		`<button class="chip${v === own ? " on" : ""}" data-o="${v}" style="--lc:#b8f08a">${label}</button>`;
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
	<div class="chips">
		${obtn("all", "持っている・いない")}${obtn("have", "持っている")}${obtn("miss", "持っていない")}
	</div>
	<div class="chips">
		${kbtn("all", "全種別")}
		${kindsIn(base)
			.map((k) => kbtn(k, k))
			.join("")}
	</div>
	${sortBarHtml()}
	<p class="count">${list.length}種</p>
	<div class="wcards">${list.map((d) => row(d, has(d))).join("")}</div>`;
};

/** 持っていないカードは灰色（効果で出るカードは持てないので灰色にしない） */
const row = (
	d: CardDef,
	owned = true,
) => `<div class="wcard${owned ? "" : " unowned"}" data-id="${d.id}">
	${cardHtml(d)}
	<div class="wc-text">
		<i class="wc-cls" style="--lc:${clsColor(d)}">${clsName(d)}</i><b style="color:${clsColor(d)}">${esc(d.name)}</b>${d.rarity ? ` <b class="rt rt-${d.rarity}">${d.rarity}</b>` : ""}
		<small>${d.cost}MP ${typeName(d)}${d.type === "unit" ? ` ${d.atk}/${d.hp}` : d.type === "weapon" ? ` 攻撃${d.atk}・${d.dur}回` : ""}</small>
		<p>${cardTextHtml(d)}</p>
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
				<p>${cardTextHtml(d)}</p>
				<p class="wk-pack">${d.token ? "効果で出るカード" : `収録：${esc(pack)}`}</p>
				${kwHelpHtml(d)}
				${hasVoice(d.id) ? `<button class="mini wk-voice">▶ ボイス</button>` : ""}
			</div>
		</div>
		${relatedHtml(d)}
		<p class="dd-close">まわりをタッチで戻る</p>
	</div>`;
};

/** カードの詳しい表示を上に出す。1つだけで、関連カードをタッチすると中身を入れかえる */
export const openCardInfo = (id: string) => {
	const d = CARD_LIST.find((c) => c.id === id);
	if (!d) return;
	for (const el of document.querySelectorAll(".wk-detail")) el.remove();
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
	// 図鑑のフィルタはのこしておく
	let { filter, pack, kind, own } = loadPref("wiki", {
		filter: "all",
		pack: "all",
		kind: "all",
		own: "all",
	});
	const draw = () => {
		savePref("wiki", { filter, pack, kind, own });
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
								: cardsHtml(filter, pack, kind, own);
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
		root.querySelectorAll<HTMLElement>("[data-k]").forEach((b) => {
			b.onclick = () => {
				kind = b.dataset.k as string;
				draw();
			};
		});
		root.querySelectorAll<HTMLElement>("[data-o]").forEach((b) => {
			b.onclick = () => {
				own = b.dataset.o as string;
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
