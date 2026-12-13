// ストーリーモード：淫夢編・クッキー☆編。それぞれに筋（プロット）がいくつかあり、章ごとに敵のデッキ使いを倒していく。
// 章の前後に会話（せりふはキャラのボイスや有名な台詞から）。はじめてクリアした章だけ報酬がもらえる。
// 対戦そのものは main.ts の startMatch（StoryRun を渡す）。

import { artUrl, leaderUrl } from "./art";
import { DECKS, leaderOf } from "./cards";
import { type Cls, card } from "./engine";
import {
	DECK_SIZE,
	maxCopies,
	type PackKind,
	type Profile,
	ticketName,
} from "./save";
import { se } from "./sound";
import { esc } from "./view";

/** せりふ。who はカードid（絵と名前を出す）・"me"（あなた）・""（ナレーション） */
export type Line = [who: string, text: string];

export interface Chapter {
	/** 敵のキャラ（カードid。絵と名前に使う） */
	foe: string;
	cls: Cls;
	/** CPU のかしこさ（0 よわい・1 ふつう・2 つよい） */
	level: 0 | 1 | 2;
	/** 敵のデッキの軸（2枚ずつ。レジェンドレアは1枚）。のこりはその職業の標準デッキでうめる */
	deck: string[];
	before: Line[];
	after: Line[];
}

export interface Plot {
	id: string;
	title: string;
	desc: string;
	chapters: Chapter[];
}

export interface Story {
	id: string;
	title: string;
	/** 報酬のチケットのパック */
	pack: PackKind;
	plots: Plot[];
}

