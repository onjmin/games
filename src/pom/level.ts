// 部屋の地図の仕組み。1文字＝1マス（16px）。地図の中身は stages.ts。
//
// マス：
//   . 空   # 地面   X石   = 雲（下からすり抜け・上に乗れる）   Bほしブロック（壊せる・吸いこめる）
//   ^ トゲ   V天井のトゲ   I滑る氷   Zこおりブロック（ほのお・ハンマーで壊れる）
//   Cひび割れブロック（いし・ハンマーで壊れる）   R乗ると崩れる岩（しばらくすると戻る）
//   L溶岩   Tくい（ハンマー・いしで打ちこむ）   Mバネキノコ   1 2リズムブロック（交互に出る）
//   H鉄の扉（スイッチQを叩くとしばらく開く）
//   Jつたのカーテン（剣・ブーメラン・斧で切れる。ほのお／ドラゴンの火で燃え広がる）
//   W丸太の壁（斧だけで割れる）
// もの：
//   * 選べるコピーの星（RoomDef.gifts）
//   P始まり   F中間の旗   D次の部屋への扉   Gゴールの星   Kボス
//   o 星のかけら   a りんご   u 1UP   Sひみつのたね（ステージに3つ）   Qスイッチ
//   Y溶岩の噴火（すぐ下が溶岩）   y つらら（すぐ上が天井）
//   _ うきいかだ（潮に乗って上下）   m 横に動く床   l 縦に動く床   | 動く床の折り返し
// 敵：
//   w ドングリン   f ヒノコ（ほのお）   c キリハ（ブーメラン）   s ピリリ（でんき）   g イガグリ
//   i ユキマル（こおり）   r ゴロ（いし）   p カサッコ（パラソル）   h トンテン（ハンマー）
//   n プクリ（魚）   k ハサミン（カニ）
//   j ナイトン（剣）   x キコリス（斧）   d ドラコロ（ドラゴン・飛ぶ）   v マジョリン（魔女・飛ぶ）
//   e ユニポコ（ユニコーン）
//   b ガーゴ（遺跡の石像。そばを通ると飛びかかる）   t スミッコ（水中のタコ。墨を吹く）
//   z グリピィ（雪山のグリフォンのひな。斜めに舞い降りる）

import { type Sky, type Theme, TILE } from "./art";
import { type Ability, T } from "./consts";
import type { AnyBossKind, MidKind } from "./rivals";

export interface Spawn {
	ch: string;
	tx: number;
	ty: number;
}

/** 水・溶岩の高さが変わる部屋 */
export interface FloodDef {
	kind: "water" | "lava";
	/** 水面の行（低いとき・高いとき） */
	low: number;
	high: number;
	/** tide：満ち引きを繰り返す　rise：プレイヤーが trigger の行より上に来たら上がり続ける */
	mode: "tide" | "rise";
	trigger?: number;
	/** rise の速さ（px／フレーム） */
	speed?: number;
}

/** ときどき強い風が吹く部屋 */
export interface WindDef {
	/** [左の列, 右の列, 向き（1＝右へ吹く・-1＝左へ吹く）] */
	zones: [number, number, number][];
	/** 静か→予告→強風の長さ（フレーム） */
	calm: number;
	warn: number;
	gust: number;
}

export interface RoomDef {
	rows: string[];
	sky: Sky;
	theme: Theme;
	flood?: FloodDef;
	wind?: WindDef;
	/** ボスの部屋（曲を変える） */
	boss?: boolean;
	/** この部屋のKのボス（なければステージのボス）。ボスラッシュで使う */
	bossKind?: AnyBossKind;
	bossHp?: number;
	/** 黒幕に取りつかれたボス（紫に光る） */
	possessed?: boolean;
	/** 中ボス：x 列から画面1つ分で画面が止まり、倒すまで進めない */
	mids?: { x: number; kind: MidKind }[];
	/** カゲポムが遠くからのぞく（ポムがこの列を越えたら画面の右に出る） */
	peek?: number;
	/** * の場所に並べるコピーの星（左から） */
	gifts?: Ability[];
}

