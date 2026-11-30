// ふわふわポム：場面（タイトル・ステージえらび・あそぶ・ポーズ・結果）の 切りかえと 起動。
//
// セーブ（localStorage "games:pom:save"）：クリアした ステージの 数・ステージごとの ひみつの たね・ハイスコア。

import "../shared/base.css";
import { bgm, isMuted, setMuted } from "../shared/audio";
import { Input } from "../shared/input";
import { startLoop } from "../shared/loop";
import { drawSprite } from "../shared/pixel";
import { Screen } from "../shared/screen";
import { drawBackground, enemySprite, items, pomSprite, tileImg } from "./art";
import { H, T, W } from "./consts";
import { BGM } from "./music";
import { se } from "./sound";
import { STAGES, seedKeys } from "./stages";
import { FONT, text } from "./text";
import { roundRect, World } from "./world";

const SAVE_KEY = "games:pom:save";

interface Save {
	/** クリアした ステージの 数（＝あそべる いちばん 先の ステージ番号） */
	cleared: number;
	/** ステージごとの とった たね */
	seeds: string[][];
	/** ステージごとの ハイスコア */
	best: number[];
}

const emptySave = (): Save => ({
	cleared: 0,
	seeds: STAGES.map(() => []),
	best: STAGES.map(() => 0),
});

const readSave = (): Save => {
	try {
		const s = JSON.parse(
			localStorage.getItem(SAVE_KEY) ?? "null",
		) as Save | null;
		if (!s) return emptySave();
		const e = emptySave();
		return {
			cleared: Math.min(STAGES.length, Math.max(0, Number(s.cleared) || 0)),
			seeds: e.seeds.map((_, i) =>
				Array.isArray(s.seeds?.[i]) ? s.seeds[i] : [],
			),
			best: e.best.map((_, i) => Number(s.best?.[i]) || 0),
		};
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
		{ button: "start", label: "≡", right: 94, bottom: 132, size: 42 },
	],
});

type Scene = "title" | "select" | "play" | "result";
let scene: Scene = "title";
let world: World | null = null;
let paused = false;
let menuI = 0;
let sceneT = 0;
const save = readSave();
/** ステージえらびの カーソル */
let pick = 0;
/** 結果で 新しく ハイスコア／はじめての クリア */
let newBest = false;
let firstClear = false;

const TITLE_MENU = ["あそぶ", "おと", "ソフトを えらびなおす"];
const PAUSE_MENU = [
	"つづける",
	"おと",
	"やりなおす",
	"ステージを えらぶ",
	"ソフトを えらびなおす",
];

const label = (s: string): string =>
	s === "おと" ? `おと：${isMuted() ? "OFF" : "ON"}` : s;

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

const unlocked = (i: number): boolean => i <= save.cleared;

const startStage = (i: number): void => {
	pick = i;
	world = new World(i, new Set(save.seeds[i]));
	paused = false;
	go("play");
};

const toSelect = (): void => {
	world = null;
	paused = false;
	bgm(BGM.meadow);
	go("select");
};

/** あそび おわった：セーブに のこす */
const finish = (w: World): void => {
	const i = w.stageIndex;
	const seeds = new Set([...save.seeds[i], ...w.gotSeeds]);
	save.seeds[i] = [...seeds];
	newBest = w.result === "clear" && w.score > save.best[i];
	if (newBest) save.best[i] = w.score;
	firstClear = w.result === "clear" && save.cleared === i;
	if (w.result === "clear") save.cleared = Math.max(save.cleared, i + 1);
	writeSave();
};

// ───────── 進める ─────────

