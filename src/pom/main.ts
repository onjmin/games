// ふわふわポム：場面（タイトル・エリアの地図・遊ぶ・ミニゲーム・結果・エンディング）の切り替えと起動。
//
// セーブ（localStorage "games:pom:save2"）：クリアしたステージ・ステージごとのひみつのたねとハイスコア・
// ミニゲームのベストとメダル・次のステージへ持っていくコピーとなかま。
// 地図には名前を出さない（アイコン・色・点だけ）。
// セーブがあるときはタイトルに DELETE DATA が出る（確認してから消す。音の設定は残す）。

import "../shared/base.css";
import { bgm, isMuted, setMuted } from "../shared/audio";
import { Input } from "../shared/input";
import { startLoop } from "../shared/loop";
import { drawSprite } from "../shared/pixel";
import { Screen } from "../shared/screen";
import {
	abilityIcon,
	bossSprite,
	drawBackground,
	enemySprite,
	items,
	pomSprite,
	type Sky,
	tileImg,
} from "./art";
import { fubukiSprite, kaniSprite, kinokoSprite, magmaSprite } from "./bossArt";
import { ABILITIES, type Ability, H, T, W } from "./consts";
import {
	GAME_ORDER,
	type GameKind,
	MINIGAMES,
	type Minigame,
} from "./minigames";
import { BGM } from "./music";
import { kenshiSprite, shadowSprite } from "./rivals";
import { se } from "./sound";
import { ALL_STAGES, AREAS, RUSH, type StageDef, seedKeys } from "./stages";
import { FONT, text } from "./text";
import { type Carry, roundRect, World } from "./world";
import { AREA_NAME, drawLand, LOOKS } from "./worldMap";

const SAVE_KEY = "games:pom:save2";

interface GameRec {
	best: number;
	medal: number;
}

interface Save {
	/** クリアしたステージの id */
	clear: string[];
	/** ステージごとの取ったたね */
	seeds: Record<string, string[]>;
	/** ステージごとのハイスコア */
	best: Record<string, number>;
	games: Record<string, GameRec>;
	/** 次のステージへ持っていくコピーとなかま（ゲームオーバーでなくなる） */
	carry: Carry | null;
	/** 最後にいた地図の場所 */
	area: number;
	node: number;
	/** ボスラッシュの最速タイム（フレーム。まだなら0） */
	rush: number;
}

const emptySave = (): Save => ({
	clear: [],
	seeds: {},
	best: {},
	games: {},
	carry: null,
	area: 0,
	node: 0,
	rush: 0,
});

const isAbility = (v: unknown): v is Ability =>
	typeof v === "string" && (ABILITIES as readonly string[]).includes(v);

/** 4-1 に剣士の広場（24マス）を足したので、それより右のたねの古いキーを読みかえる */
const movedSeed = (id: string, k: string): string =>
	id === "4-1" && k === "0:119:10" ? "0:143:10" : k;

const readSave = (): Save => {
	try {
		const s = JSON.parse(
			localStorage.getItem(SAVE_KEY) ?? "null",
		) as Partial<Save> | null;
		const e = emptySave();
		if (!s || typeof s !== "object") return e;
		const ids = new Set(ALL_STAGES.map((st) => st.id));
		const strs = (v: unknown): string[] =>
			Array.isArray(v)
				? v.filter((x): x is string => typeof x === "string")
				: [];
		for (const id of strs(s.clear)) if (ids.has(id)) e.clear.push(id);
		for (const id of ids) {
			e.seeds[id] = strs(s.seeds?.[id]).map((k) => movedSeed(id, k));
			e.best[id] = Number(s.best?.[id]) || 0;
		}
		for (const k of GAME_ORDER) {
			const g = s.games?.[k];
			e.games[k] = {
				best: Number(g?.best) || 0,
				medal: Math.max(0, Math.min(3, Number(g?.medal) || 0)),
			};
		}
		const c = s.carry;
		if (c && isAbility(c.ability))
			e.carry = {
				ability: c.ability,
				helper: isAbility(c.helper) ? c.helper : null,
			};
		e.area = Math.max(0, Math.min(AREAS.length - 1, Number(s.area) || 0));
		e.node = Math.max(0, Math.min(6, Number(s.node) || 0));
		e.rush = Math.max(0, Number(s.rush) || 0);
		return e;
	} catch {
		return emptySave();
	}
};

const writeSave = (): void => {
	try {
		localStorage.setItem(SAVE_KEY, JSON.stringify(save));
	} catch {
		// 保存できなくても遊べる
	}
};

const stageEl = document.getElementById("stage");
if (!stageEl) throw new Error("#stage がありません");
const screen = new Screen(stageEl, W, H);
const input = new Input({
	touch: [
		{ button: "a", label: "A", right: 20, bottom: 40, size: 72 },
		{ button: "b", label: "B", right: 104, bottom: 18, size: 72 },
		{ button: "c", label: "なかま", right: 24, bottom: 128, size: 50 },
		{ button: "d", label: "捨てる", right: 150, bottom: 104, size: 42 },
		{ button: "start", label: "≡", right: 94, bottom: 132, size: 42 },
	],
});

type Scene =
	| "title"
	| "map"
	| "play"
	| "result"
	| "game"
	| "gameResult"
	| "ending";
let scene: Scene = "title";
let world: World | null = null;
let game: { kind: GameKind; mg: Minigame } | null = null;
let paused = false;
let menuI = 0;
let sceneT = 0;
const save = readSave();
/** ステージに入ったときに持っていたコピー（やり直し・途中でやめたときに戻す） */
let carryIn: Carry | null = null;
/** 結果で新しくハイスコア */
let newBest = false;
/** さっきの結果で新しく行けるようになった地図の点（点滅させる） */
let fresh = new Set<string>();

/** セーブを消すか確認している */
let askDelete = false;
/** 「けしました」を出す残りフレーム */
let deletedT = 0;

/** 消すものがある（クリア・たね・記録・持っているコピー・地図の場所） */
const hasSave = (): boolean =>
	save.clear.length > 0 ||
	Object.keys(save.seeds).length > 0 ||
	Object.keys(save.best).length > 0 ||
	Object.keys(save.games).length > 0 ||
	save.carry !== null ||
	save.area > 0 ||
	save.rush > 0;

const deleteSave = (): void => {
	try {
		localStorage.removeItem(SAVE_KEY);
	} catch {
		// 消せなくても中身は空にする
	}
	Object.assign(save, emptySave());
	carryIn = null;
	fresh = new Set();
	newBest = false;
};

/** ボスラッシュはエリア5のボスを倒すと出る */
const titleMenu = (): string[] => [
	"START",
	...(save.clear.includes(AREAS[AREAS.length - 1].boss.id)
		? ["BOSS RUSH"]
		: []),
	"SOUND",
	"GAME SELECT",
	...(hasSave() ? ["DELETE DATA"] : []),
];

