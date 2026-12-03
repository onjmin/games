// 組んで遊ぶ人たち（チーミング）。チーム戦でも FFA・迷路でも、ときどき2〜3人の組が入ってくる。
// FFA・迷路では本来マナー違反だが、ネットゲームなのでいる。迷路がいちばん多い（原作wiki）。
//
// 組の形（原作wiki の Overlord・Spike・Booster・Builds と、チーム戦の組み合わせの記事より）
// - 弾幕＋Overlord：弾をばらまく戦車が前に立ち、Overlord を守る。Overlord は後ろからドローンを送る
// - 体当たり＋Overlord：互いに守り合う。弾の戦車やドローン使いは2つを同時に狙えない
// - Penta 3人：横に並んで弾の壁を作り、同じ相手を撃つ
// - 弾幕・巨砲・Overlord の3人
// - Booster＋弾幕：Booster が相手の逃げ道（陣地の側）に回りこみ、弾幕が撃つ
//
// ごくまれに「おんJ軍」が来る（おーぷん2ちゃんねるのなんJ板のスレで集まる人たち。ONJ.md にスレのまとめ）。
// - 4 Teams ではスレのリンクから紫で入る。人数で押す（人海戦術・集団リンチ）。一度集まろうとする
// - 腕前はふつう。低いレベルで入ってきて、陣地のそばで集める。陣地でオートスピンする「守護神」もいる
// - 裏切り者がいる（ほかの色で入り、紫を狙う）。一度やられると、やる気をなくして戻らない人も多い
// - 「おんj軍」の隊員を募るスレもあり、名前に階級（隊員・大将・衛生兵など）を入れる人がいる。大将も前線に出る

import type { Skill } from "./bot";
import type { Mode, Tank, World } from "./world";

/**
 * 組の中での役目。
 * - front：弾幕。前に立って味方（とくにドローン使い）を守り、迫るドローンを撃ち落とす
 * - drone：Overlord。前の味方の後ろからドローンを送る
 * - cannon：巨砲。前の味方の横へ回り、弱ったところへ撃ちこむ
 * - ram：体当たり。前の味方が引きつけている相手の背中へ回る
 * - cut：Booster。相手の向こう側（逃げ道）へ回りこむ
 * - mob：おんJ軍。戦車はばらばらで、味方が戦っている相手にみんなで向かう
 */
export type Role = "front" | "drone" | "cannon" | "ram" | "cut" | "mob";

export type SquadKind =
	| "spamOL"
	| "ramOL"
	| "penta3"
	| "trio"
	| "cutSpam"
	| "onj";

interface Member {
	name: string;
	role: Role;
	path: string[] | null;
	skill: Skill;
	tank: Tank | null;
	/** あと何回入り直すか */
	lives: number;
	/** おんJ軍：陣地のそばでオートスピンして守る */
	camper: boolean;
	/** 裏切り者：チーム戦はほかの色で入って組を狙う。FFA・迷路は、味方が弱ったところで撃つ */
	traitor: boolean;
	/** 裏切った（FFA・迷路） */
	betrayed: boolean;
	/** 入る時刻（フレーム） */
	at: number;
}

export class Squad {
	members: Member[] = [];
	/** チーム戦の色（入ったときに決める） */
	side: number | null = null;
	constructor(
		readonly kind: SquadKind,
		readonly tag: string,
	) {}
	get live(): Tank[] {
		return this.members.flatMap((m) =>
			m.tank && !m.tank.dead && !m.betrayed ? [m.tank] : [],
		);
	}
}

const SPAM = [
	["twin", "triple", "penta"],
	["twin", "triple", "triplet"],
	["flank", "quad", "octo"],
];
const PATH: Record<Role, string[][] | null> = {
	front: SPAM,
	drone: [["sniper", "overseer", "overlord"]],
	cannon: [["machine", "destroyer", "annihilator"]],
	ram: [
		["smasher", "spiker"],
		["smasher", "autosmasher"],
	],
	cut: [["flank", "triangle", "booster"]],
	mob: null,
};
const FORMS: Record<Exclude<SquadKind, "onj">, [Role[], number]> = {
	spamOL: [["front", "drone"], 4],
	ramOL: [["ram", "drone"], 1.5],
	penta3: [["front", "front", "front"], 1.5],
	trio: [["front", "cannon", "drone"], 2],
	cutSpam: [["cut", "front"], 1],
};

const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

/** 組の名前のしるし（[AB] name・AB | name など） */
const TAG_CH = "ABCDEFGHIKLMNORSTVXZΛΣΩΔ";
const makeTag = (): string => {
	const n = Math.random() < 0.7 ? 2 : 3;
	let s = "";
	for (let i = 0; i < n; i++) s += pick([...TAG_CH]);
	return s;
};
const withTag = (tag: string, base: string, form: number): string =>
	form === 0
		? `[${tag}] ${base}`
		: form === 1
			? `${tag} | ${base}`
			: `${base} [${tag}]`;