export const STORIES: Story[] = [
	{
		id: "inmu",
		title: "淫夢編",
		pack: "inmu",
		plots: [
			{
				id: "karate",
				title: "迫真カード部",
				desc: "部活帰りの後輩たちと、先輩の家でカード大会。",
				chapters: [
					{
						foe: "im_kmr",
						cls: "bt",
						level: 0,
						deck: ["im_kmr", "im_karate", "im_inmukun", "im_tdn"],
						before: [
							["", "空手部の練習が終わった帰り道。"],
							[
								"im_kmr",
								"疲れました…。先輩たち、今日は家でカードやるって言ってましたよ",
							],
							["im_kmr", "えっ、僕もやるんですか？ …じゃあ一戦だけですよ"],
						],
						after: [
							["im_kmr", "やめてくれよ…（絶望）"],
							["im_kmr", "MUR先輩が先に行って待ってます"],
						],
					},
					{
						foe: "im_mur",
						cls: "bt",
						level: 1,
						deck: ["im_mur", "im_kmr", "im_karate", "im_bb"],
						before: [
							["im_mur", "夜中腹減んないすか？"],
							["im_mur", "この辺にうまいラーメン屋の屋台、来てるらしいんすよ"],
							["im_mur", "負けたほうがおごり。いいゾ～これ"],
						],
						after: [
							["im_mur", "あっ、そうだ（唐突）"],
							["im_mur", "先輩が屋上で待ってるゾ。デッキ持ってこいって"],
						],
					},
					{
						foe: "im_yajuu",
						cls: "bt",
						level: 2,
						deck: [
							"im_yajuu",
							"im_mur",
							"im_kmr",
							"im_akys",
							"im_karate",
							"im_bb",
						],
						before: [
							[
								"im_yajuu",
								"まずうちさぁ、屋上あんだけど…デッキ、やってかない？",
							],
							["me", "（アイスティーが出てきた…）"],
							["im_yajuu", "見とけよ見とけよ～"],
						],
						after: [
							["im_yajuu", "ぬわああん疲れたもおおおん"],
							["im_yajuu", "やりますねぇ！ 空手部の看板、持ってけよ"],
						],
					},
				],
			},
			{
				id: "hirano",
				title: "平野源五郎の館",
				desc: "道に迷ってたどりついた館。オーナーはカードの達人らしい。",
				chapters: [
					{
						foe: "im_pinky",
						cls: "th",
						level: 0,
						deck: ["im_pinky", "im_tnok", "im_inmukun"],
						before: [
							["", "道に迷ったあなたは、大きな館にたどりついた。"],
							["im_pinky", "んふふ、何寝てんの？"],
							["im_pinky", "この館に入りたいなら、カードで勝ってからね"],
						],
						after: [
							["im_pinky", "ダメ、寝ないで ね？ …奥でオーナーが待ってるわ"],
						],
					},
					{
						foe: "im_kbtit",
						cls: "sw",
						level: 1,
						deck: ["im_kbtit", "im_ojisan", "im_tdn"],
						before: [
							["im_kbtit", "おーいい姿だぜぇ！"],
							["im_kbtit", "お前、館の客か？ 俺のデッキを見せてやるよ"],
						],
						after: [["im_kbtit", "ありがとナス！ …オーナーはこの上だ"]],
					},
					{
						foe: "im_hirano",
						cls: "mc",
						level: 2,
						deck: [
							"im_hirano",
							"im_cyclops",
							"im_cyberz",
							"im_inmukun",
							"im_tdn",
						],
						before: [
							["im_hirano", "SMは芸術じゃ"],
							["im_hirano", "わしの館に来たからには、ただでは帰さんぞ"],
							["im_hirano", "依頼があれば何でもするぞ。カードでな"],
						],
						after: [
							["im_hirano", "終わったんじゃな…"],
							[
								"im_hirano",
								"また来なさい。今度はもっと手ごわいデッキを組んでおく",
							],
						],
					},
				],
			},
			{
				id: "go",
				title: "GO IS GOD",
				desc: "夏の公園から、神のいる場所へ。",
				chapters: [
					{
						foe: "im_hide",
						cls: "mk",
						level: 0,
						deck: ["im_hide", "im_inmukun", "im_tdn"],
						before: [
							["", "夏の公園。少年がひとり、カードをならべている。"],
							["im_hide", "であいたい！"],
							["im_hide", "おじさんじゃないなら、カードで勝負だ！"],
						],
						after: [["im_hide", "あー逃れられない！"]],
					},
					{
						foe: "im_ojisan",
						cls: "sw",
						level: 1,
						deck: ["im_ojisan", "im_kbtit", "im_tdn"],
						before: [
							["im_ojisan", "待たんかいゴルァ！"],
							["im_ojisan", "ひでを泣かせたのはお前か"],
						],
						after: [["im_ojisan", "…なかなかやるやんけ。この先に神がおる"]],
					},
					{
						foe: "im_ondisk",
						cls: "mg",
						level: 1,
						deck: ["im_ondisk", "im_cyclops", "im_cyberz"],
						before: [
							["im_ondisk", "おい、なんか言え"],
							["im_ondisk", "神に会いたいなら、俺を倒してからにしろ"],
						],
						after: [
							["im_ondisk", "負けましたホントに"],
							["im_ondisk", "神は…光の中にいる"],
						],
					},
					{
						foe: "im_go",
						cls: "pr",
						level: 2,
						deck: ["im_go", "im_cyberz", "im_cyclops", "im_inmukun", "im_tdn"],
						before: [
							["im_go", "あ＾～いいねぇ！"],
							["im_go", "ここまで来るなんて、すごいねぇ"],
							["im_go", "うし、決まり！ 神のデッキで相手してやる"],
						],
						after: [
							["im_go", "行っちゃったよ…"],
							["", "GO IS GOD。その意味を、あなたはまだ知らない。"],
						],
					},
				],
			},
		],
	},
	{
		id: "cookie",
		title: "クッキー☆編",
		pack: "cookie",
		plots: [
			{
				id: "shrine",
				title: "神社閉店の日",
				desc: "今日は休憩の日。神社にはお茶とお菓子をねらう客ばかり。",
				chapters: [
					{
						foe: "ck_sik",
						cls: "pr",
						level: 0,
						deck: ["ck_sik", "ck_rest", "ck_ri"],
						before: [
							["", "幻想郷のはずれにある神社。今日は休憩の日らしい。"],
							["ck_sik", "RIM～客かぁ？"],
							["ck_sik", "お茶の前に、ちょっと遊んでいくのだ"],
						],
						after: [["ck_sik", "あっまい！ …RUなら奥でお茶を飲んでるよ"]],
					},
					{
						foe: "ck_ru",
						cls: "pr",
						level: 1,
						deck: ["ck_ru", "ck_rest", "ck_sik", "ck_ri"],
						before: [
							["ck_ru", "休憩中よ。クォラ！"],
							["ck_ru", "はいはい、九番茶でいいわね？ 飲んだら勝負よ"],
						],
						after: [
							["ck_ru", "ぷはー☆ 今日もいいペンキだったわ"],
							["ck_ru", "UDKがホワイトデーのお返しを忘れてるの。取ってきて"],
						],
					},
					{
						foe: "ck_udk",
						cls: "mg",
						level: 1,
						deck: ["ck_udk", "ck_spark", "ck_icg"],
						before: [
							["ck_udk", "オイーッス"],
							["ck_udk", "ホワイトデー？ ごめん、忘れてた"],
							["ck_udk", "もう少しだけ待っていてくれないか。…その前に一戦だ"],
						],
						after: [["ck_udk", "では諸君、サラダバー！"]],
					},
					{
						foe: "ck_alc",
						cls: "mk",
						level: 2,
						deck: ["ck_alc", "ck_sik", "ck_ri", "ck_mz", "ck_diyusi"],
						before: [
							["ck_alc", "SIKこんにちは、よかったらこれどう？"],
							[
								"ck_alc",
								"ブラウニーを焼いてきたの。でも、勝った人にしかあげないわ",
							],
						],
						after: [
							["ck_alc", "お粗末さまでした"],
							["", "こうして神社閉店の日は、ブラウニーとともに暮れていった。"],
						],
					},
				],
			},
			{
				id: "xmas",
				title: "東方クリスマス",
				desc: "ヴォイスドラマの収録の夜。役者たちとカードで勝負。",
				chapters: [
					{
						foe: "ck_bnkrg",
						cls: "th",
						level: 0,
						deck: ["ck_bnkrg", "ck_ri", "ck_sik"],
						before: [
							["", "クリスマスの夜。ヴォイスドラマの収録がはじまる。"],
							["ck_bnkrg", "BNKRG、行きます！"],
							["ck_bnkrg", "台本どおり、まずはカードで勝負よ"],
						],
						after: [["ck_bnkrg", "スッキリした！ …次の出番は魔理沙役ね"]],
					},
					{
						foe: "ck_azs",
						cls: "mc",
						level: 1,
						deck: ["ck_azs", "ck_nyn", "ck_ri"],
						before: [
							["ck_azs", "行ってやるぜ！"],
							["ck_azs", "細かいことは気にすんな！ 楽しんだもん勝ちだぜ"],
						],
						after: [["ck_azs", "楽しかったぜ。来年もよろしくな"]],
					},
					{
						foe: "ck_snnn",
						cls: "sw",
						level: 1,
						deck: ["ck_snnn", "ck_ri", "ck_sik"],
						before: [
							["ck_snnn", "ほっときなさいよ"],
							[
								"ck_snnn",
								"…雪降ってるし、寒いんだけど。さっさと終わらせるわよ",
							],
						],
						after: [["ck_snnn", "帰るわ私"]],
					},
					{
						foe: "ck_mz",
						cls: "mg",
						level: 2,
						deck: ["ck_mz", "ck_spark", "ck_udk", "ck_icg", "ck_ri"],
						before: [
							["ck_mz", "すわわっ！"],
							[
								"ck_mz",
								"さいごのシーンは私の出番だ。マスタースパークで締めるぜ",
							],
						],
						after: [
							["ck_mz", "やっぱアリスの作るブラウニーはうまいなー"],
							["", "メリークリスマス。収録はぶじに終わった。"],
						],
					},
				],
			},
			{
				id: "top",
				title: "クッキー☆業界のてっぺん",
				desc: "声の役者たちが集まる業界。そのてっぺんにいるのは…",
				chapters: [
					{
						foe: "ck_icg",
						cls: "mg",
						level: 0,
						deck: ["ck_icg", "ck_udk", "ck_sik"],
						before: [
							["ck_icg", "きゃぴっ☆"],
							["ck_icg", "てっぺんを目指すなら、まずは私を倒してからね"],
						],
						after: [["ck_icg", "ダメだ…"]],
					},
					{
						foe: "ck_nyn",
						cls: "mc",
						level: 1,
						deck: ["ck_nyn", "ck_azs", "ck_ri"],
						before: [
							["ck_nyn", "仲よくしよ"],
							["ck_nyn", "…なんてね。勝負は本気でいくよ"],
						],
						after: [["ck_nyn", "なかなかやるじゃん。この先はもっと強いよ"]],
					},
					{
						foe: "ck_sz",
						cls: "th",
						level: 1,
						deck: ["ck_sz", "ck_bnkrg", "ck_diyusi"],
						before: [
							["ck_sz", "やるか～"],
							["ck_sz", "この私が…負けるわけないでしょ"],
						],
						after: [["ck_sz", "もうだめだわ"]],
					},
					{
						foe: "ck_rrm",
						cls: "as",
						level: 2,
						deck: ["ck_rrm", "ck_diyusi", "ck_ri", "ck_sik"],
						before: [
							["ck_rrm", "その通りでございます。Exactly！"],
							["ck_rrm", "業界のてっぺんにいるのは、あの方です"],
						],
						after: [["ck_rrm", "…お行きなさい。KNN姉貴がお待ちです"]],
					},
					{
						foe: "ck_knn",
						cls: "bt",
						level: 2,
						deck: ["ck_knn", "ck_mz", "ck_ri", "ck_sik", "ck_diyusi"],
						before: [
							["ck_knn", "はいはーい"],
							["ck_knn", "ここまで来たんだ。いきまーす！"],
						],
						after: [
							["ck_knn", "死にました＾～"],
							["ck_knn", "…なんてね。また遊びに来てよ"],
						],
					},
				],
			},
		],
	},
];