/** フレーム→分:秒.1/100 */
const clock = (f: number): string => {
	const sec = f / 60;
	const m = Math.floor(sec / 60);
	const s = (sec % 60).toFixed(2).padStart(5, "0");
	return `${m}:${s}`;
};
const PAUSE_MENU = ["CONTINUE", "SOUND", "RETRY", "MAP", "GAME SELECT"];

const label = (s: string): string =>
	s === "SOUND"
		? `SOUND: ${isMuted() ? "OFF" : "ON"}`
		: s === "BOSS RUSH" && save.rush
			? `BOSS RUSH  ${clock(save.rush)}`
			: s;

const goHome = (): void => {
	location.href = import.meta.env.BASE_URL;
};

const go = (s: Scene): void => {
	scene = s;
	sceneT = 0;
	menuI = 0;
};

/** 上下で選び、Aで決める。決めたら番号 */
const menu = (n: number): number | null => {
	if (input.pressed("up")) {
		menuI = (menuI + n - 1) % n;
		se.select();
	}
	if (input.pressed("down")) {
		menuI = (menuI + 1) % n;
		se.select();
	}
	if (input.pressed("a")) {
		se.confirm();
		return menuI;
	}
	return null;
};

// ───────── 遊べるか ─────────

const cleared = (id: string): boolean => save.clear.includes(id);

const areaSeeds = (a: number): [number, number] => {
	let got = 0;
	let all = 0;
	for (const st of AREAS[a].stages) {
		got += save.seeds[st.id]?.length ?? 0;
		all += seedKeys(st).length;
	}
	return [got, all];
};

/** おまけに入るのに要るたね */
const EX_NEED = 6;

const areaOpen = (a: number): boolean =>
	a === 0 || cleared(AREAS[a - 1].boss.id);

// ───────── 地図の点 ─────────

type NodeKind = "stage" | "ex" | "boss" | "game" | "rival" | "final";
interface MapNode {
	kind: NodeKind;
	st: StageDef | null;
	x: number;
	y: number;
	/** ステージの番号（1〜3） */
	n: number;
}

/** 点の並び：0〜2ステージ・3ボス・4ミニゲーム・5おまけ・6剣士の道場（エリア5だけ） */
const nodesOf = (a: number): MapNode[] => {
	const ar = AREAS[a];
	const P = LOOKS[a].pts;
	const at = (i: number) => ({ x: P[i][0], y: P[i][1] });
	const ns: MapNode[] = [
		{ kind: "stage", st: ar.stages[0], ...at(0), n: 1 },
		{ kind: "stage", st: ar.stages[1], ...at(1), n: 2 },
		{ kind: "stage", st: ar.stages[2], ...at(2), n: 3 },
		{ kind: "boss", st: ar.boss, ...at(3), n: 0 },
		{ kind: "game", st: null, ...at(4), n: 0 },
		{ kind: "ex", st: ar.ex, ...at(5), n: 0 },
	];
	if (ar.rival) ns.push({ kind: "rival", st: ar.rival, ...at(6), n: 0 });
	if (ar.final) ns.push({ kind: "final", st: ar.final, ...at(7), n: 0 });
	return ns;
};

const nodeOpen = (a: number, i: number): boolean => {
	if (!areaOpen(a)) return false;
	const ar = AREAS[a];
	if (i === 0) return true;
	if (i === 1 || i === 2) return cleared(ar.stages[i - 1].id);
	if (i === 3) return ar.stages.every((s) => cleared(s.id));
	if (i === 4) return cleared(ar.stages[0].id);
	if (i === 6) return !!ar.rival && cleared(ar.stages[2].id);
	if (i === 7) return !!ar.final && cleared(ar.boss.id) && cleared("rival");
	return areaSeeds(a)[0] >= EX_NEED;
};

/** 地図の道（つながっている点） */
const LINKS: [number, number][] = [
	[0, 1],
	[1, 2],
	[2, 3],
	[0, 4],
	[2, 5],
	[2, 6],
	[3, 7],
];

const nodeKey = (a: number, i: number): string => `${a}:${i}`;

const openSet = (): Set<string> => {
	const s = new Set<string>();
	AREAS.forEach((_, a) => {
		for (let i = 0; i < nodesOf(a).length; i++)
			if (nodeOpen(a, i)) s.add(nodeKey(a, i));
	});
	return s;
};

const nodeDone = (a: number, i: number): boolean => {
	const n = nodesOf(a)[i];
	if (n.kind === "game") return (save.games[AREAS[a].game]?.medal ?? 0) > 0;
	return !!n.st && cleared(n.st.id);
};

// ───────── 場面の切り替え ─────────

const startStage = (st: StageDef, carry: Carry | null): void => {
	carryIn = carry;
	world = new World(st, new Set(save.seeds[st.id] ?? []), carry ?? undefined);
	game = null;
	paused = false;
	go("play");
};

const startGame = (kind: GameKind): void => {
	const g = MINIGAMES[kind];
	game = { kind, mg: g.make() };
	world = null;
	paused = false;
	bgm(g.bgm);
	go("game");
};

/** エリアを移るあいだ（前の地図が流れ出て、次の地図が流れこむ） */
interface MapMove {
	from: number;
	to: number;
	/** 移る前の点の場所 */
	fx: number;
	fy: number;
	t: number;
}
const MOVE_T = 56;
const BANNER_T = 110;
let mapMove: MapMove | null = null;
/** エリアの名前の帯を出してからの時間 */
let bannerT = BANNER_T;
/** ボスを倒して次のエリアへ進んだ：地図に戻ったら移る演出をする */
let arriveFrom: number | null = null;

const moveArea = (from: number, fromNode: number, to: number, node: number) => {
	const p = nodesOf(from)[fromNode] ?? nodesOf(from)[0];
	mapMove = { from, to, fx: p.x, fy: p.y, t: 0 };
	save.area = to;
	save.node = node;
	bannerT = BANNER_T;
	bgm(BGM[AREAS[to].bgm]);
};

const toMap = (): void => {
	world = null;
	game = null;
	paused = false;
	mapMove = null;
	bannerT = 0;
	if (arriveFrom !== null && arriveFrom !== save.area)
		moveArea(arriveFrom, 3, save.area, save.node);
	else bgm(BGM[AREAS[save.area].bgm]);
	arriveFrom = null;
	go("map");
};

/** 遊び終わった：セーブに残す */
const finish = (w: World): void => {
	const id = w.stage.id;
	if (w.stage.kind === "rush") {
		const clear = w.result === "clear";
		newBest = clear && (save.rush === 0 || w.time < save.rush);
		if (newBest) save.rush = w.time;
		fresh = new Set();
		writeSave();
		return;
	}
	const before = openSet();
	save.seeds[id] = [...new Set([...(save.seeds[id] ?? []), ...w.gotSeeds])];
	const clear = w.result === "clear";
	newBest = clear && w.score > (save.best[id] ?? 0);
	if (newBest) save.best[id] = w.score;
	if (clear) {
		if (!cleared(id)) save.clear.push(id);
		save.carry = w.carryOut();
	} else save.carry = null;
	const after = openSet();
	fresh = new Set([...after].filter((k) => !before.has(k)));
	// ボスを倒したら次のエリアへ
	if (clear && w.stage.kind === "boss" && w.stage.area < AREAS.length - 1) {
		save.area = w.stage.area + 1;
		save.node = 0;
		arriveFrom = w.stage.area;
	}
	writeSave();
};

