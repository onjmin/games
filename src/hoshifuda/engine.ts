/**
 * 星札デュエルのルール（画面とは切りはなした純粋な状態と手つづき）。
 * CPUはこの Game を clone() して先をためして手をえらぶ（ai.ts）。
 *
 * 盤面：おたがい前列3マス（0〜2）・後列3マス（3〜5）。列（lane）はマス % 3。
 * - ブロック：同じ列の前列にユニットがいると、後列のユニットは攻撃されない。
 * - ウォール：3つの列すべてにユニットがいると、リーダーは攻撃されない。
 *   どちらも「攻撃」だけを防ぐ（特技・効果は届く）。ねらい撃ちは両方を無視する。
 * - におうだち：前列ににおうだちのユニットがいれば、攻撃はそれを狙うしかない（ねらい撃ちは無視できる）。
 * - 貫通：前列のユニットを攻撃すると、後ろのユニットにも同じダメージ。
 * - 毒：毒のユニットがダメージを与えた相手は毒状態になり、毎ターン終了時に1ダメージを受ける。
 *
 * - ステルスのユニットは、ブロックにもウォールにもならない。建物（building）もならない。
 * - 地形：マスごとに地形を置ける（TERRAIN）。ユニットがそのマスに入ると「踏んだ」効果が起きる。
 *
 * テンション：1ターンに1回、1MPで1ためる。3あればテンションスキルを何回でも使える（使うと0になる）。
 *   おうえん（使うとテンション+1）・テンションリンク（テンションが上がったとき）・スキルリンク（スキルを使ったとき）・
 *   スキルブースト（スキルを使った回数ぶん強い）・れんけい（テンション3で出したとき）・必殺技（テンション3で使え、テンションを全部使う）。
 * 後攻：テンション2と「まほうのせいすい」（1回だけ、このターンMP+1。最大MPをこえてもふえる。カードではない）。
 * ヒーロー：ヒーローカードを使うと、ヒーロースキルが使える（1ターンに1回。使うたびに経験がたまり、レベル3まで上がる）。
 * パワフルバッジ：手札から出たときにリーダーにつき、ユニットが倒れてもずっと効く。
 * コイン：GET で手札に加わる。使うと味方1体の BET が起きる（特技ではない）。
 * さくせん：ランダムな3つの効果から1つ選んでユニットにつける。
 *
 * MP：最大MPは毎ターン1増える（10まで）。効果で「このターンだけMPを増やす」「最大MPを増やす（空のMPがふえる）」こともある。
 * 踏み倒し：山札や手札から効果でユニットを出すときは、コストを払わず召喚時の効果も起きない。
 * ぬすむ：相手の山札のランダムなカード1枚のコピーを手札に加える。
 * 武器：リーダーが攻撃するたびに回数が1へり、0で壊れる。武器の「攻撃時」はリーダーの攻撃で起き、「死亡時」は壊れたときに起きる。
 * コストを変えるユニット（tax）：前列にいる間、おたがいの手札のカードのコストが変わる（costOf）。封印や後列では効かない。
 * 手札に戻す：死亡時の効果は起きず、元のコストのカードとして持ち主の手札に入る（手札がいっぱいなら燃える）。
 * 消滅：場からいなくなる。死亡時の効果は起きない。
 * 攻撃不能（frozen）：持ち主の次のターンの終わりまで攻撃できない。封印で解ける。
 * 死相（doomAt）：持ち主の次のターンの終わりに倒れる。封印で消える。
 * 眠り（asleep）：攻撃不能とおなじく持ち主の次のターンの終わりまで攻撃できないが、ダメージを受けると目を覚ます。封印でも解ける。
 * 特技ダメージ+N（spellPower）：場にいる間、自分の特技で与えるダメージ+N。
 * 受けるダメージ2倍（vuln）：受けるダメージが2倍になる。封印で消える。
 * 効果の対象にならない（elusive）：特技や効果でえらぶ相手にならない（ランダムや全体の効果は受ける）。
 * 後列から攻撃すると反撃を受けない（backShot）。
 * 戦闘以外のダメージを受けない（combatOnly）：攻撃と反撃のダメージだけ受ける。dmg の src があれば戦闘（リーダーの攻撃は -1）。
 * 味方にする（takeControl）：敵ユニットをこちらの空いているマスに移す。
 * 両方のリーダーのHPが同時に0になったら両者敗北（winner 3）。
 */

import { CARDS, EXTRA_SKILLS, SKILLS, STRATEGIES } from "./cards";

export type Side = 0 | 1;
export type Rarity = "N" | "R" | "SR" | "LR";
export type Cls = "sw" | "mg" | "pr" | "bt" | "mk" | "mc" | "th" | "as";
export type Kw =
	| "taunt"
	| "haste"
	| "pierce"
	| "snipe"
	| "double"
	| "stealth"
	| "poison"
	| "metal"
	| "rush"
	| "hardMetal"
	| "superPierce"
	| "dark"
	| "hot";

export const KW_NAME: Record<Kw, string> = {
	taunt: "におうだち",
	haste: "速攻",
	pierce: "貫通",
	snipe: "ねらい撃ち",
	double: "2回攻撃",
	stealth: "ステルス",
	poison: "毒",
	metal: "メタルボディ",
	rush: "先制",
	hardMetal: "ハードメタルボディ",
	superPierce: "超貫通",
	dark: "闇の衣",
	hot: "絶好調",
};

/** 盤面のユニットにつけるキーワードのアイコン */
export const KW_ICON: Record<Kw, string> = {
	taunt: "🛡️",
	haste: "💨",
	pierce: "🔱",
	snipe: "🎯",
	double: "⚔️",
	stealth: "👻",
	poison: "🧪",
	metal: "🔩",
	rush: "💢",
	hardMetal: "💎",
	superPierce: "☄️",
	dark: "🌑",
	hot: "🔥",
};

export const KW_HELP: Record<Kw, string> = {
	taunt: "前列にいる間、相手はにおうだちのユニットしか攻撃できない",
	haste: "出したターンに攻撃できる",
	pierce:
		"前列のユニットを攻撃すると、その後ろのユニットにも同じダメージを与える",
	snipe: "ブロック・ウォール・におうだちを無視して、攻撃する相手を選べる",
	double: "1ターンに2回攻撃できる",
	stealth:
		"自分から攻撃するまで、相手の攻撃や効果の対象にならない。ブロック・ウォールにもならない",
	poison: "ダメージを与えたユニットを毒にする（毒：毎ターン終了時に1ダメージ）",
	metal: "3以下のダメージを1にする",
	rush: "出したターンでも、敵ユニットなら攻撃できる",
	hardMetal: "5以下のダメージを1にする",
	superPierce:
		"ユニットを攻撃すると、その後ろのユニットと敵リーダーにも同じダメージを与える",
	dark: "ダメージを受けず、どんな効果も受けない（光の玉で封印される）",
	hot: "絶好調の状態で場に出る。攻撃すると絶好調でなくなる",
};

/** 地形（マスに置く。ユニットがそのマスに入ることを「踏む」という） */
export type Terrain =
	| "slide"
	| "chest"
	| "barrier"
	| "blade"
	| "circle"
	| "bless"
	| "paradise"
	| "oracle";
export const TERRAIN: Record<Terrain, { name: string; icon: string; help: string }> =
	{
		slide: {
			name: "すべる床",
			icon: "⏫",
			help: "このマスのユニットは、前のマスが空いていれば前列にすべる",
		},
		chest: {
			name: "宝箱",
			icon: "🎁",
			help: "ユニットが踏むと、商人の特技か武器のカードを1枚手札に加える。そのあと宝箱はなくなる",
		},
		barrier: {
			name: "バリア床",
			icon: "⚡",
			help: "このマスを踏んだユニットは1ダメージを受ける",
		},
		blade: {
			name: "刃の紋章",
			icon: "🗡️",
			help: "このマスにユニットがいると、リーダーの武器で与えるダメージ+1",
		},
		circle: {
			name: "魔法陣",
			icon: "🔯",
			help: "このマスにユニットがいると、特技で与えるダメージ+1",
		},
		bless: {
			name: "祝福の聖域",
			icon: "🕊️",
			help: "このマスのユニットは、攻撃力がHPと同じになる",
		},
		paradise: {
			name: "しあわせの国",
			icon: "🌈",
			help: "このマスのユニットは攻撃できない",
		},
		oracle: {
			name: "天啓の神域",
			icon: "📜",
			help: "このマスのユニットが倒れると、そのコスト+1のカードを山札から1枚手札に加える。そのあと地形はなくなる",
		},
	};

/** マスかリーダー（i = -1） */
export interface Ref {
	s: Side;
	i: number;
}

export type TargetKind =
	| "enemy"
	| "enemyUnit"
	/** 敵の前列のユニット */
	| "enemyFrontUnit"
	/** 前列のユニット（敵味方） */
	| "frontUnit"
	| "damagedEnemyUnit"
	| "ally"
	| "allyUnit"
	| "anyUnit"
	| "any"
	/** BET をもつ味方ユニット（コイン） */
	| "betAlly";

export interface Ctx {
	side: Side;
	/** ユニットの効果ならそのユニット */
	uid?: number;
	/** ユニットのいる（いた）マス */
	slot?: number;
	target?: Ref;
	/** spellHit のとき、ねらってきた特技 */
	spell?: string;
	/** 死亡時：倒れたユニット（場からはもういない） */
	unit?: Unit;
}

export type Effect = (g: Game, c: Ctx) => void;

/** 拡張パック（そのパックからだけ出るカード） */
export type CardSet = "inmu" | "cookie";