/** 章の名前（記録のキー）：story/plot/番号 */
export const chapterKey = (s: Story, p: Plot, i: number): string =>
	`${s.id}/${p.id}/${i}`;

/** 敵のデッキ：軸のカードを入れて、のこりはその職業の標準デッキでうめる */
export const storyDeck = (ch: Chapter): string[] => {
	const deck: string[] = [];
	const count = (id: string) => deck.filter((x) => x === id).length;
	for (const id of ch.deck) {
		const d = card(id);
		if (d.cls !== ch.cls && d.cls !== "neutral") continue;
		while (count(id) < maxCopies(d) && deck.length < DECK_SIZE) deck.push(id);
	}
	for (const id of DECKS[ch.cls]) {
		if (deck.length >= DECK_SIZE) break;
		if (count(id) < maxCopies(card(id))) deck.push(id);
	}
	return deck;
};

/** はじめてクリアしたときの報酬 */
export interface Reward {
	gold: number;
	tickets: number;
	vouchers: number;
}
export const rewardOf = (p: Plot, i: number): Reward =>
	i === p.chapters.length - 1
		? { gold: 500, tickets: 2, vouchers: 1 }
		: { gold: 200, tickets: 1, vouchers: 0 };

export const rewardText = (s: Story, r: Reward): string =>
	[
		`${r.gold}G`,
		`${ticketName(s.pack)}${r.tickets}枚`,
		r.vouchers ? `引換券${r.vouchers}枚` : "",
	]
		.filter(Boolean)
		.join("・");