let gameBest = false;
const finishGame = (kind: GameKind, mg: Minigame): void => {
	const rec = save.games[kind] ?? { best: 0, medal: 0 };
	gameBest = mg.score > rec.best;
	save.games[kind] = {
		best: Math.max(rec.best, mg.score),
		medal: Math.max(rec.medal, mg.medal),
	};
	writeSave();
};

// ───────── 地図の操作 ─────────

const DIRS = {
	left: [-1, 0],
	right: [1, 0],
	up: [0, -1],
	down: [0, 1],
} as const;

/** その向きで一番近い、開いている点 */
const nearest = (dx: number, dy: number): number | null => {
	const ns = nodesOf(save.area);
	const cur = ns[save.node];
	let best: number | null = null;
	let bd = Infinity;
	ns.forEach((n, i) => {
		if (i === save.node || !nodeOpen(save.area, i)) return;
		const vx = n.x - cur.x;
		const vy = n.y - cur.y;
		const along = vx * dx + vy * dy;
		if (along <= 4) return;
		const side = Math.abs(vx * dy - vy * dx);
		// 道でつながっている点を優先する
		const linked = LINKS.some(
			([a, b]) => (a === save.node && b === i) || (b === save.node && a === i),
		);
		const d = (along + side * 2) * (linked ? 0.6 : 1);
		if (d < bd) {
			bd = d;
			best = i;
		}
	});
	return best;
};

const stepMap = (): void => {
	if (mapMove) {
		if (++mapMove.t >= MOVE_T) {
			mapMove = null;
			bannerT = 0;
			se.confirm();
		}
		return;
	}
	if (bannerT < BANNER_T) bannerT++;
	if (sceneT < 8) return;
	for (const [k, [dx, dy]] of Object.entries(DIRS) as [
		keyof typeof DIRS,
		readonly [number, number],
	][]) {
		if (!input.pressed(k)) continue;
		const n = nearest(dx, dy);
		if (n !== null) {
			save.node = n;
			se.select();
		} else if (
			dx > 0 &&
			save.area < AREAS.length - 1 &&
			areaOpen(save.area + 1)
		) {
			se.select();
			moveArea(save.area, save.node, save.area + 1, 0);
		} else if (dx < 0 && save.area > 0) {
			se.select();
			moveArea(save.area, save.node, save.area - 1, 3);
		}
		break;
	}
	if (input.anyPressed("a", "start")) {
		const n = nodesOf(save.area)[save.node];
		if (!nodeOpen(save.area, save.node)) return;
		se.confirm();
		writeSave();
		fresh.clear();
		if (n.kind === "game") startGame(AREAS[save.area].game);
		else if (n.st) startStage(n.st, save.carry);
	} else if (input.pressed("b")) {
		se.pause();
		writeSave();
		go("title");
	}
};

// ───────── 進める ─────────

const step = (): void => {
	input.update();
	sceneT++;
	if (scene === "title") {
		if (deletedT > 0) deletedT--;
		if (askDelete) {
			// NOが最初（間違えてAを2回押しても消えない）。Bでもやめる
			const ch = input.pressed("b") ? 0 : menu(2);
			if (ch === 0) {
				askDelete = false;
				menuI = titleMenu().indexOf("DELETE DATA");
				se.pause();
			} else if (ch === 1) {
				deleteSave();
				askDelete = false;
				menuI = 0;
				deletedT = 150;
			}
			return;
		}
		const list = titleMenu();
		const ch = sceneT > 10 ? menu(list.length) : null;
		const pick = ch === null ? null : list[ch];
		if (pick === "START" || (input.pressed("start") && sceneT > 10)) toMap();
		else if (pick === "BOSS RUSH") startStage(RUSH, null);
		else if (pick === "SOUND") setMuted(!isMuted());
		else if (pick === "GAME SELECT") goHome();
		else if (pick === "DELETE DATA") {
			askDelete = true;
			menuI = 0;
		}
		return;
	}
	if (scene === "map") {
		stepMap();
		return;
	}
	if (scene === "ending") {
		if (sceneT > 120 && input.anyPressed("a", "start")) {
			if (sceneT >= END.done) toMap();
			else if (sceneT < END.night) sceneT = END.night;
		}
		return;
	}
	if (scene === "game" || scene === "gameResult") {
		const g = game;
		if (!g) return;
		if (scene === "gameResult") {
			if (sceneT <= 40) return;
			if (input.anyPressed("a", "start")) toMap();
			else if (input.pressed("b")) startGame(g.kind);
			return;
		}
		if (paused) {
			if (input.pressed("start")) {
				paused = false;
				return;
			}
			const ch = menu(PAUSE_MENU.length);
			if (ch === 0) paused = false;
			else if (ch === 1) setMuted(!isMuted());
			else if (ch === 2) startGame(g.kind);
			else if (ch === 3) toMap();
			else if (ch === 4) goHome();
			return;
		}
		if (input.pressed("start") && !g.mg.done) {
			paused = true;
			menuI = 0;
			se.pause();
			return;
		}
		g.mg.update(input);
		if (g.mg.done) {
			finishGame(g.kind, g.mg);
			bgm(null);
			go("gameResult");
		}
		return;
	}
	const w = world;
	if (!w) return;
	if (scene === "play") {
		if (paused) {
			if (input.pressed("start")) {
				paused = false;
				return;
			}
			const ch = menu(PAUSE_MENU.length);
			if (ch === 0) paused = false;
			else if (ch === 1) setMuted(!isMuted());
			else if (ch === 2) startStage(w.stage, carryIn);
			else if (ch === 3) toMap();
			else if (ch === 4) goHome();
			return;
		}
		if (input.pressed("start") && w.result === "play" && !w.missing) {
			paused = true;
			menuI = 0;
			se.pause();
			return;
		}
		w.update(input);
		if (w.result === "over" || (w.result === "clear" && w.clearT > 200)) {
			finish(w);
			w.hideBanner();
			// 黒幕を倒したらエンディング
			if (w.result === "clear" && w.stage.id === "final") {
				world = null;
				bgm(BGM.meadow);
				go("ending");
				return;
			}
			go("result");
		}
		return;
	}
	if (scene === "result") {
		if (w.result === "clear") w.update(input);
		if (
			sceneT > 50 &&
			input.anyPressed("a", "start") &&
			w.stage.kind === "rush"
		) {
			world = null;
			bgm(BGM.meadow);
			go("title");
			return;
		}
		if (sceneT > 50 && input.anyPressed("a", "start")) {
			// クリアしたら次に行ける点にカーソルを合わせる
			if (w.result === "clear" && w.stage.area === save.area) {
				const nx = [...fresh]
					.map((k) => k.split(":").map(Number))
					.find(([a, i]) => a === save.area && i <= 3);
				if (nx) save.node = nx[1];
			}
			toMap();
		}
	}
};

