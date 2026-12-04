/**
 * CPUの名前。ネトゲのハンドルネームの種類と割合にあわせて作る。
 *
 * 種類は Bechar-Israeli「From <Bonehead> to <cLoNehEAd>」（1995, JCMC。IRC のニックネーム260件）の
 * 7分類を、ネトゲ向けに少し変えて使う。論文の割合（重なりあり）は
 * 自分のこと45%・メディアや技術16.9%・動植物や物15.6%・言葉遊び11.3%・本名7.8%・
 * 有名人や作品のキャラ6.1%・性的や挑発的3.9%。
 * ネトゲでは、Drachen の WoW のキャラ名の調べ（上位1000名）で、ふつうの人名・神話・
 * ポップカルチャー（マンガなど）がそれぞれ2割ほどあったので、キャラ・有名人を論文より多めにする。
 * FPS のゲーマータグ（同じ調べ）は数字・記号・大文字小文字のまぜ書きが多いので、
 * 数字・飾り・国の印は、どの種類にもつける。
 */

import { CRUDE } from "./crude";
import { GAME, PLAY, SELF, THING } from "./handles";

export const ORIGINS = ["any", "jp", "asia", "us", "eu", "br", "au"] as const;
/** 名前の地域。any はどこにでもいる名前 */
export type NameOrigin = (typeof ORIGINS)[number];

/** ハンドルネームの種類 */
type Kind = "self" | "given" | "game" | "thing" | "play" | "fame" | "crude";
/** 種類ごとの割合（名前を入れない人は bot.ts の UNNAMED で別に出す） */
const KINDS: [Kind, number][] = [
	// 自分のこと：性格・見た目・今の状態・仕事・趣味・住んでいる所・年・家族
	["self", 28],
	// 本名やふつうの人の名前（数字や TTV_ をつけることも多い）
	["given", 12],
	// ゲームやネットのこと：戦車の名前・図形・「1v1 me」「team?」・名無し・回線
	["game", 14],
	// 動物・食べ物・物・強そうな言葉（Shadow・Reaper のような暗い言葉が明るい言葉より多い）
	["thing", 18],
	// 言葉遊び：笑い・音・顔文字・キーボードのでたらめ・リート語・綴りの遊び
	["play", 9],
	// アニメ・漫画・ゲームのキャラ、有名人、ネットのミーム
	["fame", 12],
	// 下ネタ・悪口・挑発
	["crude", 7],
];

