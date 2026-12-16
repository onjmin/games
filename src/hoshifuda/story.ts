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
	rewardGifts,
	sendGifts,
	ticketName,
} from "./save";
import { se } from "./sound";
import { esc } from "./view";

/**
 * せりふ。who はカードid（絵と名前を出す。"id:別名" で名前だけかえる）・"me"（あなた）・""（ナレーション）。
 * fx は演出と表情（空白区切り）：shake 画面がゆれる・flash 白く光る・dark 暗くなる・black 立ち絵を黒くする。
 * 表情は joy 喜び・angry 怒り・shock 驚き・sad 悲しみ・evil 悪い顔（その絵がなければふだんの絵）
 * ♪○○ でその行から曲をかえる（○○は music.ts の STORY_BGM の名前。例：♪shuen）。
 * @○○ でその行から背景をかえる（○○は Bg。立っている人はいったん下がる。例：@rain）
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
				desc: "部員が足りず、迫真空手部は廃部寸前。残る道は、校内カード大会で優勝して部費を勝ちとること。",
				chapters: [
					// 起：廃部の危機と、入部テスト
					{
						foe: "im_kmr",
						cls: "bt",
						level: 0,
						bg: "dojo",
						deck: ["im_kmr", "im_karate", "im_inmukun", "im_tdn"],
						before: [
							[
								"",
								"放課後。あなたは、道場の前に貼られた一枚の紙に足を止めた。",
							],
							["", "『迫真空手部　今月末で廃部』"],
							["im_kmr", "あっ…見ちゃいましたか", "sad"],
							[
								"im_kmr",
								"部員が三人しかいないんです。五人いないと、部として認めてもらえなくて",
								"sad",
							],
							["im_mur", "KMR、なに暗い顔してんだゾ", "joy"],
							["im_kmr", "MUR先輩…だって、廃部ですよ廃部", "sad"],
							[
								"im_mur",
								"だから言ったゾ。来週の校内カード大会で優勝すりゃいいんだって",
								"joy",
							],
							["me", "（カード大会…？）"],
							[
								"im_mur",
								"優勝した部には部費がどーんと出るんだゾ。部員も集まる。いいゾ～これ",
								"joy",
							],
							["im_kmr", "空手部がカード大会って、おかしいですよ…", "sad"],
							[
								"im_mur",
								"大会はチーム戦だゾ。おれと野獣とKMRで三人。…あと一人足りないんだよなぁ",
							],
							["im_mur", "……", "shock"],
							[
								"im_mur",
								"おっ、お前。いい目してるゾ。カードやってるだろ？",
								"joy",
							],
							["me", "（なぜばれた）"],
							["im_mur", "よし、入部テストだ。KMR、相手してやれ", "joy"],
							["im_kmr", "えっ、僕もやるんですか！？", "shake shock"],
							["im_kmr", "…しかたないですね。手加減はしませんよ"],
						],
						after: [
							["im_kmr", "やめてくれよ…（絶望）", "sad"],
							["im_mur", "KMRがあっさり負けたゾ…", "shock"],
							[
								"im_kmr",
								"あっさりじゃないです！ ちゃんと粘りましたよ！",
								"shake angry",
							],
							["im_mur", "合格だゾ。今日からお前も部員な", "joy"],
							["im_kmr", "これで四人…あと一人ですね"],
							[
								"im_mur",
								"それより、大会で勝つには野獣の力がいるんだゾ。でも野獣、最近部に来てなくてな…",
								"sad",
							],
							["im_kmr", "野獣先輩、なにしてるんでしょうね"],
							["im_mur", "今夜、特訓だゾ。ラーメン屋の前に集合な", "joy"],
						],
					},
					// 承：夜の特訓と、先輩のうわさ
					{
						foe: "im_mur",
						cls: "bt",
						level: 1,
						bg: "night",
						deck: ["im_mur", "im_kmr", "im_karate", "im_bb"],
						before: [
							["", "その夜。屋台のラーメン屋の前。"],
							["im_mur", "夜中は腹が減るゾ"],
							["im_kmr", "特訓じゃなかったんですか…", "sad"],
							["im_mur", "腹が減っては特訓できないゾ。替え玉ひとつ！", "joy"],
							["", "湯気の向こうで、MURはめずらしくまじめな顔になった。"],
							["im_mur", "…なあ。野獣のこと、話しとくゾ"],
							[
								"im_mur",
								"野獣は部でいちばんカードが強い。でも先月から、生徒会の連中とつるんでるんだゾ",
							],
							[
								"im_kmr",
								"生徒会って、うちの部を廃部にしようとしてる…？",
								"shock",
							],
							[
								"im_mur",
								"そうだゾ。野獣、大会には生徒会チームで出るってうわさだ",
								"sad",
							],
							["me", "（先輩が、敵に…？）"],
							[
								"im_kmr",
								"そんな…先輩が僕たちを見捨てるわけないですよ！",
								"angry",
							],
							[
								"im_mur",
								"だから確かめに行くんだゾ。野獣の家、屋上があるからな",
							],
							[
								"im_mur",
								"…でもその前に。お前が野獣とやれるか、おれが見てやる",
								"joy",
							],
							["im_mur", "負けたほうが替え玉おごり。いいゾ～これ", "joy"],
							["im_kmr", "結局、罰ゲームなんですね…", "sad"],
						],
						after: [
							["im_mur", "…………", "shock"],
							["im_kmr", "MUR先輩が、だまった…？", "shock"],
							[
								"im_mur",
								"おまえ、なかなかやるじゃん。これなら野獣とも勝負になるゾ",
							],
							["im_mur", "おごりは…あっ、そうだ（唐突）。KMRな", "joy"],
							["im_kmr", "なんでですか！？", "shake angry"],
							["", "屋台ののれんが、夜風にゆれた。"],
							[
								"im_mur",
								"あした、野獣の家に行くゾ。…野獣がほんとに敵になったのか、この目で見るんだ",
							],
						],
					},
					// 転：先輩の家で知る、ほんとうの敵
					{
						foe: "im_yajuu",
						cls: "bt",
						level: 2,
						bg: "rooftop",
						deck: ["im_yajuu", "im_mur", "im_kmr", "im_karate", "im_bb"],
						music: { before: "higurashi" },
						before: [
							["", "閑静な住宅街。先輩の家。", "@room"],
							["im_yajuu", "おっ、来たか。まあ上がってけよ"],
							["im_kmr", "先輩…生徒会に入ったって、本当なんですか", "sad"],
							["im_yajuu", "……"],
							[
								"im_yajuu",
								"まずうちさぁ、屋上あんだけど…焼いてかない？",
								"evil @rooftop",
							],
							["", "屋上。テーブルには、グラスが四つならんでいた。"],
							[
								"im_yajuu",
								"アイスティーしかなかったんだけど、いいかな？",
								"evil",
							],
							["me", "（……なにか、入っている気がする）"],
							["im_mur", "飲まないのか？ 野獣のアイスティー、うまいゾ", "joy"],
							["im_yajuu", "…お前ら、大会に出るのはやめとけ"],
							["im_kmr", "どうしてですか！", "angry"],
							[
								"im_yajuu",
								"生徒会のうしろには師範がいる。廃部を言いだしたのは、師範なんだよ",
								"shake",
							],
							["im_mur", "し、師範が！？", "shock"],
							[
								"im_yajuu",
								"師範は『弱い部はいらない』って言ってる。おれは生徒会に入って、それを止めようとした",
							],
							[
								"im_yajuu",
								"でも無理だった。師範は強すぎる。…お前らが勝てるわけがない",
								"sad",
							],
							["me", "（それでも、やってみなければわからない）"],
							["im_yajuu", "…そういう目をするか。じゃあ、おれに勝ってみろよ"],
							["im_yajuu", "見とけよ見とけよ～", "shake evil"],
						],
						after: [
							["im_yajuu", "ぬわああん疲れたもおおおん", "angry"],
							["im_kmr", "か、勝った…先輩に勝ちましたよ！", "joy"],
							["im_yajuu", "…強くなったなぁ、お前ら", "joy"],
							["im_yajuu", "わかった。おれも部にもどる。これで五人だ"],
							["im_mur", "四人だゾ、野獣", "shock"],
							["im_yajuu", "…あれ？", "shock"],
							["", "そのとき、屋上のドアがゆっくりと開いた。", "dark ♪shuen"],
							["im_akys", "……騒がしいな", "angry"],
							["im_mur", "し、師範！？", "shake shock"],
							["im_yajuu", "やべぇよ…やべぇよ…"],
							["im_akys", "大会など待つまでもない。今ここで決めよう"],
							[
								"im_akys",
								"お前が勝てば、廃部は取り消す。負ければ、今日で終わりだ",
								"angry",
							],
						],
					},
					// 結：師範との決戦
					{
						foe: "im_akys",
						cls: "bt",
						level: 2,
						bg: "rooftop",
						deck: ["im_akys", "im_karate", "im_mur", "im_kmr", "im_bb"],
						before: [
							["im_akys", "迫真空手部の師範、AKYSだ"],
							["im_akys", "この部はな、昔は五十人いた。いまは三人だ"],
							[
								"im_akys",
								"人の集まらない部は、守る価値がない。だから終わらせる",
							],
							["im_kmr", "そんなことないです！ 人数じゃないです！", "angry"],
							["im_mur", "おれたち、この部が好きなんだゾ", "angry"],
							["im_yajuu", "師範。こいつらはもう、おれより強いっすよ"],
							["im_akys", "……ならば、見せてもらおう", "angry"],
							["", "夕日が、屋上を赤く染めていた。"],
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
							[
								"im_akys",
								"人数ではない、か。…お前たちのほうが正しかったようだ",
							],
							["im_akys", "廃部は取り消す。そのかわり、大会では必ず優勝しろ"],
							["im_kmr", "はい！", "joy"],
							["im_akys", "それと、五人目だが…"],
							["im_akys", "わたしが入る。部員としてな"],
							["im_mur", "えぇ…（困惑）", "shock"],
							[
								"",
								"一週間後。校内カード大会の表彰台に、五人の姿があった。",
								"flash",
							],
							["im_akys", "今日からここは、迫真カード部だ"],
							["im_kmr", "空手部じゃないんですか！？", "shock"],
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
				desc: "雨の夜、黒塗りの高級車にぶつかった。目をさますと、そこは出口のない洋館だった。",
				chapters: [
					// 起：事故と、館へ
					{
						foe: "im_tnok",
						cls: "th",
						level: 0,
						bg: "rain",
						deck: ["im_tnok", "im_inmukun", "im_tdn"],
						before: [
							[
								"",
								"雨の夜。あなたは、カードショップの帰り道を自転車で急いでいた。",
							],
							["", "角を曲がったそのとき――", "shake flash"],
							["", "あなたの自転車が、黒塗りの高級車にぶつかった。"],
							["", "後部座席のドアが開き、こわもての男が降りてくる。"],
							["im_tnok", "おい、コラ、降りろ。…どこ見て走っとんじゃ", "angry"],
							["me", "（まずい、こわい人だ…）"],
							[
								"im_tnok",
								"見てみい、この傷。修理代、いくらすると思っとんねん",
								"angry",
							],
							["im_tnok", "……ん？ そのカバン、カード入っとるな"],
							[
								"im_tnok",
								"おもろい。示談の条件はな、カードや。俺に勝ったら許したる",
							],
							["me", "（なんでカード…？）"],
							["im_tnok", "負けたら…わかっとるな？", "evil"],
							["", "雨足が、強くなった。"],
						],
						after: [
							["im_tnok", "……なんやと", "shock"],
							["im_tnok", "しゃあない。約束や、帰ってええ"],
							["", "TNOKは車にもどり、だれかと電話で話しはじめた。"],
							["im_tnok", "…はい。ええ腕してます。オーナーが探しとった通りの…"],
							["me", "（オーナー…？）"],
							[
								"im_tnok",
								"…いや、待て。気が変わった。ちょっと付きおうてもらうで",
							],
							["", "あなたは目隠しをされ、車に乗せられた。", "dark"],
						],
					},
					// 承：館の住人と、とらわれの仲間
					{
						foe: "im_pinky",
						cls: "th",
						level: 1,
						bg: "mansion",
						deck: ["im_pinky", "im_tnok", "im_inmukun"],
						before: [
							["", "目を開けると、そこは大きな洋館の一室だった。"],
							["im_tono", "あっ…気がつきました？"],
							["me", "（だれ…？）"],
							[
								"im_tono",
								"遠野です。ぼくもカードが強いって理由で、ここに連れてこられて…",
								"sad",
							],
							[
								"im_tono",
								"この館、出口がないんです。オーナーの部下に全員勝たないと、出してもらえない",
								"sad",
							],
							["im_tono", "ぼくは一階でもう三回負けてて…", "sad"],
							["", "ドアが開き、甘い香水の匂いがただよってきた。"],
							["im_pinky", "んふふ、何寝てんの？"],
							["im_tono", "ピンキーさん…！", "shock"],
							["im_pinky", "ようこそ、平野源五郎の館へ。新入りさんね"],
							["im_pinky", "わたしはCOAT四天王の紅一点。この一階の番人よ"],
							[
								"im_pinky",
								"遠野くんはもう飽きちゃった。あなたは楽しませてくれる？",
							],
							[
								"im_tono",
								"気をつけてください。あの人の前にカードをならべると、本当の顔を見せてきて…一撃で全部やられるんです",
							],
							["im_pinky", "…一撃で終わらせてあげる"],
						],
						after: [
							["im_pinky", "ダメ、寝ないで ね？"],
							["im_pinky", "…わたしの負け。いいわ、二階への鍵をあげる"],
							["im_tono", "す、すごい…！", "joy"],
							[
								"im_pinky",
								"でも安心しないで。上の階にはもっとヤバいのがいるから",
							],
							["im_pinky", "それに…この館に来たのは、偶然じゃないかもよ？"],
							["im_tono", "どういう意味ですか？"],
							["im_pinky", "ふふ。上で聞いてみたら？"],
							["im_tono", "いっしょに行きましょう。ぼく、もうひとりは嫌です"],
						],
					},
					// 転：仕組まれた事故と、消えた遠野
					{
						foe: "im_kbtit",
						cls: "sw",
						level: 1,
						bg: "mansion",
						deck: ["im_kbtit", "im_ojisan", "im_tdn"],
						before: [
							["", "二階。長い廊下に、肖像画がならんでいる。"],
							["im_tono", "この絵、みんなデュエリストですね…", "shock"],
							[
								"im_tono",
								"あれ、この人…一年前にいなくなった、全国大会の優勝者だ",
							],
							["", "廊下の奥から、鼻歌が聞こえる。"],
							["im_kbtit", "おーいい姿だぜぇ！"],
							[
								"im_kbtit",
								"お前が噂の客か。オーナーに会わせる前に、俺が品定めしてやるよ",
							],
							[
								"im_kbtit",
								"依頼の品はなんでも用意する……それがAcceed三銃士の仕事だ",
							],
							["me", "（依頼の品…？）"],
							[
								"im_kbtit",
								"そう。お前もそこの遠野も、オーナーの『依頼の品』ってわけだ",
								"evil",
							],
							["im_tono", "そんな…！", "shock"],
							["im_kbtit", "さあ、楽しませてくれよ"],
						],
						after: [
							["im_kbtit", "ありがとナス！"],
							["im_kbtit", "…気に入ったぜ。だから、ひとつ教えてやる"],
							[
								"im_kbtit",
								"お前をここに連れてきた黒塗りの車。あれもオーナーの差し金だ",
								"shake",
							],
							["me", "（最初から…仕組まれていた！？）"],
							[
								"im_kbtit",
								"強いデュエリストを見つけては、事故に見せかけてここに運ぶ。それがオーナーのやりかたさ",
							],
							[
								"im_kbtit",
								"肖像画の連中もな。みんな、オーナーの『コレクション』になった",
							],
							["", "ふりかえると、遠野の姿がなかった。", "dark ♪shuen"],
							["me", "（遠野…！？）"],
							["im_kbtit", "おっと、オーナーが先に連れてったみたいだな"],
							["im_kbtit", "取りかえしたきゃ、最上階へ行きな"],
						],
					},
					// 結：コレクターの孤独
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
							["im_tono", "た、助けて…！", "shock"],
							["", "遠野は、大きな額縁の前に立たされていた。"],
							["im_hirano", "よく来たな"],
							[
								"im_hirano",
								"SMは芸術じゃ。そしてカードもまた、芸術じゃ",
								"evil",
							],
							[
								"im_hirano",
								"強い者のデッキは美しい。だからわしは集める。デッキも、デュエリストもな",
								"evil",
							],
							["me", "（集める…？ さらってきたの間違いでは）"],
							[
								"im_hirano",
								"この遠野も、いずれ肖像画になる。わしのコレクションとしてな",
							],
							["im_tono", "いやだ…！", "sad"],
							[
								"im_hirano",
								"返してほしければ、わしに勝て。負ければ、お前も額の中じゃ",
							],
							[
								"im_hirano",
								"わしのコレクションに加わるか、わしを倒すか。選ぶがよい",
								"flash angry",
							],
						],
						after: [
							["im_hirano", "終わったんじゃな…", "shock"],
							["im_hirano", "……見事じゃ。わしの芸術を超えるとはのう", "evil"],
							["im_tono", "やった…！", "joy"],
							["im_hirano", "……わしはな、ずっとひとりじゃった", "sad"],
							[
								"im_hirano",
								"カードの話ができる相手が、だれもおらんかった。だから、集めてしまったんじゃ",
								"sad",
							],
							["me", "（それなら、ふつうに誘えばよかったのに）"],
							["im_hirano", "ふつうに…？ そうか…そうじゃな", "shock"],
							["im_hirano", "みな、帰してやろう。肖像画の者たちもな"],
							[
								"",
								"その夜、館の門が開き、何人ものデュエリストが外へ出ていった。",
								"@rain ♪orgel",
							],
							["im_tnok", "自転車、直しといたで。…これで示談成立や"],
							["im_tono", "また、会えますか？", "joy"],
							[
								"im_hirano",
								"来週、館で大会を開く。…招待状は、ちゃんと送るからのう",
							],
							["", "雨はやんでいた。　―完―"],
						],
					},
				],
			},
			{
				id: "go",
				title: "GO IS GOD",
				desc: "取りこわしが決まった夏の公園。少年は、どんな願いもかなえる『神』をさがしていた。",
				chapters: [
					// 起：公園の少年の願い
					{
						foe: "im_hide",
						cls: "mk",
						level: 0,
						bg: "park",
						deck: ["im_hide", "im_inmukun", "im_tdn"],
						before: [
							["", "夏の公園。セミの声がうるさい。"],
							[
								"",
								"入口には『この公園は来月とりこわします』という看板が立っていた。",
							],
							["", "ベンチで、少年がひとりカードをならべている。"],
							["im_hide", "であいたい！", "joy"],
							["me", "（……出会い？）"],
							["im_hide", "あ、ちがうの。強い人にであいたいの！", "joy"],
							["im_hide", "この公園の奥にはね、『神』がいるんだって"],
							[
								"im_hide",
								"カードで神に勝てたら、なんでも願いをかなえてくれるの",
							],
							[
								"im_hide",
								"ぼく、この公園をなくしたくないんだ。ここでしか、友だちと遊べないから",
								"sad",
							],
							["im_hide", "でも神のところには、強い人しか行けないんだって"],
							[
								"im_hide",
								"ねえ、カードできる？ ぼく強いよ！ 見ててね！",
								"joy",
							],
						],
						after: [
							["im_hide", "あー逃れられない！", "shake shock"],
							["im_hide", "……うっ、うう……", "sad"],
							["me", "（泣かせてしまった…）"],
							["im_hide", "ちがうの…くやしいけど、うれしいの", "sad"],
							[
								"im_hide",
								"おにいさんなら、神に勝てるかもしれない！ いっしょに行こうよ！",
								"joy",
							],
							["", "そこへ、地響きのような足音が近づいてくる。", "dark"],
						],
					},
					// 承：おじさんの事情
					{
						foe: "im_ojisan",
						cls: "sw",
						level: 1,
						bg: "park",
						deck: ["im_ojisan", "im_kbtit", "im_tdn"],
						before: [
							["im_ojisan", "待たんかいゴルァ！", "shake angry"],
							["im_ojisan", "ひでを泣かせたのはお前か", "angry"],
							[
								"im_hide",
								"おじさん！ ちがうの、この人すっごく強いの！",
								"shock",
							],
							["im_ojisan", "ひで、神のところへは行くなと言うたやろ", "angry"],
							["im_hide", "でも、公園がなくなっちゃう！", "sad"],
							["im_ojisan", "……"],
							[
								"im_ojisan",
								"この公園の工事な、ワシの会社が請けとるんや",
								"sad",
							],
							["me", "（おじさんが、とりこわす側…？）"],
							[
								"im_ojisan",
								"仕事や。ワシにはどうにもできん。神に頼ったところで、なにも変わらん",
							],
							["im_hide", "変わるもん！", "angry"],
							[
								"im_ojisan",
								"……ほな、ワシに勝ってみい。勝てたら、神のところへ案内したる",
							],
							[
								"im_ojisan",
								"ワシのひでを泣かせた分も、工事してやらんとな",
								"angry",
							],
						],
						after: [
							["im_ojisan", "工事完了です…（敗北）", "sad"],
							["im_ojisan", "…やるやんけ"],
							[
								"im_ojisan",
								"ほんまはな、ワシもこの公園が好きなんや。ガキのころから、ここで遊んどった",
								"sad",
							],
							["im_hide", "おじさん…", "sad"],
							["im_ojisan", "約束や。神のところへ行け。公園の奥の森や"],
							[
								"im_ojisan",
								"せやけど気いつけえ。森には時間を止める男がおる。神の使いや",
							],
							["me", "（時間を止める…？）"],
						],
					},
					// 転：止まった時の中で
					{
						foe: "im_ondisk",
						cls: "mg",
						level: 1,
						bg: "forest",
						deck: ["im_ondisk", "im_cyclops", "im_cyberz"],
						before: [
							[
								"",
								"公園の奥の森。さっきまでうるさかったセミが、鳴きやんでいる。",
								"dark",
							],
							["im_hide", "おにいさん、こっち…", "shock"],
							[
								"",
								"ふりかえると、ひでが走ったかっこうのまま、ぴたりと止まっていた。",
								"shake",
							],
							["me", "（ひで…！？）"],
							["im_ondisk", "おい、なんか言え"],
							["me", "（いつの間に後ろに…！）"],
							["im_ondisk", "時間を止めた。この森で動けるのは、俺とお前だけだ"],
							[
								"im_ondisk",
								"神に会いたい者は大勢いる。だが願いをかなえられるのは、ほんのひとにぎりだ",
							],
							["im_ondisk", "子どもの願いで公園を残す？ くだらん"],
							["im_ondisk", "お前が負けたら、その子は止まったままだ。永遠にな"],
							[
								"im_ondisk",
								"…止まった時の中で、カードを引けるのは俺だけだ",
								"flash",
							],
						],
						after: [
							["im_ondisk", "負けましたホントに", "shock"],
							["", "止まっていた時計が、ふたたび動きだした。"],
							["", "セミの声がもどってくる。"],
							["im_hide", "…あれ？ いま、なにかあった？", "shock"],
							["im_ondisk", "神は試していたのだ。お前が、会うに値するかを"],
							["im_ondisk", "そしてその子が、あきらめずに待てるかをな"],
							["im_ondisk", "光のほうへ行け。……GOが待っている"],
						],
					},
					// 結：神との勝負と、願い
					{
						foe: "im_go",
						cls: "pr",
						level: 2,
						bg: "light",
						deck: ["im_go", "im_cyberz", "im_cyclops", "im_inmukun", "im_tdn"],
						before: [
							["", "森をぬけると、まぶしい光の中に、男が立っていた。", "flash"],
							["im_go", "あ＾～いいねぇ！", "joy"],
							["me", "（この人が…神？）"],
							["im_hide", "神さま！ お願いがあるの！", "joy"],
							["im_go", "知ってるよ。公園を残したいんだろ？"],
							[
								"im_go",
								"ひでも葛城もONDISKも、みんなお前たちを見てたよ。ここまで来るなんて、すごいねぇ",
								"joy",
							],
							["im_go", "でもね、神の願いは安くないんだよ"],
							[
								"im_go",
								"俺に勝てたら、公園は残してやる。負けたら…なにもかもそのまま",
							],
							["im_hide", "おにいさん…おねがい！", "sad"],
							["im_go", "うし、決まり！ 神のデッキで相手してやる", "joy"],
							["im_go", "おとなしくしろ！", "shake"],
						],
						after: [
							["im_go", "行っちゃったよ…"],
							["im_go", "……いや、行かせたのは俺か。いいねぇ、強い", "joy"],
							["im_go", "約束だ。公園は残す"],
							["im_hide", "ほんと！？", "joy"],
							["im_go", "工事の書類は、もう書きかえといた。…神だからね", "joy"],
							[
								"",
								"一か月後。公園の看板は『新しい遊具をつくります』に変わっていた。",
								"@park ♪orgel",
							],
							["im_ojisan", "仕事が変わってもうたわ。遊具づくりや", "joy"],
							["im_hide", "おじさん、すべり台は大きいのにしてね！", "joy"],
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
				desc: "お賽銭が入らず、神社が閉店するらしい。そのうわさのうらには、UDKを想いすぎる少女の影があった。",
				chapters: [
					// 起：閉店の札と、たんこぶ
					{
						foe: "ck_sik",
						cls: "sw",
						level: 0,
						bg: "shrine",
						deck: ["ck_sik", "ck_ri", "ck_diyusi"],
						before: [
							["", "幻想郷のはずれの神社。"],
							["", "あなたは、お参りに来ただけだった。"],
							["", "けれど境内には、大きな「本日閉店」の札が下がっている。"],
							["me", "（閉店…？ 神社が？）"],
							["ck_sik", "RIM～客かぁ？", "joy"],
							["ck_sik", "残念だったな！ 神社は今日でおしまいなのだ", "joy"],
							[
								"ck_sik",
								"だれかが『あの神社はご利益がない』ってうわさを流したのだ",
								"angry",
							],
							["ck_sik", "おかげで、ここ一か月お客さんはゼロなのだ", "sad"],
							[
								"ck_sik",
								"それにきのうは、うしろから石を投げられたのだ！ ほら、たんこぶ",
								"shock",
							],
							["me", "（石…？ だれがそんなことを）"],
							[
								"ck_sik",
								"でも暇だから遊んでくのだ！ 勝ったらRUに会わせてやるのだ",
								"joy",
							],
							["ck_sik", "淫夢之一太刀、受けてみろー！", "shake evil"],
						],
						after: [
							["ck_sik", "あっまい！ …じゃなくて、負けたのだ", "sad"],
							["ck_sik", "おまえ強いなー。RUを説得してくれないか？", "joy"],
							[
								"ck_sik",
								"閉店したら、わたしの住むところもなくなるのだ…",
								"sad",
							],
							["ck_sik", "RU～！ 客だぞー！", "joy"],
						],
					},
					// 承：来なくなった常連
					{
						foe: "ck_ru",
						cls: "pr",
						level: 1,
						bg: "shrine",
						deck: ["ck_ru", "ck_rest", "ck_ri"],
						before: [
							["ck_ru", "クォラ！ 閉店って書いてあるでしょ！", "shake angry"],
							["ck_sik", "でもこいつ、強いのだ", "joy"],
							["ck_ru", "強いからなによ。お賽銭が入るわけでもなし"],
							["ck_ru", "…はいはい、九番茶でいいわね？", "@room"],
							[
								"",
								"社務所の奥。ちゃぶ台の上に、請求書が山のように積まれている。",
							],
							[
								"ck_ru",
								"うわさのせいで、ひと月お賽銭がゼロ。もう続けられないの",
								"sad",
							],
							[
								"ck_ru",
								"それにね、UDKが来なくなったのよ。前は毎日、タダでお茶を飲みに来てたのに",
								"sad",
							],
							["ck_sik", "さみしいのだ？", "evil"],
							["ck_ru", "ツケがたまってるだけよ！", "shake angry"],
							["ck_ru", "……ふーん。あんた、まだあきらめてない顔ね"],
							[
								"ck_ru",
								"じゃあ取引よ。あんたが勝ったら、閉店はもう少しだけ待ってあげる",
							],
							["ck_ru", "負けたらお賽銭、全部置いていきなさい", "angry"],
						],
						after: [
							["ck_ru", "……今日もいい天気☆", "joy"],
							["ck_sik", "ごまかしたのだ", "evil"],
							["ck_ru", "わかったわよ、閉店は待つ", "sad"],
							[
								"ck_ru",
								"そのかわり、魔法の森のUDKからツケを取り立ててきて。あれで屋根が直せるわ",
								"angry",
							],
							[
								"ck_sik",
								"UDKの家なら、ALCが毎日ブラウニーを持って通ってるのだ",
							],
							[
								"ck_ru",
								"ALC？ …あの子、このごろ神社のまわりをうろうろしてるわね。目が笑ってないのよ",
								"shock",
							],
						],
					},
					// 転：UDKの家の手紙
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
								"",
								"テーブルの上には、食べかけのブラウニーが山のように積まれている。",
							],
							["", "そのわきに、ハートのシールで封をした手紙が一枚。"],
							[
								"",
								"『神社には行かないで。あなたの帰る場所は、ここだけ　―ALC』",
								"dark",
							],
							["me", "（…重い）"],
							["ck_udk", "あっ、それは見るな！", "shake shock"],
							[
								"ck_udk",
								"ALCがな、毎日ブラウニーを焼いてくるんだ。食べるとすぐ眠くなるんだけどな…",
								"sad",
							],
							[
								"ck_udk",
								"神社に行こうとすると、玄関にALCが立ってるんだよ。笑顔で",
								"shock",
							],
							[
								"ck_udk",
								"…こうしよう。カードで勝ったら全部話す。負けたらツケはチャラ。どうだ？",
								"joy",
							],
							["me", "（なぜか条件が悪くなっている）"],
						],
						after: [
							["ck_udk", "マスタースパーク☆…が、出なかった", "sad"],
							["ck_udk", "しかたない、話すよ。ツケも払う", "sad"],
							[
								"ck_udk",
								"神社にご利益がないってうわさ、流したのはALCだ",
								"shake",
							],
							[
								"ck_udk",
								"わたしがRUのところに入りびたってるのが、気にくわないんだと",
							],
							[
								"ck_udk",
								"前にハートのクッキーをあげてから、ずっとこうなんだ…",
								"sad",
							],
							[
								"ck_udk",
								"それでな、さっきALCが、ブラウニーと石を持って神社に向かってたぞ",
								"shock",
							],
							[
								"ck_udk",
								"『じゃまな人がいなくなれば、UDKはどこにも行かない』って…",
								"shock",
							],
							["", "神社のほうから、甘い匂いがただよってくる。", "dark ♪shuen"],
						],
					},
					// 結：甘い罠
					{
						foe: "ck_alc",
						cls: "mk",
						level: 2,
						bg: "shrine",
						deck: ["ck_alc", "ck_ri", "ck_mz", "ck_diyusi"],
						music: { before: "shuen" },
						before: [
							["", "神社に戻ると、RUとSIKが縁側で倒れていた。", "shake"],
							["ck_alc", "SIKこんにちは、よかったらこれどう？"],
							["me", "（SIKはもう倒れている…！）"],
							[
								"ck_alc",
								"ブラウニーを焼いてきたの。みんな、おいしくて眠っちゃったみたい",
								"joy",
							],
							[
								"ck_alc",
								"このまま閉店の書類にハンコを押してもらえば、神社はおしまい",
								"evil",
							],
							[
								"ck_alc",
								"神社がなくなれば、UDKはもうRUのところに来ない。わたしのお家にだけ来るの",
								"evil",
							],
							["me", "（うわさも、石も、この人…）"],
							[
								"ck_alc",
								"UDKはね、わたしにハートのクッキーをくれたの。だから、UDKはわたしのもの",
								"joy",
							],
							[
								"ck_alc",
								"……あなた、UDKのお家に行ったでしょ。UDKのにおいがする",
								"dark evil",
							],
							[
								"ck_alc",
								"あなたも食べるでしょ？ …食べないなら、カードで決めましょうか",
								"evil",
							],
							["ck_alc", "バカぁ！", "flash evil"],
						],
						after: [
							["ck_alc", "きゃ", "shock"],
							["ck_alc", "……どうして。UDKのためなのに", "sad"],
							["ck_udk", "ALC…！", "shake shock"],
							["", "ふらふらのUDKが、ほうきで飛びこんできた。"],
							["ck_udk", "ブラウニーに何を入れてた…", "angry"],
							["ck_alc", "愛情よ", "joy"],
							[
								"ck_udk",
								"わたしで毒見させるな！ させるなら…いや、RUにもさせるな！",
								"shake angry",
							],
							["ck_ru", "う、うーん…あれ、あたし寝てた？", "shock"],
							["ck_sik", "ブラウニー、すっごくおいしかったのだ…", "joy"],
							["ck_ru", "…ALC。全部聞いてたわよ", "angry"],
							[
								"ck_ru",
								"UDK、あんたがはっきりしないからでしょ。どうするの",
								"angry",
							],
							[
								"ck_udk",
								"神社にも来るし、ALCの家にも行く。…それでいいだろ",
								"sad",
							],
							["ck_alc", "……毎日？", "shock"],
							["ck_udk", "…週に三日", "sad"],
							["ck_alc", "アハハハハハハッ☆", "joy"],
							["me", "（笑っている。目は笑っていない）"],
							["", "ひと月後。", "♪orgel"],
							[
								"",
								"神社のお賽銭箱には、UDKのツケが入っていた。閉店の札は、もう下がっていない。",
							],
							["ck_alc", "あなたにも、よかったらこれどう？", "joy"],
							["ck_ru", "睡眠薬は抜きなさいよ！", "shake angry"],
							["", "その日、神社は閉店しなかった。　―完―"],
						],
					},
				],
			},
			{
				id: "xmas",
				title: "ケーキ争奪クリスマス",
				desc: "クリスマスケーキをかけて、RIM一家とUDK姉妹がカードで勝負。ところが、決戦の前にケーキが消えて…",
				chapters: [
					// 起：ケーキ争奪戦のはじまり
					{
						foe: "ck_bnkrg",
						cls: "th",
						level: 0,
						bg: "xmas",
						deck: ["ck_bnkrg", "ck_ri"],
						before: [
							[
								"",
								"クリスマスの夜。町にひとつだけのケーキ屋さんで、最後のホールケーキが売られた。",
							],
							["", "買ったのは、RIM一家とUDK姉妹。…同時に、だった。"],
							["", "RIM一家の家。パーティーの準備がすすんでいる。"],
							["ck_bnkrg", "BNKRG、行きます！", "shake joy"],
							["me", "（いきなりクラッカーを向けられた）"],
							[
								"ck_bnkrg",
								"メリークリスマス！ …っていうのは前置き。今夜はケーキ争奪戦なのよ",
								"evil",
							],
							[
								"ck_bnkrg",
								"ケーキはひとつ、家はふたつ。だからカードで決めることになったの",
							],
							[
								"ck_bnkrg",
								"ケーキはいま、公民館の冷蔵庫。決勝で勝ったほうが総取りよ",
							],
							["ck_bnkrg", "で、あんたはどっちの味方？"],
							["ck_bnkrg", "答えないなら、腕だめしよ！", "angry"],
						],
						after: [
							["ck_bnkrg", "スッキリした！ …負けたけど", "joy"],
							[
								"ck_bnkrg",
								"あんた、UDK姉妹の助っ人になりなさいよ。そのほうが面白いし",
								"evil",
							],
							[
								"ck_bnkrg",
								"うちにはSNNN姉さんがいるからね。助っ人がいないと勝負にならないわ",
							],
							["ck_ri", "あの…わたし、ケーキはみんなで食べたほうが…", "sad"],
							["ck_bnkrg", "RI、なんか言った？"],
							["ck_ri", "……なんでもないです", "sad"],
							["ck_bnkrg", "向こうの家にAZSがいるわ。ほら、行った行った"],
						],
					},
					// 承：UDK姉妹の家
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
							["ck_mz", "AZS、そんなに疑わなくても…", "joy"],
							[
								"ck_azs",
								"MZは甘いんだよ。ケーキのことになると、だれも信用できないぜ",
							],
							["ck_mz", "ケーキ…いちごのやつ、だったよね", "joy"],
							["ck_azs", "おう。てっぺんにサンタの砂糖菓子がのってるやつだ"],
							["ck_mz", "…………", "joy"],
							["me", "（MZの目が、きらきらしている）"],
							["ck_azs", "みかんでも食べながら、腕前を見せてもらうぜ"],
						],
						after: [
							["ck_azs", "楽しかったぜ！ 文句なしの助っ人だ", "joy"],
							[
								"ck_azs",
								"これでうちの勝ちは決まりだな。ケーキはもうもらったも同然…",
								"joy",
							],
							["ck_azs", "あれ、MZは？"],
							["ck_ri", "あ、あの…MZさんなら、さっき公民館のほうへ…", "sad"],
							["ck_azs", "RI？ なんでうちにいるんだ？"],
							["ck_ri", "……なんでもないです", "sad"],
						],
					},
					// 転：消えたケーキ
					{
						foe: "ck_snnn",
						cls: "mg",
						level: 1,
						bg: "xmas",
						deck: ["ck_snnn", "ck_ri"],
						music: { before: "tancho" },
						before: [
							["", "決戦の場、公民館。RIM一家の長女、SNNNが待っていた。"],
							["ck_snnn", "ほっときなさいよ"],
							[
								"ck_snnn",
								"……って言いたいところだけど、大変なの。ケーキが消えたのよ",
								"shake shock",
							],
							["ck_azs", "なんだって！？", "angry"],
							["", "冷蔵庫の中は、からっぽだった。", "dark"],
							["ck_snnn", "とぼけないで。UDK姉妹が盗んだんでしょ", "angry"],
							["ck_azs", "うちは盗んでないって！", "angry"],
							[
								"ck_bnkrg",
								"じゃあ、なんで冷蔵庫の前にみかんの皮が落ちてるのよ",
								"evil",
							],
							["ck_azs", "そ、それは…！", "shock"],
							["ck_snnn", "返さないなら、力ずくでも吐かせるわ", "flash angry"],
						],
						after: [
							["ck_snnn", "帰るわ私", "sad"],
							["ck_azs", "待て待て！ うちは盗んでないって！", "angry"],
							["ck_snnn", "じゃあ誰が…"],
							["ck_ri", "あの…冷蔵庫の横に、足あとが…", "sad"],
							[
								"",
								"床には、クリームのついた小さな足あとが、奥の部屋へ続いていた。",
							],
							["", "扉を開けると――"],
							["ck_mz", "……すわわっ", "shock"],
							["", "全員の視線が、UDK姉妹の次女・MZに集まった。"],
						],
					},
					// 結：ひと口ずつのケーキ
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
							["ck_snnn", "やっぱりUDK姉妹じゃない", "angry"],
							[
								"ck_azs",
								"ちがう！ これはMZひとりの…いや、そうじゃなくて…",
								"shock",
							],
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
							[
								"ck_mz",
								"でもね、ケンカしてるのを見てたら、ケーキがかわいそうになって…",
								"sad",
							],
							["ck_ri", "ほんとは、わたしもひと口もらいました…", "sad"],
							["ck_azs", "RIまで！？", "shake angry"],
							[
								"ck_ri",
								"だって…ふたつの家でケンカするより、みんなで食べたかったんです",
								"sad",
							],
							["ck_snnn", "……", "sad"],
							["ck_snnn", "もういいわ。…どうせ半分残ってるんでしょ", "joy"],
							["ck_bnkrg", "じゃあ、みんなで分けよっか！", "joy"],
							["", "公民館のテーブルに、ふたつの家族がならんだ。", "♪orgel"],
							["", "ケーキは全員で分けると、ひと口ずつしかなかった。"],
							["ck_azs", "…でも、うまいな", "joy"],
							["", "メリークリスマス。　―完―"],
						],
					},
				],
			},
			{
				id: "top",
				title: "最強はだれだ",
				desc: "クッキー☆最強決定戦。勝ちあがるほどに、大会のうらにひそむ影が見えてくる。",
				chapters: [
					// 起：大会の開幕
					{
						foe: "ck_icg",
						cls: "mg",
						level: 0,
						bg: "arena",
						deck: ["ck_icg", "ck_udk"],
						before: [
							["", "クッキー☆最強決定戦。会場は熱気に包まれていた。"],
							["", "優勝者には、去年の王者・KNN姉貴への挑戦権があたえられる。"],
							["", "…はずだった。"],
							[
								"ck_nyn",
								"ねえ、聞いた？ 今年はKNN姉貴が主催者なんだって",
								"shock",
							],
							["me", "（王者が、主催者に…？）"],
							["ck_nyn", "しかも開会式に出てこなかったの。へんだよね"],
							["ck_icg", "きゃぴっ☆", "joy"],
							[
								"ck_icg",
								"一回戦の相手はわたし。体は弱いけど、念動力ならだれにも負けないんだから",
							],
							["ck_icg", "……ごほっ、ごほっ。だ、大丈夫、はじめましょ", "sad"],
						],
						after: [
							["ck_icg", "ダメだ…", "sad"],
							["ck_icg", "ねえ。この大会、なにかおかしいの"],
							[
								"ck_icg",
								"去年の上位の人たちが、みんな一回戦で棄権してるの。だれかに脅されたって…",
								"sad",
							],
							["me", "（脅された…？）"],
							[
								"ck_icg",
								"つ、次はNYNちゃんよ。あの子、見た目よりずっと強いから",
							],
						],
					},
					// 承：ふくらむ疑い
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
							["ck_nyn", "ICGちゃんから聞いた？ 棄権の話"],
							[
								"ck_nyn",
								"わたしのところにも手紙が来たの。『棄権しなければ、店をつぶす』って",
								"sad",
							],
							[
								"ck_nyn",
								"でもね、わたしは出る。お店の宣伝もかねて、勝たせてもらうよ",
								"evil",
							],
						],
						after: [
							["ck_nyn", "…負けちゃった。でも、すっきりした", "joy"],
							["ck_nyn", "ねえ、手紙の字…KNN姉貴の字にそっくりだったの", "sad"],
							["me", "（KNN姉貴が…？）"],
							["ck_nyn", "気をつけて。次の相手は――"],
							["", "そのとき、会場の照明が落ちた。", "dark ♪shuen"],
							["", "チェーンソーの音が、近づいてくる。", "shake"],
						],
					},
					// 転：雇われた刺客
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
							["ck_sz", "…それに、報酬もたっぷりもらってるしね", "evil"],
							["me", "（報酬…？ だれから？）"],
							["ck_sz", "この私が…負けるわけないでしょ", "flash evil"],
						],
						after: [
							["ck_sz", "もうだめだわ", "shock"],
							[
								"ck_sz",
								"……いいわ、教えてあげる。私を雇ったのは主催者よ。あんたをつぶせって",
								"angry",
							],
							["ck_sz", "でもね、あの主催者…KNN姉貴にしては、なにかちがったわ"],
							["ck_sz", "決勝で待ってるのは、あんたの知ってるKNN姉貴じゃない"],
							["", "照明がもどった。SZ姉貴の姿は、もうなかった。"],
						],
					},
					// 転：占いが告げる真実
					{
						foe: "ck_rrm",
						cls: "as",
						level: 2,
						bg: "room",
						deck: ["ck_rrm", "ck_diyusi", "ck_ri"],
						before: [
							["", "決勝の前。控室にRRM姉貴がいた。"],
							["ck_rrm", "その通りでございます。Exactly！", "evil"],
							["ck_rrm", "あなたがここに来ることも、占いで見えておりました"],
							["ck_rrm", "主催者の正体……KNN姉貴の姿をした、偽物", "sad"],
							[
								"ck_rrm",
								"本物のKNN姉貴は、開会式の前にどこかへ閉じこめられたのです",
							],
							["me", "（だから、開会式に出てこなかった…）"],
							[
								"ck_rrm",
								"偽物の目的は、王者の名を奪うこと。強い者を棄権させ、自分がてっぺんに立つ",
							],
							["ck_rrm", "占いでは、あなたは決勝で負けます", "sad"],
							[
								"ck_rrm",
								"それでも挑むというのなら。わたくしの占いを超えてごらんなさい",
							],
						],
						after: [
							["ck_rrm", "……未来が、変わりましたね", "joy"],
							["ck_rrm", "あなたなら、偽物にも勝てるかもしれません"],
							[
								"ck_rrm",
								"本物のKNN姉貴は、会場の地下の倉庫にいます。決勝が終われば、鍵は開くでしょう",
							],
							["ck_rrm", "お行きなさい。リングで、偽物が待っています"],
						],
					},
					// 結：決勝のリング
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
							["ck_blackknn", "ここまで来たんだ。SZも役に立たなかったね"],
							["me", "（あなたは、KNN姉貴じゃない）"],
							["ck_blackknn", "…占い師のしわざか。まあいいわ", "evil"],
							[
								"ck_blackknn",
								"王者の名前があれば、だれもがひれ伏す。てっぺんはひとつ。わたしだけでいいの",
								"evil",
							],
							["ck_icg", "がんばって！", "joy"],
							["ck_nyn", "負けないで！", "joy"],
							["ck_blackknn", "いきまーす！", "flash angry"],
						],
						after: [
							["ck_blackknn", "……ばかな", "shock"],
							["", "黒い道着が崩れ落ち、霧のように消えた。", "flash"],
							["", "地下から、扉の開く音がした。"],
							["ck_knn", "あぁ＾～生き返るわぁ＾～", "joy"],
							["me", "（本物のKNN姉貴…！）"],
							["ck_knn", "閉じこめられてたのよ。助かったわ、ありがとね", "joy"],
							[
								"ck_knn",
								"棄権させられた子たちも、来年はちゃんと出られるようにするわ",
							],
							[
								"ck_knn",
								"…で、優勝はあんた。でも次は、わたしと本気でやりましょ",
								"evil",
							],
							[
								"",
								"クッキー☆最強決定戦、優勝。けれど本当のてっぺんは、まだ先にある。　―完―",
								"♪orgel",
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
	sendGifts(
		prof,
		`ストーリー初クリア ${p.title} 第${i + 1}話`,
		rewardGifts(r.gold, { [s.pack]: r.tickets }, r.vouchers),
	);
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
/**
 * 立ち絵の向き（見る人から見て、顔が左むき l・右むき r。正面のものは書かない）。
 * 左の枠では右むき、右の枠では左むきになるように、ちがえば絵を左右反転する。
 * キーは face/ の表情（id_感情）・card/ のカードid・leader/ の職業。
 */