// 開発中だけ：ブラウザのコンソールから様子を見る（window.__pom.world など）
if (import.meta.env.DEV)
	Object.assign(window, {
		__pom: {
			get world() {
				return world;
			},
			get game() {
				return game;
			},
			get scene() {
				return scene;
			},
			get save() {
				return save;
			},
			stages: ALL_STAGES,
			/** id（"2-3" など）でステージを始める */
			startStage(
				id: string,
				ability: Ability = "none",
				helper: Ability | null = null,
			) {
				const st = ALL_STAGES.find((s) => s.id === id);
				if (st) startStage(st, { ability, helper });
			},
			startGame,
			startRush() {
				startStage(RUSH, null);
			},
			unlockAll() {
				save.clear = ALL_STAGES.map((s) => s.id);
			},
			ending(at = 0) {
				world = null;
				go("ending");
				sceneT = at;
			},
		},
	});

document.addEventListener("visibilitychange", () => {
	if (document.visibilityState !== "hidden") return;
	if (
		(scene === "play" && world?.result === "play") ||
		(scene === "game" && game && !game.mg.done)
	) {
		paused = true;
		menuI = 0;
	}
});

// ───────── 描く ─────────

const drawTitleWorld = (c: CanvasRenderingContext2D): void => {
	const camX = sceneT * 0.6;
	drawBackground(c, "day", camX, 40, sceneT);
	const gy = H - 32;
	const off = Math.floor(camX) % T;
	for (let x = -off; x < W; x += T) {
		const v = Math.floor((x + camX) / T);
		c.drawImage(tileImg("grass", ((v % 4) + 4) % 4), x, gy);
		c.drawImage(tileImg("dirt", ((v % 4) + 4) % 4), x, gy + T);
	}
	// ポムが跳ねる
	const k = (sceneT % 70) / 70;
	const hop = k < 0.5 ? Math.sin(k * 2 * Math.PI) * 26 : 0;
	const pose =
		k < 0.25 ? "jump" : k < 0.5 ? "fall" : k < 0.58 ? "land" : "walk1";
	drawSprite(c, pomSprite(pose, "none", 0), 64, gy - hop);
	// ドングリンが歩いてくる
	const ex = W + 20 - ((sceneT * 0.5) % (W + 60));
	drawSprite(
		c,
		enemySprite("acorn", Math.floor(sceneT / 10) % 2),
		ex,
		gy,
		true,
	);
};

// ───────── エンディング ─────────
//
// 夕方の草原。黒い光から解き放たれた5体のボスが並んで歩いていき（ポムの前で跳ねる）、
// 右の崖に剣士が降りてうなずき、刀で空を指して去っていく。
// 最後にカゲポムが歩いてきて、ポムの隣で縮み、ポムの足元の影に戻る。夜になって THE END。

/** エンディングの刻み（フレーム） */
const END = {
	parade: 60,
	ken: 740,
	kage: 950,
	night: 1110,
	done: 1260,
} as const;

const POM_X = 96;

/** 行進するボス（左向きの絵を右向きにして描く） */
const PARADE: ((f: number) => {
	img: HTMLCanvasElement;
	ax: number;
	ay: number;
})[] = [
	() => kinokoSprite("stand", "normal", false),
	(f) => kaniSprite(f % 2 ? "walk" : "stand", "normal", false),
	() => fubukiSprite("stand", "normal", false),
	(f) => magmaSprite(f % 2 ? "walk1" : "walk2", "normal", false),
	() => bossSprite("normal"),
];

/** 小さなハート */
const heart = (c: CanvasRenderingContext2D, x: number, y: number): void => {
	const hx = Math.round(x);
	const hy = Math.round(y);
	c.fillStyle = "#ff6a9a";
	c.fillRect(hx - 3, hy, 2, 2);
	c.fillRect(hx + 1, hy, 2, 2);
	c.fillRect(hx - 3, hy + 1, 6, 2);
	c.fillRect(hx - 2, hy + 3, 4, 1);
	c.fillRect(hx - 1, hy + 4, 2, 1);
};