/** 組み立て用の部品。given は人の名前、word はその地域でよく名前に入る言葉、tag は [JP] のような国の印 */
type Parts = { given: string[]; word: string[]; tag: string[] };
const PARTS: Record<NameOrigin, Parts> = {
	any: {
		given: [
			"Alex",
			"Max",
			"Sam",
			"Leo",
			"Kai",
			"Nico",
			"Ryan",
			"Liam",
			"Zoe",
			"Mia",
			"Eli",
			"Ash",
			"Jay",
			"Kim",
			"Ben",
			"Dan",
			"Tom",
			"Lily",
		],
		word: [
			"Shadow",
			"Wolf",
			"Dragon",
			"Storm",
			"Pixel",
			"Nova",
			"Blade",
			"Tiger",
			"Ghost",
			"Hunter",
			"Sniper",
			"Tank",
			"Square",
			"Pentagon",
			"Bullet",
			"Cannon",
			"Rocket",
			"Void",
			"Comet",
			"Byte",
			"Lemon",
			"Panda",
			"Cat",
			"Dog",
			"Duck",
			"Bean",
			"Toast",
			"Cookie",
			"Noob",
			"Pro",
			"King",
			"Boss",
			"Fox",
			"Bear",
			"Shark",
			"Frog",
			"Moon",
			"Star",
			"Fire",
			"Ice",
			"Thunder",
			"Venom",
			"Raptor",
			"Cobra",
			"Falcon",
			"Knight",
			"Wizard",
			"Pirate",
			"Robot",
			"Alien",
			"Potato",
			"Taco",
			"Waffle",
			"Bacon",
			"Pickle",
			"Melon",
			"Slime",
			"Sauce",
			"Tri",
			"Drone",
			"Spike",
			"Laser",
			"Orbit",
			"Neon",
			"Glitch",
			"Turbo",
			"Bolt",
			"Dash",
		],
		tag: [],
	},
	jp: {
		given: [
			"sora",
			"yuki",
			"haru",
			"ren",
			"kaito",
			"riku",
			"hina",
			"aoi",
			"sakura",
			"takumi",
			"daiki",
			"shun",
			"kenta",
			"yuto",
			"mio",
			"natsu",
			"souta",
			"haruto",
			"たろう",
			"ゆうき",
			"けんた",
			"ゆい",
			"そうた",
			"はると",
			"りく",
			"ひなた",
			"こはる",
			"あおい",
			"たくみ",
			"しょう",
		],
		word: [
			"neko",
			"kuma",
			"usagi",
			"tama",
			"pon",
			"mochi",
			"dango",
			"onigiri",
			"natto",
			"ねこ",
			"くま",
			"うさぎ",
			"たぬき",
			"きつね",
			"ぺんぎん",
			"からあげ",
			"ぷりん",
			"おもち",
			"だんご",
			"勇者",
			"魔王",
			"社畜",
			"学生",
			"暇人",
			"ニート",
			"おじさん",
			"ゲーマー",
			"戦車",
			"侍",
			"忍者",
			"猫",
			"犬",
			"最強",
			"無敵",
			"寝不足",
		],
		tag: ["JP"],
	},
	asia: {
		given: [
			"Wei",
			"Jun",
			"Ming",
			"Hao",
			"Minh",
			"Anh",
			"Tuan",
			"Budi",
			"Rizky",
			"Aiman",
			"Hafiz",
			"Jhay",
			"Mark",
			"Paolo",
			"Ji-ho",
			"Min-jun",
			"Seo-yeon",
			"Somchai",
			"민준",
			"지호",
			"서연",
			"小李",
			"阿强",
			"小红",
			"大伟",
		],
		word: [
			"Pinoy",
			"Kopi",
			"Laksa",
			"Satay",
			"Bakso",
			"Pho",
			"Mabuhay",
			"짱",
			"고수",
			"천재",
			"王者",
			"大神",
			"菜鸟",
			"熊猫",
			"老虎",
		],
		tag: ["SG", "PH", "MY", "VN", "ID", "KR", "TW", "TH", "HK", "CN"],
	},
	us: {
		given: [
			"Tyler",
			"Jake",
			"Mason",
			"Logan",
			"Ethan",
			"Aiden",
			"Brayden",
			"Hunter",
			"Caleb",
			"Austin",
			"Dylan",
			"Kevin",
			"Bob",
			"Ava",
			"Mia",
			"Chloe",
			"Emma",
			"Madison",
			"Jayden",
			"Carter",
		],
		word: [
			"Gamer",
			"Sweaty",
			"Toxic",
			"Goat",
			"Dawg",
			"Bro",
			"Chungus",
			"Yeet",
			"Eagle",
			"Cowboy",
			"Burger",
			"Nugget",
			"Hotdog",
			"Freedom",
			"Bruh",
			"Skibidi",
			"Sigma",
			"Rizz",
			"Clutch",
			"Tryhard",
		],
		tag: ["US", "CA"],
	},
	eu: {
		given: [
			"Lukas",
			"Finn",
			"Leon",
			"Jonas",
			"Hugo",
			"Louis",
			"Kuba",
			"Ollie",
			"Daan",
			"Emre",
			"Pablo",
			"Marco",
			"Luca",
			"Mateo",
			"Mikkel",
			"Sven",
			"Szymon",
			"Vanya",
			"Elias",
			"Noah",
			"Ivan",
			"Иван",
			"Саша",
			"Дима",
		],
		word: [
			"Kartoffel",
			"Wurst",
			"Baguette",
			"Croissant",
			"Kaas",
			"Pierogi",
			"Pasta",
			"Tapas",
			"Kebab",
			"Viking",
			"Elch",
			"Bär",
			"Fuchs",
			"Wolf",
			"Lupo",
			"Lobo",
			"Медведь",
			"Kotek",
		],
		tag: [
			"DE",
			"FR",
			"PL",
			"UK",
			"NL",
			"TR",
			"ES",
			"IT",
			"SE",
			"RU",
			"PT",
			"AT",
		],
	},
	br: {
		given: [
			"Lucas",
			"Gabriel",
			"Matheus",
			"Pedro",
			"João",
			"Enzo",
			"Davi",
			"Thiago",
			"Rafael",
			"Gustavo",
			"Mati",
			"Santi",
			"Diego",
			"Juan",
			"Pedrinho",
			"Julia",
			"Ana",
			"Bia",
		],
		word: [
			"Gato",
			"Lobo",
			"Mito",
			"Craque",
			"Brabo",
			"Monstro",
			"Patrão",
			"Feijão",
			"Coxinha",
			"Tigrão",
			"Brasil",
			"Macaco",
			"Tatu",
			"Capivara",
			"Loco",
			"Pibe",
		],
		tag: ["BR", "AR", "CL", "MX", "PE", "CO"],
	},
	au: {
		given: [
			"Jack",
			"Noah",
			"Oliver",
			"Harper",
			"Charlie",
			"Lachie",
			"Cooper",
			"Riley",
			"Mia",
			"Isla",
			"Matilda",
			"Archie",
		],
		word: [
			"Roo",
			"Dingo",
			"Croc",
			"Koala",
			"Wombat",
			"Snag",
			"Vegemite",
			"Mate",
			"Larrikin",
			"Kiwi",
			"Surfer",
			"Bogan",
		],
		tag: ["AU", "NZ"],
	},
};
const ADJ = [
	"Dark",
	"Mega",
	"Ultra",
	"Tiny",
	"Big",
	"Lil",
	"Epic",
	"Silent",
	"Crazy",
	"Lazy",
	"Angry",
	"Happy",
	"Sneaky",
	"Iron",
	"Red",
	"Blue",
	"Golden",
	"Toxic",
	"Cool",
	"Sad",
	"Mad",
	"Fat",
	"Baby",
	"Evil",
	"Holy",
	"Wild",
	"Super",
	"Hyper",
	"Sleepy",
	"Spicy",
];
const DECOR: [string, string][] = [
	["xX_", "_Xx"],
	["★", "★"],
	["~", "~"],
	["", " ツ"],
	["『", "』"],
	["•", "•"],
	["", "_"],
	["꧁", "꧂"],
	["", " :)"],
	["", "!!"],
];
const SMALL: Record<string, string> = Object.fromEntries(
	[..."abcdefghijklmnopqrstuvwxyz"].map((c, i) => [
		c,
		[..."ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ"][i],
	]),
);

