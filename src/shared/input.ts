/**
 * 入力：キーボード・ゲームパッド・タッチ（画面の ボタン）を 9つの ボタンに まとめる。
 *
 * ゲームは 毎ステップの 頭で update() を 呼び、down（おしている）・pressed（いま おした）・
 * released（いま はなした）で 読む。ステップの あいだに おして はなした 速い 連打も
 * pressed には 1回 残る（取りこぼさない）。
 */

export type Button =
	| "left"
	| "right"
	| "up"
	| "down"
	| "a"
	| "b"
	| "c"
	/** すてる など（キーボード V・Backspace／パッドの セレクト） */
	| "d"
	| "start";

export type KeyMap = Record<Button, string[]>;

/** KeyboardEvent.code で 書く。 */
export const DEFAULT_KEYS: KeyMap = {
	left: ["ArrowLeft", "KeyA"],
	right: ["ArrowRight", "KeyD"],
	up: ["ArrowUp", "KeyW"],
	down: ["ArrowDown", "KeyS"],
	a: ["KeyZ", "Space", "KeyK"],
	b: ["KeyX", "KeyJ"],
	c: ["KeyC", "KeyL", "ShiftLeft", "ShiftRight"],
	d: ["KeyV", "Backspace"],
	start: ["Escape", "Enter", "KeyP"],
};

/** 画面の ボタン 1つ。right / bottom は 画面の 右下からの 距離（px）。 */
export interface TouchButtonDef {
	button: Button;
	label: string;
	right: number;
	bottom: number;
	/** 直径（px）。省略で 64 */
	size?: number;
}

export interface InputOptions {
	keys?: Partial<KeyMap>;
	/** 画面の ボタン（十字キーは いつも 左下に 出る）。false で タッチの ボタンを 出さない */
	touch?: TouchButtonDef[] | false;
}

const DIRS: Button[] = ["left", "right", "up", "down"];

export class Input {
	private codeMap = new Map<string, Button[]>();
	private keysDown = new Set<string>();
	private touches = new Map<number, Button[]>();
	private hits = new Set<Button>();
	private cur = new Set<Button>();
	private prev = new Set<Button>();
	private hit = new Set<Button>();
	/** 最後に さわったのが タッチか（説明の 出しわけに 使う） */
	usingTouch = matchMedia("(pointer: coarse)").matches;
	private pad: HTMLElement | null = null;

	constructor(opts: InputOptions = {}) {
		const keys = { ...DEFAULT_KEYS, ...opts.keys };
		for (const [b, codes] of Object.entries(keys) as [Button, string[]][])
			for (const code of codes)
				this.codeMap.set(code, [...(this.codeMap.get(code) ?? []), b]);

		addEventListener("keydown", (e) => {
			const bs = this.codeMap.get(e.code);
			if (!bs) return;
			e.preventDefault();
			this.usingTouch = false;
			if (!e.repeat) for (const b of bs) this.hits.add(b);
			this.keysDown.add(e.code);
		});
		addEventListener("keyup", (e) => {
			this.keysDown.delete(e.code);
		});
		addEventListener("blur", () => {
			this.keysDown.clear();
			this.touches.clear();
		});
		if (opts.touch !== false) this.buildTouch(opts.touch ?? []);
	}

	/** 毎ステップの 頭で 1回。 */
	update(): void {
		this.prev = this.cur;
		const cur = new Set<Button>();
		for (const code of this.keysDown)
			for (const b of this.codeMap.get(code) ?? []) cur.add(b);
		for (const bs of this.touches.values()) for (const b of bs) cur.add(b);
		this.pollPads(cur);
		const hit = new Set(this.hits);
		for (const b of cur) if (!this.prev.has(b)) hit.add(b);
		this.hits.clear();
		this.cur = cur;
		this.hit = hit;
	}

	down(b: Button): boolean {
		return this.cur.has(b);
	}
	pressed(b: Button): boolean {
		return this.hit.has(b);
	}
	released(b: Button): boolean {
		return this.prev.has(b) && !this.cur.has(b);
	}
	/** どれか おした（タイトルの「おしてね」用） */
	anyPressed(...bs: Button[]): boolean {
		return bs.some((b) => this.hit.has(b));
	}

	// ───────── ゲームパッド（標準配置） ─────────

