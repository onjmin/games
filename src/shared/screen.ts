/**
 * ドット絵の画面。
 *
 * - low …論理解像度（例320×180）の小さいキャンバス。ゲームの世界はここに1ドット＝1ピクセルで描く。
 * - canvas …表示用。low を整数倍に拡大して写す（にじまない）。そのあと文字（HUD）を
 *   論理座標のまま高解像度で描ける（present() が変換を合わせる）。
 *
 * 拡大率は端末のピクセル（devicePixelRatio 込み）で整数にそろえる。整数だと小さくなりすぎる
 * （入る大きさの8割未満）ときだけ端数の倍率にする。
 */
export class Screen {
	readonly canvas: HTMLCanvasElement;
	readonly ctx: CanvasRenderingContext2D;
	readonly low: HTMLCanvasElement;
	readonly lctx: CanvasRenderingContext2D;
	/** 論理1ドットが表示キャンバスの何ピクセルか */
	dot = 1;

	constructor(
		readonly parent: HTMLElement,
		readonly w: number,
		readonly h: number,
	) {
		this.canvas = document.createElement("canvas");
		parent.appendChild(this.canvas);
		this.ctx = get2d(this.canvas);
		this.low = document.createElement("canvas");
		this.low.width = w;
		this.low.height = h;
		this.lctx = get2d(this.low);
		this.lctx.imageSmoothingEnabled = false;
		this.fit();
		new ResizeObserver(() => this.fit()).observe(parent);
		addEventListener("resize", () => this.fit());
	}

	private fit(): void {
		const cs = getComputedStyle(this.parent);
		const aw =
			this.parent.clientWidth -
			Number.parseFloat(cs.paddingLeft) -
			Number.parseFloat(cs.paddingRight);
		const ah =
			this.parent.clientHeight -
			Number.parseFloat(cs.paddingTop) -
			Number.parseFloat(cs.paddingBottom);
		const dpr = devicePixelRatio || 1;
		const ratio = Math.max(
			0.25,
			Math.min((aw * dpr) / this.w, (ah * dpr) / this.h),
		);
		const whole = Math.floor(ratio);
		this.dot = whole >= 1 && whole >= ratio * 0.8 ? whole : ratio;
		const cw = Math.round(this.w * this.dot);
		const ch = Math.round(this.h * this.dot);
		if (this.canvas.width !== cw || this.canvas.height !== ch) {
			this.canvas.width = cw;
			this.canvas.height = ch;
		}
		this.canvas.style.width = `${cw / dpr}px`;
		this.canvas.style.height = `${ch / dpr}px`;
	}

	/** low を表示へ写し、そのあと ctx に論理座標で描けるようにする。 */
	present(): void {
		const c = this.ctx;
		c.setTransform(1, 0, 0, 1, 0, 0);
		c.imageSmoothingEnabled = false;
		c.drawImage(this.low, 0, 0, this.canvas.width, this.canvas.height);
		c.setTransform(this.dot, 0, 0, this.dot, 0, 0);
		c.imageSmoothingEnabled = true;
	}
}

const get2d = (cv: HTMLCanvasElement): CanvasRenderingContext2D => {
	const c = cv.getContext("2d");
	if (!c) throw new Error("canvas 2d が使えません");
	return c;
};
