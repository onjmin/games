/**
 * ドット絵を コードで 描く 小さな 道具（画像ファイルを 使わない）。
 *
 * 1ドットずつ 色を 置く 板（Pix）に、円・四角・線・文字の 下絵（1文字＝1ドット）を 重ね、
 * 最後に ふちどり（outline）を 付けて キャンバスに する。円は ピクセルの 中心で 内外を 見るので
 * にじまない。できた キャンバスは drawImage で そのまま 使える。
 */

/** "#rrggbb" → ImageData 用の 32bit（リトルエンディアン ABGR） */
const pack = (hex: string): number => {
	const n = Number.parseInt(hex.slice(1), 16);
	const r = (n >> 16) & 255;
	const g = (n >> 8) & 255;
	const b = n & 255;
	return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
};

const cache = new Map<string, number>();
const col = (hex: string): number => {
	let v = cache.get(hex);
	if (v === undefined) {
		v = pack(hex);
		cache.set(hex, v);
	}
	return v;
};

export class Pix {
	readonly px: Uint32Array;

	constructor(
		readonly w: number,
		readonly h: number,
	) {
		this.px = new Uint32Array(w * h);
	}

	in(x: number, y: number): boolean {
		return x >= 0 && y >= 0 && x < this.w && y < this.h;
	}

	get(x: number, y: number): number {
		return this.in(x, y) ? this.px[y * this.w + x] : 0;
	}

	/** (x, y) が c の 色か */
	is(x: number, y: number, c: string): boolean {
		return this.get(x, y) === col(c);
	}

	/** いちばん 上の 色の ある 行（列 x）。なければ -1 */
	topOf(x: number): number {
		for (let y = 0; y < this.h; y++) if (this.get(x, y)) return y;
		return -1;
	}

	set(x: number, y: number, c: string): this {
		x = Math.floor(x);
		y = Math.floor(y);
		if (this.in(x, y)) this.px[y * this.w + x] = col(c);
		return this;
	}

	clear(x: number, y: number): this {
		if (this.in(x, y)) this.px[y * this.w + x] = 0;
		return this;
	}

	rect(x: number, y: number, w: number, h: number, c: string): this {
		for (let j = 0; j < h; j++)
			for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
		return this;
	}

	/** 塗りつぶしの 楕円。pick を 渡すと ドットごとに 色を かえられる（陰影など）。 */
	ellipse(
		cx: number,
		cy: number,
		rx: number,
		ry: number,
		c: string | ((nx: number, ny: number) => string | null),
	): this {
		const x0 = Math.floor(cx - rx - 1);
		const x1 = Math.ceil(cx + rx + 1);
		const y0 = Math.floor(cy - ry - 1);
		const y1 = Math.ceil(cy + ry + 1);
		for (let y = y0; y <= y1; y++)
			for (let x = x0; x <= x1; x++) {
				const nx = (x + 0.5 - cx) / rx;
				const ny = (y + 0.5 - cy) / ry;
				if (nx * nx + ny * ny > 1) continue;
				const k = typeof c === "string" ? c : c(nx, ny);
				if (k) this.set(x, y, k);
			}
		return this;
	}

	/** 点を 結ぶ 多角形の 塗りつぶし（星など）。 */
	poly(pts: [number, number][], c: string): this {
		const xs = pts.map((p) => p[0]);
		const ys = pts.map((p) => p[1]);
		for (
			let y = Math.floor(Math.min(...ys));
			y <= Math.ceil(Math.max(...ys));
			y++
		)
			for (
				let x = Math.floor(Math.min(...xs));
				x <= Math.ceil(Math.max(...xs));
				x++
			)
				if (insidePoly(pts, x + 0.5, y + 0.5)) this.set(x, y, c);
		return this;
	}

	line(x0: number, y0: number, x1: number, y1: number, c: string): this {
		x0 = Math.round(x0);
		y0 = Math.round(y0);
		x1 = Math.round(x1);
		y1 = Math.round(y1);
		const dx = Math.abs(x1 - x0);
		const dy = -Math.abs(y1 - y0);
		const sx = x0 < x1 ? 1 : -1;
		const sy = y0 < y1 ? 1 : -1;
		let err = dx + dy;
		for (;;) {
			this.set(x0, y0, c);
			if (x0 === x1 && y0 === y1) break;
			const e2 = 2 * err;
			if (e2 >= dy) {
				err += dy;
				x0 += sx;
			}
			if (e2 <= dx) {
				err += dx;
				y0 += sy;
			}
		}
		return this;
	}