export interface CardDef {
	id: string;
	name: string;
	cls: Cls | "neutral";
	/** 拡張パックのカード。ないものは基本の「星札パック」から出る */
	set?: CardSet;
	/** 同じキャラの別の姿（同じ chara のユニットは攻撃力・HPをそろえ、コストの差は効果で出す） */
	chara?: string;
	type: "unit" | "spell" | "weapon" | "hero";
	cost: number;
	/** 建物（type は unit）。マスを1つ使うが、攻撃せず、攻撃や効果の対象にならず、ブロック・ウォールにもならない。hp は耐久値 */
	building?: boolean;
	/** 特技として数えない（コイン）。「特技を使うたび」などが起きない */
	notSpell?: boolean;
	/** おうえん：使うとテンション+1 */
	cheer?: boolean;
	/** 必殺技：テンションが3のときだけ使え、テンションを全部使う */
	finisher?: boolean;
	/** れんけい：テンションが3のときに手札から出すと起きる */
	link?: Effect;
	/** テンションリンク：味方リーダーのテンションが上がるたび */
	tensionLink?: Effect;
	/** スキルリンク：味方リーダーがテンションスキルを使うたび */
	skillLink?: Effect;
	/** スキルブースト：テンションスキルを使った回数1回につき、手札のこのカードのコストがこれだけ下がる */
	boostCost?: number;
	/** 手札にある間、自分のターンが終わるたびにこのカードのコストがこれだけ下がる */
	handShrink?: number;
	/** この対戦で倒れた味方ユニットの数だけ、手札のこのカードのコストが下がる */
	deadDiscount?: boolean;
	/** BET：コインで起きる効果 */
	bet?: Effect;
	/** パワフルバッジ：手札から出たときリーダーにつき、ずっと効く */
	badge?: Badge;
	/** ヒーローカードのヒーロースキル（レベル1〜3） */
	heroSkills?: HeroSkill[];
	atk?: number;
	hp?: number;
	/** 武器の使用回数 */
	dur?: number;
	/** 武器：リーダーが攻撃したときに受ける反撃ダメージをこの数だけ減らす */
	guard?: number;
	kw?: Kw[];
	/** 効果の説明（キーワードは自動で前につく） */
	text?: string;
	icon: string;
	/** レアリティ（コモン・レア・スーパーレア・レジェンドレア）。効果で出るユニットにはない（レジェンドレアのカットインつきトークンは LR で飾る） */
	rarity?: Rarity;
	/** レジェンドレアか（cards.ts が rarity からつける。デッキに1枚まで・召喚のカットイン） */
	legend?: boolean;
	token?: boolean;
	/** 特技は必須。ユニットの召喚時効果は狙う相手がいなければ不発 */
	target?: TargetKind;
	play?: Effect;
	/** 死亡時（武器は壊れたとき） */
	death?: Effect;
	turnEnd?: Effect;
	turnStart?: Effect;
	/** どちらのプレイヤーのターンでも、ターン終了時（c.side は持ち主。ターンを終えたのは g.cur） */
	anyTurnEnd?: Effect;
	/** turnStart・turnEnd・anyTurnEnd は1度だけ起きる */
	once?: boolean;
	/** 前列にいる間、おたがいの手札のユニット・特技のコストをこれだけ変える */
	tax?: { unit?: number; spell?: number };
	/** HPが減っていない間は攻撃できない */
	calm?: boolean;
	/** 攻撃できない */
	noAttack?: boolean;
	/** 場にいる間、自分の特技で与えるダメージ+N */
	spellPower?: number;
	/** 受けるダメージが2倍（場に出たときから） */
	vuln?: boolean;
	/** 特技や効果でえらぶ相手にならない */
	elusive?: boolean;
	/** 後列から攻撃すると反撃を受けない */
	backShot?: boolean;
	/** 戦闘以外のダメージ（特技・効果・毒など）を受けない */
	combatOnly?: boolean;
	/** 絶好調の間だけ攻撃力がこれだけ高い */
	hotAtk?: number;
	/** ブロック・ウォールにならない（氷塊） */
	noGuard?: boolean;
	/** 攻撃されたとき（攻撃と反撃のあと、生きていれば。c.side は持ち主） */
	attacked?: Effect;
	/** 場にいる間、味方 r が受けるダメージの上限（me はこのユニット。null なら変えない） */
	shield?: (g: Game, me: Ref, r: Ref) => number | null;
	/** 場にいる間、おたがいの回復は、回復するはずだった数のダメージになる */
	healHurts?: boolean;
	/** 相手の特技が味方ユニットをねらうとき、かわりにこのユニットがねらわれる */
	magnet?: boolean;
	/** 相手の特技でねらわれたとき（c.spell はその特技） */
	spellHit?: Effect;
	onAttack?: Effect;
	/** 武器：リーダーがこの武器で攻撃したあと（ダメージのあと。c.target は攻撃した相手。倒したかは g.unitAt(c.target) の hp で見る） */
	afterAttack?: Effect;
	/** 自分が特技を使うたび（特技の効果のあと） */
	onSpell?: Effect;
	/** ほかの味方ユニットが出るたび（c.target は出たユニットのマス） */
	allySummon?: Effect;
	/** CPUの見つもりに足す値（毎ターンの効果など） */
	aiValue?: number;
	/** CPUはこれが true の間、このカードを出さない（生け贄にする味方がいないなど） */
	aiWait?: (g: Game, s: Side) => boolean;
	/** CPUの見つもり：前列にいるときにさらに足す値 */
	aiFront?: number;
	/** CPUの見つもり：持ち主の次のターンのはじめに、ほかのユニットがみな倒れる（once の効果がまだ起きていない間） */
	aiWipe?: boolean;
	/** 系統（見た目の似たモンスターのなかま。cards.ts の KIN）。トークン以外のユニットは必須 */
	kin?: string;
	/** マナレシオの基準をわざと外す理由（scripts/check-cards.ts がこのカードを調べない） */
	ratioOk?: string;
	/** オリカの絵・大きな絵・召喚ボイス（外部URLか data: URI） */
	art?: string;
	/** レジェンドレアにかかわるカード（レジェンドレアが出すトークン・特技）。レジェンドレアと同じカットインと演出 */
	cutin?: boolean;
	bigArt?: string;
	voice?: string;
}

export interface SkillDef {
	name: string;
	text: string;
	target?: TargetKind;
	run: Effect;
}

export interface HeroSkill extends SkillDef {
	cost: number;
	/** このレベルでこの回数使うと次のレベルへ（最後のレベルにはない） */
	up?: number;
}

export interface Badge {
	text: string;
	/** 自分がユニットカードを手札から出したあと（c.target はそのユニットのマス） */
	unitPlay?: (g: Game, c: Ctx, d: CardDef) => void;
	/** 自分のターン終了時 */
	turnEnd?: Effect;
}

/** さくせん：ユニットにつける効果（3つ出て1つ選ぶ） */
export interface Strategy {
	name: string;
	run: Effect;
}

export interface Unit {
	uid: number;
	id: string;
	atk: number;
	hp: number;
	maxHp: number;
	kw: Kw[];
	sick: boolean;
	attacks: number;
	frozen: boolean;
	/** 眠り（攻撃できない。ダメージを受けるか、持ち主の次のターンの終わりに目を覚ます） */
	asleep?: boolean;
	/** 死相：このターン（Game.turn）の終わりに倒れる */
	doomAt?: number;
	/** 受けるダメージ2倍（封印で消える） */
	vuln?: boolean;
	silenced: boolean;
	/** 毒状態（毎ターン終了時に1ダメージ） */
	poisoned: boolean;
	/** 1度だけの効果（once）がもう起きた */
	used: boolean;
	/** 建物 */
	bld: boolean;
}

export interface HandCard {
	id: string;
	cost: number;
}

export interface Player {
	cls: Cls;
	hp: number;
	maxHp: number;
	mana: number;
	maxMana: number;
	tension: number;
	/** このターン、MPでテンションをためた（1ターンに1回） */
	tensionUp: boolean;
	/** テンションスキルを使った回数（スキルブースト） */
	skillCount: number;
	/** テンションスキルを変えた（EXTRA_SKILLS のキー） */
	skill?: string;
	/** 次の1回だけのテンションスキル（EXTRA_SKILLS のキー） */
	skillOnce?: string;
	/** まほうのせいすいがある（後攻。1回だけ） */
	seisui: boolean;
	/** ヒーロー（lv 1〜3・uses このレベルで使った回数・used このターンに使った回数） */
	hero: { id: string; lv: number; uses: number; used: number } | null;
	/** パワフルバッジ（カードid） */
	badges: string[];
	/** マスの地形（0〜5） */
	terrain: (Terrain | null)[];
	deck: string[];
	hand: HandCard[];
	field: (Unit | null)[];
	weapon: { id: string; atk: number; dur: number } | null;
	tempAtk: number;
	/** このターン、リーダーの攻撃が貫通 */
	tempPierce: boolean;
	/** このターンに使った特技の数 */
	spells: number;
	leaderAttacks: number;
	/** この対戦でリーダーが攻撃した回数 */
	leaderAttackTotal?: number;
	fatigue: number;
	/** 次の自分のターン、MPがこれだけ減る */
	manaDown: number;
	/** 次の自分のターンのはじめに手札に加わるカード */
	later?: string[];
	/** この対戦で倒れた味方ユニット（復活でえらぶ。建物はふくまない） */
	dead?: string[];
}

/**
 * 画面の演出にわたす出来事。snap はその出来事の直後の状態（画面はこれを1つずつ描いて動かす）。
 * CPUの試算中（quiet）は作らない。
 */
