// 開発サーバー専用：PCの中の画像・音声をパスで読めるようにする（星札デュエルのオリカ用）。
// /__localfile?p=C:/Users/me/a.png → そのファイル。
// localhost からの要求で、画像と音声の拡張子のときだけ返す。ビルドには関係しない。

import { createReadStream, statSync } from "node:fs";
import { extname, isAbsolute } from "node:path";
import type { Plugin } from "vite";

const TYPES: Record<string, string> = {
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".webp": "image/webp",
	".avif": "image/avif",
	".svg": "image/svg+xml",
	".bmp": "image/bmp",
	".mp3": "audio/mpeg",
	".wav": "audio/wav",
	".ogg": "audio/ogg",
	".oga": "audio/ogg",
	".opus": "audio/ogg",
	".m4a": "audio/mp4",
	".aac": "audio/aac",
	".flac": "audio/flac",
	".weba": "audio/webm",
};
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export const localFile = (): Plugin => ({
	name: "local-file",
	apply: "serve",
	configureServer(server) {
		server.middlewares.use("/__localfile", (req, res) => {
			const fail = (code: number) => {
				res.statusCode = code;
				res.end();
			};
			// --host でLANに出したときも、ほかの機械からは読ませない
			if (!LOCAL_HOST.test(req.headers.host ?? "")) return fail(403);
			if (req.method !== "GET" && req.method !== "HEAD") return fail(405);
			const p = new URL(req.url ?? "", "http://x").searchParams.get("p") ?? "";
			const type = Object.hasOwn(TYPES, extname(p).toLowerCase())
				? TYPES[extname(p).toLowerCase()]
				: undefined;
			if (!isAbsolute(p) || !type) return fail(403);
			let size: number;
			try {
				const st = statSync(p);
				if (!st.isFile()) return fail(404);
				size = st.size;
			} catch {
				return fail(404);
			}
			res.setHeader("Content-Type", type);
			res.setHeader("Accept-Ranges", "bytes");
			res.setHeader("Cache-Control", "no-cache");
			// 音声のシーク用に Range にこたえる
			let start = 0;
			let end = size - 1;
			const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
			if (m && (m[1] || m[2])) {
				if (m[1]) {
					start = Number(m[1]);
					if (m[2]) end = Math.min(end, Number(m[2]));
				} else start = Math.max(0, size - Number(m[2]));
				if (start > end) {
					res.setHeader("Content-Range", `bytes */${size}`);
					return fail(416);
				}
				res.statusCode = 206;
				res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
			}
			res.setHeader("Content-Length", Math.max(0, end - start + 1));
			if (req.method === "HEAD" || size === 0) return void res.end();
			createReadStream(p, { start, end }).pipe(res);
		});
	},
});