	/** 下絵：1文字＝1ドット。pal に ない 文字（"." など）は 透明。 */
	pattern(rows: string[], pal: Record<string, string>, ox = 0, oy = 0): this {
		rows.forEach((row, y) => {
			[...row].forEach((ch, x) => {
				const c = pal[ch];
				if (c) this.set(ox + x, oy + y, c);
			});
		});
		return this;
	}

	/** 色の 入った ドットの まわり（上下左右）の 透明な ドットを c で 埋める。 */
	outline(c: string): this {
		const v = col(c);
		const add: number[] = [];
		for (let y = 0; y < this.h; y++)
			for (let x = 0; x < this.w; x++) {
				if (this.get(x, y)) continue;
				if (
					this.get(x - 1, y) ||
					this.get(x + 1, y) ||
					this.get(x, y - 1) ||
					this.get(x, y + 1)
				)
					add.push(y * this.w + x);
			}
		for (const i of add) this.px[i] = v;
		return this;
	}

	/** 色を 置きかえる（from の ドットを to に）。 */
	swap(from: string, to: string): this {
		const a = col(from);
		const b = col(to);
		for (let i = 0; i < this.px.length; i++)
			if (this.px[i] === a) this.px[i] = b;
		return this;
	}

	/** 色の ある ドットを ぜんぶ c に（白く 光る など）。 */
	silhouette(c: string): Pix {
		const p = new Pix(this.w, this.h);
		const v = col(c);
		for (let i = 0; i < this.px.length; i++) if (this.px[i]) p.px[i] = v;
		return p;
	}

	canvas(): HTMLCanvasElement {
		const cv = document.createElement("canvas");
		cv.width = this.w;
		cv.height = this.h;
		const c = cv.getContext("2d");
		if (!c) throw new Error("canvas 2d が 使えません");
		const img = c.createImageData(this.w, this.h);
		new Uint32Array(img.data.buffer).set(this.px);
		c.putImageData(img, 0, 0);
		return cv;
	}
}

const insidePoly = (pts: [number, number][], x: number, y: number): boolean => {
	let inside = false;
	for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
		const [xi, yi] = pts[i];
		const [xj, yj] = pts[j];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
			inside = !inside;
	}
	return inside;
};

/** 星の 頂点（外の 半径 R・内の 半径 r・上向き） */
export const starPoints = (
	cx: number,
	cy: number,
	R: number,
	r: number,
	rot = 0,
): [number, number][] => {
	const pts: [number, number][] = [];
	for (let i = 0; i < 10; i++) {
		const a = -Math.PI / 2 + rot + (i * Math.PI) / 5;
		const rr = i % 2 === 0 ? R : r;
		pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
	}
	return pts;
};

/** 絵 1枚：キャンバスと 足もと（置く 基準の 点）。 */
export interface Sprite {
	img: HTMLCanvasElement;
	/** 左右反転した 絵（作るのは 初めて 要ったとき） */
	flipped?: HTMLCanvasElement;
	/** 基準点（絵の 中の ドット座標）。ふつうは 足もとの 真ん中 */
	ax: number;
	ay: number;
}

export const sprite = (p: Pix, ax = p.w / 2, ay = p.h): Sprite => ({
	img: p.canvas(),
	ax,
	ay,
});

const flipOf = (s: Sprite): HTMLCanvasElement => {
	if (!s.flipped) {
		const cv = document.createElement("canvas");
		cv.width = s.img.width;
		cv.height = s.img.height;
		const c = cv.getContext("2d");
		if (c) {
			c.translate(cv.width, 0);
			c.scale(-1, 1);
			c.drawImage(s.img, 0, 0);
		}
		s.flipped = cv;
	}
	return s.flipped;
};

/** 基準点を (x, y) に 合わせて 描く。flip で 左右反転（基準点も 鏡に）。 */
export const drawSprite = (
	c: CanvasRenderingContext2D,
	s: Sprite,
	x: number,
	y: number,
	flip = false,
): void => {
	if (flip) {
		c.drawImage(
			flipOf(s),
			Math.round(x - (s.img.width - s.ax)),
			Math.round(y - s.ay),
		);
	} else c.drawImage(s.img, Math.round(x - s.ax), Math.round(y - s.ay));
};
