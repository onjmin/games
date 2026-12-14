// ストーリーモード：淫夢編・クッキー☆編。それぞれに筋（プロット）がいくつかあり、章ごとに敵のデッキ使いを倒していく。
// 章の前後に会話（せりふはキャラのボイスや有名な台詞から）。はじめてクリアした章だけ報酬がもらえる。
// 対戦そのものは main.ts の startMatch（StoryRun を渡す）。

import { bgm } from "../shared/audio";
import { artUrl, faceUrl, leaderUrl } from "./art";
import { DECKS, leaderOf } from "./cards";
import { type Cls, card } from "./engine";
import { FACES } from "./faces";
import { type StoryBgm, storyBgm } from "./music";
import {
	DECK_SIZE,
	maxCopies,
	type PackKind,
	type Profile,
	ticketName,
} from "./save";
import { se } from "./sound";
import { esc } from "./view";

/**
 * せりふ。who はカードid（絵と名前を出す。"id:別名" で名前だけかえる）・"me"（あなた）・""（ナレーション）。
 * fx は演出と表情（空白区切り）：shake 画面がゆれる・flash 白く光る・dark 暗くなる・black 立ち絵を黒くする。
 * 表情は joy 喜び・angry 怒り・shock 驚き・sad 悲しみ・evil 悪い顔（その絵がなければふだんの絵）
 * ♪○○ でその行から曲をかえる（○○は music.ts の STORY_BGM の名前。例：♪shuen）
 */
export type Line = [who: string, text: string, fx?: string];

/** 会話の背景（CSS の .bg-○○） */
export type Bg =
	| "dojo"
	| "night"
	| "rooftop"
	| "rain"
	| "mansion"
	| "park"
	| "forest"
	| "light"
	| "shrine"
	| "xmas"
	| "room"
	| "arena"
	| "dark";

/** 名前の横に出す所属 */
const GROUP: Record<string, string> = {
	im_kmr: "迫真空手部",
	im_mur: "迫真空手部",
	im_yajuu: "迫真空手部",
	im_akys: "迫真空手部 師範",
	im_tnok: "黒塗りの高級車",
	im_pinky: "COAT四天王",
	im_kbtit: "Acceed三銃士",
	im_hirano: "館のオーナー",
	im_hide: "公園の少年",
	im_ojisan: "Acceed三銃士",
	im_ondisk: "神の使い",
	im_go: "神",
	ck_sik: "RIM一家",
	ck_ru: "RIM一家",
	ck_knn: "RIM一家",
	ck_snnn: "RIM一家",
	ck_bnkrg: "RIM一家",
	ck_rrm: "占い師",
	ck_udk: "UDK姉妹",
	ck_mz: "UDK姉妹",
	ck_azs: "UDK姉妹",
	ck_ri: "UDK姉妹",
	ck_alc: "ALC一派",
	ck_icg: "ALC一派",
	ck_nyn: "お菓子屋",
	ck_sz: "殺人鬼",
	ck_blackknn: "大会の主催者",
};

export interface Chapter {
	/** 敵のキャラ（カードid。絵と名前に使う） */
	foe: string;
	cls: Cls;
	/** CPU のかしこさ（0 よわい・1 ふつう・2 つよい） */
	level: 0 | 1 | 2;
	/** 対戦で出す名前（カードの名前とちがうとき） */
	foeName?: string;
	/** 会話の背景 */
	bg: Bg;
	/** 敵のデッキの軸（2枚ずつ。レジェンドレアは1枚）。のこりはその職業の標準デッキでうめる */
	deck: string[];
	before: Line[];
	after: Line[];
	/** 曲（なければ会話は背景の曲・対戦は編の曲・筋の最後はラスボス神社・最後の章の後はオルゴール） */
	music?: { before?: StoryBgm; battle?: StoryBgm; after?: StoryBgm };
}

