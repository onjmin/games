/** ふちどり つきの 文字（高解像度の 画面に、論理座標で） */

export const FONT = '"DotGothic16", system-ui, sans-serif';

export interface TextOpts {
	size?: number;
	color?: string;
	align?: CanvasTextAlign;
	/** ふちの 色 */
	ol?: string;
}

export const text = (
	c: CanvasRenderingContext2D,
	s: string,
	x: number,
	y: number,
	o: TextOpts = {},
): void => {
	const size = o.size ?? 8;
	c.font = `${size}px ${FONT}`;
	c.textAlign = o.align ?? "left";
	c.textBaseline = "top";
	c.lineJoin = "round";
	c.lineWidth = Math.max(2, size / 3.5);
	c.strokeStyle = o.ol ?? "#14112a";
	c.strokeText(s, x, y);
	c.fillStyle = o.color ?? "#ffffff";
	c.fillText(s, x, y);
};