const step = (): void => {
	input.update();
	sceneT++;
	if (scene === "title") {
		const ch = sceneT > 10 ? menu(TITLE_MENU.length) : null;
		if (ch === 0 || (input.pressed("start") && sceneT > 10)) {
			pick = Math.min(save.cleared, STAGES.length - 1);
			go("select");
		} else if (ch === 1) setMuted(!isMuted());
		else if (ch === 2) goHome();
		return;
	}
	if (scene === "select") {
		if (sceneT < 8) return;
		const n = STAGES.length;
		if (input.pressed("right") && pick < n - 1 && unlocked(pick + 1)) {
			pick++;
			se.select();
		}
		if (input.pressed("left") && pick > 0) {
			pick--;
			se.select();
		}
		if (input.anyPressed("a", "start")) {
			se.confirm();
			startStage(pick);
		} else if (input.pressed("b")) {
			se.pause();
			go("title");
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
			else if (ch === 2) startStage(w.stageIndex);
			else if (ch === 3) toSelect();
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
			go("result");
		}
		return;
	}
	if (scene === "result") {
		if (w.result === "clear") w.update(input);
		if (sceneT > 50 && input.anyPressed("a", "start")) {
			// クリアしたら つぎの ステージに カーソルを あわせる
			if (w.result === "clear")
				pick = Math.min(w.stageIndex + 1, STAGES.length - 1);
			toSelect();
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
			get scene() {
				return scene;
			},
			get save() {
				return save;
			},
			startStage,
			unlockAll() {
				save.cleared = STAGES.length;
			},
		},
	});