export type Ev = (
	| { k: "dmg"; ref: Ref; n: number }
	| { k: "heal"; ref: Ref; n: number }
	| { k: "die"; ref: Ref; id: string }
	| { k: "metal"; ref: Ref }
	| { k: "guard"; ref: Ref }
	| { k: "poisoned"; ref: Ref }
	| {
			k: "play";
			side: Side;
			id: string;
			h: number;
			slot?: number;
			target?: Ref;
	  }
	| { k: "summon"; ref: Ref; id: string; hand: boolean; cheat?: boolean }
	/** ユニットの効果（召喚時・死亡時・攻撃時・特技を使うたび・ターンのはじめ／おわり）が起きた */
	| { k: "trig"; side: Side; id: string }
	/** max：最大MPがふえた（でなければこのターンのMP） */
	| { k: "mana"; side: Side; n: number; max: boolean }
	/** 手札にカードが加わった（from：deck＝相手の山札からぬすんだ・hand＝相手の手札からうばった） */
	| { k: "give"; side: Side; id: string; from?: "deck" | "hand" }
	| { k: "cost"; side: Side; n: number }
	| { k: "attack"; from: Ref; to: Ref }
	| { k: "skill"; side: Side; target?: Ref; name: string }
	| { k: "tension"; side: Side }
	| { k: "burn"; side: Side; id: string }
	| { k: "fortune"; side: Side; which: 0 | 1; id: string }
	| { k: "buff"; ref: Ref; atk: number; hp: number }
	| { k: "kw"; ref: Ref; kw: Kw }
	| { k: "kill"; ref: Ref }
	| { k: "freeze"; ref: Ref }
	| { k: "sleep"; ref: Ref }
	| { k: "doom"; ref: Ref }
	| { k: "vuln"; ref: Ref }
	/** 眠っていたユニットがダメージで目を覚ました */
	| { k: "wake"; ref: Ref }
	| { k: "silence"; ref: Ref }
	/** ユニットが持ち主の手札に戻った */
	| { k: "bounce"; ref: Ref; id: string }
	/** ユニットが別のユニットに変わった */
	| { k: "transform"; ref: Ref; id: string }
	/** side の前列と後列が入れかわった */
	| { k: "swap"; side: Side }
	| { k: "weapon"; side: Side; id: string }
	| { k: "draw"; side: Side }
	| { k: "fatigue"; side: Side; n: number }
	| { k: "turn"; side: Side }
	/** ユニットが消滅した */
	| { k: "exile"; ref: Ref; id: string }
	/** マスの地形が変わった（t が null ならなくなった） */
	| { k: "terrain"; ref: Ref; t: Terrain | null }
	/** ユニットが別のマスへ動いた（すべる床） */
	| { k: "move"; from: Ref; to: Ref; pull?: boolean; steal?: boolean }
	/** まほうのせいすいを使った */
	| { k: "seisui"; side: Side }
	/** ヒーローカードを出した・ヒーロースキルを使った（lvup：レベルが上がった） */
	| { k: "hero"; side: Side; id: string; target?: Ref; lvup?: boolean }
	/** パワフルバッジがついた */
	| { k: "badge"; side: Side; id: string }
	/** さくせん（opts の中から選ぶ）・選んだ */
	| { k: "choice"; side: Side; ref: Ref; opts: number[]; pick?: number }
	/** 必殺技でテンションを使った */
	| { k: "finisher"; side: Side; id: string }
) & { snap?: Game };

export type Action =
	| { t: "play"; h: number; slot?: number; target?: Ref }
	| { t: "attack"; from: number; to: Ref }
	| { t: "tension"; target?: Ref }
	| { t: "seisui" }
	| { t: "hero"; target?: Ref }
	/** さくせん：出た効果の i 番目を選ぶ */
	| { t: "choose"; i: number }
	| { t: "end" };

export const START_HP = 25;
export const MAX_MANA = 10;
export const HAND_MAX = 10;
export const MAX_TENSION = 3;
/** 1ターンの持ち時間（ライバルズのCBTの「持ち時間2分」。演出中は数えない） */
export const TURN_MS = 120_000;
export const TURN_LIMIT = 60;
/**
 * 効果で出すユニットの置き場の順。ライバルズの「上段前列、中段前列、下段前列、上段後列、中段後列、下段後列」
 * （gamebiz 2017-06-08 https://gamebiz.jp/news/186417 ）を、縦向きの盤面で上段＝左として置きかえたもの
 */
export const SUMMON_ORDER = [0, 1, 2, 3, 4, 5];

export const card = (id: string): CardDef => {
	const c = CARDS[id];
	if (!c) throw new Error(`カードがない: ${id}`);
	return c;
};

export const laneOf = (slot: number): number => slot % 3;
export const isFront = (slot: number): boolean => slot < 3;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