/** おんJ軍の人の名前（なんJ・おんJでよく使う呼び方。空欄の人もいる） */
const ONJ_NAMES = [
	"おんJ",
	"おんJ",
	"おんj民",
	"おんJ民",
	"ワイ",
	"ワイやで",
	"おんJ紫軍",
	"おんj軍 隊員",
	"おんJ軍",
	"J軍大将",
	"oj軍",
	"恩j軍",
	"おんj軍 衛生兵",
	"ドローン部隊大将",
	"海軍司令",
	"一等兵",
	"紫の星",
	"やきう民",
	"風吹けば名無し",
	"名無し",
	"彡(ﾟ)(ﾟ)",
	"ンゴ",
	"今北",
	"",
	"",
];

interface State {
	squads: Squad[];
	/** おんJ軍を出すかもう決めた */
	onjRolled: boolean;
}
const states = new WeakMap<World, State>();
const stateOf = (w: World): State => {
	let s = states.get(w);
	if (!s) {
		s = { squads: [], onjRolled: false };
		states.set(w, s);
	}
	return s;
};

const of = new WeakMap<Tank, { squad: Squad; m: Member }>();
export const squadOf = (t: Tank) => of.get(t);
/** 確かめ用：組を切る（SQUAD=0 で組の動きを止めて比べる） */
export const squadRules = {
	on: true,
	/** 組が来る確率の倍率 */
	rate: 1,
	/** おんJ軍が来る確率（null ならいつもどおり） */
	onj: null as number | null,
	/** 同時にいる組の数の上限（null ならモードごと） */
	max: null as number | null,
};

/** 味方：同じチームか、同じ組（裏切った人は除く） */
export const allied = (a: Tank, b: Tank): boolean => {
	if (a.team === b.team) return true;
	if (a.side >= 0 || b.side >= 0) return false;
	const x = of.get(a);
	const y = of.get(b);
	return (
		!!x &&
		x.squad === y?.squad &&
		!x.m.betrayed &&
		!y.m.betrayed &&
		squadRules.on
	);
};
/** 同じ組の生きている仲間（自分を除く） */
export const matesOf = (t: Tank): Tank[] => {
	const s = of.get(t);
	if (!s || s.m.betrayed || !squadRules.on) return [];
	if (t.side >= 0 && s.m.traitor) return [];
	return s.squad.live.filter((o) => o !== t && o.side === t.side);
};
export const roleOf = (t: Tank): Role | null => of.get(t)?.m.role ?? null;

/** 組で入ってくる人の決めたこと */
export interface Join {
	name: string;
	skill: Skill;
	/** チーム戦の色（null ならいつものように少ないチームへ） */
	side: number | null;
	/** 入るレベル（null ならいつもどおり） */
	level: number | null;
	path: string[] | null;
	camper: boolean;
	squad: Squad;
	m: Member;
}

/** モードごとの、CPUが1人入るときに組が来る確率と、同時にいる組の数の上限 */
const RATE: Partial<Record<Mode, [number, number]>> = {
	ffa: [0.012, 2],
	maze: [0.04, 3],
	teams2: [0.03, 3],
	teams4: [0.03, 3],
};
/** おんJ軍が来る確率（戦場ごとに1回だけ決める）。日本の人が多いサーバーのチーム戦がいちばん多い */
const ONJ: Partial<Record<Mode, number>> = {
	teams4: 0.05,
	teams2: 0.02,
	ffa: 0.01,
	maze: 0.01,
};

const newMember = (
	role: Role,
	skill: Skill,
	name: string,
	at: number,
	lives: number,
): Member => ({
	name,
	role,
	path: PATH[role] ? pick(PATH[role] as string[][]) : null,
	skill,
	tank: null,
	lives,
	camper: false,
	traitor: false,
	betrayed: false,
	at,
});

/**
 * CPUが1人入るとき、組の人ならその決めたことを返す（呼んだ側が戦車を作って bindSquad する）。
 * やられた組の人は、しばらくして同じ名前で入り直す
 */