const FACE_DIR: Record<string, "l" | "r"> = {
	ck_alc_evil: "l",
	ck_alc_norm: "r",
	ck_alc_shock: "r",
	ck_icg_angry: "r",
	ck_sik_evil: "l",
	ck_sik_sad: "l",
	ck_sik_shock: "l",
	im_akys_angry: "l",
	im_go_joy: "r",
	im_hide_angry: "l",
	im_hirano_angry: "l",
	im_hirano_evil: "l",
	im_kmr_norm: "l",
	im_mur_angry: "r",
	im_mur_shock: "r",
	im_ojisan_sad: "l",
	ck_blackknn: "r",
	im_tono: "r",
	mg: "r",
	bt: "r",
	as: "l",
};
/** 絵のURLから向きを出す */
const dirOf = (url: string): "l" | "r" | undefined =>
	FACE_DIR[/(?:face|card|leader)\/([^/.]+)\.webp/.exec(url)?.[1] ?? ""];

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
			const place = /@(\w+)/.exec(fx)?.[1];
			if (place) {
				box.classList.remove(`bg-${bg}`);
				bg = place as Bg;
				box.classList.add(`bg-${bg}`);
				slots[0] = slots[1] = "";
				for (const f of faces) f.hidden = true;
			}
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
				// そっぽを向かないように：左の枠は右むき、右の枠は左むきにそろえる
				const dir = dirOf(sp.img);
				faces[i].classList.toggle("flip", dir === (i ? "r" : "l"));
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
			// まだ出ていない字も見えないまま置いておく（打つとちゅうで行の切れ目が動かないように）
			const step = () => {
				t.innerHTML = `${esc(text.slice(0, n))}<span class="sc-rest">${esc(text.slice(n))}</span>`;
			};
			step();
			typing = window.setInterval(() => {
				n++;
				step();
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
