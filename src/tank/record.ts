// 訓練用：人の立ち回りを記録して、レジェンドの動きに移すための材料にする。
// 開発サーバーで /tank/?record を開いたときだけ動く。0.1秒ごとに、自分・見えている戦車・
// 近くの弾と図形・入力を1行のJSONにして、recordings/ に書き足していく（vite-record.ts）。

import { modeOf, styleOf } from "./bot";
import { UNIT } from "./stats";
import type { Tank, World } from "./world";

const ON =
	// 本番のビルドでは動かさない（node で確かめるときは env がない）
	import.meta.env?.DEV !== false &&
	new URLSearchParams(location.search).has("record");
/** 何フレームごとに残すか（6で0.1秒） */
const EVERY = 6;
/** 書き出す間隔（フレーム） */
const FLUSH = 600;

const file = new Date()
	.toISOString()
	.replace(/[:.]/g, "-")
	.replace("T", "_")
	.slice(0, 19);
let lines: string[] = [];
let last: Tank | null = null;
let lastHp = 0;
let lastLv = 0;
let lastKills = 0;
let lastDef = "";
let lastStats = "";
const known = new Set<number>();

const r = (v: number) => Math.round(v);
const r2 = (v: number) => Math.round(v * 100) / 100;

const flush = (beacon = false) => {
	if (!lines.length) return;
	const body = `${lines.join("\n")}\n`;
	lines = [];
	const url = `/__record?file=${file}`;
	if (beacon) navigator.sendBeacon(url, body);
	else fetch(url, { method: "POST", body }).catch(() => {});
};

const push = (o: unknown) => lines.push(JSON.stringify(o));

/** 人の画面の半分の広さ（原作の画面 1920×1080 を基準に） */
const half = (t: Tank): [number, number] => {
	const k = (UNIT / 0.55) * t.fov();
	return [960 * k, 540 * k];
};

/** 毎フレーム呼ぶ。me は人の戦車（いなければ null） */
export const record = (w: World, me: Tank | null): void => {
	if (!ON) return;
	if (me !== last) {
		if (me) {
			push({
				ev: "spawn",
				f: w.frame,
				mode: w.mode,
				lv: me.level,
				x: r(me.x),
				y: r(me.y),
			});
			lastHp = me.hp;
			lastLv = me.level;
			lastKills = me.kills;
			lastDef = "";
			lastStats = "";
		}
		last = me;
	}
	if (!me) return;
	const f = w.frame;
	if (me.dead) {
		if (lastHp > 0) {
			const by = me.lastBy;
			push({
				ev: "die",
				f,
				score: r(me.score),
				lv: me.level,
				by: by ? who(by) : me.lastName || null,
			});
			lastHp = 0;
			flush();
		}
		return;
	}
	// 削られたら、だれからか
	if (me.hp < lastHp - 0.01) {
		const by = me.lastBy;
		push({
			ev: "hurt",
			f,
			d: r2((lastHp - me.hp) / me.maxHp),
			hp: r2(me.hp / me.maxHp),
			by: by ? by.id : me.lastName || null,
		});
	}
	lastHp = me.hp;
	if (me.level !== lastLv) push({ ev: "lv", f, lv: me.level });
	lastLv = me.level;
	if (me.kills !== lastKills) push({ ev: "kill", f, n: me.kills - lastKills });
	lastKills = me.kills;
	if (me.defId !== lastDef) push({ ev: "tank", f, def: me.defId });
	lastDef = me.defId;
	const st = me.stats.join("");
	if (st !== lastStats) push({ ev: "stats", f, s: st });
	lastStats = st;

	if (f % EVERY === 0) {
		const [hw, hh] = half(me);
		const see = (x: number, y: number, k = 1) =>
			Math.abs(x - me.x) <= hw * k && Math.abs(y - me.y) <= hh * k;
		const tanks = w.tanks
			.filter((o) => o !== me && !o.dead && see(o.x, o.y, 1.3))
			.map((o) => {
				if (!known.has(o.id)) {
					known.add(o.id);
					push({ ev: "who", id: o.id, ...who(o) });
				}
				// 相手の砲がこちらを向いているか（ずれの角度）
				const a1 = Math.atan2(o.aimY - o.y, o.aimX - o.x);
				const a2 = Math.atan2(me.y - o.y, me.x - o.x);
				const off = Math.abs(Math.atan2(Math.sin(a1 - a2), Math.cos(a1 - a2)));
				return [
					o.id,
					o.defId,
					o.level,
					r(o.x - me.x),
					r(o.y - me.y),
					r(o.vx * 10) / 10,
					r(o.vy * 10) / 10,
					r2(o.hp / o.maxHp),
					o.team === me.team ? 1 : 0,
					r2(off),
					r(o.score),
				];
			});
		const shots = w.shots
			.filter((s) => s.team !== me.team && see(s.x, s.y, 0.7))
			.map((s) => ({
				s,
				d: Math.hypot(s.x - me.x, s.y - me.y),
			}))
			.sort((a, b) => a.d - b.d)
			.slice(0, 24)
			.map(({ s }) => [
				s.owner.id,
				s.kind,
				r(s.x - me.x),
				r(s.y - me.y),
				r(s.vx * 10) / 10,
				r(s.vy * 10) / 10,
				r(s.r),
			]);
		const shapes = w.shapes
			.filter((s) => !s.dead && see(s.x, s.y))
			.map((s) => ({ s, d: Math.hypot(s.x - me.x, s.y - me.y) }))
			.sort((a, b) => a.d - b.d)
			.slice(0, 12)
			.map(({ s }) => [
				s.type,
				r(s.x - me.x),
				r(s.y - me.y),
				r2(s.hp / s.maxHp),
				s.chase === me ? 1 : 0,
			]);
		const top = w.tanks
			.filter((o) => !o.dead && !o.npc)
			.reduce((a, o) => Math.max(a, o.score), 0);
		push({
			f,
			me: [
				r(me.x),
				r(me.y),
				r(me.vx * 10) / 10,
				r(me.vy * 10) / 10,
				r2(me.hp / me.maxHp),
				me.level,
				r(me.score),
				me.kills,
			],
			in: [
				r2(me.moveX),
				r2(me.moveY),
				r(me.aimX - me.x),
				r(me.aimY - me.y),
				me.firing ? 1 : 0,
				me.autoFire ? 1 : 0,
				me.autoSpin ? 1 : 0,
				me.repel ? 1 : 0,
			],
			top: r(top),
			// CPU で記録したとき（scripts/tank-ffa.ts）の動き
			m: modeOf(me) ?? undefined,
			t: tanks,
			s: shots,
			p: shapes,
		});
	}
	if (f % FLUSH === 0) flush();
};

const who = (o: Tank) => ({
	name: o.name,
	bot: o.bot,
	def: o.defId,
	lv: o.level,
	style: styleOf(o),
});

if (ON) {
	addEventListener("pagehide", () => flush(true));
	const tag = document.createElement("div");
	tag.textContent = "● REC";
	tag.style.cssText =
		"position:fixed;top:6px;right:8px;color:#f55;font:bold 12px sans-serif;z-index:99;pointer-events:none";
	document.body.append(tag);
}