const drawEndingWorld = (c: CanvasRenderingContext2D): void => {
	const t = sceneT;
	drawBackground(c, "dusk", 0, 40, t);
	const gy = H - 32;
	for (let x = 0; x < W; x += T) {
		const v = x / T;
		c.drawImage(tileImg("grass", v % 4), x, gy);
		c.drawImage(tileImg("dirt", v % 4), x, gy + T);
	}
	// 右の崖
	const cliffX = 256;
	const cliffY = gy - 2 * T;
	for (let x = cliffX; x < W; x += T) {
		const v = x / T;
		c.drawImage(tileImg("grass", v % 4), x, cliffY);
		c.drawImage(tileImg("dirt", v % 4), x, cliffY + T);
	}

	// ボスの行進（ポムの前を通るとき跳ねてハート）
	let cheer = false;
	for (let i = 0; i < PARADE.length; i++) {
		const k = t - END.parade - i * 80;
		if (k < 0) continue;
		const x = -40 + k * 1.1;
		if (x > W + 60) continue;
		const near = Math.abs(x - POM_X) < 22;
		const hop = near ? Math.abs(Math.sin((x - POM_X) * 0.14)) * 10 : 0;
		const bob = Math.floor(k / 10) % 2;
		drawSprite(c, PARADE[i](Math.floor(k / 10)), x, gy + 1 - bob - hop, true);
		if (near) {
			cheer = true;
			heart(c, x, gy - 60 - hop);
		}
	}

	// 剣士：崖に降りて、うなずき、空を指して去っていく
	const kt = t - END.ken;
	if (kt >= 0 && kt < 200) {
		const kx = 290;
		let ky = cliffY + 1;
		let kxx = kx;
		let pose: "jump" | "stand" | "point" = "stand";
		let right = false;
		if (kt < 30) {
			ky = cliffY + 1 - (1 - kt / 30) * 120;
			pose = "jump";
		} else if (kt < 100) {
			if ((kt >= 60 && kt < 66) || (kt >= 74 && kt < 80)) ky += 1;
		} else if (kt < 150) {
			pose = "point";
			right = true;
			if (kt >= 110 && kt % 8 < 4) {
				c.fillStyle = "#ffffff";
				c.fillRect(kx + 20 - 3, cliffY - 29, 7, 1);
				c.fillRect(kx + 20, cliffY - 32, 1, 7);
			}
		} else {
			const f = kt - 150;
			pose = "jump";
			right = true;
			kxx = kx + f * 2.4;
			ky = cliffY + 1 - f * 7 + f * f * 0.06;
		}
		drawSprite(c, kenshiSprite(pose, false), kxx, ky, right);
	}

	// カゲポム：歩いてきてポムを見つめ、縮んでポムの影に戻る
	const gt = t - END.kage;
	const merged = gt >= 150;
	const kageNear = gt >= 50 && !merged;
	if (gt >= 0 && !merged) {
		let x = Math.min(POM_X - 24, -16 + gt * 1.4);
		let k = 1;
		if (gt >= 110) {
			const m = (gt - 110) / 40;
			x = POM_X - 24 + 24 * m;
			k = Math.max(0.08, 1 - m);
		}
		const walking = x < POM_X - 24 && gt < 110;
		const pose = walking
			? Math.floor(gt / 6) % 2
				? "walk1"
				: "walk2"
			: "stand";
		c.save();
		c.translate(Math.round(x), gy);
		c.scale(1 + (1 - k) * 0.8, k);
		drawSprite(c, shadowSprite(pose, "none", false), 0, 0, false);
		c.restore();
		if (gt >= 80 && gt < 110) heart(c, POM_X - 12, gy - 26);
	}
	// ポムの足元の影（戻ったカゲポム）
	if (merged) {
		c.fillStyle = "#2a1a4a66";
		c.beginPath();
		c.ellipse(POM_X, gy, 8, 2, 0, 0, Math.PI * 2);
		c.fill();
	}

	// ポム
	const joy = cheer || (merged && gt < 190);
	const hop = joy ? Math.abs(Math.sin(t * 0.2)) * 6 : 0;
	const pose = joy ? (hop > 3 ? "jump" : "land") : "stand";
	drawSprite(c, pomSprite(pose, "none", 0), POM_X, gy - hop, kageNear);

	// 夜になる
	if (t >= END.night - 40) {
		const k = Math.min(1, (t - (END.night - 40)) / 80);
		c.fillStyle = `rgba(10,8,30,${0.55 * k})`;
		c.fillRect(0, 0, W, H);
		for (let i = 0; i < 26; i++) {
			const sx = (i * 97 + 13) % W;
			const sy = (i * 53 + 7) % 80;
			if ((t / 8 + i) % 7 < 1) continue;
			c.globalAlpha = k;
			c.fillStyle = i % 3 ? "#ffffff" : "#ffe14d";
			c.fillRect(sx, sy, 1, 1);
		}
		c.globalAlpha = 1;
	}
	// 白から開く
	if (t < 40) {
		c.fillStyle = `rgba(255,255,255,${1 - t / 40})`;
		c.fillRect(0, 0, W, H);
	}
};

const drawEndingHud = (c: CanvasRenderingContext2D): void => {
	const t = sceneT;
	if (t >= END.night + 20) {
		c.globalAlpha = Math.min(1, (t - END.night - 20) / 30);
		text(c, "THE END", W / 2, 40, {
			size: 24,
			align: "center",
			color: "#ffe14d",
		});
		c.globalAlpha = 1;
	}
	if (t >= END.night + 70) {
		c.globalAlpha = Math.min(1, (t - END.night - 70) / 30);
		text(c, "THANK YOU FOR PLAYING!", W / 2, 74, {
			size: 9,
			align: "center",
		});
		c.globalAlpha = 1;
	}
	if (t >= END.done && Math.floor(t / 30) % 2 === 0)
		text(c, `${input.usingTouch ? "A" : "Z"} ▶`, W / 2, 96, {
			size: 9,
			align: "center",
		});
};

const AREA_SKY: Sky[] = ["day", "sea", "snow", "volcano", "ruins"];

/** 地図：エリアの空と地面、道、点 */
const ease = (k: number): number =>
	k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;

/** 点と点をつなぐ道（曲がった帯。開いていれば金の点線が流れる） */
const drawRoads = (c: CanvasRenderingContext2D, a: number): void => {
	const ns = nodesOf(a);
	const look = LOOKS[a];
	LINKS.forEach(([i, j], li) => {
		const p = ns[i];
		const q = ns[j];
		if (!p || !q) return;
		const open = nodeOpen(a, j);
		const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
		const bend = look.bend[li] ?? 0;
		// +は上へふくらむ（どちら向きの道でも）
		const sg = q.x >= p.x ? 1 : -1;
		const mx = (p.x + q.x) / 2 + ((q.y - p.y) / len) * bend * sg;
		const my = (p.y + q.y) / 2 - ((q.x - p.x) / len) * bend * sg;
		const path = () => {
			c.beginPath();
			c.moveTo(p.x, p.y);
			c.quadraticCurveTo(mx, my, q.x, q.y);
		};
		c.lineCap = "round";
		c.globalAlpha = open ? 1 : 0.4;
		path();
		c.strokeStyle = look.road[0];
		c.lineWidth = 6;
		c.stroke();
		path();
		c.strokeStyle = look.road[1];
		c.lineWidth = 4;
		c.stroke();
		c.globalAlpha = 1;
		if (open) {
			path();
			c.setLineDash([2, 4]);
			c.lineDashOffset = -sceneT * 0.25;
			c.strokeStyle = "#ffe14d";
			c.lineWidth = 2;
			c.lineCap = "butt";
			c.stroke();
			c.setLineDash([]);
		}
	});
};

