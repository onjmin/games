// 図鑑・ルール（ゲームの 中の wiki）。カードの 一覧は cards.ts から 作るので、いつも 中身と 一致する。

import { CARD_LIST, DECKS, LEADERS, SKILLS } from "./cards";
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
import { cardHtml, cardText, clsColor, esc, typeName } from "./view";

type Tab = "rule" | "field" | "kw" | "leader" | "cards";
const TABS: [Tab, string][] = [
	["rule", "きほん"],
	["field", "盤面"],
	["kw", "キーワード"],
	["leader", "リーダー"],
	["cards", "カード"],
];

const RULE = `
<h3>勝ちかた</h3>
<p>相手リーダーの HP（はじめ ${START_HP}）を 0 に すれば 勝ち。${TURN_LIMIT}ターン（おたがい ${TURN_LIMIT / 2}回ずつ）で 決着が つかなければ 引き分け。</p>
<h3>デッキと 手札</h3>
<ul>
<li>デッキは 30枚。同じ カードは 2枚まで、<b>★レジェンド</b> は 1枚まで。リーダー専用カードと 共通カードを まぜる。</li>
<li>先攻・後攻は ランダム。はじめの 手札は 先攻 3枚・後攻 4枚。</li>
<li><b>マリガン</b>：はじめの 手札は 好きな 枚数を 1回だけ 引きなおせる。</li>
<li>自分の ターンの はじめに 1枚 引く。手札は ${HAND_MAX}枚まで（あふれた カードは 燃えて なくなる）。</li>
<li>山札が なくなると、引くたびに 1・2・3…と ふえる ダメージを 受ける。</li>
</ul>
<h3>MP（マナ）</h3>
<p>MP の 最大は 1 から はじまり、自分の ターンが 来るたびに +1（最大 ${MAX_MANA}）されて 全回復する。カードの 左上の 数字が つかう MP。</p>
<h3>テンション（この ゲームの かなめ）</h3>
<ul>
<li>1ターンに 1回、<b>1MP</b> はらって テンションを 1 ためられる（最大 ${MAX_TENSION}）。</li>
<li>テンションが ${MAX_TENSION} の とき、ボタンが <b>テンションスキル</b> に かわる。MP なしで つかえ、テンションは 0 に もどる。</li>
<li>ためるのと スキルは あわせて 1ターンに 1回まで。</li>
<li><b>後攻は テンション 2 から</b> はじまる（最初の ターンで ためれば つぎの ターンに スキル）。</li>
</ul>
<h3>カードの 種類</h3>
<ul>
<li><b>ユニット</b>：自分の マスに 出して たたかう。左下が 攻撃力、右下が HP。出した ターンは 攻撃できない（はやて を のぞく）。</li>
<li><b>特技</b>：つかうと 効果が 起きて なくなる。</li>
<li><b>武器</b>：リーダーが 装備し、リーダー自身で 1ターンに 1回 攻撃できる。左下が 攻撃力、右下が のこり回数。</li>
</ul>
<h3>攻撃</h3>
<ul>
<li>ユニット同士の 攻撃は おたがいの 攻撃力ぶん ダメージを あたえあう。HP が 0 で 倒れる。</li>
<li>リーダーが（武器で）ユニットを 攻撃すると、リーダーも 反撃を 受ける。</li>
<li>受けた ダメージは 自然には 回復しない。</li>
</ul>
<h3>効果の ことば</h3>
<ul>
<li><b>とうじょう</b>：手札から 出したとき 起きる（効果で 出たときは 起きない）。</li>
<li><b>さいご</b>：倒れたとき 起きる。</li>
<li><b>ターン終了時／攻撃するとき</b>：その とき 毎回 起きる。</li>
<li><b>正面</b>：同じ 列の 敵ユニット（前列が いれば 前列、いなければ 後列）。</li>
<li><b>となりの 列</b>：左右の 列（前列・後列とも）。</li>
<li><b>こおらせる</b>：つぎの 自分の ターン、攻撃できない。</li>
<li><b>封印</b>：キーワードと 効果を すべて 消す。</li>
<li><b>占い</b>：2つの 効果の どちらかが ランダムで 起きる（占星術師の とくちょう）。</li>
</ul>`;