const TILE_OF: Record<string, number> = {
	"#": TILE.GROUND,
	X: TILE.STONE,
	"=": TILE.CLOUD,
	B: TILE.STAR,
	"^": TILE.SPIKE,
	V: TILE.SPIKE_DOWN,
	I: TILE.ICE,
	Z: TILE.ICEBLOCK,
	C: TILE.CRACK,
	R: TILE.CRUMBLE,
	L: TILE.LAVA,
	T: TILE.STAKE,
	M: TILE.BOUNCE,
	"1": TILE.RHYTHM_A,
	"2": TILE.RHYTHM_B,
	H: TILE.GATE,
	J: TILE.VINE,
	W: TILE.WOOD,
};

export class Level {
	readonly w: number;
	readonly h: number;
	readonly tiles: Uint8Array;
	readonly spawns: Spawn[] = [];
	/** 動く床の折り返し（| の場所） */
	private readonly markers = new Set<number>();
	/** リズムブロック：0なら1が、1なら2が出ている */
	rhythmPhase = 0;
	hasRhythm = false;
	gateOpen = false;
	hasGate = false;

	constructor(readonly def: RoomDef) {
		const rows = def.rows;
		this.h = rows.length;
		this.w = Math.max(...rows.map((r) => r.length));
		this.tiles = new Uint8Array(this.w * this.h);
		rows.forEach((row, ty) => {
			[...row].forEach((ch, tx) => {
				const t = TILE_OF[ch];
				if (t !== undefined) {
					this.tiles[ty * this.w + tx] = t;
					if (t === TILE.RHYTHM_A || t === TILE.RHYTHM_B) this.hasRhythm = true;
					if (t === TILE.GATE) this.hasGate = true;
				} else if (ch === "|") this.markers.add(ty * this.w + tx);
				else if (ch !== ".") this.spawns.push({ ch, tx, ty });
			});
		});
	}

	get sky(): Sky {
		return this.def.sky;
	}
	get theme(): Theme {
		return this.def.theme;
	}
	get pw(): number {
		return this.w * T;
	}
	get ph(): number {
		return this.h * T;
	}

	/** 左右と上の外は石（出られない）、下の外は空（落ちる） */
	get(tx: number, ty: number): number {
		if (tx < 0 || tx >= this.w || ty < 0) return TILE.STONE;
		if (ty >= this.h) return TILE.EMPTY;
		return this.tiles[ty * this.w + tx];
	}

	set(tx: number, ty: number, v: number): void {
		if (tx >= 0 && tx < this.w && ty >= 0 && ty < this.h)
			this.tiles[ty * this.w + tx] = v;
	}

	isMarker(tx: number, ty: number): boolean {
		return this.markers.has(ty * this.w + tx);
	}

	solid(tx: number, ty: number): boolean {
		return this.solidTile(this.get(tx, ty));
	}

	solidTile(t: number): boolean {
		switch (t) {
			case TILE.GROUND:
			case TILE.STONE:
			case TILE.STAR:
			case TILE.ICE:
			case TILE.ICEBLOCK:
			case TILE.CRACK:
			case TILE.CRUMBLE:
			case TILE.STAKE:
			case TILE.BOUNCE:
			case TILE.COOLED:
			case TILE.VINE:
			case TILE.WOOD:
				return true;
			case TILE.RHYTHM_A:
				return this.rhythmPhase === 0;
			case TILE.RHYTHM_B:
				return this.rhythmPhase === 1;
			case TILE.GATE:
				return !this.gateOpen;
			default:
				return false;
		}
	}

	/** 上に立てる（雲も含む）。px で聞く */
	standableAt(x: number, y: number): boolean {
		const tx = Math.floor(x / T);
		const ty = Math.floor(y / T);
		return this.solid(tx, ty) || this.get(tx, ty) === TILE.CLOUD;
	}

	/** その px のマス */
	at(x: number, y: number): number {
		return this.get(Math.floor(x / T), Math.floor(y / T));
	}
}
