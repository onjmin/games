// ふわふわポム：場面（タイトル・エリアの 地図・あそぶ・ミニゲーム・結果・エンディング）の 切りかえと 起動。
//
// セーブ（localStorage "games:pom:save2"）：クリアした ステージ・ステージごとの ひみつの たねと ハイスコア・
// ミニゲームの ベストと メダル・つぎの ステージへ もっていく コピーと なかま。
// 地図には 名前を 出さない（アイコン・色・点だけ）。
// セーブが あるときは タイトルに DELETE DATA が 出る（たしかめてから けす。音の 設定は のこす）。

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

const SAVE_KEY = "games:pom:save2";

interface GameRec {
	best: number;
	medal: number;
}

interface Save {
	/** クリアした ステージの id */
	clear: string[];
	/** ステージごとの とった たね */
	seeds: Record<string, string[]>;
	/** ステージごとの ハイスコア */
	best: Record<string, number>;
	games: Record<string, GameRec>;
	/** つぎの ステージへ もっていく コピーと なかま（ゲームオーバーで なくなる） */
	carry: Carry | null;
	/** さいごに いた 地図の 場所 */
	area: number;
	node: number;
	/** ボスラッシュの いちばん はやい 時間（フレーム。まだ なら 0） */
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
			e.seeds[id] = strs(s.seeds?.[id]);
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
		// 保存できなくても 遊べる
	}
};

