/**
 * 1秒60回の固定ステップで step を回し、画面の更新ごとに draw を呼ぶ。
 * 120Hz の画面でも動きの速さは変わらない。重くて遅れたときは5ステップまで取り戻し、
 * それ以上は捨てる（タブを戻したときに早送りにならないように）。
 */
export const startLoop = (step: () => void, draw: () => void): void => {
	const DT = 1000 / 60;
	let acc = 0;
	let last = performance.now();
	const frame = (now: number) => {
		let d = Math.min(now - last, 250);
		last = now;
		// 60Hz の画面の揺らぎ（16.2〜17.1ms）で0回・2回にならないようにぴったりに寄せる
		if (Math.abs(d - DT) < 1) d = DT;
		acc += d;
		let n = 0;
		while (acc >= DT && n < 5) {
			step();
			acc -= DT;
			n++;
		}
		if (n === 5) acc = 0;
		draw();
		requestAnimationFrame(frame);
	};
	requestAnimationFrame(frame);
};