const mulberry = (a: number): number => {
	let t = (a + 0x6d2b79f5) | 0;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const newPlayer = (cls: Cls, deck: string[]): Player => ({
	cls,
	hp: START_HP,
	maxHp: START_HP,
	mana: 0,
	maxMana: 0,
	tension: 0,
	tensionUp: false,
	skillCount: 0,
	seisui: false,
	hero: null,
	badges: [],
	terrain: [null, null, null, null, null, null],
	deck: [...deck],
	hand: [],
	field: [null, null, null, null, null, null],
	weapon: null,
	tempAtk: 0,
	tempPierce: false,
	spells: 0,
	leaderAttacks: 0,
	fatigue: 0,
	manaDown: 0,
});

export class Game {
	p: [Player, Player];
	cur: Side = 0;
	first: Side = 0;
	turn = 0;
	seed: number;
	/** null＝つづく・0/1＝勝った側・2＝引き分け（ターンの上限）・3＝両者敗北 */
	winner: Side | 2 | 3 | null = null;
	/** さくせんの選択待ち（opts は STRATEGIES の番号） */
	choice: { side: Side; uid: number; opts: number[] } | null = null;
	/** 特技の効果を起こしている間、その特技を使った側（特技ダメージ+のため） */
	spellSide: Side | null = null;
	uidSeq = 1;
	events: Ev[] = [];
	log: string[] = [];
	/** CPUの試算中は記録をへらす */
	quiet = false;
	/** 占いの回数（演出用） */
	fortunes = 0;

	constructor(
		clsA: Cls,
		deckA: string[],
		clsB: Cls,
		deckB: string[],
		seed: number,
	) {
		this.seed = seed >>> 0;
		this.p = [newPlayer(clsA, deckA), newPlayer(clsB, deckB)];
	}

	// ───────── 乱数 ─────────

	rand(): number {
		this.seed = (this.seed + 0x6d2b79f5) >>> 0;
		return mulberry(this.seed);
	}
	pick<T>(arr: T[]): T | undefined {
		return arr.length ? arr[Math.floor(this.rand() * arr.length)] : undefined;
	}
	shuffle<T>(arr: T[]): void {
		for (let i = arr.length - 1; i > 0; i--) {
			const j = Math.floor(this.rand() * (i + 1));
			[arr[i], arr[j]] = [arr[j], arr[i]];
		}
	}

	clone(): Game {
		const g = Object.create(Game.prototype) as Game;
		g.p = this.p.map((p) => ({
			...p,
			deck: [...p.deck],
			hand: p.hand.map((h) => ({ ...h })),
			field: p.field.map((u) => (u ? { ...u, kw: [...u.kw] } : null)),
			weapon: p.weapon ? { ...p.weapon } : null,
			hero: p.hero ? { ...p.hero } : null,
			badges: [...p.badges],
			terrain: [...p.terrain],
			later: [...(p.later ?? [])],
			dead: [...(p.dead ?? [])],
		})) as [Player, Player];
		g.choice = this.choice
			? { ...this.choice, opts: [...this.choice.opts] }
			: null;
		g.spellSide = this.spellSide;
		g.cur = this.cur;
		g.first = this.first;
		g.turn = this.turn;
		g.seed = this.seed;
		g.winner = this.winner;
		g.uidSeq = this.uidSeq;
		g.events = [];
		g.log = [];
		g.quiet = true;
		g.fortunes = this.fortunes;
		return g;
	}

	say(msg: string): void {
		if (!this.quiet) this.log.push(msg);
	}
	ev(e: Ev): void {
		if (!this.quiet) this.events.push({ ...e, snap: this.clone() });
	}
	/** いま効果を起こしているカード（占いの演出で文を出すため） */
	source = "";

	// ───────── はじまり ─────────

	/** 山札をまぜて先攻・後攻をきめ、手札をくばる（マリガンはこのあと） */
	setup(first?: Side): void {
		for (const p of this.p) {
			this.shuffle(p.deck);
		}
		this.first = first ?? (this.rand() < 0.5 ? 0 : 1);
		const second = other(this.first);
		for (const s of [this.first, second]) for (let i = 0; i < 3; i++) this.drawRaw(s);
		// 後攻はテンション2と「まほうのせいすい」から（ライバルズの2020年7月からのルール。RESEARCH.md）
		this.p[second].tension = 2;
		this.p[second].seisui = true;
	}

	/** えらんだ手札を山札にもどし、同じ枚数引きなおす */
	mulligan(s: Side, idx: number[]): void {
		const p = this.p[s];
		const back = idx
			.sort((a, b) => b - a)
			.map((i) => p.hand.splice(i, 1)[0])
			.filter(Boolean);
		for (let i = 0; i < back.length; i++) this.drawRaw(s);
		for (const h of back) p.deck.push(h.id);
		this.shuffle(p.deck);
	}

	start(): void {
		this.cur = this.first;
		this.beginTurn();
	}

	private drawRaw(s: Side): void {
		const p = this.p[s];
		const id = p.deck.shift();
		if (id) p.hand.push({ id, cost: card(id).cost });
	}

	// ───────── 見る ─────────

	unitAt(r: Ref): Unit | null {
		return r.i < 0 ? null : this.p[r.s].field[r.i];
	}
	findUid(uid: number): Ref | null {
		for (const s of [0, 1] as Side[]) {
			const i = this.p[s].field.findIndex((u) => u?.uid === uid);
			if (i >= 0) return { s, i };
		}
		return null;
	}
	/** 生きているユニットのマス（建物は入れない） */
	units(s: Side): Ref[] {
		const out: Ref[] = [];
		this.p[s].field.forEach((u, i) => {
			if (u && u.hp > 0 && !u.bld) out.push({ s, i });
		});
		return out;
	}
	/** 建物のマス */
	buildings(s: Side): Ref[] {
		const out: Ref[] = [];
		this.p[s].field.forEach((u, i) => {
			if (u && u.hp > 0 && u.bld) out.push({ s, i });
		});
		return out;
	}
	/** ブロック・ウォールになるユニット（ステルスと建物はならない） */
	private guards(u: Unit | null): boolean {
		return (
			!!u && !u.bld && !this.has(u, "stealth") && !card(u.id).noGuard
		);
	}
	/** 闇の衣：ダメージも効果も受けない */
	immune(u: Unit | null): boolean {
		return !!u && this.has(u, "dark");
	}
	/** テンションスキル（変わっていればそちら） */
	skillOf(s: Side): SkillDef {
		const p = this.p[s];
		const k = p.skillOnce ?? p.skill;
		if (k?.startsWith("cls:")) return SKILLS[k.slice(4) as Cls];
		return (k && EXTRA_SKILLS[k]) || SKILLS[p.cls];
	}
	/** ヒーロースキル（いまのレベル） */
	heroSkill(s: Side): HeroSkill | null {
		const h = this.p[s].hero;
		return h ? (card(h.id).heroSkills?.[h.lv - 1] ?? null) : null;
	}
	/** s の味方で、地形 t のマスにいるユニットの数 */
	onTerrain(s: Side, t: Terrain): number {
		return this.units(s).filter((r) => this.p[s].terrain[r.i] === t).length;
	}
	emptySlots(s: Side): number[] {
		const out: number[] = [];
		this.p[s].field.forEach((u, i) => {
			if (!u) out.push(i);
		});
		return out;
	}
	has(u: Unit, k: Kw): boolean {
		return !u.silenced && u.kw.includes(k);
	}
	/** 3つの列すべてにユニットがいる（ステルス・建物は数えない） */
	wall(s: Side): boolean {
		const f = this.p[s].field;
		for (let l = 0; l < 3; l++)
			if (!this.guards(f[l]) && !this.guards(f[l + 3])) return false;
		return true;
	}
	blocked(s: Side, slot: number): boolean {
		return !isFront(slot) && this.guards(this.p[s].field[slot - 3]);
	}
	leaderAtk(s: Side): number {
		const p = this.p[s];
		// 刃の紋章：武器で与えるダメージ+1
		const blade = p.weapon ? this.onTerrain(s, "blade") : 0;
		return (p.weapon?.atk ?? 0) + p.tempAtk + blade;
	}
	/** 手札のカードの今のコスト（前列にいる tax のユニットのぶんを足す） */
	costOf(s: Side, h: HandCard): number {
		const d = card(h.id);
		const kind =
			d.type === "unit" ? "unit" : d.type === "spell" && !d.notSpell ? "spell" : null;
		let n = h.cost - (d.boostCost ?? 0) * this.p[s].skillCount;
		if (d.deadDiscount) n -= this.p[s].dead?.length ?? 0;
		if (kind)
			for (const p of this.p)
				for (let i = 0; i < 3; i++) {
					const u = p.field[i];
					if (u && u.hp > 0 && !u.silenced) n += card(u.id).tax?.[kind] ?? 0;
				}
		return Math.max(0, n);
	}

	/** 効果でねらえる相手 */
	targets(s: Side, kind: TargetKind): Ref[] {
		const o = other(s);
		const elusive = (u: Unit) => !u.silenced && !!card(u.id).elusive;
		const enemyUnits = this.units(o).filter((r) => {
			const u = this.unitAt(r) as Unit;
			return !this.has(u, "stealth") && !this.immune(u) && !elusive(u);
		});
		const allyUnits = this.units(s).filter((r) => {
			const u = this.unitAt(r) as Unit;
			return !this.immune(u) && !elusive(u);
		});
		switch (kind) {
			case "betAlly":
				return allyUnits.filter((r) => {
					const u = this.unitAt(r) as Unit;
					return !u.silenced && !!card(u.id).bet;
				});
			case "enemy":
				return [...enemyUnits, { s: o, i: -1 }];
			case "enemyUnit":
				return enemyUnits;
			case "enemyFrontUnit":
				return enemyUnits.filter((r) => isFront(r.i));
			case "frontUnit":
				return [...allyUnits, ...enemyUnits].filter((r) => isFront(r.i));
			case "damagedEnemyUnit":
				return enemyUnits.filter((r) => {
					const u = this.unitAt(r) as Unit;
					return u.hp < u.maxHp;
				});
			case "ally":
				return [...allyUnits, { s, i: -1 }];
			case "allyUnit":
				return allyUnits;
			case "anyUnit":
				return [...allyUnits, ...enemyUnits];
			case "any":
				return [...allyUnits, ...enemyUnits, { s, i: -1 }, { s: o, i: -1 }];
		}
	}

	canUnitAttack(s: Side, slot: number): boolean {
		const u = this.p[s].field[slot];
		if (!u || u.bld || u.frozen || u.asleep || u.atk <= 0) return false;
		if (this.calm(u)) return false;
		if (card(u.id).noAttack && !u.silenced) return false;
		if (this.p[s].terrain[slot] === "paradise") return false;
		if (u.attacks >= (this.has(u, "double") ? 2 : 1)) return false;
		if (u.sick && !this.has(u, "haste")) {
			// 先制：出したターンでも敵ユニットなら攻撃できる
			if (!this.has(u, "rush")) return false;
			return this.attackTargets(s, slot).some((r) => r.i >= 0);
		}
		return true;
	}
	/** HPが減っていないので攻撃できない（calm） */
	calm(u: Unit): boolean {
		return !u.silenced && !!card(u.id).calm && u.hp >= u.maxHp;
	}
	canLeaderAttack(s: Side): boolean {
		const p = this.p[s];
		return this.leaderAtk(s) > 0 && p.leaderAttacks < 1;
	}

	/** 攻撃でねらえる相手（from：マス・-1＝リーダー） */
	attackTargets(s: Side, from: number): Ref[] {
		const o = other(s);
		const snipe = from >= 0 && this.has(this.p[s].field[from] as Unit, "snipe");
		const reach = this.units(o).filter((r) => {
			const u = this.unitAt(r) as Unit;
			if (this.has(u, "stealth")) return false;
			return snipe || !this.blocked(o, r.i);
		});
		const taunts = reach.filter(
			(r) => isFront(r.i) && this.has(this.unitAt(r) as Unit, "taunt"),
		);
		if (taunts.length && !snipe) return taunts;
		// 先制だけで攻撃する（出したばかり）ときは、リーダーをねらえない
		const fu = from >= 0 ? this.p[s].field[from] : null;
		const rushOnly = !!fu && fu.sick && !this.has(fu, "haste");
		if ((snipe || !this.wall(o)) && !rushOnly) reach.push({ s: o, i: -1 });
		return reach;
	}

	/** いまえらべる手すべて（CPUと画面の両方がつかう） */
	legal(): Action[] {
		if (this.winner !== null) return [];
		const s = this.cur;
		const p = this.p[s];
		// さくせんの選択待ちなら、選ぶ手だけ
		if (this.choice)
			return this.choice.opts.map((_, i) => ({ t: "choose", i }) as Action);
		const out: Action[] = [];
		const seen = new Set<string>();
		p.hand.forEach((h, idx) => {
			const cost = this.costOf(s, h);
			if (cost > p.mana) return;
			const key = `${h.id}:${cost}`;
			if (seen.has(key)) return;
			seen.add(key);
			const d = card(h.id);
			if (d.finisher && p.tension < MAX_TENSION) return;
			if (d.type === "unit") {
				const slots = this.emptySlots(s);
				const ts = d.target ? this.targets(s, d.target) : [];
				for (const slot of slots) {
					if (ts.length)
						for (const target of ts)
							out.push({ t: "play", h: idx, slot, target });
					else out.push({ t: "play", h: idx, slot });
				}
			} else if (d.target) {
				const ts = this.targets(s, d.target);
				for (const target of ts) out.push({ t: "play", h: idx, target });
				// 武器は、ねらう相手がいなくても装備できる（効果は出ない）
				if (!ts.length && d.type === "weapon") out.push({ t: "play", h: idx });
			} else out.push({ t: "play", h: idx });
		});
		p.field.forEach((_, i) => {
			if (this.canUnitAttack(s, i))
				for (const to of this.attackTargets(s, i))
					out.push({ t: "attack", from: i, to });
		});
		if (this.canLeaderAttack(s))
			for (const to of this.attackTargets(s, -1))
				out.push({ t: "attack", from: -1, to });
		if (p.tension >= MAX_TENSION) {
			// テンションがあれば、1ターンに何回でも使える
			const sk = this.skillOf(s);
			if (sk.target)
				for (const target of this.targets(s, sk.target))
					out.push({ t: "tension", target });
			else out.push({ t: "tension" });
		} else if (!p.tensionUp && p.mana >= 1) out.push({ t: "tension" });
		if (p.seisui) out.push({ t: "seisui" });
		const hs = this.heroSkill(s);
		if (hs && p.hero && p.hero.used < 1 && hs.cost <= p.mana) {
			if (hs.target)
				for (const target of this.targets(s, hs.target))
					out.push({ t: "hero", target });
			else out.push({ t: "hero" });
		}
		out.push({ t: "end" });
		return out;
	}

	// ───────── うごかす ─────────

	apply(a: Action): void {
		if (this.winner !== null) return;
		if (this.choice && a.t !== "choose") return;
		switch (a.t) {
			case "choose":
				this.choose(a.i);
				break;
			case "seisui":
				this.useSeisui();
				break;
			case "hero":
				this.useHero(a.target);
				break;
			case "play":
				this.playCard(a.h, a.slot, a.target);
				break;
			case "attack":
				this.attack(a.from, a.to);
				break;
			case "tension":
				this.tension(a.target);
				break;
			case "end":
				this.endTurn();
				break;
		}
	}

	private beginTurn(): void {
		const s = this.cur;
		const p = this.p[s];
		this.turn++;
		p.maxMana = Math.min(MAX_MANA, p.maxMana + 1);
		p.mana = p.maxMana;
		p.tensionUp = false;
		p.spells = 0;
		p.leaderAttacks = 0;
		if (p.hero) p.hero.used = 0;
		for (const u of p.field)
			if (u) {
				u.sick = false;
				u.attacks = 0;
			}
		this.ev({ k: "turn", side: s });
		if (p.manaDown > 0) {
			const n = Math.min(p.manaDown, p.mana);
			p.manaDown = 0;
			if (n > 0) {
				p.mana -= n;
				this.ev({ k: "mana", side: s, n: -n, max: false });
			}
		}
		this.draw(s, 1);
		if (p.later?.length) {
			const ids = p.later;
			p.later = [];
			for (const id of ids) this.giveHand(s, id);
		}
		this.trigger(s, "turnStart");
		this.resolve();
	}

	private endTurn(): void {
		const s = this.cur;
		this.trigger(s, "turnEnd");
		this.resolve();
		if (this.winner !== null) return;
		// パワフルバッジ：自分のターン終了時
		for (const id of [...this.p[s].badges]) {
			const b = card(id).badge;
			if (!b?.turnEnd) continue;
			this.source = id;
			this.ev({ k: "trig", side: s, id });
			b.turnEnd(this, { side: s });
			this.resolve();
			if (this.winner !== null) return;
		}
		// どちらのターンでも起きる効果（ターンを終えた側のユニットから）
		this.trigger(s, "anyTurnEnd");
		this.trigger(other(s), "anyTurnEnd");
		this.resolve();
		if (this.winner !== null) return;
		// 毒：おたがいの毒状態のユニットに1ダメージ
		for (const side of [s, other(s)])
			this.p[side].field.forEach((u, i) => {
				if (u?.poisoned && u.hp > 0) this.dmg({ s: side, i }, 1);
			});
		this.resolve();
		if (this.winner !== null) return;
		// 死相：その時が来たユニットは倒れる
		this.p[s].field.forEach((u, i) => {
			if (u?.doomAt !== undefined && this.turn >= u.doomAt && u.hp > 0) {
				u.doomAt = undefined;
				this.kill({ s, i });
			}
		});
		this.resolve();
		if (this.winner !== null) return;
		const p = this.p[s];
		for (const u of p.field)
			if (u) {
				u.frozen = false;
				u.asleep = false;
			}
		// 手札にある間に安くなっていくカード
		for (const h of p.hand) {
			const n = card(h.id).handShrink;
			if (n) h.cost = Math.max(0, h.cost - n);
		}
		p.tempAtk = 0;
		p.tempPierce = false;
		if (this.turn >= TURN_LIMIT) {
			this.winner = 2;
			this.say("ターンの上限。引き分け");
			return;
		}
		this.cur = other(s);
		this.beginTurn();
	}

	private trigger(s: Side, key: "turnStart" | "turnEnd" | "anyTurnEnd"): void {
		const list = this.p[s].field
			.map((u, i) => ({ u, i }))
			.filter((x) => x.u && !x.u.silenced && card(x.u.id)[key]);
		for (const { u, i } of list) {
			if (!u || u.hp <= 0 || this.p[s].field[i] !== u) continue;
			const d = card(u.id);
			if (d.once) {
				if (u.used) continue;
				u.used = true;
			}
			this.source = u.id;
			this.ev({ k: "trig", side: s, id: u.id });
			d[key]?.(this, { side: s, uid: u.uid, slot: i });
			if (this.winner !== null) return;
		}
	}

	private playCard(h: number, slot?: number, target?: Ref): void {
		const s = this.cur;
		const p = this.p[s];
		const hc = p.hand[h];
		if (!hc) return;
		const cost = this.costOf(s, hc);
		if (cost > p.mana) return;
		const d = card(hc.id);
		if (d.type === "unit" && (slot === undefined || p.field[slot])) return;
		if (d.finisher && p.tension < MAX_TENSION) return;
		p.mana -= cost;
		p.hand.splice(h, 1);
		// れんけいは、出す前のテンションで決まる（おうえんで3になっても起きない）
		const linked = !!d.link && p.tension >= MAX_TENSION;
		const isSpell = d.type === "spell" && !d.notSpell;
		// 相手の「特技を引きよせる」ユニットがいれば、ねらいがそちらへ移る
		let magnet: Unit | null = null;
		if (isSpell && target && target.i >= 0 && target.s !== s) {
			const m = this.units(target.s).find((r) => {
				const u = this.unitAt(r);
				return !!u && !u.silenced && !!card(u.id).magnet;
			});
			if (m && m.i !== target.i) {
				target = m;
				magnet = this.unitAt(m);
			}
		}
		this.ev({ k: "play", side: s, id: d.id, h, slot, target });
		if (magnet) this.ev({ k: "trig", side: other(s), id: magnet.id });
		this.say(`${s === 0 ? "あなた" : "CPU"}：${d.name}`);
		this.source = d.id;
		// 必殺技：テンションを全部使う
		if (d.finisher) {
			p.tension = 0;
			this.ev({ k: "finisher", side: s, id: d.id });
		}
		// おうえん：使うとテンション+1
		if (d.cheer) this.gainTension(s, 1);
		this.source = d.id;
		if (d.type === "unit" && slot !== undefined) {
			const u = this.makeUnit(d.id);
			p.field[slot] = u;
			this.ev({ k: "summon", ref: { s, i: slot }, id: d.id, hand: true });
			if (!u.bld) this.enter(s, slot);
			const at = this.findUid(u.uid)?.i ?? slot;
			this.source = d.id;
			if (d.play && (!d.target || target)) {
				this.ev({ k: "trig", side: s, id: d.id });
				d.play(this, { side: s, uid: u.uid, slot: at, target });
			}
			if (linked && d.link) {
				this.source = d.id;
				this.ev({ k: "trig", side: s, id: d.id });
				d.link(this, { side: s, uid: u.uid, slot: at, target });
			}
			if (d.badge) {
				p.badges.push(d.id);
				this.ev({ k: "badge", side: s, id: d.id });
			}
			if (!u.bld) {
				this.triggerSummon(s, at);
				this.triggerBadges(s, d, at);
			}
		} else if (d.type === "weapon") {
			this.equip(s, d.id);
			d.play?.(this, { side: s, target });
		} else if (d.type === "hero") {
			p.hero = { id: d.id, lv: 1, uses: 0, used: 0 };
			this.ev({ k: "hero", side: s, id: d.id });
			d.play?.(this, { side: s, target });
		} else {
			const hit =
				isSpell && target && target.i >= 0 && target.s !== s
					? this.unitAt(target)
					: null;
			if (isSpell) this.spellSide = s;
			d.play?.(this, { side: s, target });
			if (linked && d.link) d.link(this, { side: s, target });
			this.spellSide = null;
			const hr = hit ? this.findUid(hit.uid) : null;
			if (hit && hr && !hit.silenced && card(hit.id).spellHit) {
				this.source = hit.id;
				this.ev({ k: "trig", side: hr.s, id: hit.id });
				card(hit.id).spellHit?.(this, {
					side: hr.s,
					uid: hit.uid,
					slot: hr.i,
					spell: d.id,
				});
			}
			if (isSpell) {
				p.spells++;
				this.resolve();
				this.triggerSpell(s);
			}
		}
		this.resolve();
	}

	/** パワフルバッジ：自分がユニットカードを出したあと */
	private triggerBadges(s: Side, d: CardDef, at: number): void {
		for (const id of [...this.p[s].badges]) {
			const b = card(id).badge;
			if (!b?.unitPlay) continue;
			this.source = id;
			b.unitPlay(this, { side: s, target: { s, i: at } }, d);
		}
	}

	// ───────── テンション・せいすい・ヒーロー・さくせん ─────────

	/** テンションを上げる（3まで）。上がったらテンションリンクが起きる */
	gainTension(s: Side, n: number): void {
		const p = this.p[s];
		const got = Math.min(n, MAX_TENSION - p.tension);
		if (got <= 0) return;
		p.tension += got;
		this.ev({ k: "tension", side: s });
		const src = this.source;
		const list = p.field
			.map((u, i) => ({ u, i }))
			.filter((x) => x.u && !x.u.silenced && card(x.u.id).tensionLink);
		for (const { u, i } of list) {
			if (!u || u.hp <= 0 || p.field[i] !== u) continue;
			this.source = u.id;
			this.ev({ k: "trig", side: s, id: u.id });
			card(u.id).tensionLink?.(this, { side: s, uid: u.uid, slot: i });
		}
		this.source = src;
	}

	/** まほうのせいすい：このターンMP+1（最大MPをこえてもふえる） */
	private useSeisui(): void {
		const s = this.cur;
		const p = this.p[s];
		if (!p.seisui) return;
		p.seisui = false;
		p.mana += 1;
		this.ev({ k: "seisui", side: s });
		this.ev({ k: "mana", side: s, n: 1, max: false });
	}

	/** ヒーロースキルを使う（1ターンに1回。使った回数でレベルが上がる） */
	private useHero(target?: Ref): void {
		const s = this.cur;
		const p = this.p[s];
		const h = p.hero;
		const hs = this.heroSkill(s);
		if (!h || !hs || h.used >= 1 || hs.cost > p.mana) return;
		if (hs.target && !target) return;
		p.mana -= hs.cost;
		h.used++;
		h.uses++;
		let lvup = false;
		if (hs.up && h.uses >= hs.up && h.lv < 3) {
			h.lv++;
			h.uses = 0;
			lvup = true;
		}
		this.source = h.id;
		this.ev({ k: "hero", side: s, id: h.id, target, lvup });
		this.say(`${s === 0 ? "あなた" : "CPU"}：ヒーロースキル「${hs.name}」`);
		hs.run(this, { side: s, target });
		this.resolve();
	}

	/** さくせん：ユニットにランダムな3つの効果を出し、1つ選ばせる（相手のターンならランダム） */
	strategy(r: Ref): void {
		const u = this.unitAt(r);
		if (!u || u.hp <= 0 || this.immune(u)) return;
		const pool = STRATEGIES.map((_, i) => i);
		const opts: number[] = [];
		for (let k = 0; k < 3 && pool.length; k++)
			opts.push(pool.splice(Math.floor(this.rand() * pool.length), 1)[0]);
		this.ev({ k: "choice", side: r.s, ref: r, opts });
		if (r.s !== this.cur || this.choice) {
			this.runStrategy(r, opts[Math.floor(this.rand() * opts.length)]);
			return;
		}
		this.choice = { side: r.s, uid: u.uid, opts };
	}

	private runStrategy(r: Ref, n: number): void {
		const u = this.unitAt(r);
		if (!u) return;
		this.ev({ k: "choice", side: r.s, ref: r, opts: [n], pick: n });
		STRATEGIES[n].run(this, { side: r.s, uid: u.uid, slot: r.i, target: r });
	}

	private choose(i: number): void {
		const c = this.choice;
		if (!c) return;
		this.choice = null;
		const r = this.findUid(c.uid);
		const n = c.opts[i] ?? c.opts[0];
		if (r) this.runStrategy(r, n);
		this.resolve();
	}

	/** 特技を使ったあと、味方ユニットの「特技を使うたび」を起こす */
	private triggerSpell(s: Side): void {
		const list = this.p[s].field
			.map((u, i) => ({ u, i }))
			.filter((x) => x.u && !x.u.silenced && card(x.u.id).onSpell);
		for (const { u, i } of list) {
			if (this.winner !== null) return;
			if (!u || u.hp <= 0 || this.p[s].field[i] !== u) continue;
			this.source = u.id;
			this.ev({ k: "trig", side: s, id: u.id });
			card(u.id).onSpell?.(this, { side: s, uid: u.uid, slot: i });
			this.resolve();
		}
	}

	/** 味方ユニットが出たあと、ほかの味方の「味方ユニットが出るたび」を起こす */
	private triggerSummon(s: Side, at: number): void {
		const list = this.p[s].field
			.map((u, i) => ({ u, i }))
			.filter(
				(x) => x.i !== at && x.u && !x.u.silenced && card(x.u.id).allySummon,
			);
		const src = this.source;
		for (const { u, i } of list) {
			if (!u || u.hp <= 0 || this.p[s].field[i] !== u) continue;
			this.source = u.id;
			this.ev({ k: "trig", side: s, id: u.id });
			card(u.id).allySummon?.(this, {
				side: s,
				uid: u.uid,
				slot: i,
				target: { s, i: at },
			});
		}
		this.source = src;
	}

	makeUnit(id: string): Unit {
		const d = card(id);
		const hot = d.kw?.includes("hot") ? (d.hotAtk ?? 0) : 0;
		return {
			uid: this.uidSeq++,
			id,
			atk: (d.atk ?? 0) + hot,
			hp: d.hp ?? 1,
			maxHp: d.hp ?? 1,
			kw: [...(d.kw ?? [])],
			sick: true,
			attacks: 0,
			frozen: false,
			asleep: false,
			vuln: !!d.vuln,
			silenced: false,
			poisoned: false,
			used: false,
			bld: !!d.building,
		};
	}

	private attack(from: number, to: Ref): void {
		const s = this.cur;
		const p = this.p[s];
		const legalTo = this.attackTargets(s, from);
		if (!legalTo.some((r) => r.s === to.s && r.i === to.i)) return;
		const fromRef: Ref = { s, i: from };
		// 「攻撃」のイベントは攻撃時の効果のあとに出す（画面では、効果が出てからとびかかってダメージ）
		if (from < 0) {
			if (!this.canLeaderAttack(s)) return;
			p.leaderAttacks++;
			p.leaderAttackTotal = (p.leaderAttackTotal ?? 0) + 1;
			const w = p.weapon ? card(p.weapon.id) : null;
			if (w?.onAttack) {
				this.source = w.id;
				w.onAttack(this, { side: s, target: to });
			}
			this.ev({ k: "attack", from: fromRef, to });
			const atk = this.leaderAtk(s);
			const tu = this.unitAt(to);
			// リーダーの攻撃も戦闘（src -1）
			this.dmg(to, atk, -1);
			if (tu && isFront(to.i) && p.tempPierce) {
				const back: Ref = { s: to.s, i: to.i + 3 };
				const bu = this.unitAt(back);
				if (bu && !bu.bld) this.dmg(back, atk, -1);
			}
			if (tu) this.dmg(fromRef, tu.atk - (w?.guard ?? 0));
			if (w?.afterAttack) {
				this.source = w.id;
				w.afterAttack(this, { side: s, target: to });
			}
			if (p.weapon) {
				p.weapon.dur--;
				if (p.weapon.dur <= 0) this.breakWeapon(s);
			}
		} else {
			const u = p.field[from];
			if (!u || !this.canUnitAttack(s, from)) return;
			u.attacks++;
			const wasHot = this.has(u, "hot");
			// ステルスは攻撃すると解ける。絶好調も攻撃したあと終わる
			u.kw = u.kw.filter((k) => k !== "stealth");
			if (!u.silenced && card(u.id).onAttack)
				this.ev({ k: "trig", side: s, id: u.id });
			if (!u.silenced)
				card(u.id).onAttack?.(this, {
					side: s,
					uid: u.uid,
					slot: from,
					target: to,
				});
			this.ev({ k: "attack", from: fromRef, to });
			const tu = this.unitAt(to);
			this.dmg(to, u.atk, u.uid);
			// 貫通：後ろのユニットにも同じダメージ（反撃は攻撃した相手からだけ）
			// 超貫通：さらに敵リーダーにも
			const sp = this.has(u, "superPierce");
			if (tu && isFront(to.i) && (sp || this.has(u, "pierce"))) {
				const back: Ref = { s: to.s, i: to.i + 3 };
				const bu = this.unitAt(back);
				if (bu && !bu.bld) this.dmg(back, u.atk, u.uid);
			}
			if (tu && sp) this.dmg({ s: to.s, i: -1 }, u.atk);
			// 後列から攻撃すると反撃を受けない（backShot）
			const safe = !isFront(from) && !u.silenced && !!card(u.id).backShot;
			if (tu && !safe) this.dmg(fromRef, tu.atk, tu.uid);
			if (wasHot) this.coolDown(u);
		}
		const hu = to.i >= 0 ? this.unitAt(to) : null;
		if (hu && hu.hp > 0 && !hu.silenced && card(hu.id).attacked) {
			this.source = hu.id;
			this.ev({ k: "trig", side: to.s, id: hu.id });
			card(hu.id).attacked?.(this, { side: to.s, uid: hu.uid, slot: to.i });
		}
		this.resolve();
	}

	private tension(target?: Ref): void {
		const s = this.cur;
		const p = this.p[s];
		if (p.tension >= MAX_TENSION) {
			const sk = this.skillOf(s);
			if (sk.target && !target) return;
			p.tension = 0;
			p.skillCount++;
			p.skillOnce = undefined;
			this.ev({ k: "skill", side: s, target, name: sk.name });
			this.say(`${s === 0 ? "あなた" : "CPU"}：テンションスキル「${sk.name}」`);
			this.source = "";
			sk.run(this, { side: s, target });
			this.resolve();
			// スキルリンク：味方リーダーがテンションスキルを使うたび
			const list = p.field
				.map((u, i) => ({ u, i }))
				.filter((x) => x.u && !x.u.silenced && card(x.u.id).skillLink);
			for (const { u, i } of list) {
				if (this.winner !== null) return;
				if (!u || u.hp <= 0 || p.field[i] !== u) continue;
				this.source = u.id;
				this.ev({ k: "trig", side: s, id: u.id });
				card(u.id).skillLink?.(this, { side: s, uid: u.uid, slot: i });
				this.resolve();
			}
		} else {
			if (p.tensionUp || p.mana < 1) return;
			p.mana--;
			p.tensionUp = true;
			this.gainTension(s, 1);
		}
		this.resolve();
	}

	// ───────── 効果の道具 ─────────

	/** ダメージ（src はダメージ元のユニット。毒の判定に使う） */
	dmg(r: Ref, n: number, src?: number): number {
		if (n <= 0) return 0;
		// 魔法陣：特技で与えるダメージ+1（特技を使った側の、魔法陣のマスにいるユニットの数だけ）
		if (this.spellSide !== null && src === undefined)
			n += this.onTerrain(this.spellSide, "circle") + this.spellPower(this.spellSide);
		if (r.i < 0) {
			const p = this.p[r.s];
			p.hp -= n;
			this.ev({ k: "dmg", ref: r, n });
			return n;
		}
		const u = this.unitAt(r);
		if (!u || u.hp <= 0) return 0;
		if (this.immune(u)) {
			this.ev({ k: "guard", ref: r });
			return 0;
		}
		// 戦闘以外のダメージを受けない
		if (src === undefined && !u.silenced && card(u.id).combatOnly) {
			this.ev({ k: "guard", ref: r });
			return 0;
		}
		for (const w of this.units(r.s)) {
			const wu = this.unitAt(w);
			if (!wu || wu.silenced || wu.hp <= 0) continue;
			const cap = card(wu.id).shield?.(this, w, r);
			if (cap != null && n > cap) n = cap;
		}
		if (n <= 0) {
			this.ev({ k: "guard", ref: r });
			return 0;
		}
		if (
			n > 1 &&
			((this.has(u, "metal") && n <= 3) || (this.has(u, "hardMetal") && n <= 5))
		) {
			this.ev({ k: "metal", ref: r });
			n = 1;
		}
		if (u.vuln && !u.silenced) n *= 2;
		u.hp -= n;
		this.ev({ k: "dmg", ref: r, n });
		if (u.asleep && u.hp > 0) {
			u.asleep = false;
			this.ev({ k: "wake", ref: r });
		}
		if (src !== undefined && u.hp > 0 && !u.poisoned) {
			const sr = this.findUid(src);
			const su = sr ? this.unitAt(sr) : null;
			if (su && this.has(su, "poison")) {
				u.poisoned = true;
				this.ev({ k: "poisoned", ref: r });
			}
		}
		return n;
	}

	/** 場に「回復がダメージになる」ユニットがいるか */
	healHurts(): boolean {
		return ([0, 1] as const).some((s) =>
			this.p[s].field.some(
				(u) => !!u && u.hp > 0 && !u.silenced && !!card(u.id).healHurts,
			),
		);
	}

	heal(r: Ref, n: number): void {
		if (this.healHurts()) {
			const t = r.i < 0 ? this.p[r.s] : this.unitAt(r);
			const got = t ? Math.min(n, t.maxHp - t.hp) : 0;
			if (got > 0) this.dmg(r, got);
			return;
		}
		if (r.i < 0) {
			const p = this.p[r.s];
			const got = Math.min(n, p.maxHp - p.hp);
			if (got > 0) {
				p.hp += got;
				this.ev({ k: "heal", ref: r, n: got });
			}
			return;
		}
		const u = this.unitAt(r);
		if (!u || this.immune(u)) return;
		const got = Math.min(n, u.maxHp - u.hp);
		if (got > 0) {
			u.hp += got;
			this.ev({ k: "heal", ref: r, n: got });
		}
	}

	buff(r: Ref, atk: number, hp: number): void {
		const u = this.unitAt(r);
		if (!u || this.immune(u)) return;
		u.atk = Math.max(0, u.atk + atk);
		u.hp += hp;
		u.maxHp += hp;
		this.ev({ k: "buff", ref: r, atk, hp });
	}

	addKw(r: Ref, k: Kw): void {
		const u = this.unitAt(r);
		if (u && !u.kw.includes(k) && !this.immune(u)) {
			u.kw.push(k);
			this.ev({ k: "kw", ref: r, kw: k });
		}
	}

	kill(r: Ref): void {
		const u = this.unitAt(r);
		if (!u || this.immune(u)) return;
		u.hp = 0;
		this.ev({ k: "kill", ref: r });
	}

	/** 次のターン攻撃不能にする（持ち主の次のターンの終わりまで） */
	freeze(r: Ref): void {
		const u = this.unitAt(r);
		if (!u || this.immune(u)) return;
		u.frozen = true;
		this.ev({ k: "freeze", ref: r });
	}

	/** 眠らせる（持ち主の次のターンの終わりまで攻撃できない。ダメージを受けると目を覚ます） */
	sleep(r: Ref): void {
		const u = this.unitAt(r);
		if (!u || u.bld || this.immune(u)) return;
		u.asleep = true;
		this.ev({ k: "sleep", ref: r });
	}

	/** 死相をつける（持ち主の次のターンの終わりに倒れる） */
	doom(r: Ref): void {
		const u = this.unitAt(r);
		if (!u || u.bld || this.immune(u)) return;
		u.doomAt = this.turn + (r.s === this.cur ? 2 : 1);
		this.ev({ k: "doom", ref: r });
	}

	/** 封印（force：闇の衣も封じる。光の玉） */
	silence(r: Ref, force = false): void {
		const u = this.unitAt(r);
		if (!u || (!force && this.immune(u))) return;
		this.coolDown(u);
		u.silenced = true;
		u.kw = [];
		u.frozen = false;
		u.asleep = false;
		u.doomAt = undefined;
		u.vuln = false;
		// 毒も止まる
		u.poisoned = false;
		this.ev({ k: "silence", ref: r });
	}

	/** 絶好調が終わる（攻撃力のおまけもなくなる） */
	private coolDown(u: Unit): void {
		if (!u.kw.includes("hot")) return;
		u.kw = u.kw.filter((k) => k !== "hot");
		u.atk = Math.max(0, u.atk - (card(u.id).hotAtk ?? 0));
	}

	/** 消滅：場からいなくなる（死亡時の効果は起きない） */
	exile(r: Ref): void {
		const u = this.unitAt(r);
		if (!u || this.immune(u)) return;
		this.p[r.s].field[r.i] = null;
		this.ev({ k: "exile", ref: r, id: u.id });
	}

	/** 耐久値を減らす（建物。ダメージではないのでメタルボディなどは効かない） */
	wear(r: Ref, n: number): void {
		const u = this.unitAt(r);
		if (!u || u.hp <= 0) return;
		u.hp -= n;
		this.ev({ k: "dmg", ref: r, n });
	}

	/** GET：コインを n 枚手札に加える */
	getCoins(s: Side, n: number): void {
		for (let k = 0; k < n; k++) this.giveHand(s, "t_coin");
	}

	/** コイン：味方ユニット r の BET を起こす */
	bet(r: Ref): void {
		const u = this.unitAt(r);
		if (!u || u.silenced) return;
		const b = card(u.id).bet;
		if (!b) return;
		this.source = u.id;
		this.ev({ k: "trig", side: r.s, id: u.id });
		b(this, { side: r.s, uid: u.uid, slot: r.i });
	}

	// ───────── 地形 ─────────

	/** マスの地形を変える（keep：もう地形があれば上書きしない） */
	setTerrain(r: Ref, t: Terrain | null, keep = false): void {
		if (r.i < 0) return;
		const tr = this.p[r.s].terrain;
		if (keep && tr[r.i]) return;
		if (tr[r.i] === t) return;
		tr[r.i] = t;
		this.ev({ k: "terrain", ref: r, t });
	}

	/** ユニットがマスに入った（地形を踏む） */
	enter(s: Side, i: number): void {
		const p = this.p[s];
		const u = p.field[i];
		const t = p.terrain[i];
		if (!u || u.bld || !t) return;
		const r = { s, i };
		if (t === "barrier") this.dmg(r, 1);
		else if (t === "chest") {
			const pool = Object.values(CARDS).filter(
				(d) =>
					d.cls === "mc" &&
					!d.token &&
					(d.type === "spell" || d.type === "weapon"),
			);
			const got = this.pick(pool);
			if (got) this.giveHand(s, got.id);
			this.setTerrain(r, null);
		} else if (t === "slide") this.slide(s, i);
	}

	/** すべる床：後列のユニットを、空いている前のマスへ動かす */
	private slide(s: Side, i: number): boolean {
		const f = this.p[s].field;
		const u = f[i];
		if (isFront(i) || !u || u.bld || f[i - 3]) return false;
		f[i - 3] = u;
		f[i] = null;
		this.ev({ k: "move", from: { s, i }, to: { s, i: i - 3 } });
		this.enter(s, i - 3);
		return true;
	}

	/** 山札からコスト n のカードを1枚引く（なければ何もしない） */
	drawCost(s: Side, n: number): void {
		const p = this.p[s];
		const idx = p.deck
			.map((id, i) => ({ id, i }))
			.filter((x) => card(x.id).cost === n);
		const got = this.pick(idx);
		if (!got) return;
		p.deck.splice(got.i, 1);
		if (p.hand.length >= HAND_MAX) {
			this.ev({ k: "burn", side: s, id: got.id });
			return;
		}
		p.hand.push({ id: got.id, cost: card(got.id).cost });
		this.ev({ k: "draw", side: s });
	}

	draw(s: Side, n: number): void {
		const p = this.p[s];
		for (let k = 0; k < n; k++) {
			const id = p.deck.shift();
			if (!id) {
				p.fatigue++;
				this.ev({ k: "fatigue", side: s, n: p.fatigue });
				this.say(
					`${s === 0 ? "あなた" : "CPU"}の山札がない！${p.fatigue}ダメージ`,
				);
				this.dmg({ s, i: -1 }, p.fatigue);
				continue;
			}
			if (p.hand.length >= HAND_MAX) {
				this.ev({ k: "burn", side: s, id });
				this.say(`手札がいっぱいで${card(id).name}が燃えた`);
				continue;
			}
			p.hand.push({ id, cost: card(id).cost });
			this.ev({ k: "draw", side: s });
		}
	}

	/** 山札から特技を1枚引き、そのコストを変える（山札に特技がなければ何もしない） */
	drawSpell(s: Side, costDelta = 0): void {
		const p = this.p[s];
		const i = p.deck.findIndex((id) => card(id).type === "spell");
		if (i < 0) return;
		const [id] = p.deck.splice(i, 1);
		if (p.hand.length >= HAND_MAX) {
			this.ev({ k: "burn", side: s, id });
			this.say(`手札がいっぱいで${card(id).name}が燃えた`);
			return;
		}
		p.hand.push({ id, cost: Math.max(0, card(id).cost + costDelta) });
		this.ev({ k: "draw", side: s });
	}

	/** 武器を装備する（いま持っている武器はそのまま捨てる） */
	equip(s: Side, id: string): void {
		const d = card(id);
		this.p[s].weapon = { id, atk: d.atk ?? 0, dur: d.dur ?? 1 };
		this.ev({ k: "weapon", side: s, id });
	}

	/** 武器が壊れる（死亡時の効果が起きる） */
	breakWeapon(s: Side): void {
		const w = this.p[s].weapon;
		if (!w) return;
		this.p[s].weapon = null;
		this.source = w.id;
		card(w.id).death?.(this, { side: s });
	}

	giveHand(s: Side, id: string, costDelta = 0, from?: "deck" | "hand"): void {
		const p = this.p[s];
		if (p.hand.length >= HAND_MAX) return;
		p.hand.push({ id, cost: Math.max(0, card(id).cost + costDelta) });
		this.ev({ k: "give", side: s, id, from });
	}

	/** ぬすむ：相手の山札のランダムなカード1枚のコピーを手札に加える */
	steal(s: Side): void {
		const id = this.pick(this.p[other(s)].deck);
		if (id) this.giveHand(s, id, 0, "deck");
	}

	/** 相手の手札からランダムに1枚うばう */
	snatch(s: Side): void {
		const o = this.p[other(s)];
		if (!o.hand.length) return;
		const [h] = o.hand.splice(Math.floor(this.rand() * o.hand.length), 1);
		this.giveHand(s, h.id, 0, "hand");
	}

	/** このターンだけMPを増やす */
	gainMana(s: Side, n: number): void {
		const p = this.p[s];
		const got = Math.min(n, MAX_MANA - p.mana);
		if (got <= 0) return;
		p.mana += got;
		this.ev({ k: "mana", side: s, n: got, max: false });
	}

	/** 最大MPを増やす（ふえたMPは次のターンから使える） */
	rampMana(s: Side, n: number): void {
		const p = this.p[s];
		const got = Math.min(n, MAX_MANA - p.maxMana);
		if (got <= 0) return;
		p.maxMana += got;
		this.ev({ k: "mana", side: s, n: got, max: true });
	}

	/** 手札のカードのコストを下げる */
	discount(s: Side, n: number, ok: (d: CardDef) => boolean): void {
		let hit = false;
		for (const h of this.p[s].hand)
			if (h.cost > 0 && ok(card(h.id))) {
				h.cost = Math.max(0, h.cost - n);
				hit = true;
			}
		if (hit) this.ev({ k: "cost", side: s, n });
	}

	/** 効果でユニットを出す（slot を指定しなければ前列→後列の順）。cheat：山札・手札からの踏み倒し */
	summon(s: Side, id: string, slot?: number, cheat = false): Ref | null {
		const f = this.p[s].field;
		const at =
			slot !== undefined && !f[slot] ? slot : SUMMON_ORDER.find((i) => !f[i]);
		if (at === undefined) return null;
		const u = this.makeUnit(id);
		f[at] = u;
		this.ev({ k: "summon", ref: { s, i: at }, id, hand: false, cheat });
		if (u.bld) return { s, i: at };
		this.enter(s, at);
		const now = this.findUid(u.uid) ?? { s, i: at };
		this.triggerSummon(s, now.i);
		return now;
	}

	/** 山札から条件に合うユニットをランダムに1体出す（召喚時の効果は起きない） */
	summonFromDeck(s: Side, ok: (d: CardDef) => boolean = () => true): void {
		const p = this.p[s];
		if (!this.emptySlots(s).length) return;
		const idx = p.deck
			.map((id, i) => ({ d: card(id), i }))
			.filter((x) => x.d.type === "unit" && !x.d.building && ok(x.d));
		const got = this.pick(idx);
		if (!got) return;
		p.deck.splice(got.i, 1);
		this.summon(s, got.d.id, undefined, true);
	}

	/** 手札のいちばんコストが高いユニットを出す（召喚時の効果は起きない） */
	summonFromHand(s: Side): void {
		const p = this.p[s];
		if (!this.emptySlots(s).length) return;
		let best = -1;
		p.hand.forEach((h, i) => {
			const d = card(h.id);
			if (d.type !== "unit" || d.building) return;
			if (best < 0 || d.cost > card(p.hand[best].id).cost) best = i;
		});
		if (best < 0) return;
		const [h] = p.hand.splice(best, 1);
		this.summon(s, h.id, undefined, true);
	}

	/** ユニットを持ち主の手札に戻す（死亡時の効果は起きない。手札がいっぱいなら燃える） */
	bounce(r: Ref): void {
		const u = this.unitAt(r);
		if (!u || this.immune(u)) return;
		const p = this.p[r.s];
		p.field[r.i] = null;
		if (p.hand.length >= HAND_MAX) {
			this.ev({ k: "die", ref: r, id: u.id });
			this.ev({ k: "burn", side: r.s, id: u.id });
			return;
		}
		p.hand.push({ id: u.id, cost: card(u.id).cost });
		this.ev({ k: "bounce", ref: r, id: u.id });
	}

	/** ユニットを別のユニットに変える（同じマス。出したばかりかどうかはひきつぐ） */
	transform(r: Ref, id: string): void {
		const u = this.unitAt(r);
		if (!u || this.immune(u)) return;
		const n = this.makeUnit(id);
		n.sick = u.sick;
		this.p[r.s].field[r.i] = n;
		this.ev({ k: "transform", ref: r, id });
	}

	/** s の側の前列と後列のユニットを入れかえる */
	swapRows(s: Side): void {
		const f = this.p[s].field;
		for (let l = 0; l < 3; l++) [f[l], f[l + 3]] = [f[l + 3], f[l]];
		this.ev({ k: "swap", side: s });
		for (let i = 0; i < 6; i++) if (f[i]) this.enter(s, i);
	}

	/** r のユニットを、同じ列の前列と後列で入れかえる（もう片方のマスが空ならそこへ動く） */
	swapLane(r: Ref): void {
		const f = this.p[r.s].field;
		const l = laneOf(r.i);
		[f[l], f[l + 3]] = [f[l + 3], f[l]];
		this.ev({ k: "swap", side: r.s });
		for (const i of [l, l + 3]) if (f[i]) this.enter(r.s, i);
	}

	/** s の後列のユニットを、空いている前のマスへ引き出す（建物は動かない） */
	pullForward(s: Side): void {
		const f = this.p[s].field;
		for (let l = 0; l < 3; l++) {
			const u = f[l + 3];
			if (!u || u.bld || f[l] || this.immune(u)) continue;
			f[l] = u;
			f[l + 3] = null;
			this.ev({ k: "move", from: { s, i: l + 3 }, to: { s, i: l }, pull: true });
			this.enter(s, l);
		}
	}

	/** この対戦で倒れた味方ユニットを1体よみがえらせる（ok に合うものからランダム。highest ならコストがいちばん高いものから。召喚時の効果は起きない） */
	revive(
		s: Side,
		ok: (d: CardDef) => boolean = () => true,
		highest = false,
	): Ref | null {
		const p = this.p[s];
		if (!p.field.some((u) => !u)) return null;
		let ids = (p.dead ?? []).filter((id) => ok(card(id)));
		if (highest && ids.length) {
			const top = Math.max(...ids.map((id) => card(id).cost));
			ids = ids.filter((id) => card(id).cost === top);
		}
		const id = this.pick(ids);
		if (!id) return null;
		const dead = [...(p.dead ?? [])];
		dead.splice(dead.indexOf(id), 1);
		p.dead = dead;
		this.say(`${card(id).name}が復活した`);
		return this.summon(s, id);
	}

	/** 手札のユニットカードをすべて捨てる */
	discardUnits(s: Side): void {
		const p = this.p[s];
		const out = p.hand.filter((h) => card(h.id).type === "unit");
		p.hand = p.hand.filter((h) => card(h.id).type !== "unit");
		for (const h of out) this.ev({ k: "burn", side: s, id: h.id });
	}

	/** 場にいる s の味方の「特技ダメージ+N」の合計 */
	spellPower(s: Side): number {
		let n = 0;
		for (const u of this.p[s].field)
			if (u && !u.silenced && u.hp > 0) n += card(u.id).spellPower ?? 0;
		return n;
	}

	/** 受けるダメージ2倍にする */
	makeVuln(r: Ref): void {
		const u = this.unitAt(r);
		if (!u || u.bld || this.immune(u)) return;
		u.vuln = true;
		this.ev({ k: "vuln", ref: r });
	}

	/** 敵ユニットを s の空いているマスに移して味方にする（出たばかりあつかい） */
	takeControl(s: Side, r: Ref): Ref | null {
		const u = this.unitAt(r);
		if (!u || u.bld || this.immune(u) || r.s === s) return null;
		const f = this.p[s].field;
		const at = SUMMON_ORDER.find((i) => !f[i]);
		if (at === undefined) return null;
		this.p[r.s].field[r.i] = null;
		u.sick = true;
		f[at] = u;
		const to: Ref = { s, i: at };
		this.ev({ k: "move", from: r, to, steal: true });
		this.enter(s, at);
		return this.findUid(u.uid) ?? to;
	}

	/** s の次のターンのはじめに id のカードを手札に加える */
	giveLater(s: Side, id: string): void {
		const p = this.p[s];
		p.later = [...(p.later ?? []), id];
	}

	/** s の次のターンのMPを減らす */
	manaDown(s: Side, n: number): void {
		this.p[s].manaDown += n;
	}

	/** 正面の敵ユニット（前列がいれば前列、いなければ後列） */
	facing(s: Side, slot: number): Ref | null {
		const o = other(s);
		const l = laneOf(slot);
		const f = this.p[o].field;
		if (f[l] && !f[l].bld) return { s: o, i: l };
		if (f[l + 3] && !f[l + 3]?.bld) return { s: o, i: l + 3 };
		return null;
	}

	/** となりの列の味方ユニット（前列・後列とも） */
	neighbors(s: Side, slot: number): Ref[] {
		const l = laneOf(slot);
		return this.units(s).filter((r) => Math.abs(laneOf(r.i) - l) === 1);
	}

	/** 占い：どちらかがランダムで起きる */
	fortune(c: Ctx, a: Effect, b: Effect): void {
		const which = this.rand() < 0.5 ? 0 : 1;
		this.fortunes++;
		this.ev({ k: "fortune", side: c.side, which, id: this.source });
		this.say(`占い…${which === 0 ? "上" : "下"}の効果！`);
		(which === 0 ? a : b)(this, c);
	}

	/** 倒れたユニットを片づけ、死亡時の効果を起こす。勝ち負けもここできめる */
	resolve(): void {
		for (let guard = 0; guard < 20; guard++) {
			const moved = this.syncBoard();
			const dead: { s: Side; i: number; u: Unit }[] = [];
			for (const s of [this.cur, other(this.cur)] as Side[])
				this.p[s].field.forEach((u, i) => {
					if (u && u.hp <= 0) dead.push({ s, i, u });
				});
			if (!dead.length) {
				if (moved) continue;
				break;
			}
			for (const d of dead) {
				this.p[d.s].field[d.i] = null;
				this.ev({ k: "die", ref: { s: d.s, i: d.i }, id: d.u.id });
				if (!d.u.bld) {
					const p = this.p[d.s];
					p.dead = [...(p.dead ?? []), d.u.id];
				}
			}
			for (const d of dead) {
				// 天啓の神域：倒れたユニットのコスト+1のカードを山札から引き、地形はなくなる
				if (!d.u.bld && this.p[d.s].terrain[d.i] === "oracle") {
					this.source = "";
					this.drawCost(d.s, card(d.u.id).cost + 1);
					this.setTerrain({ s: d.s, i: d.i }, null);
				}
				if (d.u.silenced) continue;
				this.source = d.u.id;
				if (card(d.u.id).death) this.ev({ k: "trig", side: d.s, id: d.u.id });
				card(d.u.id).death?.(this, { side: d.s, slot: d.i, unit: d.u });
			}
		}
		const a = this.p[0].hp <= 0;
		const b = this.p[1].hp <= 0;
		// 両方のリーダーが同時に倒れたら両者敗北
		if (a && b) this.winner = 3;
		else if (a) this.winner = 1;
		else if (b) this.winner = 0;
	}

	/** 地形のつづく効果：すべる床で前へ動かし、祝福の聖域の攻撃力をHPにそろえる。動いたら true */
	private syncBoard(): boolean {
		let moved = false;
		for (const s of [0, 1] as Side[]) {
			const p = this.p[s];
			for (let i = 3; i < 6; i++)
				if (
					p.terrain[i] === "slide" &&
					(p.field[i]?.hp ?? 0) > 0 &&
					this.slide(s, i)
				)
					moved = true;
			p.field.forEach((u, i) => {
				if (u && !u.bld && u.hp > 0 && p.terrain[i] === "bless")
					u.atk = u.hp;
			});
		}
		return moved;
	}
}
