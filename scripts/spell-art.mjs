// 星札デュエルの特技・武器の絵（SVG）を public/hoshifuda/spell/ に書き出す。
// ユニットの立ち絵にあわせて、こい縁取りとかんたんな陰影で描く。
// 1枚ごとに別の絵にする（同じ絵の使いまわしはしない）。
// 使い方: node scripts/spell-art.mjs

import { mkdirSync, writeFileSync } from "node:fs";

const OUT = new URL("../public/hoshifuda/spell/", import.meta.url);
const O = "#1b1422";

let uid = 0;
/** 線形グラデーション（上→下、または向きを指定） */
const lin = (stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => {
	const id = `g${uid++}`;
	defs.push(
		`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops
			.map(
				(c, i) =>
					`<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`,
			)
			.join("")}</linearGradient>`,
	);
	return `url(#${id})`;
};
/** 放射グラデーション（中心から外へ） */
const rad = (stops, cx = 0.5, cy = 0.5, r = 0.5) => {
	const id = `g${uid++}`;
	defs.push(
		`<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops
			.map((s, i) => {
				const [c, o = 1] = Array.isArray(s) ? s : [s];
				return `<stop offset="${i / (stops.length - 1)}" stop-color="${c}" stop-opacity="${o}"/>`;
			})
			.join("")}</radialGradient>`,
	);
	return `url(#${id})`;
};
let defs = [];

/** うしろの光 */
const glow = (cx, cy, r, c, o = 0.7) =>
	`<circle cx="${cx}" cy="${cy}" r="${r}" stroke="none" fill="${rad([
		[c, o],
		[c, o * 0.4],
		[c, 0],
	])}"/>`;
/** 4方向にとがった光の粒 */
const star = (x, y, r, c = "#fff8d0") =>
	`<path stroke="none" fill="${c}" d="M${x},${y - r}Q${x},${y} ${x + r},${y}Q${x},${y} ${x},${y + r}Q${x},${y} ${x - r},${y}Q${x},${y} ${x},${y - r}Z"/>`;
/** いくつかの図形をひとつのかたまりとして縁取る（重なりの内側に線を出さない） */
const blob = (shapes, fill, w = 8) =>
	`<g stroke="${O}" stroke-width="${w}" fill="${O}">${shapes}</g><g stroke="none" fill="${fill}">${shapes}</g>`;
/** 縁取りつきの太い線（管・指・リボンなど） */
const tube = (d, c, w = 14, ow = 8) =>
	`<path d="${d}" fill="none" stroke="${O}" stroke-width="${w + ow}"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
/** 縁取りなしの線 */
const line = (d, c, w = 4) =>
	`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const T = (t, body) => `<g transform="${t}">${body}</g>`;

const SKIN = "#f2c08e";
const SKIN_D = "#c98a5a";

/** 正面から見たにぎりこぶし（中心 0,0・幅およそ100） */
const fist = (skin = SKIN, shade = SKIN_D, wrap = "#f4efe4") =>
	blob(
		`<rect x="-50" y="-36" width="100" height="82" rx="26"/><circle cx="-36" cy="-34" r="15"/><circle cx="-12" cy="-38" r="15"/><circle cx="12" cy="-38" r="15"/><circle cx="36" cy="-34" r="15"/>`,
		skin,
	) +
	line("M-24,-30V-4M0,-34V-4M24,-30V-4", shade, 4) +
	`<path fill="${skin}" d="M-50,4Q-10,-8 22,8Q28,20 16,26Q-16,20 -50,28Z"/>` +
	`<rect x="-36" y="44" width="72" height="32" rx="6" fill="${wrap}"/>` +
	line("M-36,56H36M-36,66H36", "#c9bfae", 3) +
	`<circle cx="-30" cy="-44" r="5" stroke="none" fill="#fff" opacity=".5"/>`;

/** コウモリ（中心 0,0） */
const bat = (body = "#3b2346", eye = "#ff3030") =>
	blob(
		`<path d="M0,-4C-16,-24 -48,-30 -72,-14C-62,-8 -60,2 -62,10C-52,4 -44,6 -40,16C-32,8 -22,8 -14,16Z"/><path d="M0,-4C16,-24 48,-30 72,-14C62,-8 60,2 62,10C52,4 44,6 40,16C32,8 22,8 14,16Z"/><ellipse cx="0" cy="4" rx="16" ry="20"/><path d="M-12,-12L-14,-30L-2,-16ZM12,-12L14,-30L2,-16Z"/>`,
		body,
		6,
	) +
	`<circle cx="-6" cy="0" r="3.5" stroke="none" fill="${eye}"/><circle cx="6" cy="0" r="3.5" stroke="none" fill="${eye}"/>` +
	`<path d="M-5,10L-3,16L-1,10M1,10L3,16L5,10" stroke="none" fill="#fff"/>`;

/** 雲（まるの重なり） */
const cloud = (circles, fill) =>
	blob(
		circles
			.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`)
			.join(""),
		fill,
	);

/** 金貨 */
const coin = (x, y, r = 16) =>
	`<circle cx="${x}" cy="${y}" r="${r}" fill="${lin(["#ffe680", "#d9a020"])}"/><circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="none" stroke="#a87010" stroke-width="3"/>`;

const ART = {
	// ───── 戦士 ─────
	sw_steel: () =>
		glow(128, 128, 120, "#ff2040", 0.45) +
		T(
			"rotate(45 128 128)",
			`<path d="M128,16L144,40L144,164L112,164L112,40Z" fill="${lin(["#2c2f3e", "#8a90a8", "#2c2f3e"], 0, 0, 1, 0)}"/>` +
				line("M128,40V156", "#ff4060", 3) +
				`<path d="M80,166Q128,146 176,166L170,184Q128,172 86,184Z" fill="${lin(["#5a2438", "#2a1020"])}"/>` +
				`<circle cx="128" cy="172" r="12" fill="${rad(["#ffb0b0", "#ff2030", "#7a0010"], 0.4, 0.35)}"/>` +
				`<ellipse cx="128" cy="172" rx="3" ry="8" stroke="none" fill="${O}"/>` +
				`<rect x="119" y="186" width="18" height="44" rx="4" fill="#3a1e18"/>` +
				line("M119,196L137,202M119,208L137,214M119,220L137,226", "#6a3a2a", 3) +
				`<circle cx="128" cy="236" r="11" fill="${rad(["#ff8080", "#a01020"], 0.4, 0.35)}"/>`,
		) +
		star(204, 50, 14, "#ffd0d8"),

	sw_great: () =>
		T(
			"rotate(-28 128 128)",
			`<rect x="119" y="30" width="18" height="214" rx="6" fill="${lin(["#8a5a32", "#5a3418"], 0, 0, 1, 0)}"/>` +
				line("M119,200L137,208M119,214L137,222M119,228L137,236", "#2e1a0c", 3) +
				`<path d="M120,64C80,40 34,58 26,112C34,164 80,180 120,152Z" fill="${lin(["#e4e8f0", "#9aa0b4", "#5c6276"], 0, 0, 1, 0)}"/>` +
				`<path d="M136,64C176,40 222,58 230,112C222,164 176,180 136,152Z" fill="${lin(["#5c6276", "#9aa0b4", "#e4e8f0"], 0, 0, 1, 0)}"/>` +
				line("M40,80Q30,112 40,144", "#ffffff", 4) +
				line("M216,80Q226,112 216,144", "#ffffff", 4) +
				`<path d="M118,60C98,30 84,20 62,16C80,34 96,48 108,70Z" fill="#efe2c4"/>` +
				`<path d="M138,60C158,30 172,20 194,16C176,34 160,48 148,70Z" fill="#efe2c4"/>` +
				`<rect x="110" y="54" width="36" height="104" rx="8" fill="${lin(["#6a4630", "#3a2414"], 0, 0, 1, 0)}"/>` +
				`<circle cx="128" cy="84" r="6" fill="#d8b050"/><circle cx="128" cy="128" r="6" fill="#d8b050"/>`,
		),

	sw_slash: () =>
		glow(128, 128, 116, "#ff7030", 0.4) +
		[-46, 0, 46]
			.map(
				(dx) =>
					`<path d="M${70 + dx},${36}Q${150 + dx},${100} ${120 + dx},${226}Q${136 + dx},${110} ${70 + dx},${36}Z" fill="${lin(["#fff6d0", "#ffa040", "#d02810"])}"/>`,
			)
			.join("") +
		T(
			"translate(196 64) rotate(30)",
			`<path d="M-8,-30C10,-20 16,10 4,30C8,6 0,-14 -8,-30Z" fill="#efe2c4"/><path d="M8,-24C26,-12 30,14 18,30C22,8 16,-8 8,-24Z" fill="#efe2c4"/>`,
		) +
		star(40, 200, 14, "#fff0c0") +
		star(224, 196, 10, "#ffe0a0"),

	sw_warcry: () =>
		glow(128, 80, 110, "#ffe060", 0.35) +
		line("M30,40Q20,64 30,88", "#fff3b0", 6) +
		line("M226,40Q236,64 226,88", "#fff3b0", 6) +
		line("M98,14Q128,4 158,14", "#fff3b0", 6) +
		tube("M128,212Q86,160 62,86", "#d6a640", 16) +
		tube("M128,212Q164,160 194,86", "#d6a640", 16) +
		tube("M128,212Q128,150 128,62", "#e8bc50", 16) +
		`<ellipse cx="58" cy="76" rx="26" ry="13" transform="rotate(-25 58 76)" fill="${lin(["#ffe48a", "#b07a20"])}"/><ellipse cx="58" cy="74" rx="15" ry="6" transform="rotate(-25 58 74)" fill="#4a2a10"/>` +
		`<ellipse cx="198" cy="76" rx="26" ry="13" transform="rotate(25 198 76)" fill="${lin(["#ffe48a", "#b07a20"])}"/><ellipse cx="198" cy="74" rx="15" ry="6" transform="rotate(25 198 74)" fill="#4a2a10"/>` +
		`<ellipse cx="128" cy="54" rx="28" ry="13" fill="${lin(["#ffe48a", "#b07a20"])}"/><ellipse cx="128" cy="52" rx="16" ry="6" fill="#4a2a10"/>` +
		`<rect x="104" y="196" width="48" height="40" rx="8" fill="${lin(["#c83828", "#7a1810"])}"/>` +
		line("M104,210H152M104,222H152", "#5a1008", 3) +
		`<circle cx="128" cy="244" r="7" fill="#d6a640"/>`,

	sw_execute: () =>
		glow(128, 120, 120, "#80e0ff", 0.4) +
		`<path d="M28,200Q110,-10 236,60Q150,56 28,200Z" fill="${lin(["#ffffff", "#bff0ff", "#5ab8e0"], 0, 0, 1, 1)}"/>` +
		`<path d="M60,168Q120,48 210,64" fill="none" stroke="#ffffff" stroke-width="5" opacity=".9"/>` +
		`<path d="M150,150C160,166 164,174 164,180A12,12 0 0 1 140,180C140,174 144,166 150,150Z" fill="#d01828"/>` +
		`<path d="M186,126C194,138 196,144 196,148A9,9 0 0 1 178,148C178,144 180,138 186,126Z" fill="#d01828"/>` +
		`<path d="M118,190C124,200 126,206 126,210A8,8 0 0 1 110,210C110,206 112,200 118,190Z" fill="#d01828"/>` +
		star(52, 70, 16) +
		star(214, 196, 12, "#d0f4ff") +
		star(232, 40, 10),

	sw_sweep: () =>
		[
			[218, 12],
			[198, 20],
			[175, 30],
			[148, 42],
			[118, 56],
			[86, 72],
			[52, 90],
		]
			.map(
				([y, rx], i) =>
					`<ellipse cx="${128 + Math.sin(i * 1.3) * 10}" cy="${y}" rx="${rx}" ry="${8 + rx * 0.18}" fill="${lin(["#d8eef0", "#7aa8b0", "#4a7280"])}"/>` +
					line(
						`M${128 + Math.sin(i * 1.3) * 10 - rx * 0.7},${y + 2}Q${128 + Math.sin(i * 1.3) * 10},${y + 8 + rx * 0.1} ${128 + Math.sin(i * 1.3) * 10 + rx * 0.7},${y + 2}`,
						"#ffffff",
						3,
					),
			)
			.join("") +
		`<path d="M30,140Q40,124 56,128Q46,146 30,140Z" fill="#7cc050"/>` +
		`<path d="M210,110Q226,96 238,108Q222,122 210,110Z" fill="#7cc050"/>` +
		`<path d="M200,176L214,170L218,184L204,188Z" fill="#8a7a6a"/>` +
		`<path d="M44,196L56,190L60,202L48,206Z" fill="#8a7a6a"/>` +
		line("M20,70Q40,56 64,64", "#ffffff", 4) +
		line("M196,40Q220,36 236,52", "#ffffff", 4),

	sw_fang: () =>
		glow(128, 120, 110, "#c01040", 0.35) +
		T(
			"rotate(-25 128 128)",
			`<path d="M128,10L134,26L134,170L122,170L122,26Z" fill="${lin(["#5a5e70", "#e8ecf4", "#5a5e70"], 0, 0, 1, 0)}"/>` +
				`<path d="M128,20L131,30L125,30Z" stroke="none" fill="#c01030"/>` +
				`<path d="M128,176L72,156L84,172L64,180L92,186L100,198L128,186L156,198L164,186L192,180L172,172L184,156Z" fill="${lin(["#4a1c34", "#22101c"])}"/>` +
				tube("M104,186Q96,214 122,228", "#c8ccd8", 5, 6) +
				`<rect x="121" y="186" width="14" height="40" rx="4" fill="#6a1020"/>` +
				`<circle cx="128" cy="232" r="10" fill="${rad(["#ff7080", "#8a0018"], 0.4, 0.35)}"/>`,
		) +
		`<path d="M196,92C210,114 214,124 214,134A18,18 0 0 1 178,134C178,124 182,114 196,92Z" fill="${lin(["#ff5060", "#a00818"])}"/>` +
		`<ellipse cx="190" cy="128" rx="4" ry="7" stroke="none" fill="#fff" opacity=".7"/>`,

	sw_whet: () =>
		`<ellipse cx="128" cy="214" rx="100" ry="18" stroke="none" fill="#000" opacity=".25"/>` +
		`<path d="M44,140L148,108L212,138L108,172Z" fill="#9aa4b6"/>` +
		`<path d="M44,140L108,172L108,212L44,180Z" fill="#5c6478"/>` +
		`<path d="M108,172L212,138L212,178L108,212Z" fill="#747e94"/>` +
		line("M60,142L150,116M76,150L170,122", "#b8c2d4", 3) +
		`<path d="M54,128L186,70L198,82L70,144Z" fill="${lin(["#f4f8ff", "#9aa2b8"])}"/>` +
		`<path d="M186,70L230,52L238,62L198,82Z" fill="#5a3a24"/>` +
		line("M196,72L232,58", "#8a6040", 3) +
		star(70, 112, 18, "#ffcc40") +
		star(96, 100, 10, "#ffe890") +
		star(48, 100, 8, "#ffaa30") +
		`<circle cx="160" cy="150" r="5" fill="#9ad8ff"/><circle cx="180" cy="158" r="3.5" fill="#9ad8ff"/>`,

	sw_chronicle: () =>
		`<path d="M196,40L214,50L214,232L196,222Z" fill="#efe4c8"/>` +
		line("M200,60V218M206,62V222", "#c8b890", 2) +
		`<rect x="52" y="30" width="148" height="196" rx="8" fill="${lin(["#8a4a28", "#5a2c14"], 0, 0, 1, 1)}"/>` +
		`<rect x="64" y="42" width="124" height="172" rx="4" fill="none" stroke="#d8b050" stroke-width="3"/>` +
		`<path d="M52,30H80L52,58Z" fill="#d8b050"/><path d="M200,30H172L200,58Z" fill="#d8b050"/><path d="M52,226H80L52,198Z" fill="#d8b050"/><path d="M200,226H172L200,198Z" fill="#d8b050"/>` +
		`<path d="M126,82L178,72L172,96Q172,150 126,174Q80,150 80,96L74,72Z" fill="${lin(["#b03028", "#6a1410"])}"/>` +
		T(
			"rotate(40 126 124)",
			`<rect x="122" y="80" width="8" height="84" fill="#e0e4ec"/><rect x="110" y="140" width="32" height="7" fill="#d8b050"/>`,
		) +
		T(
			"rotate(-40 126 124)",
			`<rect x="122" y="80" width="8" height="84" fill="#e0e4ec"/><rect x="110" y="140" width="32" height="7" fill="#d8b050"/>`,
		) +
		`<path d="M150,226V250L160,242L170,250V226Z" fill="#c02030"/>`,

	// ───── 魔法使い ─────
	mg_fireball: () =>
		glow(128, 140, 120, "#40c0ff", 0.6) +
		`<path d="M128,24C150,66 198,96 192,158C188,210 152,234 128,234C104,234 68,210 64,158C60,108 98,90 102,58C112,80 118,86 122,74C124,58 124,44 128,24Z" fill="${lin(["#c8f8ff", "#40b0ff", "#1840c0"])}"/>` +
		`<path d="M128,92C142,118 170,134 166,170C164,200 146,214 128,214C110,214 92,200 90,170C88,140 108,128 110,108C118,122 124,118 128,92Z" stroke="none" fill="#e6fdff" opacity=".85"/>` +
		`<ellipse cx="112" cy="166" rx="8" ry="12" stroke="none" fill="#102a6a"/><ellipse cx="146" cy="166" rx="8" ry="12" stroke="none" fill="#102a6a"/>` +
		`<path d="M114,192Q129,204 144,192" fill="none" stroke="#102a6a" stroke-width="4"/>` +
		`<path d="M40,70C46,82 54,86 52,96C50,104 44,106 40,106C36,106 30,104 30,96C30,88 38,84 40,70Z" fill="#7ad8ff"/>` +
		`<path d="M214,46C219,56 226,60 224,68C223,74 218,76 214,76C210,76 206,74 206,68C206,62 212,58 214,46Z" fill="#7ad8ff"/>`,

	mg_icebolt: () =>
		glow(128, 128, 120, "#a0e8ff", 0.5) +
		T(
			"rotate(35 128 128)",
			`<path d="M128,10L152,54L146,168L110,168L104,54Z" fill="${lin(["#ffffff", "#a8e8ff", "#3a90d0"], 0, 0, 1, 1)}"/>` +
				line(
					"M128,14L128,164M128,40L148,58M128,40L108,58M128,100L146,112M128,100L110,112",
					"#ffffff",
					3,
				) +
				`<path d="M84,168L100,156L112,170L128,150L144,170L156,156L172,168L160,186L96,186Z" fill="${lin(["#e0f8ff", "#6ab8e8"])}"/>` +
				`<rect x="119" y="186" width="18" height="40" rx="4" fill="#28406a"/>` +
				line("M119,196L137,202M119,208L137,214", "#6a8ac0", 3) +
				`<path d="M128,228L140,240L128,252L116,240Z" fill="#a8e8ff"/>`,
		) +
		star(44, 60, 16, "#ffffff") +
		star(210, 206, 14, "#d8f6ff") +
		line("M44,190V222M28,206H60M33,195L55,217M55,195L33,217", "#e0f8ff", 4),

	mg_tome: () =>
		glow(128, 120, 116, "#c080ff", 0.4) +
		`<path d="M36,170L208,150L222,170L52,194Z" fill="${lin(["#6a3aa0", "#3a1a60"])}"/>` +
		`<path d="M44,162L206,150L56,184Z" fill="#c02040"/>` +
		`<path d="M46,160L200,70L210,84L58,172Z" fill="#f4ecd4"/>` +
		`<path d="M48,164L206,152L56,180Z" fill="#f4ecd4"/>` +
		`<path d="M70,152L78,138L86,150L96,134L104,148L114,128L122,144L134,120L142,138L154,112L160,130L174,102L178,122L192,94L194,112Z" stroke="none" fill="#ffffff"/>` +
		`<path d="M64,172L74,162L80,174L94,160L100,172L116,158L120,170L138,156L142,168L160,154L164,164L182,152L186,160Z" stroke="none" fill="#ffffff"/>` +
		`<path d="M90,160Q130,140 170,140Q140,164 90,160Z" stroke="none" fill="#e04060"/>` +
		`<path d="M36,150L196,58L214,72L52,166Z" fill="${lin(["#8a50c8", "#4a2280"])}"/>` +
		`<circle cx="138" cy="102" r="20" fill="#fff6d0"/><circle cx="140" cy="104" r="10" stroke="none" fill="#e8a020"/><ellipse cx="140" cy="104" rx="3" ry="8" stroke="none" fill="${O}"/>` +
		line("M70,138L100,120M180,78L196,68", "#ffd860", 3) +
		star(60, 60, 14) +
		star(214, 200, 12, "#e0c0ff") +
		star(36, 216, 9, "#e0c0ff"),

	mg_storm: () =>
		glow(128, 150, 120, "#ffe040", 0.35) +
		cloud(
			[
				[70, 100, 40],
				[124, 78, 54],
				[184, 96, 42],
				[100, 126, 38],
				[156, 128, 40],
			],
			lin(["#7a7096", "#3a3452"]),
		) +
		`<path d="M84,70Q104,48 132,52" fill="none" stroke="#a89cc4" stroke-width="5"/>` +
		`<path d="M124,132L96,190L120,190L100,246L158,168L132,168L148,132Z" fill="${lin(["#fffbd0", "#ffd020"])}"/>` +
		`<path d="M190,140L176,172L190,172L180,204L212,160L196,160L206,140Z" fill="${lin(["#fffbd0", "#ffd020"])}"/>` +
		`<path d="M60,144L50,168L62,168L56,190L80,160L68,160L74,144Z" fill="${lin(["#fffbd0", "#ffd020"])}"/>`,

	mg_meteor: () =>
		[
			[70, 186, 1.2, "#ff9ad8"],
			[150, 150, 1, "#b49aff"],
			[96, 88, 0.8, "#9ad8ff"],
			[196, 70, 0.7, "#ffd89a"],
			[192, 214, 0.6, "#ff9ad8"],
		]
			.map(([x, y, s, c]) =>
				T(
					`translate(${x} ${y}) scale(${s}) rotate(-38)`,
					`<path d="M-10,-14L10,-14L6,-110L-6,-110Z" stroke="none" fill="${lin([c, "#ffffff00"])}" opacity=".8"/>` +
						`<path d="M0,-24L16,-6L10,22L-10,22L-16,-6Z" fill="${lin(["#ffffff", c, "#40307a"], 0, 0, 1, 1)}"/>` +
						line("M0,-24L0,22M-16,-6L0,4L16,-6", "#ffffff", 2),
				),
			)
			.join("") +
		star(40, 50, 12) +
		star(226, 140, 10) +
		star(120, 230, 9),

	mg_inferno: () =>
		glow(128, 90, 120, "#ff6010", 0.55) +
		`<path d="M16,248L96,120L160,120L240,248Z" fill="${lin(["#5a3a2a", "#2a1810"])}"/>` +
		`<path d="M96,120L160,120L154,132L102,132Z" fill="#ff8020"/>` +
		`<path d="M118,130L110,170L98,186L106,210L92,248" fill="none" stroke="#ff6a10" stroke-width="10"/>` +
		`<path d="M146,130L156,176L172,196L166,248" fill="none" stroke="#ff6a10" stroke-width="9"/>` +
		blob(
			`<path d="M128,120C96,110 80,80 98,60C92,36 116,24 128,8C140,24 164,36 158,60C176,80 160,110 128,120Z"/><circle cx="66" cy="62" r="13"/><circle cx="194" cy="50" r="11"/><circle cx="40" cy="110" r="8"/><circle cx="218" cy="104" r="9"/>`,
			lin(["#fff4a0", "#ffa020", "#e02a08"]),
			7,
		) +
		`<path d="M128,104C112,96 106,80 116,68C114,54 124,46 128,36C132,46 142,54 140,68C150,80 144,96 128,104Z" stroke="none" fill="#fff8c0"/>`,

	mg_blizzard: () =>
		cloud(
			[
				[76, 76, 36],
				[128, 58, 48],
				[184, 74, 38],
				[104, 96, 34],
				[160, 98, 36],
			],
			lin(["#ffffff", "#b8d4ee"]),
		) +
		[
			[70, 150],
			[118, 140],
			[166, 150],
			[94, 196],
			[146, 190],
			[196, 196],
			[50, 222],
		]
			.map(([x, y]) =>
				T(
					`translate(${x} ${y}) rotate(20)`,
					`<path d="M0,-24L7,0L0,14L-7,0Z" fill="${lin(["#ffffff", "#7ac8f0"])}"/>`,
				),
			)
			.join("") +
		line(
			"M216,140V170M201,155H231M205,144L227,166M227,144L205,166",
			"#ffffff",
			4,
		) +
		line("M36,140V160M26,150H46", "#ffffff", 3) +
		line("M120,236V252M112,244H128", "#ffffff", 3),

	// ───── 僧侶 ─────
	pr_light: () =>
		glow(128, 120, 120, "#a0ffb0", 0.45) +
		`<path d="M28,186L38,222Q128,250 218,222L228,186Z" fill="${lin(["#c8c0b0", "#7a7062"])}"/>` +
		`<ellipse cx="128" cy="186" rx="100" ry="22" fill="${lin(["#bff4ff", "#40a8d8"])}"/>` +
		`<rect x="114" y="118" width="28" height="70" fill="${lin(["#d8d0c0", "#8a8072"], 0, 0, 1, 0)}"/>` +
		`<path d="M78,116Q128,154 178,116Z" fill="#a8a090"/>` +
		`<ellipse cx="128" cy="116" rx="50" ry="11" fill="${lin(["#d8faff", "#60c0e8"])}"/>` +
		line("M128,104Q88,64 58,176", "#9ae4ff", 6) +
		line("M128,104Q168,64 198,176", "#9ae4ff", 6) +
		line("M128,104V60", "#c8f4ff", 7) +
		`<circle cx="128" cy="54" r="8" fill="#e8fcff"/>` +
		star(60, 60, 16, "#fff6b0") +
		star(206, 52, 12, "#d8ffd0") +
		star(214, 150, 9, "#fff6b0") +
		star(44, 140, 8, "#d8ffd0"),

	pr_holyshield: () =>
		glow(128, 128, 120, "#ffe890", 0.4) +
		`<path d="M128,18L216,44C218,140 184,204 128,240C72,204 38,140 40,44Z" fill="#d8b050"/>` +
		`<path d="M128,34L200,56C200,136 172,188 128,220C84,188 56,136 56,56Z" stroke="#8a6820" stroke-width="3" fill="${lin(["#e8f0ff", "#90a8d0", "#5a6e98"])}"/>` +
		`<ellipse cx="102" cy="108" rx="16" ry="20" fill="#ffffff"/><ellipse cx="154" cy="108" rx="16" ry="20" fill="#ffffff"/>` +
		`<circle cx="106" cy="112" r="8" stroke="none" fill="#2a3a6a"/><circle cx="150" cy="112" r="8" stroke="none" fill="#2a3a6a"/>` +
		`<circle cx="109" cy="108" r="3" stroke="none" fill="#fff"/><circle cx="153" cy="108" r="3" stroke="none" fill="#fff"/>` +
		`<path d="M84,86L118,94M172,86L138,94" fill="none" stroke="${O}" stroke-width="5"/>` +
		`<path d="M104,156Q128,174 152,156" fill="none" stroke="${O}" stroke-width="5"/>` +
		[
			[128, 26],
			[52, 52],
			[204, 52],
			[128, 230],
		]
			.map(
				([x, y]) =>
					`<circle cx="${x}" cy="${y}" r="5" fill="#fff4c0" stroke-width="2"/>`,
			)
			.join(""),

	pr_purify: () =>
		glow(128, 104, 110, "#bfe8ff", 0.5) +
		`<rect x="116" y="176" width="24" height="64" rx="8" fill="${lin(["#e8c060", "#9a7020"], 0, 0, 1, 0)}"/>` +
		`<circle cx="128" cy="244" r="9" fill="#d8b050"/>` +
		`<ellipse cx="128" cy="100" rx="72" ry="86" fill="${lin(["#ffe48a", "#b0801c"])}"/>` +
		`<ellipse cx="128" cy="100" rx="56" ry="70" fill="${lin(["#f4fcff", "#9ac8e8", "#5a88b8"], 0, 0, 1, 1)}"/>` +
		`<circle cx="128" cy="100" r="38" fill="none" stroke="#3a7ad8" stroke-width="3"/>` +
		`<path d="M128,62L161,119H95ZM128,138L95,81H161Z" fill="none" stroke="#3a7ad8" stroke-width="3"/>` +
		line("M90,60L104,48M98,70L120,50", "#ffffff", 5) +
		`<circle cx="128" cy="14" r="8" fill="#d8b050"/><circle cx="56" cy="100" r="7" fill="#c03040"/><circle cx="200" cy="100" r="7" fill="#c03040"/>` +
		star(216, 40, 14, "#ffffff") +
		star(40, 200, 10, "#d8f0ff"),

	pr_bless: () => {
		const wing =
			`<path d="M120,130C96,70 52,40 14,52C28,64 30,74 24,86C40,88 46,98 38,110C56,110 62,122 54,134C74,132 90,138 120,144Z" fill="${lin(["#ffffff", "#d8e4f4"])}"/>` +
			line(
				"M114,128C90,96 64,78 36,68M110,136C86,116 66,104 44,100M106,140C88,132 76,128 60,128",
				"#b8c8e0",
				3,
			);
		return (
			glow(128, 130, 120, "#ffb0d8", 0.45) +
			wing +
			T("translate(256 0) scale(-1 1)", wing) +
			`<path d="M128,206C84,172 86,130 110,128C122,127 128,138 128,146C128,138 134,127 146,128C170,130 172,172 128,206Z" fill="${lin(["#ffb0c8", "#ff4080", "#c01858"])}"/>` +
			`<ellipse cx="112" cy="146" rx="7" ry="10" stroke="none" fill="#fff" opacity=".7"/>` +
			`<path d="M60,190Q66,178 76,184Q70,196 60,190Z" fill="#ffffff"/>` +
			`<path d="M196,206Q204,194 212,202Q204,214 196,206Z" fill="#ffffff"/>` +
			star(128, 40, 18, "#fff6c0") +
			star(40, 160, 9, "#ffe0f0") +
			star(220, 160, 9, "#ffe0f0")
		);
	},

	pr_judgement: () =>
		glow(128, 60, 100, "#fff080", 0.45) +
		`<path d="M128,8L138,28L138,190L118,190L118,28Z" fill="${lin(["#8a90a8", "#f4f6fc", "#8a90a8"], 0, 0, 1, 0)}"/>` +
		`<rect x="96" y="190" width="64" height="12" rx="4" fill="#d8b050"/>` +
		`<path d="M80,236L96,202H160L176,236Z" fill="${lin(["#ffe48a", "#a07818"])}"/>` +
		`<rect x="30" y="62" width="196" height="12" rx="6" fill="${lin(["#ffe48a", "#a07818"])}"/>` +
		`<circle cx="128" cy="68" r="12" fill="#ffe48a"/>` +
		line(
			"M40,74L18,150M40,74L62,150M216,74L194,150M216,74L238,150",
			"#7a5810",
			3,
		) +
		`<path d="M10,150H70Q66,176 40,176Q14,176 10,150Z" fill="${lin(["#ffe48a", "#a07818"])}"/>` +
		`<path d="M186,150H246Q242,176 216,176Q190,176 186,150Z" fill="${lin(["#ffe48a", "#a07818"])}"/>` +
		`<path d="M60,4L46,30L56,30L44,52L72,22L60,22L68,4Z" fill="#fff6a0"/>` +
		`<path d="M196,4L184,28L194,28L184,48L208,20L196,20L204,4Z" fill="#fff6a0"/>`,

	pr_doom: () =>
		`<circle cx="128" cy="150" r="104" stroke="none" fill="${rad([
			["#ff8a30", 0.8],
			["#c03050", 0.45],
			["#401040", 0],
		])}"/>` +
		[0, 1, 2, 3, 4, 5, 6, 7]
			.map((i) => {
				const a = ((i - 3.5) * 22 * Math.PI) / 180;
				return line(
					`M${128 + Math.sin(a) * 92},${150 - Math.cos(a) * 92}L${128 + Math.sin(a) * 126},${150 - Math.cos(a) * 126}`,
					"#ffb060",
					6,
				);
			})
			.join("") +
		`<rect x="40" y="16" width="176" height="14" rx="4" fill="#4a3020"/>` +
		`<path d="M116,30V48H140V30" fill="none" stroke="${O}" stroke-width="10"/><path d="M116,30V48H140V30" fill="none" stroke="#7a5a2a" stroke-width="5"/>` +
		`<path d="M128,48C96,48 84,72 82,106C80,156 68,184 44,200L212,200C188,184 176,156 174,106C172,72 160,48 128,48Z" fill="${lin(["#c89a50", "#8a5a24", "#4a2a10"], 0, 0, 1, 0)}"/>` +
		`<ellipse cx="128" cy="200" rx="84" ry="14" fill="#5a3416"/>` +
		line("M90,150H166M84,168H172", "#d8b070", 3) +
		`<path d="M150,64L140,92L156,110L142,140L152,160" fill="none" stroke="${O}" stroke-width="4"/>` +
		`<circle cx="128" cy="222" r="14" fill="#5a3416"/>`,

	// ───── 武闘家 ─────
	bt_jab: () =>
		line("M14,100H70M24,130H64M10,160H62M30,190H70", "#ffe0a0", 7) +
		T("translate(148 132) rotate(-90) scale(1.25)", fist()) +
		star(226, 70, 16, "#fff4c0") +
		star(232, 196, 12, "#fff4c0"),

	bt_focus: () =>
		blob(
			`<path d="M128,250C60,240 30,190 44,140C50,170 64,180 72,176C56,140 64,90 92,62C92,96 104,110 112,110C104,70 118,30 128,8C138,30 152,70 144,110C152,110 164,96 164,62C192,90 200,140 184,176C192,180 206,170 212,140C226,190 196,240 128,250Z"/>`,
			lin(["#ffe080", "#ff6020", "#c01010"]),
			7,
		) +
		`<path d="M60,138Q128,112 196,138L194,166Q128,142 62,166Z" fill="#f4f0e8"/>` +
		`<circle cx="128" cy="140" r="16" fill="#d81818"/>` +
		tube("M188,150Q214,170 220,206", "#f4f0e8", 10, 7) +
		tube("M192,148Q226,150 240,176", "#f4f0e8", 10, 7) +
		T(
			"translate(84 204)",
			`<path d="M-30,-8Q-8,-8 -8,-30M8,-30Q8,-8 30,-8M30,8Q8,8 8,30M-8,30Q-8,8 -30,8" fill="none" stroke="${O}" stroke-width="14"/>` +
				`<path d="M-30,-8Q-8,-8 -8,-30M8,-30Q8,-8 30,-8M30,8Q8,8 8,30M-8,30Q-8,8 -30,8" fill="none" stroke="#ff3030" stroke-width="7"/>`,
		),

	bt_kick: () =>
		line("M40,200A96,96 0 0 1 60,60", "#c8f0ff", 10) +
		line("M70,230A110,110 0 0 1 30,110", "#e8faff", 6) +
		line("M200,40A96,96 0 0 1 226,170", "#c8f0ff", 8) +
		`<path d="M20,56L130,104L122,150L12,96Z" fill="${lin(["#4a6ad0", "#22348a"])}"/>` +
		line("M30,68L120,110", "#6a8ae8", 4) +
		`<rect x="118" y="104" width="22" height="48" rx="4" fill="#f4efe4" transform="rotate(10 129 128)"/>` +
		`<path d="M136,104L204,96Q234,98 236,118Q236,138 206,142L136,150Z" fill="#2a2026"/>` +
		`<path d="M136,146L206,140Q232,138 236,124L238,134Q236,152 206,154L136,158Z" fill="#f4efe4"/>` +
		star(232, 70, 16, "#fff4c0") +
		star(220, 200, 10, "#fff4c0"),

	bt_finisher: () =>
		blob(
			`<path d="M128,30L150,86L210,60L176,112L240,128L178,146L212,200L152,172L128,232L104,172L44,200L78,146L16,128L80,112L46,60L106,86Z"/>`,
			rad(["#fffbe0", "#ffd040", "#ff7020"]),
			6,
		) +
		[
			[128, 64, 0.42, 0],
			[200, 120, 0.42, 70],
			[60, 112, 0.42, -70],
			[90, 196, 0.42, -150],
			[170, 196, 0.42, 150],
			[128, 132, 0.55, 0],
		]
			.map(([x, y, s, r]) =>
				T(`translate(${x} ${y}) rotate(${r}) scale(${s})`, fist()),
			)
			.join(""),

	t_ki: () =>
		glow(128, 128, 124, "#40d0ff", 0.6) +
		`<circle cx="128" cy="128" r="70" fill="${rad(["#ffffff", "#a8ecff", "#2a90e0"], 0.42, 0.4)}"/>` +
		line("M128,78A50,50 0 1 1 82,140", "#ffffff", 6) +
		line("M128,104A24,24 0 1 1 106,136", "#ffffff", 5) +
		line("M20,128H44M212,128H236M128,20V44M128,212V236", "#bff4ff", 6) +
		line(
			"M52,52L68,68M188,188L204,204M204,52L188,68M52,204L68,188",
			"#bff4ff",
			5,
		),

	t_palm: () => {
		const fingers = [
			[-36, -40, -44, -96],
			[-12, -48, -14, -112],
			[12, -48, 14, -114],
			[36, -40, 42, -100],
		]
			.map(
				([x1, y1, x2, y2]) =>
					`<path d="M${x1},${y1}L${x2},${y2}" stroke-width="22"/>`,
			)
			.join("");
		return (
			`<circle cx="128" cy="130" r="112" fill="none" stroke="#ffe080" stroke-width="5" opacity=".7"/>` +
			`<circle cx="128" cy="130" r="92" fill="none" stroke="#ffd040" stroke-width="7" opacity=".85"/>` +
			T(
				"translate(128 178)",
				`<g stroke="${O}" stroke-width="30" stroke-linecap="round">${fingers.replaceAll('stroke-width="22"', "")}</g>` +
					`<path d="M-48,-30L-84,-62" stroke="${O}" stroke-width="30"/>` +
					`<rect x="-54" y="-56" width="108" height="104" rx="34" stroke-width="8" fill="${SKIN}"/>` +
					`<g stroke="${SKIN}" stroke-linecap="round">${fingers}</g>` +
					`<path d="M-48,-30L-84,-62" stroke="${SKIN}" stroke-width="22"/>` +
					line("M-26,-16Q0,4 26,-12M-30,10Q0,24 30,6", SKIN_D, 3) +
					`<rect x="-40" y="46" width="80" height="30" rx="6" fill="#f4efe4"/>`,
			)
		);
	},

	t_breath: () =>
		glow(128, 128, 116, "#a0ffc0", 0.4) +
		tube(
			"M30,190C60,120 150,220 190,140C220,80 160,50 130,90",
			"#c8f8d8",
			12,
			7,
		) +
		tube("M50,90C90,40 170,60 200,100", "#a8f0c0", 9, 6) +
		tube("M90,230C140,230 210,210 226,160", "#a8f0c0", 9, 6) +
		`<path d="M64,56Q84,36 100,52Q82,72 64,56Z" fill="#6ac050"/>` +
		`<path d="M196,190Q218,178 226,196Q206,210 196,190Z" fill="#6ac050"/>` +
		`<path d="M150,120Q166,104 180,116Q166,132 150,120Z" fill="#8ad060"/>` +
		star(40, 140, 12, "#f0fff0") +
		star(214, 50, 10, "#f0fff0"),

	// ───── 魔剣士 ─────
	mk_spark: () =>
		glow(128, 150, 110, "#ff7020", 0.35) +
		`<path d="M84,96L64,40L104,80Z" fill="#efe2c4"/><path d="M172,96L192,40L152,80Z" fill="#efe2c4"/>` +
		`<path d="M72,130L22,104L68,154Z" fill="#d84030"/><path d="M184,130L234,104L188,154Z" fill="#d84030"/>` +
		`<circle cx="128" cy="150" r="64" fill="${rad(["#ff8a6a", "#d83828", "#8a1810"], 0.4, 0.35)}"/>` +
		`<ellipse cx="104" cy="140" rx="13" ry="15" fill="#fff6a0"/><ellipse cx="152" cy="140" rx="13" ry="15" fill="#fff6a0"/>` +
		`<ellipse cx="106" cy="142" rx="4" ry="9" stroke="none" fill="${O}"/><ellipse cx="150" cy="142" rx="4" ry="9" stroke="none" fill="${O}"/>` +
		`<path d="M92,176Q128,206 164,176Z" fill="#5a0a10"/>` +
		`<path d="M100,178L108,192L114,182L124,194L132,182L142,194L148,182L156,178Z" stroke="none" fill="#ffffff"/>` +
		`<path d="M210,30L222,10L226,32L246,24L232,42L252,52L228,54L232,76L216,58L200,72L204,50L184,44L206,38Z" fill="${lin(["#fff8c0", "#ffa020"])}" stroke-width="4"/>`,

	mk_offering: () =>
		glow(128, 70, 110, "#b060ff", 0.45) +
		`<path d="M92,236H164L152,214H104Z" fill="#3a3040"/>` +
		`<rect x="122" y="130" width="12" height="86" fill="#4a4050"/>` +
		tube("M50,120Q50,156 128,156Q206,156 206,120", "#4a4050", 8, 6) +
		[
			[50, 120, 60],
			[128, 108, 76],
			[206, 120, 60],
		]
			.map(
				([x, y, h]) =>
					`<rect x="${x - 18}" y="${y}" width="36" height="10" rx="3" fill="#5a5060"/>` +
					`<rect x="${x - 12}" y="${y - h}" width="24" height="${h}" fill="${lin(["#f4ecf4", "#c8b8d0"], 0, 0, 1, 0)}"/>` +
					`<path d="M${x - 12},${y - h + 4}Q${x - 18},${y - h + 26} ${x - 12},${y - h + 30}" fill="none" stroke="#f4ecf4" stroke-width="6"/>` +
					`<path d="M${x},${y - h - 44}C${x + 14},${y - h - 22} ${x + 14},${y - h - 6} ${x},${y - h - 4}C${x - 14},${y - h - 6} ${x - 14},${y - h - 22} ${x},${y - h - 44}Z" fill="${lin(["#f8e0ff", "#b050ff", "#5a10a0"])}"/>`,
			)
			.join(""),

	mk_bats: () =>
		glow(128, 128, 110, "#c01030", 0.35) +
		T("translate(64 72) scale(0.8)", bat()) +
		T("translate(200 96) scale(0.7) rotate(15)", bat()) +
		T("translate(124 150) scale(1.35)", bat()) +
		`<path d="M188,176C200,194 204,204 204,212A16,16 0 0 1 172,212C172,204 176,194 188,176Z" fill="${lin(["#ff5060", "#a00818"])}"/>`,

	mk_howl: () =>
		`<circle cx="148" cy="100" r="86" fill="${rad(["#fffbe0", "#ffe890", "#d8b040"], 0.42, 0.4)}"/>` +
		`<circle cx="120" cy="70" r="14" stroke="none" fill="#e8c860"/><circle cx="182" cy="120" r="18" stroke="none" fill="#e8c860"/><circle cx="150" cy="150" r="9" stroke="none" fill="#e8c860"/>` +
		`<path d="M40,252L74,196L132,184L200,190L232,252Z" fill="#2a2234"/>` +
		`<path stroke="none" fill="${O}" d="M96,196L92,160C88,138 92,116 104,104L96,72L110,88L114,64L122,90C134,82 146,70 160,50L170,56C162,72 154,86 144,98C150,112 150,136 158,156C166,174 176,186 190,192C176,198 154,198 142,194L132,198Z"/>`,

	mk_gate: () =>
		glow(128, 140, 110, "#9a40ff", 0.4) +
		`<path d="M30,248V110Q30,22 128,22Q226,22 226,110V248Z" fill="${lin(["#5a5466", "#2a2632"])}"/>` +
		`<path d="M54,248V116Q54,46 128,46Q202,46 202,116V248Z" fill="#2a1a3a"/>` +
		`<path d="M60,248V118Q60,54 124,52V248Z" fill="${lin(["#3a2a2a", "#1e1418"], 0, 0, 1, 0)}"/>` +
		`<path d="M196,248V118Q196,54 132,52V248Z" fill="${lin(["#1e1418", "#3a2a2a"], 0, 0, 1, 0)}"/>` +
		`<rect x="124" y="52" width="8" height="196" stroke="none" fill="#d080ff"/>` +
		line("M64,110H120M64,180H120M136,110H192M136,180H192", "#5a4a50", 4) +
		[90, 150, 210]
			.map(
				(y) =>
					`<circle cx="80" cy="${y}" r="5" fill="#8a7a80"/><circle cx="176" cy="${y}" r="5" fill="#8a7a80"/>`,
			)
			.join("") +
		`<circle cx="128" cy="30" r="20" fill="#e8e0d0"/><circle cx="121" cy="28" r="5" stroke="none" fill="#a040ff"/><circle cx="135" cy="28" r="5" stroke="none" fill="#a040ff"/>` +
		`<rect x="118" y="42" width="20" height="8" fill="#e8e0d0"/>`,

	// ───── 商人 ─────
	mc_feed: () =>
		`<path d="M108,250L114,150L94,120L110,124L124,150L134,116L146,120L140,150L148,250Z" fill="${lin(["#8a5a32", "#5a3418"], 0, 0, 1, 0)}"/>` +
		cloud(
			[
				[70, 96, 46],
				[128, 66, 58],
				[188, 94, 46],
				[100, 130, 40],
				[160, 130, 42],
			],
			lin(["#9ae070", "#3a9040"]),
		) +
		[
			[78, 140],
			[176, 146],
			[130, 112],
		]
			.map(([x, y]) =>
				T(
					`translate(${x} ${y}) rotate(-30)`,
					`<rect x="-30" y="-4" width="20" height="8" rx="3" fill="#f4ecdc"/><circle cx="-32" cy="-5" r="5" fill="#f4ecdc"/><circle cx="-32" cy="5" r="5" fill="#f4ecdc"/>` +
						`<ellipse cx="6" cy="0" rx="24" ry="17" fill="${rad(["#e08050", "#a83a20", "#6a1a0c"], 0.4, 0.35)}"/>` +
						`<ellipse cx="0" cy="-6" rx="8" ry="4" stroke="none" fill="#ffc090"/>`,
				),
			)
			.join("") +
		`<circle cx="96" cy="60" r="11" fill="#e83030"/><circle cx="186" cy="64" r="11" fill="#e83030"/><circle cx="56" cy="104" r="10" fill="#ffb020"/>`,

	mc_scale: () =>
		`<circle cx="128" cy="18" r="10" fill="none" stroke="${O}" stroke-width="10"/><circle cx="128" cy="18" r="10" fill="none" stroke="#b87a40" stroke-width="5"/>` +
		`<rect x="124" y="26" width="8" height="34" fill="#8a5a2a"/>` +
		`<path d="M40,66L216,58L216,68L40,76Z" fill="${lin(["#e8a060", "#9a5a20"])}"/>` +
		`<path d="M128,56L120,74H136Z" fill="#b87a40"/>` +
		line(
			"M44,72L20,140M44,72L68,140M212,64L188,128M212,64L236,128",
			"#6a4010",
			3,
		) +
		`<path d="M12,140H76Q72,166 44,166Q16,166 12,140Z" fill="${lin(["#e8a060", "#9a5a20"])}"/>` +
		`<path d="M180,128H244Q240,154 212,154Q184,154 180,128Z" fill="${lin(["#e8a060", "#9a5a20"])}"/>` +
		coin(30, 130, 10) +
		coin(50, 128, 10) +
		coin(40, 116, 10) +
		`<path d="M204,128L204,112L200,108H224L220,112L220,128Z" fill="#8ad0ff"/>` +
		`<path d="M100,250Q70,250 74,212Q78,184 104,178L96,166H160L152,178Q178,184 182,212Q186,250 156,250Z" fill="${lin(["#c8a070", "#7a5428"])}"/>` +
		`<path d="M100,178H156" stroke-width="6"/>` +
		`<text x="128" y="230" text-anchor="middle" font-size="36" font-weight="bold" stroke="none" fill="#ffe680" font-family="serif">G</text>` +
		coin(66, 238, 12) +
		coin(196, 236, 13),

	t_salve: () =>
		`<ellipse cx="128" cy="236" rx="80" ry="12" stroke="none" fill="#000" opacity=".25"/>` +
		`<path d="M88,96Q40,120 44,176Q50,236 128,238Q206,236 212,176Q216,120 168,96Z" fill="${lin(["#e09a60", "#a8582c", "#6a3014"], 0, 0, 1, 1)}"/>` +
		line("M54,160Q128,186 202,160", "#f4d0a0", 4) +
		`<path d="M84,70Q128,52 172,70L168,100Q128,112 88,100Z" fill="${lin(["#f4ecd8", "#c8b890"])}"/>` +
		tube("M86,94Q128,106 170,94", "#c83828", 5, 5) +
		`<path d="M88,92Q60,96 52,118Q74,112 88,100" fill="#c83828"/>` +
		`<path d="M150,100C158,118 160,130 156,138A8,8 0 0 1 142,134C142,124 146,114 150,100Z" fill="#7ad860"/>` +
		`<path d="M180,40Q210,14 236,30Q216,62 180,40Z" fill="#6ac050"/>` +
		line("M184,40Q210,30 228,32", "#3a8030", 3) +
		star(54, 54, 14, "#e0ffd0"),

	t_anvil: () =>
		`<path d="M60,236L84,196H172L196,236Z" fill="#3a3a48"/>` +
		`<rect x="96" y="150" width="64" height="50" fill="${lin(["#5a5a6a", "#2e2e3a"], 0, 0, 1, 0)}"/>` +
		`<path d="M20,110Q60,110 70,104H216V130Q200,152 160,152H96Q72,150 60,136Q40,126 20,110Z" fill="${lin(["#9a9ab0", "#4a4a5c"])}"/>` +
		line("M72,108H212", "#c8c8dc", 4) +
		T(
			"rotate(-35 150 70)",
			`<rect x="146" y="40" width="14" height="110" rx="4" fill="#8a5a32"/><rect x="120" y="22" width="66" height="34" rx="6" fill="${lin(["#b8b8c8", "#5a5a6c"])}"/>`,
		) +
		star(80, 80, 18, "#ffd040") +
		star(56, 60, 9, "#ffa020") +
		star(110, 62, 10, "#fff0a0"),

	t_firefruit: () =>
		glow(128, 140, 120, "#ff5010", 0.5) +
		`<path d="M128,72C134,46 150,30 172,20C162,38 152,56 140,76Z" fill="${lin(["#ffe060", "#ff4010"])}"/>` +
		`<path d="M124,74C110,52 92,46 70,48C84,62 100,70 118,80Z" fill="#5ab040"/>` +
		`<circle cx="128" cy="150" r="80" fill="${rad(["#ffb070", "#ff3a20", "#9a0c0c"], 0.38, 0.35)}"/>` +
		`<path d="M118,74L128,86L138,74L134,88H122Z" fill="#7a2a10"/>` +
		`<ellipse cx="96" cy="118" rx="16" ry="24" transform="rotate(30 96 118)" stroke="none" fill="#fff" opacity=".45"/>` +
		`<path d="M120,180C128,160 150,160 150,180C150,196 136,206 128,214C118,206 110,198 120,180Z" stroke="none" fill="#ffd060" opacity=".85"/>` +
		`<path d="M150,96C150,70 168,58 176,34C184,52 200,62 196,86C194,104 180,112 168,110C158,108 150,104 150,96Z" fill="${lin(["#fff4a0", "#ff9020", "#e03010"])}"/>` +
		`<path d="M164,98C162,84 172,76 176,64C180,76 188,82 186,94C184,102 170,104 164,98Z" stroke="none" fill="#fff8d0"/>`,

	t_bell: () =>
		glow(128, 128, 120, "#ffe080", 0.45) +
		tube("M128,20Q128,40 128,60", "#d02828", 10, 7) +
		tube("M128,28Q90,30 80,60", "#d02828", 8, 6) +
		tube("M128,28Q166,30 176,60", "#d02828", 8, 6) +
		`<path d="M70,60L90,78L74,88Z" fill="#d02828"/><path d="M186,60L166,78L182,88Z" fill="#d02828"/>` +
		`<circle cx="128" cy="142" r="78" fill="${rad(["#fff6c0", "#f0c030", "#a06a10"], 0.36, 0.32)}"/>` +
		line("M52,130Q128,150 204,130", "#a06a10", 4) +
		`<circle cx="128" cy="178" r="10" stroke="none" fill="${O}"/>` +
		`<rect x="124" y="178" width="8" height="40" stroke="none" fill="${O}"/>` +
		`<circle cx="108" cy="110" r="10" stroke="none" fill="#fff" opacity=".7"/>` +
		star(40, 60, 14, "#ffffff") +
		star(222, 200, 12, "#fff6c0"),

	// ───── 盗賊 ─────
	th_trap: () =>
		`<ellipse cx="128" cy="206" rx="104" ry="26" fill="${lin(["#7a7480", "#3a3640"])}"/>` +
		`<circle cx="128" cy="204" r="16" fill="#5a5460"/>` +
		`<path d="M36,204Q30,70 128,56Q226,70 220,204" fill="none" stroke="${O}" stroke-width="22"/>` +
		`<path d="M36,204Q30,70 128,56Q226,70 220,204" fill="none" stroke="#8a8494" stroke-width="12"/>` +
		[...Array(9)]
			.map((_, i) => {
				const t = (i + 1) / 10;
				const x = (1 - t) ** 2 * 36 + 2 * (1 - t) * t * 128 + t * t * 220;
				const y = (1 - t) ** 2 * 204 + 2 * (1 - t) * t * 50 + t * t * 204;
				const nx = 128 - x;
				const ny = 150 - y;
				const l = Math.hypot(nx, ny);
				return `<path d="M${x - 9},${y}L${x + (nx / l) * 24},${y + (ny / l) * 24}L${x + 9},${y}Z" fill="#e8e4f0" stroke-width="3"/>`;
			})
			.join("") +
		`<path d="M50,212Q128,250 206,212" fill="none" stroke="${O}" stroke-width="20"/>` +
		`<path d="M50,212Q128,250 206,212" fill="none" stroke="#a8a2b4" stroke-width="10"/>` +
		[...Array(4)]
			.map(
				(_, i) =>
					`<ellipse cx="${226 + i * 8}" cy="${226 + i * 6}" rx="7" ry="4" fill="none" stroke="#8a8494" stroke-width="4"/>`,
			)
			.join(""),

	th_hand: () => {
		const shapes =
			`<path d="M10,250L60,170L120,190L70,256Z"/>` +
			`<circle cx="104" cy="150" r="44"/>` +
			`<path d="M84,118L60,48" stroke-width="24" stroke-linecap="round"/>` +
			`<path d="M108,110L104,32" stroke-width="24" stroke-linecap="round"/>` +
			`<path d="M128,118L148,44" stroke-width="22" stroke-linecap="round"/>` +
			`<path d="M142,138L184,84" stroke-width="20" stroke-linecap="round"/>` +
			`<path d="M70,160L30,128" stroke-width="22" stroke-linecap="round"/>`;
		return (
			glow(150, 60, 70, "#ffe060", 0.5) +
			coin(176, 50, 24) +
			`<g stroke="${O}" fill="${O}" stroke-width="8">${shapes.replace(/stroke-width="(\d+)"/g, (_, w) => `stroke-width="${+w + 8}"`)}</g>` +
			`<g stroke="#5a3a8a" fill="${lin(["#8a68c8", "#3a2060"])}">${shapes.replace(/<path d="M(10|84|108|128|142|70)/g, (m) => m)}</g>` +
			`<g stroke="#7a5ab8" fill="none">${shapes.replace(/<circle[^>]*>|<path d="M10[^>]*>/g, "").replace(/stroke-width="(\d+)"/g, (_, w) => `stroke-width="${+w - 8}"`)}</g>` +
			line("M20,200Q40,214 30,236M44,216Q54,230 50,248", "#b8a0e8", 4) +
			star(220, 100, 10, "#fff6c0")
		);
	},

	t_knife: () =>
		T(
			"rotate(-40 128 128)",
			`<path d="M128,40C150,70 150,120 140,160H116C120,120 116,80 128,40Z" fill="${lin(["#f0f4fc", "#8a92a8"], 0, 0, 1, 0)}"/>` +
				line("M130,60C140,90 140,120 134,150", "#ffffff", 3) +
				`<rect x="98" y="158" width="60" height="12" rx="5" fill="#d8b050"/>` +
				`<rect x="119" y="170" width="18" height="50" rx="6" fill="${lin(["#7a4ab0", "#3a1a60"], 0, 0, 1, 0)}"/>` +
				`<circle cx="128" cy="226" r="9" fill="#d8b050"/>`,
		) +
		coin(196, 196, 22) +
		coin(214, 168, 16) +
		star(52, 56, 14, "#ffffff"),

	// ───── 占い師 ─────
	as_crystal: () =>
		glow(128, 108, 120, "#a040ff", 0.55) +
		`<circle cx="128" cy="108" r="74" fill="${rad(["#6a4a8a", "#2a1a3a", "#0a0610"], 0.38, 0.32)}"/>` +
		line(
			"M90,120Q110,70 150,90Q180,110 160,140Q140,160 120,140",
			"#c080ff",
			4,
		) +
		`<circle cx="130" cy="112" r="10" stroke="none" fill="#e0b0ff"/>` +
		`<ellipse cx="96" cy="72" rx="18" ry="10" transform="rotate(-35 96 72)" stroke="none" fill="#fff" opacity=".6"/>` +
		`<path d="M68,190Q60,170 80,168L176,168Q196,170 188,190L200,232H56Z" fill="${lin(["#ffe48a", "#a07818"])}"/>` +
		`<path d="M70,176Q60,150 78,144L92,160ZM186,176Q196,150 178,144L164,160Z" fill="#d8b050"/>` +
		`<rect x="46" y="226" width="164" height="16" rx="5" fill="#6a4a20"/>` +
		star(214, 46, 14, "#f0d0ff") +
		star(40, 120, 10, "#f0d0ff"),

	as_fate: () =>
		T(
			"rotate(-14 128 128)",
			`<rect x="40" y="30" width="110" height="160" rx="10" fill="${lin(["#3a2a6a", "#1a1040"])}"/><rect x="52" y="42" width="86" height="136" rx="6" fill="none" stroke="#d8b050" stroke-width="3"/>`,
		) +
		`<circle cx="140" cy="140" r="92" fill="${lin(["#ffe48a", "#a07818"])}"/>` +
		`<circle cx="140" cy="140" r="76" fill="${rad(["#fffaf0", "#efe0c0"])}"/>` +
		[0, 1, 2, 3, 4, 5, 6, 7]
			.map((i) => {
				const a = (i * Math.PI) / 4;
				const r = i % 2 ? 50 : 68;
				return `<path stroke="none" fill="${i % 2 ? "#b8a070" : "#6a5030"}" d="M140,140L${140 + Math.cos(a - 0.18) * 16},${140 + Math.sin(a - 0.18) * 16}L${140 + Math.cos(a) * r},${140 + Math.sin(a) * r}L${140 + Math.cos(a + 0.18) * 16},${140 + Math.sin(a + 0.18) * 16}Z"/>`;
			})
			.join("") +
		T(
			"rotate(35 140 140)",
			`<path d="M140,76L152,140H128Z" fill="#d82828" stroke-width="3"/><path d="M140,204L152,140H128Z" fill="#2a5ad8" stroke-width="3"/>`,
		) +
		`<circle cx="140" cy="140" r="8" fill="#d8b050" stroke-width="3"/>` +
		`<circle cx="140" cy="44" r="10" fill="#d8b050"/>` +
		star(222, 40, 14),

	as_omen: () =>
		`<path stroke="none" fill="${rad([
			["#ff2040", 0.9],
			["#a01040", 0.5],
			["#400020", 0],
		])}" d="M128,4L150,96L244,96L168,150L196,244L128,186L60,244L88,150L12,96L106,96Z"/>` +
		`<path d="M20,128Q128,20 236,128Q128,236 20,128Z" fill="${lin(["#fff0f0", "#d8b8c0"])}"/>` +
		`<circle cx="128" cy="128" r="48" fill="${rad(["#ff8080", "#c01020", "#5a0010"])}"/>` +
		`<path stroke="none" fill="${O}" d="M128,96L136,118L158,118L140,132L147,154L128,141L109,154L116,132L98,118L120,118Z"/>` +
		`<circle cx="110" cy="108" r="8" stroke="none" fill="#fff" opacity=".7"/>` +
		`<path d="M20,128Q128,20 236,128" fill="none" stroke="${O}" stroke-width="8"/>` +
		line(
			"M40,98L28,82M72,72L64,52M110,58L106,38M150,58L154,38M188,72L196,52M218,98L230,82",
			O,
			5,
		),

	as_collapse: () =>
		line(
			"M60,10L80,56M120,4L128,48M176,10L170,54M216,30L200,70",
			"#c8b8f0",
			5,
		) +
		`<path d="M60,70L120,44L196,62L230,128L204,196L132,214L64,188L34,124Z" fill="${lin(["#8a7aa0", "#4a3e5e", "#2a2236"], 0, 0, 1, 1)}"/>` +
		`<path d="M120,44L130,100L196,62M130,100L64,188M130,100L230,128" fill="none" stroke="#3a2e4a" stroke-width="3"/>` +
		`<path d="M100,110L112,134L96,150M156,96L172,118L160,140L176,160M146,170L162,184" fill="none" stroke="#60f0ff" stroke-width="5"/>` +
		`<circle cx="98" cy="84" r="6" stroke="none" fill="#60f0ff"/>` +
		`<path d="M26,232L40,214L54,236Z" fill="#5a4e6e"/><path d="M196,240L214,220L232,244Z" fill="#5a4e6e"/><path d="M110,246L120,232L132,250Z" fill="#5a4e6e"/>` +
		`<ellipse cx="128" cy="244" rx="110" ry="10" stroke="none" fill="#c8b8f0" opacity=".35"/>`,

	as_flood: () =>
		glow(128, 150, 120, "#c0a0ff", 0.45) +
		`<path d="M20,256C20,200 60,170 100,180C130,190 140,150 170,140C210,128 240,160 236,200L240,256Z" fill="${lin(["#e0c8ff", "#9a78e8", "#5a3ab0"])}"/>` +
		line(
			"M40,214C70,196 96,214 124,196C150,180 176,186 204,170",
			"#ffffff",
			4,
		) +
		T(
			"rotate(-30 92 84)",
			`<path d="M60,40H124V56Q148,80 148,112Q148,148 92,148Q36,148 36,112Q36,80 60,56Z" fill="${lin(["#e8f4ff", "#a8c8f0"], 0, 0, 1, 0)}" opacity=".95"/>` +
				`<rect x="56" y="30" width="72" height="16" rx="5" fill="#8a5a32"/>` +
				`<path d="M44,112Q92,96 140,112Q140,144 92,144Q44,144 44,112Z" stroke="none" fill="#b090f0"/>`,
		) +
		`<circle cx="170" cy="96" r="14" fill="#f4ecff" opacity=".9"/><circle cx="206" cy="66" r="9" fill="#f4ecff" opacity=".9"/><circle cx="150" cy="56" r="6" fill="#f4ecff" opacity=".9"/>` +
		star(196, 120, 12) +
		star(60, 180, 10, "#fff6ff") +
		star(220, 30, 10),
};

mkdirSync(OUT, { recursive: true });
for (const [id, draw] of Object.entries(ART)) {
	defs = [];
	uid = 0;
	const body = draw();
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><defs>${defs.join("")}</defs><g stroke="${O}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>\n`;
	writeFileSync(new URL(`${id}.svg`, OUT), svg);
}
console.log(`${Object.keys(ART).length} 枚の絵を書いた`);
