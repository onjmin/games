// 開発サーバー専用：戦車ゲームの訓練記録（/tank/?record）を recordings/ に書き足す。
// POST /__record?file=名前 の本文を recordings/名前.ndjson の末尾につける。localhost からだけ受ける。

import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const DIR = join(import.meta.dirname, "recordings");

export const record = (): Plugin => ({
	name: "record",
	apply: "serve",
	configureServer(server) {
		server.middlewares.use("/__record", (req, res) => {
			const end = (code: number) => {
				res.statusCode = code;
				res.end();
			};
			if (!LOCAL_HOST.test(req.headers.host ?? "")) return end(403);
			if (req.method !== "POST") return end(405);
			const name = new URL(req.url ?? "", "http://x").searchParams.get("file");
			if (!name || !/^[\w-]{1,40}$/.test(name)) return end(400);
			const chunks: Buffer[] = [];
			req.on("data", (c: Buffer) => chunks.push(c));
			req.on("end", () => {
				mkdirSync(DIR, { recursive: true });
				appendFileSync(join(DIR, `${name}.ndjson`), Buffer.concat(chunks));
				end(204);
			});
		});
	},
});