/** 1つのエリアの地図（ox だけ横にずらす） */
const drawArea = (c: CanvasRenderingContext2D, a: number, ox: number): void => {
	const ar = AREAS[a];
	c.save();
	c.translate(Math.round(ox), 0);
	c.beginPath();
	c.rect(0, 0, W, H);
	c.clip();
	drawBackground(c, AREA_SKY[a], sceneT * 0.3, 30, sceneT);
	drawLand(c, a, sceneT);
	drawRoads(c, a);
	const ns = nodesOf(a);
	const it = items();
	const blink = Math.floor(sceneT / 8) % 2 === 0;
	ns.forEach((n, i) => {
		const open = nodeOpen(a, i);
		const done = nodeDone(a, i);
		const isNew = a === save.area && fresh.has(nodeKey(a, i)) && blink;
		const x = n.x;
		const y = n.y;
		// 台
		c.fillStyle = "#14112a";
		c.fillRect(x - 11, y - 3, 22, 8);
		c.fillStyle = !open ? "#3a3366" : isNew ? "#ffffff" : ar.color;
		c.fillRect(x - 10, y - 2, 20, 6);
		if (!open) {
			// 鍵
			c.fillStyle = "#14112a";
			c.fillRect(x - 3, y - 12, 6, 6);
			c.fillStyle = "#8a84b8";
			c.fillRect(x - 2, y - 11, 4, 4);
			c.strokeStyle = "#8a84b8";
			c.lineWidth = 1;
			c.strokeRect(x - 1.5, y - 15.5, 3, 4);
			return;
		}
		if (n.kind === "stage") {
			// ステージ番号の点（1〜3）
			for (let k = 0; k < n.n; k++) {
				c.fillStyle = "#14112a";
				c.fillRect(x - n.n * 3 + k * 6, y - 1, 4, 4);
			}
			if (done) drawSprite(c, it.starBit, x, y - 9);
		} else if (n.kind === "boss") {
			// ボスの印：冠
			c.fillStyle = "#14112a";
			c.fillRect(x - 8, y - 15, 16, 12);
			c.fillStyle = done ? "#ffe14d" : "#ff7a3d";
			c.fillRect(x - 7, y - 9, 14, 5);
			for (const dx of [-7, -2, 3]) c.fillRect(x + dx, y - 14, 4, 6);
			c.fillStyle = "#ffffff";
			c.fillRect(x - 1, y - 8, 2, 2);
		} else if (n.kind === "final") {
			// 黒い光
			const r = 6 + Math.sin(sceneT * 0.15);
			c.fillStyle = "#3a1d63aa";
			c.beginPath();
			c.arc(x, y - 9, r + 3, 0, Math.PI * 2);
			c.fill();
			c.fillStyle = done ? "#ffe14d" : "#b07aff";
			c.beginPath();
			c.arc(x, y - 9, r - 2, 0, Math.PI * 2);
			c.fill();
			c.fillStyle = "#ff4a7a";
			c.fillRect(x - 1, y - 10, 2, 2);
		} else if (n.kind === "rival") {
			// 剣士の印：笠と刀
			c.fillStyle = "#14112a";
			c.fillRect(x - 9, y - 15, 18, 12);
			c.fillStyle = done ? "#ffe14d" : "#d8b46a";
			c.beginPath();
			c.moveTo(x - 8, y - 6);
			c.lineTo(x + 8, y - 6);
			c.lineTo(x, y - 14);
			c.fill();
			c.fillStyle = "#e8eef8";
			c.fillRect(x - 8, y - 5, 12, 1);
			c.fillStyle = "#d8343e";
			c.fillRect(x + 3, y - 6, 5, 2);
		} else if (n.kind === "game") {
			drawSprite(c, MINIGAMES[ar.game].icon(), x, y - 4);
		} else {
			drawSprite(c, it.goal[Math.floor(sceneT / 8) % it.goal.length], x, y - 4);
			if (done) drawSprite(c, it.starBit, x + 10, y - 12);
		}
	});
	c.restore();
};

const drawMapWorld = (c: CanvasRenderingContext2D): void => {
	const m = mapMove;
	if (!m) {
		drawArea(c, save.area, 0);
		const p = nodesOf(save.area)[save.node];
		const hop = Math.abs(Math.sin(sceneT * 0.12)) * 5;
		drawSprite(c, pomSprite("stand", "none", 0), p.x, p.y - 3 - hop);
		return;
	}
	// 前のエリアが流れ出て、次のエリアが流れこむ。ポムは走って渡る
	const dir = m.to > m.from ? 1 : -1;
	const k = ease(m.t / MOVE_T);
	drawArea(c, m.from, -dir * W * k);
	drawArea(c, m.to, dir * W * (1 - k));
	// さかいめの影
	const sx = Math.round(dir > 0 ? W * (1 - k) : W * k);
	c.fillStyle = "#14112a55";
	c.fillRect(sx - 2, 0, 4, H);
	const q = nodesOf(m.to)[save.node];
	const lin = m.t / MOVE_T;
	const x = m.fx + (q.x - m.fx) * lin;
	const y = m.fy + (q.y - m.fy) * lin;
	const hop = Math.abs(Math.sin(m.t * 0.35)) * 7;
	const pose = hop > 4 ? "jump" : Math.floor(m.t / 4) % 2 ? "run1" : "run2";
	drawSprite(c, pomSprite(pose, "none", 0), x, y - 3 - hop, dir < 0);
};

const drawMenu = (
	c: CanvasRenderingContext2D,
	list: string[],
	y0: number,
): void => {
	list.forEach((s, i) => {
		const on = i === menuI;
		text(c, `${on ? "▶ " : "  "}${label(s)}`, W / 2, y0 + i * 15, {
			size: 10,
			align: "center",
			color: on ? "#ffe14d" : "#ffffff",
		});
	});
};

const totalSeeds = (): [number, number] => {
	let got = 0;
	let all = 0;
	AREAS.forEach((_, a) => {
		const [g, t] = areaSeeds(a);
		got += g;
		all += t;
	});
	return [got, all];
};

/** HUDにアイコンを大きく（高解像度の画面へ） */
const icon = (
	c: CanvasRenderingContext2D,
	s: { img: HTMLCanvasElement; ax: number; ay: number },
	x: number,
	y: number,
	k = 1,
	alpha = 1,
): void => {
	c.imageSmoothingEnabled = false;
	c.globalAlpha = alpha;
	c.drawImage(
		s.img,
		x - s.ax * k,
		y - s.ay * k,
		s.img.width * k,
		s.img.height * k,
	);
	c.globalAlpha = 1;
	c.imageSmoothingEnabled = true;
};

const seedRow = (
	c: CanvasRenderingContext2D,
	got: number,
	total: number,
	cx: number,
	y: number,
): void => {
	const seed = items().seed;
	c.imageSmoothingEnabled = false;
	for (let i = 0; i < total; i++) {
		c.globalAlpha = i < got ? 1 : 0.25;
		c.drawImage(seed.img, cx - total * 6 + i * 12, y, 10, 12);
	}
	c.globalAlpha = 1;
	c.imageSmoothingEnabled = true;
};

const MEDAL = ["#3a3366", "#d8904a", "#d8e0f0", "#ffd84a"];

const medal = (
	c: CanvasRenderingContext2D,
	m: number,
	x: number,
	y: number,
	r: number,
): void => {
	c.fillStyle = "#14112a";
	c.beginPath();
	c.arc(x, y, r + 1.5, 0, Math.PI * 2);
	c.fill();
	c.fillStyle = MEDAL[m];
	c.beginPath();
	c.arc(x, y, r, 0, Math.PI * 2);
	c.fill();
	if (m > 0) {
		c.fillStyle = "#ffffff88";
		c.beginPath();
		c.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, Math.PI * 2);
		c.fill();
	}
};