/** 背景ごとの会話の曲 */
const TALK_BGM: Record<Bg, StoryBgm> = {
	dojo: "hirusagari",
	park: "hirusagari",
	room: "hirusagari",
	light: "hirusagari",
	shrine: "wafu",
	xmas: "xmas",
	night: "higurashi",
	forest: "higurashi",
	rain: "tancho",
	mansion: "tancho",
	dark: "shuen",
	rooftop: "orchestra",
	arena: "orchestra",
};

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
				desc: "空手部の帰り道、なぜかカードで勝負することに。屋上で待つのは先輩と、そして…",
				chapters: [
					{
						foe: "im_kmr",
						cls: "bt",
						level: 0,
						bg: "dojo",
						deck: ["im_kmr", "im_karate", "im_inmukun", "im_tdn"],
						before: [
							["", "迫真空手部。きょうの練習も、やっと終わった。"],
							["im_kmr", "疲れました…", "sad"],
							[
								"im_mur",
								"KMR、それよりカードやろうぜ。新しいパック買ったんだゾ",
								"joy",
							],
							["im_kmr", "えぇ…部室でカードはまずいですよ、MUR先輩", "sad"],
							["im_mur", "じゃあKMRが相手な。負けたら罰ゲームだゾ", "joy"],
							[
								"im_kmr",
								"なんで僕が…。あ、ちょうどいいところに。代わりにやってくれませんか？",
							],
							["im_mur", "おっ、いいゾ～これ。お前ら二人でやれ", "joy"],
							["im_kmr", "えっ、結局僕もやるんですか！？", "shake shock"],
						],
						after: [
							["im_kmr", "やめてくれよ…（絶望）", "sad"],
							["im_mur", "KMRの罰ゲームは…そうだな、ラーメンおごりだゾ", "joy"],
							["im_kmr", "さっきと話がちがうじゃないですか！", "shake angry"],
							[
								"im_mur",
								"それにしても強いな、お前。…よし、次はおれが相手だゾ",
								"joy",
							],
						],
					},
					{
						foe: "im_mur",
						cls: "bt",
						level: 1,
						bg: "night",
						deck: ["im_mur", "im_kmr", "im_karate", "im_bb"],
						before: [
							["", "その夜。屋台のラーメン屋の前。"],
							["im_mur", "夜中腹減んないすか？"],
							["im_kmr", "さっき食べたばっかりじゃないですか", "sad"],
							[
								"im_mur",
								"カードやると腹減るんだゾ。…あっ、そうだ（唐突）",
								"shock",
							],
							["im_mur", "負けたほうが替え玉おごり。いいゾ～これ", "joy"],
							["im_kmr", "この人、罰ゲームのことしか考えてない…", "sad"],
						],
						after: [
							["im_mur", "…………", "shock"],
							["im_kmr", "MUR先輩が、だまった…？", "shock"],
							["im_mur", "おまえ、なかなかやるじゃん。…先輩に会わせてやるゾ"],
							["im_mur", "先輩の家、屋上あるんだゾ。そこで待ってるって"],
							[
								"im_kmr",
								"ほんとに行くんですか…？ あの家、なんか嫌な予感がするんですけど",
								"sad",
							],
						],
					},
					{
						foe: "im_yajuu",
						cls: "bt",
						level: 2,
						bg: "rooftop",
						deck: ["im_yajuu", "im_mur", "im_kmr", "im_karate", "im_bb"],
						before: [
							["", "閑静な住宅街。先輩の家の屋上。"],
							[
								"im_yajuu",
								"まずうちさぁ、屋上あんだけど…デッキ、やってかない？",
								"evil",
							],
							["im_kmr", "あっ、いいっすねぇ～（棒）", "joy"],
							[
								"im_yajuu",
								"アイスティーしかなかったんだけど、いいかな？",
								"evil",
							],
							["me", "（……なにか、入っている気がする）"],
							["im_mur", "飲まないのか？ 先輩のアイスティー、うまいゾ", "joy"],
							["im_yajuu", "ん、どうした？ …じゃあ、カードで決めようか"],
							["im_yajuu", "見とけよ見とけよ～", "shake evil"],
						],
						after: [
							["im_yajuu", "ぬわああん疲れたもおおおん", "angry"],
							["im_kmr", "か、勝った…先輩に勝ちましたよ！", "joy"],
							["", "そのとき、屋上のドアがゆっくりと開いた。", "dark"],
							["im_akys", "……騒がしいな", "angry"],
							["im_mur", "し、師範！？", "shake shock"],
							["im_yajuu", "やべぇよ…やべぇよ…"],
							[
								"im_akys",
								"お前か。うちの部員をかわいがってくれたのは",
								"angry",
							],
						],
					},
					{
						foe: "im_akys",
						cls: "bt",
						level: 2,
						bg: "rooftop",
						deck: ["im_akys", "im_karate", "im_mur", "im_kmr", "im_bb"],
						before: [
							["im_akys", "迫真空手部の師範、AKYSだ"],
							["im_kmr", "師範は部でいちばん強いんです。カードも…"],
							["im_akys", "エンジン全開！", "flash angry"],
							["im_mur", "師範が本気だゾ…", "shock"],
							[
								"im_akys",
								"カスが効かねえんだよ（無敵）。かかってこい",
								"angry",
							],
						],
						after: [
							["im_akys", "……ふっ"],
							["im_akys", "いい拳…いや、いいデッキだ"],
							["im_yajuu", "師範が笑った…！", "shock"],
							["im_akys", "今日からお前も部員だ。迫真カード部のな"],
							["im_kmr", "カード部…？ 空手部じゃないんですか？", "shock"],
							["im_mur", "細かいことはいいんだゾ。打ち上げはラーメンな", "joy"],
							["im_kmr", "だから、おごりは僕なんですか！？", "shake angry"],
							["", "迫真カード部、ここに結成。　―完―"],
						],
					},
				],
			},
			{
				id: "hirano",
				title: "平野源五郎の館",
				desc: "雨の夜、黒塗りの高級車にぶつかった。それがすべてのはじまりだった。",
				chapters: [
					{
						foe: "im_tnok",
						cls: "th",
						level: 0,
						bg: "rain",
						deck: ["im_tnok", "im_inmukun", "im_tdn"],
						before: [
							[
								"",
								"雨の夜。あなたの自転車が、黒塗りの高級車にぶつかった。",
								"shake",
							],
							["im_tnok", "おい、コラ、降りろ。…どこ見て走っとんじゃ", "angry"],
							["me", "（まずい、こわい人だ…）"],
							["im_tnok", "示談の条件はな、カードや。俺に勝ったら許したる"],
							["im_tnok", "負けたら…わかっとるな？"],
						],
						after: [
							["im_tnok", "……なんやと"],
							["im_tnok", "しゃあない。約束や、帰ってええ"],
							["im_tnok", "…いや、待て。その腕、オーナーが欲しがるかもしれん"],
							["", "あなたは目隠しをされ、車に乗せられた。", "dark"],
						],
					},
					{
						foe: "im_pinky",
						cls: "th",
						level: 1,
						bg: "mansion",
						deck: ["im_pinky", "im_tnok", "im_inmukun"],
						before: [
							["", "目を開けると、そこは大きな洋館だった。"],
							["im_pinky", "んふふ、何寝てんの？"],
							["me", "（ここは…どこ？）"],
							[
								"im_pinky",
								"ようこそ、平野源五郎の館へ。ここはね、強い人しか出られないの",
							],
							[
								"im_pinky",
								"わたしはCOAT四天王の紅一点。…一撃で終わらせてあげる",
							],
						],
						after: [
							["im_pinky", "ダメ、寝ないで ね？"],
							[
								"im_pinky",
								"…わたしの負け。でも安心しないで。上の階にはもっとヤバいのがいるから",
							],
						],
					},
					{
						foe: "im_kbtit",
						cls: "sw",
						level: 1,
						bg: "mansion",
						deck: ["im_kbtit", "im_ojisan", "im_tdn"],
						before: [
							["", "二階。廊下の奥から、鼻歌が聞こえる。"],
							["im_kbtit", "おーいい姿だぜぇ！"],
							[
								"im_kbtit",
								"お前が噂の客か。オーナーに会わせる前に、俺が品定めしてやるよ",
							],
							["im_kbtit", "依頼の品はなんでも用意する……それが三銃士の仕事だ"],
							["me", "（三銃士…？）"],
							["im_kbtit", "さあ、楽しませてくれよ"],
						],
						after: [
							["im_kbtit", "ありがとナス！"],
							["im_kbtit", "…気に入ったぜ。だがな、ひとつ教えてやる"],
							[
								"im_kbtit",
								"お前をここに連れてきた黒塗りの車。あれもオーナーの差し金だ",
								"shake",
							],
							["me", "（最初から…仕組まれていた！？）"],
							["im_kbtit", "真相が知りたきゃ、最上階へ行きな"],
						],
					},
					{
						foe: "im_hirano",
						cls: "mc",
						level: 2,
						bg: "mansion",
						deck: [
							"im_hirano",
							"im_cyclops",
							"im_cyberz",
							"im_inmukun",
							"im_tdn",
						],
						before: [
							["", "最上階。壁一面に、カードが額に入れて飾られている。"],
							["im_hirano", "よく来たな"],
							[
								"im_hirano",
								"SMは芸術じゃ。そしてカードもまた、芸術じゃ",
								"evil",
							],
							[
								"im_hirano",
								"強いデュエリストを見つけては、こうして館に招いておる",
								"evil",
							],
							["me", "（招く…？ さらってきたの間違いでは）"],
							[
								"im_hirano",
								"わしのコレクションに加わるか、わしを倒すか。選ぶがよい",
								"flash angry",
							],
						],
						after: [
							["im_hirano", "終わったんじゃな…", "shock"],
							["im_hirano", "……見事じゃ。わしの芸術を超えるとはのう", "evil"],
							["im_tnok", "オーナー、車は表に回しときました"],
							["im_hirano", "送ってやりなさい。…丁重にな"],
							["im_tnok", "自転車も直しといたで。…これで示談成立や"],
							["", "雨はやんでいた。　―完―"],
						],
					},
				],
			},
			{
				id: "go",
				title: "GO IS GOD",
				desc: "夏の公園で泣かせてしまった少年。その奥には『神』がいた。",
				chapters: [
					{
						foe: "im_hide",
						cls: "mk",
						level: 0,
						bg: "park",
						deck: ["im_hide", "im_inmukun", "im_tdn"],
						before: [
							["", "夏の公園。ベンチで少年がカードをならべている。"],
							["im_hide", "であいたい！", "joy"],
							["me", "（……出会い？）"],
							["im_hide", "あ、おじさんじゃないや。ねえ、カードできる？"],
							["im_hide", "ぼく強いよ！ 見ててね！"],
						],
						after: [
							["im_hide", "あー逃れられない！", "shake shock"],
							["im_hide", "……うっ、うう……", "sad"],
							[
								"",
								"少年が泣きだした。そこへ、地響きのような足音が近づいてくる。",
								"dark",
							],
						],
					},
					{
						foe: "im_ojisan",
						cls: "sw",
						level: 1,
						bg: "park",
						deck: ["im_ojisan", "im_kbtit", "im_tdn"],
						before: [
							["im_ojisan", "待たんかいゴルァ！", "shake angry"],
							["im_ojisan", "ひでを泣かせたのはお前か", "angry"],
							["im_hide", "おじさん！ この人、すっごく強いんだよ", "shock"],
							["im_ojisan", "ほう…ワシのひでを。工事してやらんとな"],
						],
						after: [
							["im_ojisan", "工事完了です…（敗北）", "sad"],
							["im_ojisan", "…やるやんけ。ひで、帰るぞ"],
							[
								"im_hide",
								"でも、おじさん。あのことは言わなくていいの？",
								"sad",
							],
							[
								"im_ojisan",
								"……この公園の奥にな、『神』がおる。ワシらはその使いや",
							],
							["me", "（神…？）"],
						],
					},
					{
						foe: "im_ondisk",
						cls: "mg",
						level: 1,
						bg: "forest",
						deck: ["im_ondisk", "im_cyclops", "im_cyberz"],
						before: [
							["", "公園の奥。時計の針が、止まっている。", "dark"],
							["im_ondisk", "おい、なんか言え"],
							["me", "（いつの間に後ろに…！）"],
							["im_ondisk", "時間を止めて待っていた。神のもとへは行かせん"],
							[
								"im_ondisk",
								"神はな、すべてを見ている。お前がひでに勝ったことも、葛城に勝ったことも",
							],
							[
								"im_ondisk",
								"…止まった時の中で、カードを引けるのは俺だけだ",
								"flash",
							],
						],
						after: [
							["im_ondisk", "負けましたホントに", "shock"],
							["", "止まっていた時計が、ふたたび動きだした。"],
							["im_ondisk", "神は試していたのだ。お前が、会うに値するかを"],
							["im_ondisk", "光のほうへ行け。……GOが待っている"],
						],
					},
					{
						foe: "im_go",
						cls: "pr",
						level: 2,
						bg: "light",
						deck: ["im_go", "im_cyberz", "im_cyclops", "im_inmukun", "im_tdn"],
						before: [
							["", "まぶしい光の中に、男が立っていた。", "flash"],
							["im_go", "あ＾～いいねぇ！", "joy"],
							["me", "（この人が…神？）"],
							[
								"im_go",
								"ここまで来るなんて、すごいねぇ。ひでも葛城もONDISKも、みんなお前を見てたよ",
								"joy",
							],
							["im_go", "うし、決まり！ 神のデッキで相手してやる", "joy"],
							["im_go", "おとなしくしろ！", "shake"],
						],
						after: [
							["im_go", "行っちゃったよ…"],
							["im_go", "……いや、行かせたのは俺か。いいねぇ、強い", "joy"],
							["im_hide", "おにいさん、神さまに勝っちゃった！", "shock"],
							["im_ojisan", "とんでもないやっちゃ…"],
							["", "GO IS GOD。そしてあなたは、神に勝った。　―完―"],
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
				desc: "お賽銭が入らず、神社が閉店するらしい。そこへブラウニーの甘い匂いが…",
				chapters: [
					{
						foe: "ck_sik",
						cls: "sw",
						level: 0,
						bg: "shrine",
						deck: ["ck_sik", "ck_ri", "ck_diyusi"],
						before: [
							[
								"",
								"幻想郷のはずれの神社。境内に「本日閉店」の札が下がっている。",
							],
							["ck_sik", "RIM～客かぁ？", "joy"],
							["me", "（閉店…？ 神社が？）"],
							[
								"ck_sik",
								"RUがね、もうお賽銭が入らないから閉めるんだって",
								"sad",
							],
							[
								"ck_sik",
								"でも暇だから遊んでくのだ！ 淫夢之一太刀、受けてみろー！",
								"shake evil",
							],
						],
						after: [
							["ck_sik", "あっまい！ …じゃなくて、負けたのだ", "sad"],
							["ck_sik", "おまえ強いなー。RUにも会わせてやるのだ", "joy"],
							["ck_sik", "RU～！ 客だぞー！", "joy"],
						],
					},
					{
						foe: "ck_ru",
						cls: "pr",
						level: 1,
						bg: "shrine",
						deck: ["ck_ru", "ck_rest", "ck_ri"],
						before: [
							["ck_ru", "クォラ！ 閉店って書いてあるでしょ！", "shake angry"],
							["ck_sik", "でもこいつ、強いのだ", "joy"],
							[
								"ck_ru",
								"……ふーん。じゃあ取引よ。あんたが勝ったら、店じまいはやめてあげる",
							],
							["ck_ru", "負けたらお賽銭、全部置いていきなさい", "angry"],
							["ck_ru", "はいはい、九番茶でいいわね？ 飲んだら勝負よ"],
						],
						after: [
							["ck_ru", "……今日もいい天気☆", "joy"],
							["ck_sik", "ごまかしたのだ", "evil"],
							[
								"ck_ru",
								"わかったわよ、閉店はやめる。でもね、お金がないのは本当なの",
								"sad",
							],
							["ck_ru", "UDKがツケを払ってないのよ。取り立ててきて", "angry"],
						],
					},
					{
						foe: "ck_udk",
						cls: "mg",
						level: 1,
						bg: "forest",
						deck: ["ck_udk", "ck_spark", "ck_icg"],
						before: [
							["", "魔法の森。UDKの家。"],
							["ck_udk", "オイーッス", "joy"],
							["ck_udk", "ツケ？ …忘れてたああああ！", "shake shock"],
							[
								"ck_udk",
								"いや、払う気はあるんだ。ただ今月はキノコ代がな…",
								"sad",
							],
							[
								"ck_udk",
								"こうしよう。カードで勝ったらチャラ、負けたら倍払う。どうだ？",
								"joy",
							],
							["me", "（なぜか条件が悪くなっている）"],
						],
						after: [
							["ck_udk", "マスタースパーク☆…が、出なかった", "sad"],
							[
								"ck_udk",
								"しかたない、払うよ。…ところでさっき、ALCがブラウニーを持って神社に向かってたぞ",
							],
							[
								"ck_udk",
								"あいつがお菓子を持ってくるときは…いや、なんでもない",
								"shock",
							],
							["", "神社のほうから、甘い匂いがただよってくる。", "dark"],
						],
					},
					{
						foe: "ck_alc",
						cls: "mk",
						level: 2,
						bg: "shrine",
						deck: ["ck_alc", "ck_ri", "ck_mz", "ck_diyusi"],
						before: [
							["", "神社に戻ると、RUとSIKが縁側で倒れていた。", "shake"],
							["ck_alc", "SIKこんにちは、よかったらこれどう？"],
							["me", "（SIKはもう倒れている…！）"],
							[
								"ck_alc",
								"ブラウニーを焼いてきたの。みんな、おいしくて眠っちゃったみたい",
							],
							[
								"ck_alc",
								"あなたも食べるでしょ？ …食べないなら、カードで決めましょうか",
								"dark evil",
							],
							["ck_alc", "バカぁ！", "flash evil"],
						],
						after: [
							["ck_alc", "きゃ", "shock"],
							["ck_alc", "……お粗末さまでした", "sad"],
							["ck_ru", "う、うーん…あれ、あたし寝てた？", "shock"],
							["ck_sik", "ブラウニー、すっごくおいしかったのだ…", "joy"],
							["ck_alc", "じゃあ、RIMにもう一回", "joy"],
							["ck_ru", "いらないわよ！", "shake angry"],
							[
								"",
								"その日、神社は閉店しなかった。お賽銭箱には、UDKのツケが入っていた。　―完―",
							],
						],
					},
				],
			},
			{
				id: "xmas",
				title: "ケーキ争奪クリスマス",
				desc: "クリスマスケーキをかけて、RIM一家とUDK姉妹がカードで勝負。ところがケーキが消えて…",
				chapters: [
					{
						foe: "ck_bnkrg",
						cls: "th",
						level: 0,
						bg: "xmas",
						deck: ["ck_bnkrg", "ck_ri"],
						before: [
							[
								"",
								"クリスマスの夜。RIM一家の家では、パーティーの準備がすすんでいた。",
							],
							["ck_bnkrg", "BNKRG、行きます！", "shake joy"],
							["me", "（いきなりクラッカーを向けられた）"],
							[
								"ck_bnkrg",
								"メリークリスマス！ …っていうのは前置き。今夜はケーキ争奪戦なのよ",
								"evil",
							],
							[
								"ck_bnkrg",
								"うちとUDK姉妹で、カードで勝ったほうがケーキ総取り。あんたはどっちの味方？",
							],
							["ck_bnkrg", "答えないなら、腕だめしよ！", "angry"],
						],
						after: [
							["ck_bnkrg", "スッキリした！ …負けたけど", "joy"],
							[
								"ck_bnkrg",
								"あんた、UDK姉妹の助っ人になりなさいよ。そのほうが面白いし",
								"evil",
							],
							["ck_bnkrg", "向こうの家にAZSがいるわ。ほら、行った行った"],
						],
					},
					{
						foe: "ck_azs",
						cls: "mc",
						level: 1,
						bg: "room",
						deck: ["ck_azs", "ck_nyn", "ck_ri"],
						before: [
							["", "UDK姉妹の家。こたつにみかんが山盛りになっている。"],
							["ck_azs", "行ってやるぜ！ …あ、お客さん？", "joy"],
							["ck_azs", "助っ人？ RIM一家のスパイじゃないだろうな", "angry"],
							["ck_azs", "みかんでも食べながら、腕前を見せてもらうぜ"],
						],
						after: [
							["ck_azs", "楽しかったぜ！ 文句なしの助っ人だ", "joy"],
							[
								"ck_azs",
								"これでうちの勝ちは決まりだな。ケーキはもうもらったも同然…",
								"joy",
							],
							["ck_ri", "あ、あの…", "sad"],
							["ck_azs", "どうしたRI？"],
							["ck_ri", "……なんでもないです", "sad"],
						],
					},
					{
						foe: "ck_snnn",
						cls: "mg",
						level: 1,
						bg: "xmas",
						deck: ["ck_snnn", "ck_ri"],
						before: [
							["", "決戦の場。RIM一家の長女、SNNNが待っていた。"],
							["ck_snnn", "ほっときなさいよ"],
							[
								"ck_snnn",
								"……って言いたいところだけど、大変なの。ケーキが消えたのよ",
								"shake shock",
							],
							["ck_azs", "なんだって！？", "angry"],
							["ck_snnn", "とぼけないで。UDK姉妹が盗んだんでしょ", "angry"],
							["ck_snnn", "返さないなら、力ずくでも吐かせるわ", "flash angry"],
						],
						after: [
							["ck_snnn", "帰るわ私", "sad"],
							["ck_azs", "待て待て！ うちは盗んでないって！", "angry"],
							["ck_snnn", "じゃあ誰が…"],
							["ck_mz", "……すわわっ", "shock"],
							["", "全員の視線が、UDK姉妹の次女・MZに集まった。"],
						],
					},
					{
						foe: "ck_mz",
						cls: "mg",
						level: 2,
						bg: "xmas",
						deck: ["ck_mz", "ck_spark", "ck_udk", "ck_icg", "ck_ri"],
						before: [
							["ck_mz", "ち、ちがうよ！ わたしじゃないよ！", "shock"],
							["ck_azs", "MZ、口のまわりにクリームついてるぜ", "angry"],
							["ck_mz", "！！", "shake shock"],
							[
								"ck_mz",
								"……こうなったら、ポケモンたちで口封じしてやる！",
								"angry",
							],
							["ck_snnn", "開き直ったわね…", "sad"],
							["ck_mz", "マスタースパークで締めるぜ！", "flash angry"],
						],
						after: [
							["ck_mz", "……ごめんなさい。ひと口だけのつもりだったの", "sad"],
							["ck_ri", "ほんとは、わたしもひと口もらいました…", "sad"],
							["ck_azs", "RIまで！？", "shake angry"],
							["ck_snnn", "もういいわ。…どうせ半分残ってるんでしょ", "joy"],
							["ck_bnkrg", "じゃあ、みんなで分けよっか！", "joy"],
							[
								"",
								"ケーキは全員で分けると、ひと口ずつしかなかった。メリークリスマス。　―完―",
							],
						],
					},
				],
			},
			{
				id: "top",
				title: "最強はだれだ",
				desc: "クッキー☆最強決定戦。勝ちあがった先、決勝のリングに立っていたのは…",
				chapters: [
					{
						foe: "ck_icg",
						cls: "mg",
						level: 0,
						bg: "arena",
						deck: ["ck_icg", "ck_udk"],
						before: [
							["", "クッキー☆最強決定戦。会場は熱気に包まれていた。"],
							["ck_icg", "きゃぴっ☆", "joy"],
							[
								"ck_icg",
								"一回戦の相手はわたし。体は弱いけど、念動力ならだれにも負けないんだから",
							],
							["ck_icg", "……ごほっ、ごほっ。だ、大丈夫、はじめましょ", "sad"],
						],
						after: [
							["ck_icg", "ダメだ…", "sad"],
							[
								"ck_icg",
								"つ、次はNYNちゃんよ。あの子、見た目よりずっと強いから",
							],
						],
					},
					{
						foe: "ck_nyn",
						cls: "mc",
						level: 1,
						bg: "arena",
						deck: ["ck_nyn", "ck_azs", "ck_ri"],
						before: [
							["", "二回戦。お菓子屋のエプロンをつけた店員がやってきた。"],
							["ck_nyn", "仲よくしよ", "joy"],
							["me", "（本当に強いのか…？）"],
							[
								"ck_nyn",
								"……なんてね。お店の宣伝もかねて、勝たせてもらうよ",
								"evil",
							],
						],
						after: [
							["ck_nyn", "…負けちゃった。ねえ、気をつけて。次の相手は", "sad"],
							["", "そのとき、会場の照明が落ちた。", "dark"],
							["", "チェーンソーの音が、近づいてくる。", "shake"],
						],
					},
					{
						foe: "ck_sz",
						cls: "th",
						level: 1,
						bg: "dark",
						deck: ["ck_sz", "ck_bnkrg", "ck_diyusi"],
						before: [
							["ck_sz", "やるか～", "evil"],
							["ck_nyn", "ひぃっ！ SZ姉貴だ！", "shock"],
							[
								"ck_sz",
								"大会なんてどうでもいいのよ。強いやつを全員倒せば、私がてっぺん",
								"evil",
							],
							["ck_sz", "この私が…負けるわけないでしょ", "flash evil"],
						],
						after: [
							["ck_sz", "もうだめだわ", "shock"],
							[
								"ck_sz",
								"……でもね、私を雇ったのは主催者よ。あんたをつぶせって",
								"angry",
							],
							["me", "（主催者…？）"],
							["ck_sz", "決勝で待ってるのは、あんたの知ってるKNN姉貴じゃない"],
						],
					},
					{
						foe: "ck_rrm",
						cls: "as",
						level: 2,
						bg: "room",
						deck: ["ck_rrm", "ck_diyusi", "ck_ri"],
						before: [
							["", "決勝の前。控室にRRM姉貴がいた。"],
							["ck_rrm", "その通りでございます。Exactly！", "evil"],
							[
								"ck_rrm",
								"主催者の正体……占いで見えております。KNN姉貴の姿をした、偽物",
								"sad",
							],
							[
								"ck_rrm",
								"それでも挑むというのなら。わたくしの占いを超えてごらんなさい",
							],
						],
						after: [
							["ck_rrm", "……未来が、変わりましたね", "joy"],
							[
								"ck_rrm",
								"お行きなさい。本物のKNN姉貴は、この会場のどこかにいます",
							],
						],
					},
					{
						foe: "ck_blackknn",
						cls: "bt",
						level: 2,
						bg: "dark",
						deck: ["ck_blackknn", "ck_mz", "ck_ri", "ck_diyusi"],
						before: [
							[
								"",
								"決勝のリング。そこに立っていたのは、黒い道着のKNN姉貴だった。",
								"dark",
							],
							["ck_blackknn", "はいはーい", "evil"],
							[
								"ck_blackknn",
								"ここまで来たんだ。主催者として、わたしが相手をしてあげる",
								"evil",
							],
							["ck_blackknn", "てっぺんはひとつ。わたしだけでいいの", "evil"],
							["ck_blackknn", "いきまーす！", "flash angry"],
						],
						after: [
							["ck_blackknn", "……ばかな", "shock"],
							["", "黒い道着が崩れ落ち、霧のように消えた。", "flash"],
							["ck_knn", "あぁ＾～生き返るわぁ＾～", "joy"],
							["me", "（本物のKNN姉貴…！）"],
							["ck_knn", "閉じこめられてたのよ。助かったわ、ありがとね", "joy"],
							[
								"ck_knn",
								"…で、優勝はあんた。でも次は、わたしと本気でやりましょ",
								"evil",
							],
							[
								"",
								"クッキー☆最強決定戦、優勝。けれど本当のてっぺんは、まだ先にある。　―完―",
							],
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

const isLast = (r: StoryRun): boolean => r.index === r.plot.chapters.length - 1;

/** 章の曲（会話の前・対戦・会話の後） */
export const chapterBgm = (
	r: StoryRun,
	when: "before" | "battle" | "after",
): StoryBgm => {
	const ch = chapterOf(r);
	const m = ch.music?.[when];
	if (m) return m;
	if (when === "battle")
		return isLast(r) ? "lastboss" : r.story.id === "inmu" ? "kogeki" : "kosoku";
	if (when === "after" && isLast(r)) return "orgel";
	return TALK_BGM[ch.bg];
};

// ───────── 会話 ─────────

const EMOS = ["joy", "angry", "shock", "sad", "evil"];

/** 表情つきの立ち絵（その表情の絵がなければ norm、それもなければカードの絵） */
const faceOf = (id: string, fx: string): string => {
	const emo = fx.split(" ").find((x) => EMOS.includes(x));
	if (emo && FACES.has(`${id}_${emo}`)) return faceUrl(id, emo);
	if (FACES.has(`${id}_norm`)) return faceUrl(id, "norm");
	return artUrl(id);
};

const speaker = (
	who: string,
	myCls: Cls,
	fx = "",
): { key: string; name: string; group: string; img: string } => {
	if (who === "me")
		return { key: "me", name: "あなた", group: "", img: leaderUrl(myCls) };
	if (!who) return { key: "", name: "", group: "", img: "" };
	const [id, alias] = who.split(":");
	return {
		key: who,
		name: alias ?? card(id).name,
		group: alias ? "" : (GROUP[id] ?? ""),
		img: faceOf(id, fx),
	};
};

/** 敵の名前（対戦の画面に出す） */
export const foeName = (ch: Chapter): string => ch.foeName ?? card(ch.foe).name;

/**
 * 会話を1行ずつ見せる（ノベルゲーム風）。背景の上に左右2人まで立ち、話している人だけ明るい。
 * 文字は1字ずつ出る。タッチで次へ（とちゅうなら全文を出す）。AUTO で自動送り、スキップもできる
 */
export const playScene = (
	root: HTMLElement,
	lines: Line[],
	myCls: Cls,
	bg: Bg = "room",
	music?: StoryBgm,
): Promise<void> =>
	new Promise((done) => {
		if (!lines.length) return done();
		bgm(storyBgm(music ?? TALK_BGM[bg]));
		let k = -1;
		let auto = false;
		let typing = 0;
		let full = true;
		let next = 0;
		const slots: [string, string] = ["", ""];
		let last = 0;
		const box = document.createElement("div");
		box.className = `scene bg-${bg}`;
		box.innerHTML = `
			<div class="sc-bg"></div>
			<div class="sc-stage"><img class="sc-face l" alt=""><img class="sc-face r" alt=""></div>
			<div class="sc-flash"></div>
			<div class="sc-box">
				<div class="sc-head"><b class="nv-name"></b><small class="nv-group"></small></div>
				<p class="sc-text"></p>
				<span class="sc-next">▼</span>
			</div>
			<div class="sc-btns"><button class="mini sc-auto">AUTO</button><button class="mini sc-skip">スキップ ▶▶</button></div>`;
		root.appendChild(box);
		const $ = (sel: string) => box.querySelector(sel) as HTMLElement;
		const faces = [$(".sc-face.l"), $(".sc-face.r")] as HTMLImageElement[];
		const end = () => {
			clearInterval(typing);
			clearTimeout(next);
			box.remove();
			done();
		};
		const schedule = () => {
			clearTimeout(next);
			if (auto && full)
				next = window.setTimeout(advance, 900 + lines[k][1].length * 60);
		};
		const finish = () => {
			clearInterval(typing);
			$(".sc-text").textContent = lines[k][1];
			full = true;
			box.classList.add("full");
			schedule();
		};
		const show = () => {
			const [who, text, fx = ""] = lines[k];
			const sp = speaker(who, myCls, fx);
			const tune = /♪(\w+)/.exec(fx)?.[1] as StoryBgm | undefined;
			if (tune) bgm(storyBgm(tune));
			// 立ち絵：話す人がいなければ空いているほう（なければ話していないほう）に立たせる
			if (sp.img) {
				let i = slots.indexOf(sp.key);
				if (i < 0) {
					// あいている枠（あなたは左、ほかは右から）。なければ直前に話していないほう
					const pref = who === "me" ? 0 : 1;
					i = !slots[pref] ? pref : !slots[1 - pref] ? 1 - pref : 1 - last;
					slots[i] = sp.key;
					faces[i].src = sp.img;
					faces[i].className = `sc-face ${i ? "r" : "l"} in`;
				} else if (!faces[i].src.endsWith(sp.img)) {
					// 表情がかわった：小さくはねる
					faces[i].src = sp.img;
					faces[i].animate(
						[
							{ translate: "0 0" },
							{ translate: "0 -10px" },
							{ translate: "0 0" },
						],
						{ duration: 220 },
					);
				}
				last = i;
				faces.forEach((f, j) => {
					f.classList.toggle("on", j === i);
					f.classList.toggle("off", j !== i && slots[j] !== "");
					f.classList.toggle("black", j === i && fx.includes("black"));
					f.hidden = slots[j] === "";
				});
			} else for (const f of faces) f.classList.remove("on");
			box.classList.toggle("narr", !who);
			box.classList.toggle("dark", fx.includes("dark"));
			$(".nv-name").textContent = sp.name;
			$(".nv-name").hidden = !sp.name;
			$(".nv-group").textContent = sp.group;
			// 1字ずつ
			const t = $(".sc-text");
			t.textContent = "";
			full = false;
			box.classList.remove("full");
			let n = 0;
			clearInterval(typing);
			typing = window.setInterval(() => {
				n++;
				t.textContent = text.slice(0, n);
				if (n >= text.length) finish();
			}, 28);
			if (fx.includes("shake")) {
				se.slam();
				box.animate(
					[
						{ transform: "translate(0,0)" },
						{ transform: "translate(-10px,6px)" },
						{ transform: "translate(9px,-6px)" },
						{ transform: "translate(-6px,3px)" },
						{ transform: "translate(0,0)" },
					],
					{ duration: 320 },
				);
			}
			if (fx.includes("flash"))
				$(".sc-flash").animate([{ opacity: 0.95 }, { opacity: 0 }], {
					duration: 600,
					easing: "ease-out",
				});
		};
		const advance = () => {
			if (!full) return finish();
			k++;
			if (k >= lines.length) end();
			else show();
		};
		$(".sc-skip").onclick = (e) => {
			e.stopPropagation();
			end();
		};
		$(".sc-auto").onclick = (e) => {
			e.stopPropagation();
			auto = !auto;
			$(".sc-auto").classList.toggle("on", auto);
			schedule();
		};
		box.onclick = () => {
			se.pick();
			advance();
		};
		advance();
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
							<span class="st-ch-t"><small>第${i + 1}話${i === plot.chapters.length - 1 ? "・さいご" : ""}</small><b>${open ? esc(foeName(ch)) : "？？？"}</b><i>${l.job}・${["よわい", "ふつう", "つよい"][ch.level]}</i></span>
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