const rnd = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const num = (): string => {
	const r = Math.random();
	if (r < 0.3) return String(Math.floor(Math.random() * 100));
	if (r < 0.5)
		return String(1990 + Math.floor(Math.random() * 30)).slice(
			Math.random() < 0.5 ? 2 : 0,
		);
	if (r < 0.6)
		return rnd(["69", "420", "123", "777", "1337", "99", "007", "666", "321"]);
	return String(Math.floor(Math.random() * 10000));
};
/** 書き方のくせ（小文字・大文字・アンダーバーなど） */
const style = (s: string): string => {
	const r = Math.random();
	if (r < 0.25) return s.toLowerCase();
	if (r < 0.3) return s.toUpperCase();
	if (r < 0.34) return [...s.toLowerCase()].map((c) => SMALL[c] ?? c).join("");
	return s;
};
const join = (a: string, b: string): string => {
	const r = Math.random();
	return r < 0.5 ? a + b : r < 0.75 ? `${a}_${b}` : `${a} ${b}`;
};

const pickKind = (): Kind => {
	let r = Math.random() * KINDS.reduce((a, [, w]) => a + w, 0);
	for (const [k, w] of KINDS) {
		if (r < w) return k;
		r -= w;
	}
	return "thing";
};
/** その地域の一覧から1つ（ないときやたまに、どこにでもいる一覧から） */
const from = (l: Record<NameOrigin, string[]>, o: NameOrigin): string =>
	rnd(Math.random() < 0.7 && l[o].length ? l[o] : l.any);
const given = (o: NameOrigin) =>
	rnd(Math.random() < 0.75 ? PARTS[o].given : PARTS.any.given);
