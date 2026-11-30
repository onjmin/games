// ふわふわポム：場面（タイトル・あそぶ・ポーズ・結果）の 切りかえと 起動。

import "../shared/base.css";
import { bgm, isMuted, setMuted } from "../shared/audio";
import { Input } from "../shared/input";
import { startLoop } from "../shared/loop";
import { drawSprite } from "../shared/pixel";
import { Screen } from "../shared/screen";
import { drawBackground, enemySprite, pomSprite, tileImg } from "./art";
import { H, T, W } from "./consts";
import { STAGE_BGM } from "./music";
import { se } from "./sound";
import { FONT, text } from "./text";
import { roundRect, World } from "./world";

const BEST_KEY = "games:pom:best";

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

type Scene = "title" | "play" | "result";
let scene: Scene = "title";
let world: World | null = null;
let paused = false;
let menuI = 0;
let sceneT = 0;
let best = readBest();

function readBest(): number {
	try {
		return Number(localStorage.getItem(BEST_KEY)) || 0;
	} catch {
		return 0;
	}
}

const saveBest = (n: number): void => {
	if (n <= best) return;
	best = n;
	try {
		localStorage.setItem(BEST_KEY, String(n));
	} catch {
		// 保存できなくても 遊べる
	}
};

const TITLE_MENU = ["はじめる", "おと", "ソフトを えらびなおす"];
const PAUSE_MENU = ["つづける", "おと", "はじめから", "ソフトを えらびなおす"];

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

const startGame = (): void => {
	world = new World();
	paused = false;
	go("play");
};

// ───────── 進める ─────────

const step = (): void => {
	input.update();
	sceneT++;
	if (scene === "title") {
		const ch = sceneT > 10 ? menu(TITLE_MENU.length) : null;
		if (ch === 0 || (input.pressed("start") && sceneT > 10)) startGame();
		else if (ch === 1) setMuted(!isMuted());
		else if (ch === 2) goHome();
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
			else if (ch === 2) startGame();
			else if (ch === 3) goHome();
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
			saveBest(w.score);
			w.hideBanner();
			go("result");
		}
		return;
	}
	if (scene === "result") {
		if (w.result === "clear") w.update(input);
		if (sceneT > 50 && input.anyPressed("a", "start")) {
			world = null;
			bgm(STAGE_BGM);
			go("title");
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
			startGame,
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

const drawMenu = (
	c: CanvasRenderingContext2D,
	items: string[],
	y0: number,
): void => {
	items.forEach((s, i) => {
		const on = i === menuI;
		text(c, `${on ? "▶ " : "  "}${label(s)}`, W / 2, y0 + i * 15, {
			size: 10,
			align: "center",
			color: on ? "#ffe14d" : "#ffffff",
		});
	});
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
	if (best > 0)
		text(c, `ハイスコア ${best}`, W / 2, 124, {
			size: 7,
			align: "center",
			color: "#ffe14d",
		});
	const help = input.usingTouch
		? [
				"←→ を すばやく 2回で ダッシュ　↓＋A スライディング",
				"A ジャンプ（空中で ふくらむ）　B すいこむ・わざ　↓ のみこむ",
				"なかま＝能力を なかまに する（もう一度で もどす）　≡ ポーズ",
			]
		: [
				"←→ いどう（すばやく 2回で ダッシュ）　↑ 扉に はいる　Esc ポーズ",
				"Z ジャンプ（空中で ふくらむ）　X すいこむ・わざ　↓ のみこむ",
				"↓＋Z スライディング　C なかまを よぶ・もどす　↓＋C 能力を すてる",
			];
	help.forEach((s, i) => {
		text(c, s, W / 2, 140 + i * 11, { size: 7, align: "center" });
	});
};

const drawPause = (c: CanvasRenderingContext2D): void => {
	c.fillStyle = "#0a0814aa";
	c.fillRect(0, 0, W, H);
	text(c, "ポーズ", W / 2, 34, { size: 20, align: "center" });
	drawMenu(c, PAUSE_MENU, 74);
};

const drawResult = (c: CanvasRenderingContext2D, w: World): void => {
	c.fillStyle = "#0a0814bb";
	c.fillRect(0, 0, W, H);
	const clear = w.result === "clear";
	text(c, clear ? "ステージクリア！" : "ゲームオーバー", W / 2, 34, {
		size: 22,
		align: "center",
		color: clear ? "#ffe14d" : "#ff9ec4",
	});
	c.fillStyle = "#14112acc";
	roundRect(c, W / 2 - 80, 70, 160, 48, 6);
	const sec = Math.floor(w.time / 60);
	text(c, `スコア　${w.score}`, W / 2, 76, { size: 10, align: "center" });
	text(
		c,
		`タイム　${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`,
		W / 2,
		92,
		{ size: 10, align: "center" },
	);
	if (w.score >= best && w.score > 0)
		text(c, "ハイスコア！", W / 2, 106, {
			size: 7,
			align: "center",
			color: "#ffe14d",
		});
	if (sceneT > 50 && Math.floor(sceneT / 30) % 2 === 0)
		text(c, `${input.usingTouch ? "A" : "Z"} で タイトルへ`, W / 2, 134, {
			size: 9,
			align: "center",
		});
};

const draw = (): void => {
	const lc = screen.lctx;
	if (scene === "title") drawTitleWorld(lc);
	else world?.draw(lc);
	screen.present();
	const c = screen.ctx;
	if (scene === "title") drawTitleHud(c);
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
	bgm(STAGE_BGM);
	startLoop(step, draw);
});
