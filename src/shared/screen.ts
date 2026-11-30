/**
 * ドット絵の 画面。
 *
 * - low … 論理解像度（例 320×180）の 小さい キャンバス。ゲームの 世界は ここに 1ドット＝1ピクセルで 描く。
 * - canvas … 表示用。low を 整数倍に 拡大して 写す（にじまない）。そのあと 文字（HUD）を
 *   論理座標の まま 高解像度で 描ける（present() が 変換を 合わせる）。
 *
 * 拡大率は 端末の ピクセル（devicePixelRatio 込み）で 整数に そろえる。整数だと 小さく なりすぎる
 * （入る 大きさの 8割 未満）ときだけ 端数の 倍率に する。
 */
export class Screen {
	readonly canvas: HTMLCanvasElement;
	readonly ctx: CanvasRenderingContext2D;
	readonly low: HTMLCanvasElement;
	readonly lctx: CanvasRenderingContext2D;
	/** 論理 1ドットが 表示キャンバスの 何ピクセルか */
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

	/** low を 表示へ 写し、そのあと ctx に 論理座標で 描けるように する。 */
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
	if (!c) throw new Error("canvas 2d が 使えません");
	return c;
};