const FIELD = `
<h3>マスの ならび</h3>
<p>おたがい <b>前列 3マス・後列 3マス</b>（たて 3列 × よこ 2段）。ユニットは 最大 6体。どの マスに 出すかで 強さが かわる。</p>
<pre class="field-pic">
 相手 後列  [ ][ ][ ]
 相手 前列  [ ][ ][ ]
 ─────────────────
 自分 前列  [ ][ ][ ]
 自分 後列  [ ][ ][ ]
        左列 中列 右列</pre>
<h3>ブロック</h3>
<p>同じ 列の <b>前列に ユニットが いると、その 後ろ（後列）の ユニットは 攻撃されない</b>。弱い ユニットや 大事な ユニットは 後列に かくそう。</p>
<h3>ウォール 🧱</h3>
<p><b>左・中・右の 3列 すべてに ユニットが 1体ずつ でも いると、リーダーは 攻撃されない</b>（前列・後列は 問わない）。ウォールが あるとき、名前の 横に 🧱 が 出る。</p>
<h3>まもり</h3>
<p><b>前列に いる まもり ユニット</b>が いれば、相手は それしか 攻撃できない（後列の まもりは 働かない）。</p>
<h3>とどかない もの</h3>
<ul>
<li>ブロック・ウォール・まもりが ふせぐのは <b>攻撃だけ</b>。特技や とうじょう などの 効果は ふつうに とどく。</li>
<li><b>つらぬき</b> を もつ ユニット（と 剣士の スキル中の リーダー）は ブロックと ウォールを 無視できる（まもりは 無視できない）。</li>
<li>効果で 出る ユニットは 前列の 中→左→右、つぎに 後列の 順に 空いている マスへ 出る。</li>
</ul>`;

const kwHtml = () =>
	`<dl class="kw-list">${(Object.keys(KW_NAME) as Kw[])
		.map((k) => `<dt>${KW_NAME[k]}</dt><dd>${esc(KW_HELP[k])}</dd>`)
		.join("")}</dl>`;

const leaderHtml = () =>
	LEADERS.map(
		(l) => `<div class="wl" style="--lc:${l.color}">
		<div class="wl-head"><span>${l.icon}</span><b>${l.job} ${l.name}</b></div>
		<p>${esc(l.style)}</p>
		<p>テンションスキル「<b>${esc(SKILLS[l.cls].name)}</b>」：${esc(SKILLS[l.cls].text)}</p>
		<p><small>組みこみデッキ：${DECKS[l.cls].length}枚</small></p>
	</div>`,
	).join("");

const cardsHtml = (filter: string) => {
	const list = CARD_LIST.filter((c) =>
		filter === "token"
			? c.token
			: !c.token && (filter === "all" || c.cls === filter),
	).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, "ja"));
	const btn = (v: string, label: string, color = "#9aa0b4") =>
		`<button class="chip${v === filter ? " on" : ""}" data-f="${v}" style="--lc:${color}">${label}</button>`;
	return `<div class="chips">
		${btn("all", "すべて")}
		${LEADERS.map((l) => btn(l.cls, l.job, l.color)).join("")}
		${btn("neutral", "共通")}
		${btn("token", "効果で 出る")}
	</div>
	<p class="count">${list.length}種</p>
	<div class="wcards">${list.map((d) => row(d)).join("")}</div>`;
};

const row = (d: CardDef) => `<div class="wcard">
	${cardHtml(d)}
	<div class="wc-text">
		<b style="color:${clsColor(d)}">${esc(d.name)}</b>${d.legend ? " <span class='leg'>★レジェンド</span>" : ""}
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
							: cardsHtml(filter);
		root.innerHTML = `<div class="wiki">
			<div class="wiki-head">
				<button class="mini" id="wclose">← もどる</button>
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
		(root.querySelector("#wclose") as HTMLElement).onclick = onClose;
	};
	draw();
};