const drawTitleHud = (c: CanvasRenderingContext2D): void => {
	const bob = Math.round(Math.sin(sceneT * 0.05) * 2);
	text(c, "ふわふわポム", W / 2, 16 + bob, {
		size: 32,
		align: "center",
		color: "#8ff0cf",
		ol: "#1d3b35",
	});
	text(c, "吸いこんでコピーして進め！", W / 2, 54, {
		size: 9,
		align: "center",
	});
	const list = titleMenu();
	if (askDelete) {
		c.fillStyle = "#14112aee";
		roundRect(c, W / 2 - 110, 62, 220, 72, 6);
		text(c, "DELETE ALL SAVE DATA?", W / 2, 68, {
			size: 11,
			align: "center",
			color: "#ff9ec4",
		});
		text(c, "クリア・たね・記録がすべて消えます（元に戻せません）", W / 2, 84, {
			size: 7,
			align: "center",
		});
		drawMenu(c, ["NO", "YES"], 98);
	} else drawMenu(c, list, list.length > 4 ? 64 : list.length > 3 ? 70 : 76);
	if (deletedT > 0 && !askDelete)
		text(c, "DATA DELETED", W / 2, 124, {
			size: 9,
			align: "center",
			color: deletedT % 20 < 14 ? "#ff9ec4" : "#ffffff",
		});
	const [got, all] = totalSeeds();
	if (save.clear.length > 0 || got > 0) {
		const seed = items().seed;
		icon(c, seed, W - 50, 10, 1);
		text(c, `${got} / ${all}`, W - 40, 4, { size: 8, color: "#ffe14d" });
	}
	const help = input.usingTouch
		? [
				"←→を素早く2回でダッシュ　↓＋Aでスライディング",
				"Aジャンプ（空中でふくらむ・水中で泳ぐ）　B吸いこむ・技　↓飲みこむ",
				"なかま＝能力をなかまにする（もう一度で戻す）　捨てる＝能力を捨てる　≡ポーズ",
				"↑＋Bで上へ技　空中で↓＋Bで下へ技（水中は水鉄砲の向き）",
			]
		: [
				"←→移動（素早く2回でダッシュ）　↑扉に入る　Escポーズ",
				"Zジャンプ（空中でふくらむ・水中で泳ぐ）　X吸いこむ・技　↓飲みこむ",
				"↓＋Zでスライディング　Cなかまを呼ぶ・戻す　V能力を捨てる",
				"↑＋Xで上へ技　空中で↓＋Xで下へ技（水中は水鉄砲の向き）",
			];
	help.forEach((s, i) => {
		text(c, s, W / 2, 136 + i * 11, { size: 7, align: "center" });
	});
};

/** エリアに着いたとき上から下りてくる名前の帯 */
const drawAreaBanner = (c: CanvasRenderingContext2D): void => {
	if (mapMove || bannerT >= BANNER_T) return;
	const t = bannerT;
	const k =
		t < 14 ? ease(t / 14) : t > BANNER_T - 14 ? ease((BANNER_T - t) / 14) : 1;
	const a = save.area;
	const col = AREAS[a].color;
	const y = -40 + k * 74;
	const w = 168;
	const x = W / 2 - w / 2;
	// リボンのはし
	c.fillStyle = "#3a3366";
	for (const s of [-1, 1]) {
		const ex = s < 0 ? x - 10 : x + w + 10;
		c.beginPath();
		c.moveTo(ex, y + 6);
		c.lineTo(ex + s * 10, y + 6);
		c.lineTo(ex + s * 4, y + 17);
		c.lineTo(ex + s * 10, y + 28);
		c.lineTo(ex, y + 28);
		c.fill();
	}
	c.fillStyle = "#14112a";
	roundRect(c, x - 2, y - 2, w + 4, 34, 7);
	c.fillStyle = col;
	roundRect(c, x, y, w, 30, 6);
	c.fillStyle = "#14112a33";
	c.fillRect(x + 4, y + 22, w - 8, 4);
	text(c, `AREA ${a + 1}`, W / 2, y + 3, {
		size: 7,
		align: "center",
		color: "#ffffff",
	});
	text(c, AREA_NAME[a], W / 2, y + 11, {
		size: 12,
		align: "center",
		color: "#ffffff",
	});
	// きらきら
	for (let i = 0; i < 4; i++) {
		const sx = x + 10 + ((i * 47 + t * 1.5) % (w - 20));
		const sy = y + 4 + ((i * 7) % 20);
		c.fillStyle = "#ffffff";
		c.globalAlpha = 0.5 + Math.sin(t * 0.3 + i) * 0.5;
		c.fillRect(sx, sy, 2, 2);
	}
	c.globalAlpha = 1;
};

