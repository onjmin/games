// 拡張パックのキャラのボイス（scripts/expansion-voice.py が src/hoshifuda/voices.ts と mp3 を作る）。
// 召喚・攻撃・ダメージ・死亡で鳴る。召喚したとき、かけあいの相手が味方／敵の場にいれば
// 召喚ボイスのかわりにかけあいのボイスを鳴らす（味方を先に見る。同じ側は書いた順）。
// 効果が起きたとき（召喚時・死亡時など）は、そのあとに効果の台詞。
// 変身してその姿になったとき（ばけものYUH姉貴への覚醒など）は、変身の台詞。
// ストーリーの対戦が終わったときは、敵の勝ち・負けの台詞。
// 鳴るのはいつも1つだけ：変身 > 死亡 > 召喚・攻撃 > ダメージ の順で、鳴っている途中に弱いものが来たら鳴らさない。

import { isMuted } from "../shared/audio";
import type { Game, Ref } from "./engine";
import { VOICES } from "./voices";

export interface CardVoice {
	summon?: string;
	attack?: string;
	hurt?: string;
	death?: string;
	effect?: string;
	/** 死亡時の効果が起きたとき（召喚時の効果と台詞を分けたいカードだけ。なければ effect） */
	deathEffect?: string;
	/** 変身してこの姿になったとき */
	transform?: string;
	/** ストーリーの敵として勝った／負けたとき */
	win?: string;
	lose?: string;
	talk?: { side: "ally" | "enemy"; to: string; file: string }[];
}

const BASE = `${import.meta.env.BASE_URL}hoshifuda/voice/`;
/** トークンは元のキャラとして数える */
const ALIAS: Record<string, string> = {};
const who = (id: string) => ALIAS[id] ?? id;

/** 変身の台詞は、そのあとの全体ダメージで倒れたユニットの死亡ボイスでも切らない */
const PRIO = { hurt: 1, summon: 2, attack: 2, death: 3, transform: 4 } as const;
let now: { a: HTMLAudioElement; p: number } | null = null;
/** 効果の台詞は、鳴っているボイスが終わってから鳴らす（待つのは1つだけ） */
let next: string | null = null;

const say = (file: string | undefined, p: number) => {
	if (!file || isMuted()) return;
	if (now && !now.a.ended && !now.a.paused && p < now.p) return;
	now?.a.pause();
	const a = new Audio(BASE + file);
	a.volume = 0.9;
	a.play().catch(() => {});
	a.addEventListener("ended", () => {
		const f = next;
		next = null;
		if (f && now?.a === a) say(f, PRIO.summon);
	});
	now = { a, p };
};

/** 効果が起きたときの台詞（召喚ボイスなどのあとに鳴る）。death は死亡時の効果 */
export const effectVoice = (id: string, death = false) => {
	const v = VOICES[id];
	const f = (death && v?.deathEffect) || v?.effect;
	if (!f || isMuted()) return;
	if (now && !now.a.ended && !now.a.paused) next = f;
	else say(f, PRIO.summon);
};

const ids = (g: Game, s: number, skip = -1): Set<string> =>
	new Set(g.p[s].field.flatMap((u, i) => (u && i !== skip ? [who(u.id)] : [])));

/** 召喚（特技・武器は使ったとき）。g は召喚した直後の状態 */
export const summonVoice = (id: string, g?: Game, ref?: Ref) => {
	const v = VOICES[id];
	if (!v) return;
	let file = v.summon;
	if (g && ref && v.talk) {
		const ally = ids(g, ref.s, ref.i);
		const enemy = ids(g, 1 - ref.s);
		file =
			v.talk.find((t) => (t.side === "ally" ? ally : enemy).has(t.to))?.file ??
			file;
	}
	say(file, PRIO.summon);
};

/** 変身してこの姿になったとき。変身の台詞がなければ false */
export const transformVoice = (id: string): boolean => {
	const f = VOICES[id]?.transform;
	say(f, PRIO.transform);
	return !!f;
};

export const unitVoice = (
	id: string | undefined,
	kind: "attack" | "hurt" | "death",
) => {
	if (id) say(VOICES[id]?.[kind], PRIO[kind]);
};

/** 場のユニットの id（リーダーなら undefined） */
export const unitAt = (g: Game | undefined, r: Ref): string | undefined =>
	r.i < 0 ? undefined : (g?.p[r.s].field[r.i]?.id ?? undefined);

/** ストーリーの対戦が終わったとき、敵の台詞（負けの台詞がなければ死亡ボイス） */
export const resultVoice = (id: string, foeWon: boolean) => {
	const v = VOICES[id];
	say(foeWon ? v?.win : (v?.lose ?? v?.death), PRIO.death);
};

/** ストーリーの会話で、台詞と同じボイスを鳴らす（kind は summon・transform など） */
export const lineVoice = (id: string, kind: string) => {
	const f = VOICES[id]?.[kind as Exclude<keyof CardVoice, "talk">];
	say(f, PRIO.death);
};

/** 図鑑で聞く（召喚ボイス） */
export const hasVoice = (id: string): boolean => !!VOICES[id]?.summon;
export const previewVoice = (id: string) => say(VOICES[id]?.summon, PRIO.death);