document.addEventListener("visibilitychange", () => {
	if (
		document.visibilityState === "hidden" &&
		scene === "play" &&
		world?.result === "play"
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

/** ステージえらびの 地図の 点（低解像度の 座標） */
const NODE = STAGES.map((_, i) => ({
	x: 40 + i * 60,
	y: 112 + (i % 2 === 0 ? 0 : -18),
}));
const NODE_SKY = ["day", "sea", "snow", "volcano", "ruins"] as const;

const drawSelectWorld = (c: CanvasRenderingContext2D): void => {
	drawBackground(c, NODE_SKY[pick], sceneT * 0.3, 30, sceneT);
	c.fillStyle = "#14112a88";
	c.fillRect(0, 96, W, 50);
	// みち
	for (let i = 0; i < NODE.length - 1; i++) {
		const a = NODE[i];
		const b = NODE[i + 1];
		const open = unlocked(i + 1);
		for (let k = 0; k <= 12; k++) {
			if (k % 2) continue;
			const x = a.x + ((b.x - a.x) * k) / 12;
			const y = a.y + ((b.y - a.y) * k) / 12;
			c.fillStyle = open ? "#ffe14d" : "#5a5480";
			c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
		}
	}
	const it = items();
	NODE.forEach((p, i) => {
		const open = unlocked(i);
		const done = i < save.cleared;
		c.fillStyle = "#14112a";
		c.fillRect(p.x - 9, p.y - 7, 18, 14);
		c.fillStyle = open ? STAGES[i].color : "#3a3366";
		c.fillRect(p.x - 8, p.y - 6, 16, 12);
		if (done) drawSprite(c, it.starBit, p.x, p.y);
	});
	// ポム（えらんでいる ところで はねる）
	const p = NODE[pick];
	const hop = Math.abs(Math.sin(sceneT * 0.12)) * 6;
	drawSprite(c, pomSprite("stand", "none", 0), p.x, p.y - 7 - hop);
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
	STAGES.forEach((s, i) => {
		got += save.seeds[i].length;
		all += seedKeys(s).length;
	});
	return [got, all];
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
	drawMenu(c, TITLE_MENU, 76);
	const [got, all] = totalSeeds();
	if (save.cleared > 0 || got > 0)
		text(
			c,
			`クリア ${save.cleared} / ${STAGES.length}　ひみつの たね ${got} / ${all}`,
			W / 2,
			124,
			{ size: 7, align: "center", color: "#ffe14d" },
		);
	const help = input.usingTouch
		? [
				"←→ を すばやく 2回で ダッシュ　↓＋A スライディング",
				"A ジャンプ（空中で ふくらむ・水中で およぐ）　B すいこむ・わざ　↓ のみこむ",
				"なかま＝能力を なかまに する（もう一度で もどす）　≡ ポーズ",
			]
		: [
				"←→ いどう（すばやく 2回で ダッシュ）　↑ 扉に はいる　Esc ポーズ",
				"Z ジャンプ（空中で ふくらむ・水中で およぐ）　X すいこむ・わざ　↓ のみこむ",
				"↓＋Z スライディング　C なかまを よぶ・もどす　↓＋C 能力を すてる",
			];
	help.forEach((s, i) => {
		text(c, s, W / 2, 140 + i * 11, { size: 7, align: "center" });
	});
};

const drawSelectHud = (c: CanvasRenderingContext2D): void => {
	text(c, "ステージを えらぶ", W / 2, 8, {
		size: 14,
		align: "center",
		color: "#ffe14d",
	});
	const st = STAGES[pick];
	c.fillStyle = "#14112acc";
	roundRect(c, 16, 30, W - 32, 50, 6);
	text(c, `${pick + 1}. ${st.name}`, W / 2, 34, {
		size: 14,
		align: "center",
		color: st.color,
	});
	text(c, st.sub, W / 2, 54, { size: 7, align: "center" });
	const total = seedKeys(st).length;
	const got = save.seeds[pick].length;
	c.imageSmoothingEnabled = false;
	const seed = items().seed;
	for (let i = 0; i < total; i++) {
		c.globalAlpha = i < got ? 1 : 0.25;
		c.drawImage(seed.img, W / 2 - 60 + i * 12, 65, 10, 12);
	}
	c.globalAlpha = 1;
	c.imageSmoothingEnabled = true;
	text(c, `ハイスコア ${save.best[pick]}`, W / 2 + 50, 67, {
		size: 7,
		align: "center",
		color: "#ffe14d",
	});
	if (pick < STAGES.length - 1 && !unlocked(pick + 1))
		text(c, "クリアすると つぎへ すすめる", W / 2, 152, {
			size: 7,
			align: "center",
			color: "#c3c8d6",
		});
	const key = input.usingTouch ? "A" : "Z";
	const back = input.usingTouch ? "B" : "X";
	text(c, `←→ えらぶ　${key} あそぶ　${back} もどる`, W / 2, 166, {
		size: 7,
		align: "center",
	});
};

const drawPause = (c: CanvasRenderingContext2D): void => {
	c.fillStyle = "#0a0814aa";
	c.fillRect(0, 0, W, H);
	text(c, "ポーズ", W / 2, 24, { size: 20, align: "center" });
	drawMenu(c, PAUSE_MENU, 62);
};

const drawResult = (c: CanvasRenderingContext2D, w: World): void => {
	c.fillStyle = "#0a0814bb";
	c.fillRect(0, 0, W, H);
	const clear = w.result === "clear";
	const all = clear && w.stageIndex === STAGES.length - 1;
	text(
		c,
		all ? "ぜんぶ クリア！" : clear ? "ステージクリア！" : "ゲームオーバー",
		W / 2,
		24,
		{
			size: 22,
			align: "center",
			color: clear ? "#ffe14d" : "#ff9ec4",
		},
	);
	c.fillStyle = "#14112acc";
	roundRect(c, W / 2 - 90, 60, 180, 64, 6);
	const sec = Math.floor(w.time / 60);
	text(c, `スコア　${w.score}`, W / 2, 66, { size: 10, align: "center" });
	text(
		c,
		`タイム　${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`,
		W / 2,
		82,
		{ size: 10, align: "center" },
	);
	text(c, `ひみつの たね　${w.seedCount} / ${w.seedTotal}`, W / 2, 98, {
		size: 10,
		align: "center",
		color: "#ffd84a",
	});
	if (newBest)
		text(c, "ハイスコア！", W / 2, 112, {
			size: 7,
			align: "center",
			color: "#ffe14d",
		});
	if (firstClear && !all)
		text(
			c,
			`「${STAGES[w.stageIndex + 1].name}」へ いけるように なった`,
			W / 2,
			130,
			{
				size: 8,
				align: "center",
				color: "#8ff0cf",
			},
		);
	if (sceneT > 50 && Math.floor(sceneT / 30) % 2 === 0)
		text(c, `${input.usingTouch ? "A" : "Z"} で つぎへ`, W / 2, 150, {
			size: 9,
			align: "center",
		});
};

const draw = (): void => {
	const lc = screen.lctx;
	if (scene === "title") drawTitleWorld(lc);
	else if (scene === "select") drawSelectWorld(lc);
	else world?.draw(lc);
	screen.present();
	const c = screen.ctx;
	if (scene === "title") drawTitleHud(c);
	else if (scene === "select") drawSelectHud(c);
	else if (world) {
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
