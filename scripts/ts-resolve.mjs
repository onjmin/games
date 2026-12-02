// node で src の .ts を拡張子なしの import のまま読むための小さなフック
import { registerHooks } from "node:module";

registerHooks({
	resolve(spec, ctx, next) {
		if (/^\.\.?\//.test(spec) && !/\.[cm]?[jt]s$/.test(spec)) {
			try {
				return next(`${spec}.ts`, ctx);
			} catch {}
		}
		return next(spec, ctx);
	},
});