export const squadPick = (
	w: World,
	used: Set<string>,
	jp: boolean,
): Join | null => {
	const S = stateOf(w);
	const R = RATE[w.mode];
	if (!R) return null;
	// やられた人を入り直させる
	for (const sq of S.squads)
		for (const m of sq.members)
			if (m.tank?.dead) {
				m.tank = null;
				m.lives--;
				m.at = w.frame + 300 + Math.random() * 900;
			}
	S.squads = S.squads.filter((sq) => {
		sq.members = sq.members.filter((m) => m.tank || m.lives > 0);
		return sq.members.length > 0;
	});
	for (const sq of S.squads)
		for (const m of sq.members)
			if (!m.tank && m.at <= w.frame && !(m.name && used.has(m.name)))
				return joinOf(w, sq, m);
	// おんJ軍：戦場ごとに1回だけ決める。来るなら少しずつスレから集まってくる
	if (!S.onjRolled) {
		S.onjRolled = true;
		const p = squadRules.onj ?? (ONJ[w.mode] ?? 0) * (jp ? 1 : 0.15);
		if (Math.random() < p) {
			const sq = new Squad("onj", "");
			sq.side =
				w.teams >= 4 ? 3 : w.teams ? Math.floor(Math.random() * w.teams) : null;
			const n = 6 + Math.floor(Math.random() * 5);
			const names = ONJ_NAMES.filter((x) => !x || !used.has(x));
			for (let i = 0; i < n; i++) {
				const nm = names.length
					? names.splice(Math.floor(Math.random() * names.length), 1)[0]
					: "";
				const r = Math.random();
				const m = newMember(
					"mob",
					r < 0.4 ? 0 : r < 0.85 ? 1 : 2,
					nm,
					w.frame + (i ? 200 + Math.random() * 3000 : 0),
					Math.random() < 0.45 ? 0 : 1 + Math.floor(Math.random() * 2),
				);
				m.camper = Math.random() < 0.2;
				sq.members.push(m);
			}
			// 裏切り者（アク禁されてほかの色に落ちた人など）
			if (Math.random() < 0.6) pick(sq.members.slice(1)).traitor = true;
			S.squads.push(sq);
			return joinOf(w, sq, sq.members[0]);
		}
	}
	// 腕の立つ組
	const pros = S.squads.filter((s) => s.kind !== "onj").length;
	if (
		pros >= (squadRules.max ?? R[1]) ||
		Math.random() > R[0] * squadRules.rate
	)
		return null;
	const kinds = Object.entries(FORMS) as [
		Exclude<SquadKind, "onj">,
		[Role[], number],
	][];
	let r = Math.random() * kinds.reduce((a, [, [, k]]) => a + k, 0);
	let kind = kinds[0][0];
	for (const [k, [, wt]] of kinds) {
		r -= wt;
		if (r <= 0) {
			kind = k;
			break;
		}
	}
	const sq = new Squad(kind, makeTag());
	const form = Math.floor(Math.random() * 3);
	const bases = [
		"Kai",
		"Rin",
		"Nox",
		"Vex",
		"Juno",
		"Ryu",
		"Zed",
		"Ash",
		"Koa",
		"Lux",
		"Mio",
		"Sol",
		"Taz",
		"Yui",
		"Ren",
		"Ivo",
	];
	for (const role of FORMS[kind][0]) {
		const b = bases.splice(Math.floor(Math.random() * bases.length), 1)[0];
		sq.members.push(
			newMember(
				role,
				Math.random() < 0.8 ? 2 : 1,
				withTag(sq.tag, b, form),
				w.frame,
				3,
			),
		);
	}
	// FFA・迷路では、まれに弱った味方を撃つ人がいる
	if (!w.teams && Math.random() < 0.12) pick(sq.members).traitor = true;
	S.squads.push(sq);
	return joinOf(w, sq, sq.members[0]);
};

const joinOf = (w: World, sq: Squad, m: Member): Join => {
	const onj = sq.kind === "onj";
	// 裏切り者は、チーム戦ではほかの色で入る
	let side = sq.side;
	if (w.teams && sq.side !== null && m.traitor)
		side = (sq.side + 1 + Math.floor(Math.random() * (w.teams - 1))) % w.teams;
	return {
		name: m.name,
		skill: m.skill,
		side: w.teams ? side : null,
		level: onj ? 1 + Math.floor(Math.random() * 12) : null,
		path: m.path,
		camper: m.camper,
		squad: sq,
		m,
	};
};

/** 戦車を組に入れる。チーム戦で色が決まっていなければ、はじめの人の色にそろえる */
export const bindSquad = (t: Tank, j: Join): void => {
	j.m.tank = t;
	of.set(t, { squad: j.squad, m: j.m });
	if (j.squad.side === null && t.side >= 0 && !j.m.traitor)
		j.squad.side = t.side;
};
/** 裏切った（FFA・迷路）。それからは組の敵になる */
export const betray = (t: Tank): void => {
	const s = of.get(t);
	if (s) s.m.betrayed = true;
};
/** 裏切り者か（チーム戦ではほかの色から組を狙い、FFA・迷路では弱った味方を待つ） */
export const traitorOf = (t: Tank): Squad | null => {
	const s = of.get(t);
	return s?.m.traitor && !s.m.betrayed ? s.squad : null;
};
/** 陣地を守る「守護神」か */
export const camperOf = (t: Tank): boolean => !!of.get(t)?.m.camper;

/** 確かめ用：いまの組 */
export const squadsOf = (w: World): Squad[] => stateOf(w).squads;