	private pollPads(cur: Set<Button>): void {
		const pads = navigator.getGamepads?.() ?? [];
		for (const p of pads) {
			if (!p) continue;
			const btn = (i: number) => p.buttons[i]?.pressed ?? false;
			const ax = p.axes[0] ?? 0;
			const ay = p.axes[1] ?? 0;
			const on = (b: Button, v: boolean) => {
				if (!v) return;
				cur.add(b);
				this.usingTouch = false;
			};
			on("a", btn(0));
			on("b", btn(2) || btn(1));
			on("c", btn(3) || btn(4) || btn(5));
			on("start", btn(9));
			on("d", btn(8));
			on("up", btn(12) || ay < -0.5);
			on("down", btn(13) || ay > 0.5);
			on("left", btn(14) || ax < -0.5);
			on("right", btn(15) || ax > 0.5);
		}
	}

	// ───────── タッチ ─────────

	private buildTouch(defs: TouchButtonDef[]): void {
		const pad = document.createElement("div");
		pad.className = "touch-pad";
		this.pad = pad;

		// 十字キー：1つの 円で 指の 向きを 見る（すべらせて 左右を 切りかえられる）
		const dpad = document.createElement("div");
		dpad.className = "dpad";
		for (const d of DIRS) {
			const s = document.createElement("span");
			s.className = `dpad-${d}`;
			dpad.appendChild(s);
		}
		const setDir = (id: number, e: PointerEvent) => {
			const r = dpad.getBoundingClientRect();
			const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
			const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
			const bs: Button[] = [];
			if (Math.hypot(dx, dy) > 0.2) {
				const a = Math.atan2(dy, dx);
				// 8方向：となりあう 2つの 向きを まぜる
				const sector = Math.round(a / (Math.PI / 4));
				if ([-1, 0, 1].includes(sector)) bs.push("right");
				if ([3, 4, -4, -3].includes(sector)) bs.push("left");
				if ([1, 2, 3].includes(sector)) bs.push("down");
				if ([-1, -2, -3].includes(sector)) bs.push("up");
			}
			const before = this.touches.get(id) ?? [];
			for (const b of bs) if (!before.includes(b)) this.hits.add(b);
			this.touches.set(id, bs);
			dpad.dataset.dir = bs.join(" ");
		};
		dpad.addEventListener("pointerdown", (e) => {
			e.preventDefault();
			this.usingTouch = true;
			dpad.setPointerCapture(e.pointerId);
			setDir(e.pointerId, e);
		});
		dpad.addEventListener("pointermove", (e) => {
			if (this.touches.has(e.pointerId)) setDir(e.pointerId, e);
		});
		const endDpad = (e: PointerEvent) => {
			this.touches.delete(e.pointerId);
			dpad.dataset.dir = "";
		};
		dpad.addEventListener("pointerup", endDpad);
		dpad.addEventListener("pointercancel", endDpad);
		pad.appendChild(dpad);

		for (const def of defs) {
			const el = document.createElement("button");
			el.type = "button";
			el.className = "tbtn";
			el.textContent = def.label;
			const size = def.size ?? 64;
			el.style.width = `${size}px`;
			el.style.height = `${size}px`;
			el.style.right = `calc(${def.right}px + env(safe-area-inset-right))`;
			el.style.bottom = `calc(${def.bottom}px + env(safe-area-inset-bottom))`;
			if (size < 56) el.classList.add("small");
			el.addEventListener("pointerdown", (e) => {
				e.preventDefault();
				this.usingTouch = true;
				el.setPointerCapture(e.pointerId);
				this.touches.set(e.pointerId, [def.button]);
				this.hits.add(def.button);
				el.classList.add("on");
			});
			const end = (e: PointerEvent) => {
				this.touches.delete(e.pointerId);
				el.classList.remove("on");
			};
			el.addEventListener("pointerup", end);
			el.addEventListener("pointercancel", end);
			el.addEventListener("contextmenu", (e) => e.preventDefault());
			pad.appendChild(el);
		}
		document.body.appendChild(pad);
		this.showTouch(this.usingTouch);
		// タッチ端末と わからなくても、さわられたら 出す
		addEventListener(
			"touchstart",
			() => {
				this.usingTouch = true;
				this.showTouch(true);
			},
			{ passive: true },
		);
	}

	private showTouch(on: boolean): void {
		this.pad?.classList.toggle("on", on);
	}
}