const drawMapHud = (c: CanvasRenderingContext2D): void => {
	const a = save.area;
	const m = mapMove;
	const k = m ? ease(m.t / MOVE_T) : 1;
	// エリアの帯：5つのエリアを道でつなぎ、今いる所にポムの印
	const gap = 22;
	const x0 = W / 2 - ((AREAS.length - 1) * gap) / 2;
	c.fillStyle = "#14112acc";
	roundRect(c, x0 - 14, 3, (AREAS.length - 1) * gap + 28, 17, 8);
	AREAS.forEach((ar, i) => {
		const x = x0 + i * gap;
		if (i > 0) {
			c.fillStyle = areaOpen(i) ? "#ffe14d" : "#3a3366";
			for (let d = 6; d < gap - 6; d += 3) c.fillRect(x - gap + d, 11, 2, 1);
		}
		const on = i === a && !m;
		const open = areaOpen(i);
		const r = on ? 5.5 + Math.sin(sceneT * 0.15) * 0.6 : 4;
		c.fillStyle = "#14112a";
		c.beginPath();
		c.arc(x, 11.5, r + 1, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = open ? ar.color : "#3a3366";
		c.beginPath();
		c.arc(x, 11.5, r, 0, Math.PI * 2);
		c.fill();
		if (cleared(ar.boss.id)) {
			c.fillStyle = "#ffe14d";
			c.fillRect(x - 1, 10.5, 2, 2);
		}
	});
	// ポムの印（エリアを移る間は帯の上を走る）
	const from = m ? m.from : a;
	const px = x0 + (from + (a - from) * k) * gap;
	const bob = m ? Math.abs(Math.sin(m.t * 0.35)) * 2 : 0;
	c.fillStyle = "#ffe14d";
	c.beginPath();
	c.moveTo(px, 24 - bob);
	c.lineTo(px - 3, 28 - bob);
	c.lineTo(px + 3, 28 - bob);
	c.fill();
	// 今いるエリアの名前（右上）
	if (!m && bannerT >= BANNER_T) {
		text(c, AREA_NAME[a], W - 6, 6, {
			size: 8,
			align: "right",
			color: AREAS[a].color,
		});
	}
	// 隣のエリアへの道しるべ（はしで跳ねる矢印と行き先の色）
	if (!m) {
		const nudge = Math.abs(Math.sin(sceneT * 0.12)) * 3;
		const sign = (side: 1 | -1, to: number) => {
			const x = side > 0 ? W - 10 + nudge : 10 - nudge;
			c.fillStyle = "#14112acc";
			c.beginPath();
			c.arc(x - side * 2, 90, 9, 0, Math.PI * 2);
			c.fill();
			c.fillStyle = AREAS[to].color;
			c.beginPath();
			c.moveTo(x + side * 4, 90);
			c.lineTo(x - side * 4, 84);
			c.lineTo(x - side * 4, 96);
			c.fill();
			text(c, `${to + 1}`, x - side * 2, 100, {
				size: 7,
				align: "center",
				color: AREAS[to].color,
			});
		};
		if (a < AREAS.length - 1 && areaOpen(a + 1)) sign(1, a + 1);
		if (a > 0) sign(-1, a - 1);
	}
	drawAreaBanner(c);
	// 持っているコピーとなかま
	const cr = save.carry;
	c.fillStyle = "#14112acc";
	roundRect(c, 4, 4, 44, 24, 4);
	icon(c, abilityIcon(cr?.ability ?? "none"), 15, 16, 1.4);
	if (cr?.helper) icon(c, abilityIcon(cr.helper), 36, 16, 1.1, 0.85);
	if (m) return;
	// 選んでいる点の様子（たね・ハイスコア・メダル）
	const n = nodesOf(a)[save.node];
	const open = nodeOpen(a, save.node);
	c.fillStyle = "#14112acc";
	roundRect(c, W / 2 - 70, 150, 140, 24, 5);
	if (!open) {
		if (n.kind === "ex") {
			const [got] = areaSeeds(a);
			seedRow(c, Math.min(got, EX_NEED), EX_NEED, W / 2, 156);
		} else
			text(c, "？", W / 2, 155, {
				size: 12,
				align: "center",
				color: "#8a84b8",
			});
		return;
	}
	if (n.kind === "game") {
		const rec = save.games[AREAS[a].game];
		medal(c, rec?.medal ?? 0, W / 2 - 40, 162, 6);
		text(c, `${rec?.best ?? 0}`, W / 2 + 10, 156, {
			size: 10,
			align: "center",
			color: "#ffe14d",
		});
		return;
	}
	const st = n.st;
	if (!st) return;
	const total = seedKeys(st).length;
	if (total > 0)
		seedRow(c, save.seeds[st.id]?.length ?? 0, total, W / 2 - 24, 156);
	text(c, `${save.best[st.id] ?? 0}`, total > 0 ? W / 2 + 36 : W / 2, 156, {
		size: 10,
		align: "center",
		color: "#ffe14d",
	});
};

const drawPause = (c: CanvasRenderingContext2D): void => {
	c.fillStyle = "#0a0814aa";
	c.fillRect(0, 0, W, H);
	text(c, "PAUSE", W / 2, 24, { size: 20, align: "center" });
	drawMenu(c, PAUSE_MENU, 62);
};

const pressA = (c: CanvasRenderingContext2D, y: number): void => {
	if (sceneT > 50 && Math.floor(sceneT / 30) % 2 === 0)
		text(c, `${input.usingTouch ? "A" : "Z"} ▶`, W / 2, y, {
			size: 9,
			align: "center",
		});
};

const drawResult = (c: CanvasRenderingContext2D, w: World): void => {
	c.fillStyle = "#0a0814bb";
	c.fillRect(0, 0, W, H);
	const clear = w.result === "clear";
	const st = w.stage;
	const all = clear && st.id === AREAS[AREAS.length - 1].boss.id;
	const rush = st.kind === "rush";
	text(
		c,
		rush && clear
			? "RUSH CLEAR!"
			: clear && st.id === "final"
				? "THE END"
				: all
					? "ALL CLEAR!"
					: clear
						? "STAGE CLEAR!"
						: "GAME OVER",
		W / 2,
		24,
		{
			size: 22,
			align: "center",
			color: clear ? "#ffe14d" : "#ff9ec4",
		},
	);
	c.fillStyle = "#14112acc";
	roundRect(c, W / 2 - 90, 58, 180, 70, 6);
	const sec = Math.floor(w.time / 60);
	text(c, `SCORE  ${w.score}`, W / 2, 64, { size: 10, align: "center" });
	text(
		c,
		rush
			? `TIME  ${clock(w.time)}`
			: `TIME  ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`,
		W / 2,
		80,
		{ size: 10, align: "center" },
	);
	if (rush)
		text(c, `BEST  ${save.rush ? clock(save.rush) : "--"}`, W / 2, 96, {
			size: 9,
			align: "center",
			color: "#c8b8ff",
		});
	else if (w.seedTotal > 0) seedRow(c, w.seedCount, w.seedTotal, W / 2, 98);
	if (newBest)
		text(c, "NEW RECORD!", W / 2, 114, {
			size: 7,
			align: "center",
			color: "#ffe14d",
		});
	// 持ち帰るコピーとなかま
	if (clear && !rush) {
		const cr = w.carryOut();
		icon(c, abilityIcon(cr.ability), W / 2 - 10, 142, 1.4);
		if (cr.helper) icon(c, abilityIcon(cr.helper), W / 2 + 12, 142, 1.1, 0.85);
	}
	pressA(c, 158);
};

const drawGameResult = (
	c: CanvasRenderingContext2D,
	kind: GameKind,
	mg: Minigame,
): void => {
	c.fillStyle = "#0a0814bb";
	c.fillRect(0, 0, W, H);
	icon(c, MINIGAMES[kind].icon(), W / 2, 30, 2);
	c.fillStyle = "#14112acc";
	roundRect(c, W / 2 - 80, 50, 160, 70, 6);
	medal(c, mg.medal, W / 2, 74, 12);
	text(c, `${mg.score}`, W / 2, 92, {
		size: 14,
		align: "center",
		color: "#ffffff",
	});
	const rec = save.games[kind];
	text(c, gameBest ? "NEW RECORD!" : `BEST ${rec?.best ?? 0}`, W / 2, 110, {
		size: 7,
		align: "center",
		color: "#ffe14d",
	});
	if (sceneT > 40) {
		const a = input.usingTouch ? "A" : "Z";
		const b = input.usingTouch ? "B" : "X";
		text(c, `${a} ▶　${b} ↺`, W / 2, 150, { size: 9, align: "center" });
	}
};

const draw = (): void => {
	const lc = screen.lctx;
	if (scene === "title") drawTitleWorld(lc);
	else if (scene === "map") drawMapWorld(lc);
	else if (scene === "ending") drawEndingWorld(lc);
	else if (game) game.mg.drawLow(lc);
	else world?.draw(lc);
	screen.present();
	const c = screen.ctx;
	if (scene === "title") drawTitleHud(c);
	else if (scene === "map") drawMapHud(c);
	else if (scene === "ending") drawEndingHud(c);
	else if (game) {
		game.mg.drawHud(c);
		if (paused) drawPause(c);
		if (scene === "gameResult") drawGameResult(c, game.kind, game.mg);
	} else if (world) {
		world.drawHud(c);
		if (paused) drawPause(c);
		if (scene === "result") drawResult(c, world);
	}
};

// フォントを待ってから始める（読めなくても1.5秒で始める）
const fontReady = Promise.race([
	document.fonts?.load(`10px ${FONT}`) ?? Promise.resolve(),
	new Promise((r) => setTimeout(r, 1500)),
]);
void fontReady.finally(() => {
	bgm(BGM.meadow);
	startLoop(step, draw);
});