const word = (o: NameOrigin) =>
	rnd(Math.random() < 0.6 ? PARTS[o].word : PARTS.any.word);

const LEET: Record<string, string> = {
	a: "4",
	e: "3",
	i: "1",
	o: "0",
	s: "5",
	t: "7",
};
/** 綴りの遊び（リート語・まぜ書き・逆さ・のばす・xXx） */
const twist = (s: string): string => {
	const r = Math.random();
	if (r < 0.3) return [...s].map((c) => LEET[c.toLowerCase()] ?? c).join("");
	if (r < 0.5)
		return [...s]
			.map((c, i) => (i % 2 ? c.toUpperCase() : c.toLowerCase()))
			.join("");
	if (r < 0.65) return [...s].reverse().join("");
	if (r < 0.85)
		return s + (s.at(-1) ?? "").repeat(2 + Math.floor(Math.random() * 4));
	return `xXx${s}xXx`;
};

/** キャラ・有名人・ミーム、または下ネタ・挑発の名前。言葉に数字やつけ足しを組み合わせる */
const crude = (o: NameOrigin, k: "fame" | "crude"): [string, boolean] => {
	const c = CRUDE[Math.random() < 0.65 ? o : "any"];
	const pick = () =>
		rnd(
			k === "crude"
				? c.dirty
				: c.chara.length && Math.random() < 0.45
					? c.chara
					: c.meme,
		);
	let s = pick();
	const r = Math.random();
	if (r < 0.4) return [s, true];
	if (r < 0.55) s = rnd(c.head) + s;
	else if (r < 0.75) s += rnd(c.tail);
	else if (r < 0.9) s += Math.random() < 0.5 ? num() : `_${num()}`;
	else s = join(s, pick());
	return [s, false];
};

/** 種類ごとの名前。2つめは言葉そのままか（そのままなら長くても入る） */
const byKind = (k: Kind, o: NameOrigin): [string, boolean] => {
	const r = Math.random();
	switch (k) {
		case "self": {
			const s = from(SELF, o);
			return r < 0.85 ? [s, true] : [s + num(), false];
		}
		case "given": {
			const g = given(o);
			if (r < 0.4) return [g, true];
			if (r < 0.75)
				return [g + (Math.random() < 0.5 ? num() : `_${num()}`), false];
			if (r < 0.9)
				return [
					rnd(["TTV_", "YT_", "ttv ", "its", "im", "the", "Mr", "Not"]) + g,
					false,
				];
			return [join(g, word(o)), false];
		}
		case "game":
			if (r < 0.12)
				return [`Guest${1000 + Math.floor(Math.random() * 9000)}`, true];
			return [from(GAME, o), true];
		case "thing":
			if (r < 0.25) return [from(THING, o), true];
			if (r < 0.45) return [word(o), true];
			if (r < 0.6) return [word(o) + num(), false];
			if (r < 0.85) return [join(rnd(ADJ), word(o)), false];
			return [join(word(o), word(o)), false];
		case "play":
			if (r < 0.6) return [from(PLAY, o), true];
			return [twist(Math.random() < 0.5 ? given(o) : word(o)), false];
		default:
			return crude(o, k);
	}
};

/** 長すぎる名前は入らない（言葉そのままのものは入る） */
const MAX_LEN = 15;

/** その地域の人の名前を1つ。used にある名前はなるべく避ける */
export const makeName = (o: NameOrigin, used: Set<string>): string => {
	for (let i = 0; i < 20; i++) {
		const k = pickKind();
		let [s, plain] = byKind(k, o);
		// 書き方のくせ・飾り・国の印は、どの種類にもつく（ゲーマータグに多い）
		if (k !== "play" && /^[ -~]+$/.test(s)) s = style(s);
		if (Math.random() < 0.1) {
			const [a, b] = rnd(DECOR);
			s = a + s + b;
			plain = false;
		}
		const tag = PARTS[o].tag;
		if (tag.length && Math.random() < 0.25) {
			s = `${Math.random() < 0.8 ? `[${rnd(tag)}]` : `【${rnd(tag)}】`} ${s}`;
			plain = false;
		}
		if ((plain || [...s].length <= MAX_LEN) && !used.has(s)) return s;
	}
	return rnd(GAME.any);
};
