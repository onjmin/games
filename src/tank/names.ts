/**
 * CPUの名前。決まったネタ名（NAMES）と、地域ごとの部品から組み立てる名前を混ぜて、
 * ほぼ同じ名前が出ないくらいの種類にする
 */

import { CRUDE } from "./crude";

/** よくいるプレイヤーの名前（名前なしも多い）。どの地域にもいる名前と、その地域に多い名前に分ける */
export const NAMES = {
	/** どこにでもいる */
	any: [
		"potato",
		"kiwi",
		"Mango",
		"xX_Shadow_Xx",
		"NoobMaster69",
		"ProSniper",
		"lagggg",
		"square farmer",
		"no team pls",
		"team?",
		"friend?",
		"dont shoot",
		"1v1 me",
		"free xp",
		"gg ez",
		"ok",
		"?",
		"a",
		"AAAAAA",
		"imnew",
		"lol",
		"hi",
		"afk",
		"Guest4821",
		"player",
		"Tank",
		"no u",
		"Dragon",
		"Phoenix",
		"Ninja",
		"NightWolf",
		"Reaper",
		"Viper",
		"Ghost",
		"Blaze",
		"Frost",
		"Storm",
		"Zero",
		"Kai",
		"Leo",
		"Alex",
		"Turtle",
		"ʟᴜɴᴀ",
		"★Nova★",
		"ツ",
		"Rex",
		"Echo",
	],
	/** 日本 */
	jp: [
		"mochi",
		"tofu",
		"ramen",
		"sushi",
		"たろう",
		"ゆうき",
		"けんた",
		"jp",
		"日本人",
		"初心者です",
		"にゃーん",
		"たこやき",
		"おにぎり",
		"ナナシ",
		"通りすがり",
		"あ",
		"ああああ",
		"草",
		"ｗｗｗ",
		"エンジョイ勢",
		"AIM神",
		"初見",
		"みかん",
		"らいむ",
		"[JP] Sora",
		"【JP】たける",
		"♡yuki♡",
	],
	/** 東南アジア・韓国・中国 */
	asia: [
		"[SG] Wei",
		"[PH] jhay",
		"[MY] Aiman",
		"[VN] Minh",
		"[ID] budi",
		"wkwkwk",
		"lah",
		"Pinoy",
		"아무개",
		"ㅋㅋㅋ",
		"고수",
		"小明",
		"菜鸟",
		"哈哈哈",
	],
	/** アメリカ */
	us: [
		"Kevin",
		"bob",
		"my dad",
		"bruh",
		"Tyler",
		"BigChungus",
		"TTV_Jake",
		"yeet",
		"[US] Hawk",
		"Texas",
		"mom said 5 more min",
		"school pc",
	],
	/** ヨーロッパ */
	eu: [
		"[DE] Lukas",
		"Kartoffel",
		"Jonas",
		"Hans",
		"[FR] Hugo",
		"baguette",
		"[PL] Kuba",
		"kurwa",
		"[UK] Ollie",
		"innit",
		"[NL] Daan",
		"Szymon",
		"[RU] Vanya",
		"Иван",
		"[TR] Emre",
		"[ES] Pablo",
	],
	/** ブラジルなど南米 */
	br: [
		"[BR] Lucas",
		"BR",
		"kkkkkk",
		"rsrsrs",
		"Gabriel",
		"Matheus",
		"Brasil",
		"sou novo",
		"time?",
		"amigo?",
		"não atira",
		"[AR] Mati",
		"Pedrinho",
		"jajaja",
	],
	/** オーストラリア・ニュージーランド */
	au: [
		"[AU] Jack",
		"mate",
		"Kangaroo",
		"Koala",
		"oi",
		"Aussie",
		"[NZ] Kiwi",
		"Noah",
		"Harper",
		"Brekkie",
		"g'day",
	],
};
export type NameOrigin = keyof typeof NAMES;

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

/** その地域の人らしい名前を組み立てる */
const build = (o: NameOrigin): string => {
	const p = PARTS[o];
	const any = PARTS.any;
	const given = () => rnd(Math.random() < 0.75 ? p.given : any.given);
	const word = () => rnd(Math.random() < 0.6 ? p.word : any.word);
	let s: string;
	const r = Math.random();
	if (r < 0.14) s = given();
	else if (r < 0.26) s = given() + (Math.random() < 0.5 ? num() : `_${num()}`);
	else if (r < 0.38) s = word() + num();
	else if (r < 0.52) s = join(rnd(ADJ), word());
	else if (r < 0.62) s = join(given(), word());
	else if (r < 0.7) s = join(word(), word());
	else if (r < 0.76)
		s = rnd(["TTV_", "YT_", "ttv ", "its", "im", "the", "Mr", "Not"]) + given();
	else if (r < 0.8) s = `Guest${1000 + Math.floor(Math.random() * 9000)}`;
	else s = word();
	if (/^[ -~]+$/.test(s)) s = style(s);
	if (Math.random() < 0.12) {
		const [a, b] = rnd(DECOR);
		s = a + s + b;
	}
	if (p.tag.length && Math.random() < 0.3)
		s = `${Math.random() < 0.8 ? `[${rnd(p.tag)}]` : `【${rnd(p.tag)}】`} ${s}`;
	return s;
};

/** 汚い名前・ミーム・キャラの名前を、言葉に数字やつけ足しを組み合わせて作る */
const crude = (o: NameOrigin): [string, boolean] => {
	const c = CRUDE[Math.random() < 0.65 ? o : "any"];
	const word = () => {
		const r = Math.random();
		const l =
			r < 0.35 ? c.dirty : r < 0.7 || !c.chara.length ? c.meme : c.chara;
		return rnd(l);
	};
	let s = word();
	const r = Math.random();
	if (r < 0.35) return [s, true];
	if (r < 0.5) s = rnd(c.head) + s;
	else if (r < 0.7) s += rnd(c.tail);
	else if (r < 0.85) s += Math.random() < 0.5 ? num() : `_${num()}`;
	else if (r < 0.93) s = join(s, word());
	else {
		const [a, b] = rnd(DECOR);
		s = a + s + b;
	}
	if (/^[ -~]+$/.test(s) && Math.random() < 0.5) s = style(s);
	return [s, false];
};

/** 汚い名前・ミーム・キャラの名前の人の割合 */
const CRUDE_RATE = 0.25;

/** 決まったネタ名を使う割合（のこりは組み立てる） */
const FIXED = 0.25;
/** 長すぎる名前は入らない（ネタ名はそのまま） */
const MAX_LEN = 15;

/** その地域の人の名前を1つ。used にある名前はなるべく避ける */
export const makeName = (o: NameOrigin, used: Set<string>): string => {
	if (Math.random() < CRUDE_RATE)
		for (let i = 0; i < 20; i++) {
			// 言葉そのままなら長くても入る（ネタ名と同じ）
			const [s, plain] = crude(o);
			if ((plain || [...s].length <= MAX_LEN) && !used.has(s)) return s;
		}
	if (Math.random() < FIXED) {
		const free = NAMES[o].filter((n) => !used.has(n));
		if (free.length) return rnd(free);
	}
	for (let i = 0; i < 20; i++) {
		const s = build(o);
		if ([...s].length <= MAX_LEN && !used.has(s)) return s;
	}
	return rnd(NAMES.any);
};