/** 報酬を渡す（はじめてのときだけ）。渡したら true */
export const giveReward = (
	prof: Profile,
	s: Story,
	p: Plot,
	i: number,
): Reward | null => {
	const key = chapterKey(s, p, i);
	if (prof.story.includes(key)) return null;
	prof.story.push(key);
	const r = rewardOf(p, i);
	prof.gold += r.gold;
	prof.tickets[s.pack] += r.tickets;
	prof.vouchers += r.vouchers;
	return r;
};

/** 対戦に渡すもの */
export interface StoryRun {
	story: Story;
	plot: Plot;
	index: number;
}
export const chapterOf = (r: StoryRun): Chapter => r.plot.chapters[r.index];

// ───────── 会話 ─────────

const speaker = (who: string, myCls: Cls): { name: string; img: string } =>
	who === "me"
		? { name: "あなた", img: leaderUrl(myCls) }
		: who
			? { name: card(who).name, img: artUrl(who) }
			: { name: "", img: "" };

/** 会話を1行ずつ見せる（タッチで次へ。スキップもできる） */
export const playScene = (
	root: HTMLElement,
	lines: Line[],
	myCls: Cls,
): Promise<void> =>
	new Promise((done) => {
		if (!lines.length) return done();
		let k = 0;
		const box = document.createElement("div");
		box.className = "scene";
		root.appendChild(box);
		const end = () => {
			box.remove();
			done();
		};
		const show = () => {
			const [who, text] = lines[k];
			const sp = speaker(who, myCls);
			box.innerHTML = `
				<div class="sc-stage">${sp.img ? `<img class="sc-face${who === "me" ? " me" : ""}" src="${sp.img}" alt="">` : ""}</div>
				<div class="sc-box${who ? "" : " narr"}">
					${sp.name ? `<b class="sc-name">${esc(sp.name)}</b>` : ""}
					<p>${esc(text)}</p>
					<span class="sc-next">▼</span>
				</div>
				<button class="mini sc-skip">スキップ ▶▶</button>`;
			(box.querySelector(".sc-skip") as HTMLElement).onclick = (e) => {
				e.stopPropagation();
				end();
			};
		};
		box.onclick = () => {
			se.pick();
			k++;
			if (k >= lines.length) end();
			else show();
		};
		show();
	});