const stageEl = document.getElementById("stage");
if (!stageEl) throw new Error("#stage が ありません");
const screen = new Screen(stageEl, W, H);
const input = new Input({
	touch: [
		{ button: "a", label: "A", right: 20, bottom: 40, size: 72 },
		{ button: "b", label: "B", right: 104, bottom: 18, size: 72 },
		{ button: "c", label: "なかま", right: 24, bottom: 128, size: 50 },
		{ button: "d", label: "すてる", right: 150, bottom: 104, size: 42 },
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
/** ステージに 入った ときに もっていた コピー（やりなおし・とちゅうで やめた ときに もどす） */
let carryIn: Carry | null = null;
/** 結果で 新しく ハイスコア */
let newBest = false;
/** さっきの 結果で 新しく いけるように なった 地図の 点（点滅させる） */
let fresh = new Set<string>();

/** セーブを けすか たしかめている */
let askDelete = false;
/** 「けしました」を 出す のこり フレーム */
let deletedT = 0;

/** けす ものが ある（クリア・たね・記録・もっている コピー・地図の 場所） */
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
		// けせなくても 中身は からに する
	}
	Object.assign(save, emptySave());
	carryIn = null;
	fresh = new Set();
	newBest = false;
};

/** ボスラッシュは エリア5の ボスを たおすと 出る */
const titleMenu = (): string[] => [
	"START",
	...(save.clear.includes(AREAS[AREAS.length - 1].boss.id)
		? ["BOSS RUSH"]
		: []),
	"SOUND",
	"GAME SELECT",
	...(hasSave() ? ["DELETE DATA"] : []),
];

/** フレーム → 分:秒.1/100 */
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

/** 上下で えらび、A で きめる。きめたら 番号 */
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

// ───────── あそべるか ─────────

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

/** おまけに 入るのに いる たね */
const EX_NEED = 6;

const areaOpen = (a: number): boolean =>
	a === 0 || cleared(AREAS[a - 1].boss.id);

// ───────── 地図の 点 ─────────

type NodeKind = "stage" | "ex" | "boss" | "game" | "rival" | "final";
interface MapNode {
	kind: NodeKind;
	st: StageDef | null;
	x: number;
	y: number;
	/** ステージの 番号（1〜3） */
	n: number;
}

/** 点の ならび：0〜2 ステージ・3 ボス・4 ミニゲーム・5 おまけ・6 剣士の 道場（エリア5だけ） */
const nodesOf = (a: number): MapNode[] => {
	const ar = AREAS[a];
	const ns: MapNode[] = [
		{ kind: "stage", st: ar.stages[0], x: 46, y: 124, n: 1 },
		{ kind: "stage", st: ar.stages[1], x: 110, y: 100, n: 2 },
		{ kind: "stage", st: ar.stages[2], x: 176, y: 122, n: 3 },
		{ kind: "boss", st: ar.boss, x: 272, y: 98, n: 0 },
		{ kind: "game", st: null, x: 92, y: 152, n: 0 },
		{ kind: "ex", st: ar.ex, x: 220, y: 66, n: 0 },
	];
	if (ar.rival) ns.push({ kind: "rival", st: ar.rival, x: 146, y: 56, n: 0 });
	if (ar.final) ns.push({ kind: "final", st: ar.final, x: 290, y: 52, n: 0 });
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

/** 地図の みち（つながっている 点） */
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

// ───────── 場面の 切りかえ ─────────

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

const toMap = (): void => {
	world = null;
	game = null;
	paused = false;
	bgm(BGM[AREAS[save.area].bgm]);
	go("map");
};

/** あそび おわった：セーブに のこす */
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
	// ボスを たおしたら つぎの エリアへ
	if (clear && w.stage.kind === "boss" && w.stage.area < AREAS.length - 1) {
		save.area = w.stage.area + 1;
		save.node = 0;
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

// ───────── 地図の 操作 ─────────

const DIRS = {
	left: [-1, 0],
	right: [1, 0],
	up: [0, -1],
	down: [0, 1],
} as const;

/** その 向きで いちばん 近い あいている 点 */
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
		// みちで つながっている 点を ひいきする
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
			save.area++;
			save.node = 0;
			se.select();
			bgm(BGM[AREAS[save.area].bgm]);
		} else if (dx < 0 && save.area > 0) {
			save.area--;
			save.node = 3;
			se.select();
			bgm(BGM[AREAS[save.area].bgm]);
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
			// NO が さいしょ（まちがえて A を 2回 おしても けえない）。B でも やめる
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
			// 黒幕を たおしたら エンディング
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
			// クリアしたら つぎに いける 点に カーソルを あわせる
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

// 開発中だけ：ブラウザの コンソールから 様子を 見る（window.__pom.world など）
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
			/** id（"2-3" など）で ステージを はじめる */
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
	// ポムが はねる
	const k = (sceneT % 70) / 70;
	const hop = k < 0.5 ? Math.sin(k * 2 * Math.PI) * 26 : 0;
	const pose =
		k < 0.25 ? "jump" : k < 0.5 ? "fall" : k < 0.58 ? "land" : "walk1";
	drawSprite(c, pomSprite(pose, "none", 0), 64, gy - hop);
	// ドングリンが 歩いてくる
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
// 夕方の 草原。黒い 光から ときはなたれた 5体の ボスが ならんで 歩いていき（ポムの 前で はねる）、
// 右の がけに 剣士が おりて うなずき、空を 刀で さして さっていく。
// さいごに カゲポムが 歩いてきて、ポムの となりで ちぢみ、ポムの 足もとの 影に もどる。夜に なって THE END。

/** エンディングの きざみ（フレーム） */
const END = {
	parade: 60,
	ken: 740,
	kage: 950,
	night: 1110,
	done: 1260,
} as const;

const POM_X = 96;

/** 行進する ボス（左むきの 絵を 右むきに して 描く） */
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

/** 小さな ハート */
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
	// 右の がけ
	const cliffX = 256;
	const cliffY = gy - 2 * T;
	for (let x = cliffX; x < W; x += T) {
		const v = x / T;
		c.drawImage(tileImg("grass", v % 4), x, cliffY);
		c.drawImage(tileImg("dirt", v % 4), x, cliffY + T);
	}

	// ボスの 行進（ポムの 前を とおる とき はねて ハート）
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

	// 剣士：がけに おりて、うなずき、空を さして さっていく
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

	// カゲポム：歩いてきて ポムを 見つめ、ちぢんで ポムの 影に もどる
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
	// ポムの 足もとの 影（もどった カゲポム）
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

	// 夜に なる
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
	// 白から ひらく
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

/** 地図：エリアの 空と 地面、みち、点 */
const drawMapWorld = (c: CanvasRenderingContext2D): void => {
	const a = save.area;
	const ar = AREAS[a];
	drawBackground(c, AREA_SKY[a], sceneT * 0.3, 30, sceneT);
	// 地面の 丘
	c.fillStyle = ar.ground;
	c.beginPath();
	c.moveTo(0, H);
	c.lineTo(0, 118);
	c.quadraticCurveTo(80, 84, 160, 104);
	c.quadraticCurveTo(250, 124, W, 84);
	c.lineTo(W, H);
	c.fill();
	c.fillStyle = "#14112a44";
	c.fillRect(0, 140, W, H - 140);
	const ns = nodesOf(a);
	// みち（点線）
	for (const [i, j] of LINKS) {
		const p = ns[i];
		const q = ns[j];
		if (!p || !q) continue;
		const open = nodeOpen(a, j);
		const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 5);
		for (let k = 1; k < n; k++) {
			if (k % 2) continue;
			const x = p.x + ((q.x - p.x) * k) / n;
			const y = p.y + ((q.y - p.y) * k) / n;
			c.fillStyle = open ? "#ffe14d" : "#14112a88";
			c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
		}
	}
	const it = items();
	const blink = Math.floor(sceneT / 8) % 2 === 0;
	ns.forEach((n, i) => {
		const open = nodeOpen(a, i);
		const done = nodeDone(a, i);
		const isNew = fresh.has(nodeKey(a, i)) && blink;
		const x = n.x;
		const y = n.y;
		// 台
		c.fillStyle = "#14112a";
		c.fillRect(x - 11, y - 3, 22, 8);
		c.fillStyle = !open ? "#3a3366" : isNew ? "#ffffff" : ar.color;
		c.fillRect(x - 10, y - 2, 20, 6);
		if (!open) {
			// かぎ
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
			// ステージ番号の 点（1〜3）
			for (let k = 0; k < n.n; k++) {
				c.fillStyle = "#14112a";
				c.fillRect(x - n.n * 3 + k * 6, y - 1, 4, 4);
			}
			if (done) drawSprite(c, it.starBit, x, y - 9);
		} else if (n.kind === "boss") {
			// ボスの しるし：かんむり
			c.fillStyle = "#14112a";
			c.fillRect(x - 8, y - 15, 16, 12);
			c.fillStyle = done ? "#ffe14d" : "#ff7a3d";
			c.fillRect(x - 7, y - 9, 14, 5);
			for (const dx of [-7, -2, 3]) c.fillRect(x + dx, y - 14, 4, 6);
			c.fillStyle = "#ffffff";
			c.fillRect(x - 1, y - 8, 2, 2);
		} else if (n.kind === "final") {
			// 黒い 光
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
			// 剣士の しるし：笠と 刀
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
	// ポム（えらんでいる 点で はねる）
	const p = ns[save.node];
	const hop = Math.abs(Math.sin(sceneT * 0.12)) * 5;
	drawSprite(c, pomSprite("stand", "none", 0), p.x, p.y - 3 - hop);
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

/** HUD に アイコンを 大きく（高解像度の 画面へ） */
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
	text(c, "すいこんで コピーして すすめ！", W / 2, 54, {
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
		text(c, "クリア・たね・記録が すべて きえます（もどせません）", W / 2, 84, {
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
				"←→ を すばやく 2回で ダッシュ　↓＋A スライディング",
				"A ジャンプ（空中で ふくらむ・水中で およぐ）　B すいこむ・わざ　↓ のみこむ",
				"なかま＝能力を なかまに する（もう一度で もどす）　すてる＝能力を すてる　≡ ポーズ",
				"↑＋B 上へ わざ　空中で ↓＋B 下へ わざ（水中は 水てっぽうの むき）",
			]
		: [
				"←→ いどう（すばやく 2回で ダッシュ）　↑ 扉に はいる　Esc ポーズ",
				"Z ジャンプ（空中で ふくらむ・水中で およぐ）　X すいこむ・わざ　↓ のみこむ",
				"↓＋Z スライディング　C なかまを よぶ・もどす　V 能力を すてる",
				"↑＋X 上へ わざ　空中で ↓＋X 下へ わざ（水中は 水てっぽうの むき）",
			];
	help.forEach((s, i) => {
		text(c, s, W / 2, 136 + i * 11, { size: 7, align: "center" });
	});
};

const drawMapHud = (c: CanvasRenderingContext2D): void => {
	const a = save.area;
	// エリアの 点（いま いる エリアは 大きく）
	AREAS.forEach((ar, i) => {
		const x = W / 2 - (AREAS.length - 1) * 9 + i * 18;
		const on = i === a;
		const open = areaOpen(i);
		c.fillStyle = "#14112a";
		c.beginPath();
		c.arc(x, 10, on ? 6 : 4.5, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = open ? ar.color : "#3a3366";
		c.beginPath();
		c.arc(x, 10, on ? 5 : 3.5, 0, Math.PI * 2);
		c.fill();
	});
	// となりの エリアへ いける しるし
	const pulse = 0.6 + Math.sin(sceneT * 0.15) * 0.4;
	c.fillStyle = `rgba(255,225,77,${pulse})`;
	if (a < AREAS.length - 1 && areaOpen(a + 1)) {
		c.beginPath();
		c.moveTo(W - 6, 90);
		c.lineTo(W - 14, 84);
		c.lineTo(W - 14, 96);
		c.fill();
	}
	if (a > 0) {
		c.beginPath();
		c.moveTo(6, 90);
		c.lineTo(14, 84);
		c.lineTo(14, 96);
		c.fill();
	}
	// もっている コピーと なかま
	const cr = save.carry;
	c.fillStyle = "#14112acc";
	roundRect(c, 4, 4, 44, 24, 4);
	icon(c, abilityIcon(cr?.ability ?? "none"), 15, 16, 1.4);
	if (cr?.helper) icon(c, abilityIcon(cr.helper), 36, 16, 1.1, 0.85);
	// えらんでいる 点の ようす（たね・ハイスコア・メダル）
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
	// もちかえる コピーと なかま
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

// フォントを 待ってから 始める（読めなくても 1.5秒で 始める）
const fontReady = Promise.race([
	document.fonts?.load(`10px ${FONT}`) ?? Promise.resolve(),
	new Promise((r) => setTimeout(r, 1500)),
]);
void fontReady.finally(() => {
	bgm(BGM.meadow);
	startLoop(step, draw);
});
