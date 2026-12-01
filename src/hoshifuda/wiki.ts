// 図鑑・ルール（ゲームの 中の wiki）。カードの 一覧は cards.ts から 作るので、いつも 中身と 一致する。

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
	DUP_GOLD,
	PACK_PRICE,
	PACK_SIZE,
	RARITY_NAME,
	RARITY_ORDER,
	RATES,
	STREAK_BONUS,
	SUBS,
	TIERS,
	WIN_GOLD,
} from "./save";
import { cardHtml, cardText, clsColor, esc, typeName } from "./view";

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
<h3>勝ちかた</h3>
<p>相手リーダーの HP（はじめ ${START_HP}）を 0 に すれば 勝ち。${TURN_LIMIT}ターン（おたがい ${TURN_LIMIT / 2}回ずつ）で 決着が つかなければ 引き分け。</p>
<h3>デッキと 手札</h3>
<ul>
<li>デッキは 30枚。同じ カードは 2枚まで、<b>レジェンドレア</b> は 1枚まで。リーダー専用カードと 共通カードを まぜる。持っている 枚数までしか 入れられない（カードは カードパックで ふやす）。</li>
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

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
const PACK = () => `
<h3>レアリティ</h3>
<p>カードは 4段階。枠の 色で わかる。</p>
<ul>${RARITY_ORDER.map((r) => `<li><b class="rt rt-${r}">${r}</b> ${RARITY_NAME[r]}：${CARD_LIST.filter((d) => !d.token && d.rarity === r).length}種</li>`).join("")}</ul>
<p><b>レジェンドレア</b>の ユニットを 手札から 出すと、キャラの 絵が すべりこむ カットインが 入る。デッキには 1枚まで。</p>
<h3>カードパック</h3>
<ul>
<li>1パック ${PACK_SIZE}枚・${PACK_PRICE}G。<b>6枚目は レア以上 確定</b>。10パック まとめても ひける。</li>
<li><b>1日 1回 無料</b>で 1パック ひける。</li>
<li>出る 確率（1〜5枚目）：${RARITY_ORDER.map((r) => `${r} ${pct(RATES.normal[r])}`).join("・")}。6枚目：${RARITY_ORDER.filter(
	(r) => RATES.sure[r],
)
	.map((r) => `${r} ${pct(RATES.sure[r])}`)
	.join("・")}。</li>
<li><b>レジェンドレア チャージ</b>：レジェンドレアが 出ないまま ${CHARGE_MAX - 1}パック あけると、つぎの パックで かならず 1枚 出る。</li>
<li>デッキに 入れられる 上限を こえた カードは ゴールドに かわる（${RARITY_ORDER.map((r) => `${r} ${DUP_GOLD[r]}G`).join("・")}）。</li>
</ul>
<h3>ゴールド</h3>
<p>対戦に 勝つと もらえる：ランクマッチ ${WIN_GOLD.rank}G・フリー対戦 ${WIN_GOLD.free}G。ランクが 上がっても もらえる。</p>
<h3>ランクマッチ</h3>
<ul>
<li>ランクは ${TIERS.map((t) => `<b style="color:${t.color}">${t.name}</b>`).join(" → ")} の 順に 上がる。レジェンド いがいは ${SUBS} → 1 の ${SUBS}段 ずつ。</li>
<li>勝つと 星が 1つ ふえ、星が たまると 段が 上がる（1段に 要る 星：${TIERS.slice(
	0,
	-1,
)
	.map((t) => `${t.name} ${t.stars}`)
	.join("・")}）。${STREAK_BONUS}連勝 いじょうは 星が 1つ 多い。</li>
<li><b>負けると 星が 1つ へる</b>。星が 0 で 負けると 段が 下がる。ただし ランク（ブロンズ・シルバー…）を またいでは 下がらない。</li>
<li>新しい ランクに 上がると ゴールドと パック券が もらえる。</li>
<li>ランクが 上がるほど あいての CPU が かしこく なり、デッキも 本気に なる（ゴールド から）。</li>
<li>レジェンドに なると 星は なくなり、勝ち数を きそう。</li>
</ul>
<h3>素材</h3>
<p>カードと リーダーの 絵：<a href="https://xn--zckm7hwc3bw468bgeql23b.jp/" target="_blank" rel="noopener">無料モンスター素材屋 ～商用OKの敵キャラ立ち絵フリー素材～</a>（切りぬき・縮小して つかっています）。</p>`;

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
