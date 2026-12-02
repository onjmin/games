// 入力：キーボードとマウス、スマホは左右2本のスティック。

export interface Stick {
	id: number;
	ox: number;
	oy: number;
	x: number;
	y: number;
}

const STICK_R = 60;

export class Control {
	private keys = new Set<string>();
	private hits: string[] = [];
	/** マウスの位置（CSS px） */
	mx = 0;
	my = 0;
	left = false;
	right = false;
	touch = matchMedia("(pointer: coarse)").matches;
	move: Stick | null = null;
	aim: Stick | null = null;
	/** 画面のボタンで押している「離す」 */
	repelButton = false;
	/** ゲーム中だけ入力を受ける */
	active = false;

	constructor(target: HTMLElement) {
		addEventListener("keydown", (e) => {
			if (e.target instanceof HTMLInputElement) return;
			this.touch = false;
			// 原作の Sandbox はキーコードで見る（日本語キーボードの ¥| が \ になる）
			const kc = `kc${e.keyCode}`;
			if (!e.repeat) this.hits.push(e.code, kc);
			this.keys.add(e.code);
			this.keys.add(kc);
			if (this.active && (e.code.startsWith("Arrow") || e.code === "Space"))
				e.preventDefault();
		});
		addEventListener("keyup", (e) => {
			this.keys.delete(e.code);
			this.keys.delete(`kc${e.keyCode}`);
		});
		addEventListener("blur", () => {
			this.keys.clear();
			this.left = this.right = false;
			this.move = this.aim = null;
		});
		target.addEventListener("contextmenu", (e) => e.preventDefault());
		target.addEventListener("pointerdown", (e) => {
			if (e.pointerType === "touch") {
				this.touch = true;
				const s: Stick = {
					id: e.pointerId,
					ox: e.clientX,
					oy: e.clientY,
					x: e.clientX,
					y: e.clientY,
				};
				if (e.clientX < innerWidth / 2) {
					if (!this.move) this.move = s;
				} else if (!this.aim) this.aim = s;
				return;
			}
			this.touch = false;
			this.mx = e.clientX;
			this.my = e.clientY;
			this.readButtons(e);
			// 画面の外で離しても届くように
			try {
				target.setPointerCapture(e.pointerId);
			} catch {}
		});
		addEventListener("pointermove", (e) => {
			if (e.pointerType === "touch") {
				for (const s of [this.move, this.aim])
					if (s && s.id === e.pointerId) {
						s.x = e.clientX;
						s.y = e.clientY;
						// 指が遠くへ行ったらスティックの中心もついていく
						const dx = s.x - s.ox;
						const dy = s.y - s.oy;
						const d = Math.hypot(dx, dy);
						if (d > STICK_R * 1.6) {
							s.ox = s.x - (dx / d) * STICK_R * 1.6;
							s.oy = s.y - (dy / d) * STICK_R * 1.6;
						}
					}
				return;
			}
			this.mx = e.clientX;
			this.my = e.clientY;
			this.readButtons(e);
		});
		const up = (e: PointerEvent) => {
			if (e.pointerType === "touch") {
				if (this.move?.id === e.pointerId) this.move = null;
				if (this.aim?.id === e.pointerId) this.aim = null;
				return;
			}
			this.readButtons(e);
		};
		addEventListener("pointerup", up);
		addEventListener("pointercancel", up);
	}

	/**
	 * 押しているマウスのボタンを読む。左右を重ねて押すと、2つめのボタンの押す・離すは
	 * pointerdown / pointerup ではなく pointermove で来るので、毎回 buttons から読みなおす
	 */
	private readButtons(e: PointerEvent): void {
		this.left = (e.buttons & 1) !== 0;
		this.right = (e.buttons & 2) !== 0;
	}

	/** このフレームに押されたキー（1回だけ返す） */
	takeHits(): string[] {
		const h = this.hits;
		this.hits = [];
		return h;
	}

	down(...codes: string[]): boolean {
		return codes.some((c) => this.keys.has(c));
	}

	/** 移動の向き（長さ1まで） */
	moveVec(): [number, number] {
		if (this.move) {
			const dx = (this.move.x - this.move.ox) / STICK_R;
			const dy = (this.move.y - this.move.oy) / STICK_R;
			const l = Math.hypot(dx, dy);
			if (l < 0.15) return [0, 0];
			return l > 1 ? [dx / l, dy / l] : [dx, dy];
		}
		let x = 0;
		let y = 0;
		if (this.down("KeyA", "ArrowLeft")) x--;
		if (this.down("KeyD", "ArrowRight")) x++;
		if (this.down("KeyW", "ArrowUp")) y--;
		if (this.down("KeyS", "ArrowDown")) y++;
		const l = Math.hypot(x, y);
		return l ? [x / l, y / l] : [0, 0];
	}

	/** 右スティックの向きと強さ（0〜1） */
	aimVec(): { x: number; y: number; k: number } | null {
		if (!this.aim) return null;
		const dx = this.aim.x - this.aim.ox;
		const dy = this.aim.y - this.aim.oy;
		const l = Math.hypot(dx, dy);
		if (l < 10) return null;
		return { x: dx / l, y: dy / l, k: Math.min(1, l / STICK_R) };
	}

	firing(): boolean {
		if (this.aim) return this.aimVec() !== null;
		return this.left || this.down("Space");
	}

	repel(): boolean {
		return (
			this.right || this.down("ShiftLeft", "ShiftRight") || this.repelButton
		);
	}

	sticks(): { s: Stick; r: number }[] {
		return [this.move, this.aim]
			.filter((s): s is Stick => !!s)
			.map((s) => ({ s, r: STICK_R }));
	}
}