// ───────── 画面 ─────────

/** ストーリーの画面（編→筋→章）。start で対戦をはじめる */
export const renderStory = (
	app: HTMLElement,
	prof: Profile,
	back: () => void,
	start: (r: StoryRun) => void,
	focus?: { story: string; plot?: string },
): void => {
	let si = Math.max(
		0,
		STORIES.findIndex((s) => s.id === focus?.story),
	);
	let plotId = focus?.plot ?? "";
	const cleared = (s: Story, p: Plot, i: number) =>
		prof.story.includes(chapterKey(s, p, i));
	const draw = () => {
		const s = STORIES[si];
		const plot = s.plots.find((p) => p.id === plotId);
		const body = plot
			? `<button class="mini" id="plots">◀ ${esc(s.title)}の筋へ</button>
				<h3 class="st-title">${esc(plot.title)}</h3>
				<p class="st-desc">${esc(plot.desc)}</p>
				<div class="st-chs">${plot.chapters
					.map((ch, i) => {
						const open = i === 0 || cleared(s, plot, i - 1);
						const done = cleared(s, plot, i);
						const l = leaderOf(ch.cls);
						return `<button class="st-ch${done ? " done" : ""}${open ? "" : " locked"}" data-i="${i}" ${open ? "" : "disabled"} style="--lc:${l.color}">
							<img src="${artUrl(ch.foe)}" alt="">
							<span class="st-ch-t"><small>第${i + 1}話${i === plot.chapters.length - 1 ? "・さいご" : ""}</small><b>${open ? esc(card(ch.foe).name) : "？？？"}</b><i>${l.job}・${["よわい", "ふつう", "つよい"][ch.level]}</i></span>
							<span class="st-ch-r">${done ? "クリア済み" : `報酬：${esc(rewardText(s, rewardOf(plot, i)))}`}</span>
						</button>`;
					})
					.join("")}</div>`
			: `<div class="st-plots">${s.plots
					.map((p) => {
						const n = p.chapters.filter((_, i) => cleared(s, p, i)).length;
						return `<button class="st-plot${n === p.chapters.length ? " done" : ""}" data-p="${p.id}">
							<img src="${artUrl(p.chapters[p.chapters.length - 1].foe)}" alt="">
							<span><b>${esc(p.title)}</b><small>${esc(p.desc)}</small><i>${n}／${p.chapters.length}話クリア</i></span>
						</button>`;
					})
					.join("")}</div>`;
		app.innerHTML = `<div class="story">
			<header class="st-top"><button class="mini" id="back">◀ ホーム</button><h2>ストーリー</h2></header>
			<div class="pack-tabs">${STORIES.map((x, i) => `<button class="chip${i === si ? " on" : ""}" data-s="${i}">${esc(x.title)}</button>`).join("")}</div>
			${body}
		</div><div id="overlay"></div>`;
		const q = (sel: string) => app.querySelector(sel) as HTMLElement | null;
		(q("#back") as HTMLElement).onclick = back;
		const pl = q("#plots");
		if (pl)
			pl.onclick = () => {
				plotId = "";
				draw();
			};
		for (const b of app.querySelectorAll<HTMLElement>("[data-s]"))
			b.onclick = () => {
				si = Number(b.dataset.s);
				plotId = "";
				se.pick();
				draw();
			};
		for (const b of app.querySelectorAll<HTMLElement>("[data-p]"))
			b.onclick = () => {
				plotId = b.dataset.p as string;
				se.pick();
				draw();
			};
		if (plot)
			for (const b of app.querySelectorAll<HTMLElement>(".st-ch[data-i]"))
				b.onclick = () => {
					se.pick();
					start({ story: s, plot, index: Number(b.dataset.i) });
				};
	};
	draw();
};
