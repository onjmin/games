/**
 * 1秒 60回の 固定ステップで step を 回し、画面の 更新ごとに draw を 呼ぶ。
 * 120Hz の 画面でも 動きの 速さは かわらない。重くて おくれたときは 5ステップまで 取りもどし、
 * それ以上は 捨てる（タブを もどしたときに 早送りに ならないように）。
 */
export const startLoop = (step: () => void, draw: () => void): void => {
	const DT = 1000 / 60;
	let acc = 0;
	let last = performance.now();
	const frame = (now: number) => {
		let d = Math.min(now - last, 250);
		last = now;
		// 60Hz の 画面の ゆらぎ（16.2〜17.1ms）で 0回・2回に ならないように ぴったりに 寄せる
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
