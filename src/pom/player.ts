// ポム（プレイヤー）。
//
// 動きの 決まり：
// - ←→：いどう。同じ 向きを すばやく 2回 おすと ダッシュ（おしている あいだ 続く。空中でも いきおいが 残る）。
// - A：ジャンプ。空中で もう一度 A で ふくらむ（ふくらむと A の 連打で 飛びつづけられる）。
//   ドラゴンの ときは ふくらまずに はばたく（ふくらむより 速く 飛べる）。
//   着地の 直前に おした A は ジャンプの 先行入力に する（ふくらまない）。
//   ふくらみは B・↓・C で 空気の 玉に して はきだす。
// - ↓：しゃがむ（当たり判定が 低く なる・強風でも ふんばれる）。しゃがんで A か B で スライディング（どの 能力でも 同じ）。
//   雲や 動く 床の 上では ↓ ＋ A で 下りる。
// - B：すいこむ（能力なし）。口に 入れたら B で 星を はく・↓ で のみこむ（能力が あれば コピー）。
//   B を おしたまま なら まとめて すいこむ（数が 多いほど 強い 星）。ちがう 能力を 2つ 以上 のみこむと コピールーレット。
//   能力が あると B は 能力の 技。どの 能力も 同じ 組みあわせで 技が かわる：
//     B（地面）・ダッシュ中 B・空中 B・↑＋B・空中で ↓＋B・B を おしつづけて はなす（ため）。
//   技の 一覧は consts.ts の ABILITY_HINT。つなげられる 技（剣の 3れんぞく など）は 技の とちゅうで B。
// - C：能力を なかま（ヘルパー）に して よびだす。なかまが いるときや ↓ ＋ C は 能力を 星に して すてる。
// - すてる ボタン（V・Backspace・パッドの セレクト・画面の「すてる」）：能力を 星に して すてる。
//   能力が ないときに C で なかまを もどして、その 能力を もらう。
// - ダメージを 受けると 能力は 星に なって 飛び出す。口に 入れた ものは そのまま。
//
// 場所の 決まり：
// - 水の 中：A で およぐ（水面近くで A なら 水から とびだす）。B は どの 能力でも 水てっぽう
//   （↑＋B で 上・↓＋B で 下へ。下へ うつと すこし うきあがる）。ふくらみは ぬける。
// - 氷の 床：すべる（こおりの スケートは ながく すべれる）。バネキノコ：はねる（A を おしていると もっと 高く）。
// - 強風：おされる。しゃがむ・かべの かげ・いしで たえる。パラソルで 空中に いると 風に のって 遠くへ。
// - 溶岩：いたくて 高く はねあがる（むてき中でも はねる）。とげ（床・天井）：いたい（ユニコーンの とっしん中は へいき）。
//
// 技の しくみ：this.act に いま 出している 技（MOVES の 1つ）を 入れ、毎フレーム step() で 動かす。
// 技は 長さ（len）で おわる。dive の 技は 着地で おわり、diveLand() で 着地の わざ（地を はう 波など）を 出す。

import type { Button, Input } from "../shared/input";
import { drawSprite, type Sprite } from "../shared/pixel";
import {
	items,
	type PomPose,
	pomSprite,
	TILE,
	type Weapon,
	weaponSprite,
} from "./art";
import {
	type Ability,
	BOUNCE,
	BOUNCE_HI,
	DASH,
	FLAP,
	GRAVITY,
	JUMP,
	MAX_FALL,
	MAX_HP,
	PUFF_FALL,
	PUFF_GRAVITY,
	SLIDE,
	STROKE,
	SWIM_FALL,
	SWIM_GRAVITY,
	SWIM_V,
	T,
	WALK,
} from "./consts";
import {
	AbilityStar,
	AirPuff,
	Boomerang,
	type Box,
	drawZaps,
	type Entity,
	Fireball,
	Flame,
	FlyingBlock,
	freezeFoe,
	hitArea,
	IceShard,
	MagicPlatform,
	MagicStar,
	overlap,
	Shockwave,
	StarShot,
	SwordWave,
	smashTile,
	ThrownAxe,
	type Tool,
	WaterShot,
	type WaveLook,
} from "./entities";
import { Helper } from "./helper";
import { se } from "./sound";
import type { World } from "./world";

export type Mode =
	| "normal"
	| "puffed"
	| "inhale"
	| "full"
	| "swallow"
	| "exhale"
	| "slide"
	| "stone";

type HurtKind = "enemy" | "spike" | "ceil" | "lava";

const SUCK_RANGE = 60;
/** 1つ すいこんでから まだ 引きよせて いる ものを まつ 長さ（B を おしたまま） */
const GULP_WAIT = 40;
/** 2回 おしで ダッシュに なる 間（フレーム） */
const DOUBLE_TAP = 14;
const SLIDE_T = 26;
/** でんきの まくが 大ほうでんに なるまで（フレーム） */
const SPARK_FULL = 50;
/** ため：B を おしつづけて 技が 出せるように なるまで（フレーム） */
const CHARGE: Partial<Record<Ability, number>> = {
	sword: 40,
	axe: 50,
	hammer: 45,
	cutter: 40,
	witch: 45,
};
/** ためて いる 見た目に なるまで */
const CHARGE_SHOW = 14;

type MoveId =
	| "hamSwing"
	| "hamSpin"
	| "hamUp"
	| "hamPound"
	| "hamGiga"
	| "paraSwing"
	| "paraSwing2"
	| "paraTwirl"
	| "paraRush"
	| "paraHeli"
	| "paraDive"
	| "fireDash"
	| "fireRise"
	| "fireMeteor"
	| "iceSkate"
	| "iceSpikes"
	| "iceStomp"
	| "sparkBurst"
	| "sparkRush"
	| "sparkBolt"
	| "sparkDrop"
	| "cutChop"
	| "cutDash"
	| "cutDrop"
	| "rockUp"
	| "sw1"
	| "sw2"
	| "sw3"
	| "swThrust"
	| "swSpin"
	| "swRise"
	| "swPlunge"
	| "swWave"
	| "axChop"
	| "axSlam"
	| "axAir"
	| "axDrop"
	| "axWhirl"
	| "dTriple"
	| "dDive"
	| "wBroom"
	| "wLift"
	| "wBurst"
	| "uCharge"
	| "uUpper"
	| "uGallop"
	| "uStomp";

interface MoveDef {
	/** 長さ（フレーム）。dive は 着地まで */
	len: number;
	/** 技の あいだ ←→ で うごける はやさ */
	mv?: number;
	/** 横の いきおいは 技が きめる */
	free?: boolean;
	/** むてき（はじめから この フレームまで。とげも へいき・溶岩は べつ） */
	inv?: number;
	/** 下へ おりる 技：着地で おわる */
	dive?: boolean;
	/** A で ジャンプして ぬけられる（いきおいは のこる） */
	jumpOut?: boolean;
	/** この 技の とちゅうで B を おすと つながる 技と、つなげられる フレーム */
	next?: MoveId;
	link?: number;
	/** くるくる まわる（向きを 交互に 描く） */
	spin?: boolean;
	/** かべに ぶつかると はねかえって おわる */
	bump?: boolean;
	/** ぶつかった かべが この 道具で こわせるなら こわして すすむ */
	tool?: Tool;
	pose?: PomPose;
	grav?: number;
	fall?: number;
}

const DIVE = 240;

const MOVES: Record<MoveId, MoveDef> = {
	// ハンマー：たたく・ぐるぐる・かちあげ・じならし・おおきづち（ため）
	hamSwing: { len: 20, mv: 0.6 },
	hamSpin: { len: 36, free: true, spin: true, bump: true, tool: "hammer" },
	hamUp: { len: 22, mv: 0.6 },
	hamPound: { len: DIVE, mv: 0.4, dive: true, fall: 7, pose: "dive" },
	hamGiga: { len: 34, mv: 0 },
	// パラソル：3れんぞく ふり・たて とっしん・くるくる上昇・かさおとし
	paraSwing: { len: 16, mv: 0.8, next: "paraSwing2", link: 6 },
	paraSwing2: { len: 16, mv: 0.8, next: "paraTwirl", link: 6 },
	paraTwirl: { len: 26, mv: 1, spin: true },
	paraRush: { len: 30, free: true, bump: true, jumpOut: true, tool: "star" },
	paraHeli: { len: 34, mv: 1.2 },
	paraDive: { len: DIVE, mv: 0.6, dive: true, fall: 6, pose: "dive" },
	// ほのお（B おしっぱなしの 火の いきは 技でなく holdB）
	fireDash: {
		len: 26,
		free: true,
		inv: 26,
		bump: true,
		tool: "fire",
		grav: 0.1,
		fall: 1,
	},
	fireRise: { len: 24, mv: 1 },
	fireMeteor: { len: DIVE, mv: 0.5, dive: true, fall: 6.5, pose: "dive" },
	// こおり
	iceSkate: { len: 44, free: true, bump: true, jumpOut: true, pose: "slide" },
	iceSpikes: { len: 18, mv: 0 },
	iceStomp: { len: DIVE, mv: 0.5, dive: true, fall: 6, pose: "dive" },
	// でんき
	sparkBurst: { len: 22, mv: 0, inv: 22 },
	sparkRush: {
		len: 24,
		free: true,
		inv: 24,
		bump: true,
		tool: "star",
		grav: 0.12,
		fall: 1.2,
	},
	sparkBolt: { len: 26, mv: 0 },
	sparkDrop: { len: DIVE, mv: 0.5, dive: true, fall: 6, pose: "dive" },
	// ブーメラン（なげるのは 技でなく すぐ 出る）
	cutChop: { len: 12, mv: 0.6 },
	cutDash: { len: 22, free: true, spin: true, bump: true, tool: "blade" },
	cutDrop: { len: DIVE, mv: 0.6, dive: true, fall: 5, spin: true },
	// いし（いしに なる・ごろごろは mode "stone"）
	rockUp: { len: 26, mv: 0.8, inv: 16 },
	// 剣
	sw1: { len: 13, mv: 0.5, next: "sw2", link: 5 },
	sw2: { len: 13, mv: 0.5, next: "sw3", link: 5 },
	sw3: { len: 20, free: true },
	swThrust: { len: 18, free: true, bump: true, tool: "blade" },
	swSpin: { len: 20, mv: 1, spin: true, grav: 0.12, fall: 1.2 },
	swRise: { len: 22, mv: 0.8 },
	swPlunge: { len: DIVE, mv: 0.5, dive: true, fall: 6, pose: "dive" },
	swWave: { len: 18, mv: 0 },
	// 斧
	axChop: { len: 26, free: true, next: "axSlam", link: 14 },
	axSlam: { len: 32, mv: 0 },
	axAir: { len: 22, mv: 1, grav: 0.18 },
	axDrop: { len: DIVE, mv: 0.4, dive: true, fall: 6.5, pose: "dive" },
	axWhirl: { len: 64, mv: 1.1, spin: true },
	// ドラゴン（火の玉と 火の いきは すぐ 出る・はばたきは A）
	dTriple: { len: 16, mv: 0.5 },
	dDive: {
		len: DIVE,
		free: true,
		inv: DIVE,
		dive: true,
		fall: 6,
		pose: "dive",
	},
	// 魔女（星と 足場は すぐ 出る）
	wBroom: {
		len: 36,
		free: true,
		bump: true,
		tool: "star",
		jumpOut: true,
		grav: 0,
		fall: 0,
		pose: "ride",
	},
	wLift: { len: 22, mv: 1.4, grav: 0, pose: "ride" },
	wBurst: { len: 18, mv: 0 },
	// ユニコーン
	uCharge: {
		len: 30,
		free: true,
		inv: 99,
		bump: true,
		tool: "star",
		jumpOut: true,
	},
	uUpper: { len: 22, mv: 0.8, inv: 12 },
	uGallop: {
		len: 18,
		free: true,
		inv: 18,
		bump: true,
		tool: "star",
		grav: 0,
		fall: 0,
	},
	uStomp: { len: DIVE, mv: 0.5, dive: true, fall: 6, pose: "dive" },
};

/** ユニコーンの 技（にじの あとが のこる） */
const RAINBOW_MOVES = new Set<MoveId>([
	"uCharge",
	"uUpper",
	"uGallop",
	"uStomp",
]);
const RAINBOW = [
	"#ff6a6a",
	"#ffb84a",
	"#ffe14d",
	"#7ad85a",
	"#5ab0ff",
	"#b88aff",
];

/** いま 出している 技 */
interface Act {
	id: MoveId;
	/** 技を はじめてからの フレーム（0 から） */
	k: number;
	len: number;
	/** この 技で もう 当てた 相手 */
	hit: Set<Entity>;
	/** 技ごとの メモ（ダッシュから 出した・いなずまの 先 など） */
	n: number;
}

/** その フレームの 動きの 数値（技や 場所で かえる） */
interface Phys {
	maxV: number;
	acc: number;
	grav: number;
	maxFall: number;
	freeX: boolean;
}

/** ぶきの 描きかた */
interface WeaponDraw {
	kind: Weapon;
	/** 0〜15（0＝前・4＝下・12＝上） */
	step: number;
	x: number;
	y: number;
	/** 体の 後ろに 描く */
	back: boolean;
	scale?: number;
}

export class Player {
	x = 0;
	y = 0;
	readonly w = 12;
	readonly h = 12;
	vx = 0;
	vy = 0;
	dir = 1;
	onGround = false;
	/** 乗っている 動く 床 */
	ride: Entity | null = null;
	hp = MAX_HP;
	inv = 0;
	stun = 0;
	mode: Mode = "normal";
	modeT = 0;
	ability: Ability = "none";
	/** 口の 中身。kinds＝のみこんだ ちがう 能力（2つ 以上で コピールーレット） */
	mouth: { ability: Ability; count: number; kinds: Ability[] } | null = null;
	/** コピールーレット：list を じゅんに まわす（i＝いまの もの） */
	roulette: { list: Ability[]; i: number; t: number; at: number } | null = null;
	/** 口に 入ってから たった 時間（すいこみ中に 2つめ・3つめを まつ） */
	private gulpT = 0;
	dying = false;
	t = 0;
	dashing = false;
	ducking = false;
	swimming = false;
	/** パラソルで ふわり 中 */
	gliding = false;
	/** ドラゴンの はばたきで 飛んでいる */
	flying = false;

	private coyote = 0;
	private jumpHeld = false;
	private jumpBuf = 0;
	private dropT = 0;
	private landT = 0;
	private walkT = 0;
	private flapT = 0;
	private throwT = 0;
	private holdT = 0;
	private tapDir = 0;
	private tapT = -99;
	private dashDir = 0;
	/** スライディングを 当てた 直後：さわっても いたくない */
	private guardT = 0;
	/** 大技の あとの すき（うごけない） */
	private lagT = 0;
	/** いま 出している 技 */
	private act: Act | null = null;
	/** 技の とちゅうで おした B（つぎの 技へ つなぐ） */
	private bufB = 0;
	/** B おしっぱなしの 技（火の いき・こおりの いき・でんきの まく・ドラゴンの 火） */
	private holding = false;
	/** B を おしつづけた フレーム（ため） */
	private chargeT = 0;
	/** 空中で 1回だけ の 技を つかった しるし（着地で もどる） */
	private airUsed = new Set<string>();
	/** いし：ごろごろ ころがる のこり・ずしんと おちる */
	private roll = 0;
	private rollAng = 0;
	private heavy = false;
	/** にじの あと */
	private trail: { x: number; y: number; t: number }[] = [];
	/** A を いま おしているか（バネキノコで 高く はねる） */
	private jumpHeldNow = false;
	firing = false;
	sparking = false;
	freezing = false;
	private boomerang: Boomerang | null = null;
	private axe: ThrownAxe | null = null;
	private stars: MagicStar[] = [];
	private slab: MagicPlatform | null = null;

	get cx(): number {
		return this.x + this.w / 2;
	}
	get cy(): number {
		return this.y + this.h / 2;
	}
	get bottom(): number {
		return this.y + this.h;
	}

	/** 敵に 当たる 箱（体より 少し 小さい。しゃがみ・スライディングは 低い） */
	hitbox(): { x: number; y: number; w: number; h: number } {
		const low = this.ducking || this.mode === "slide";
		return low
			? { x: this.x + 1, y: this.y + 5, w: this.w - 2, h: this.h - 5 }
			: { x: this.x + 1, y: this.y + 1, w: this.w - 2, h: this.h - 1 };
	}

	placeAt(cx: number, bottom: number): void {
		this.x = cx - this.w / 2;
		this.y = bottom - this.h;
		this.vx = 0;
		this.vy = 0;
		this.dir = 1;
		this.mode = "normal";
		this.modeT = 0;
		this.mouth = null;
		this.roulette = null;
		this.stun = 0;
		this.inv = 60;
		this.guardT = 0;
		this.jumpBuf = 0;
		this.dashing = false;
		this.ducking = false;
		this.swimming = false;
		this.gliding = false;
		this.dying = false;
		this.boomerang = null;
		this.axe = null;
		this.stars = [];
		this.slab = null;
		this.trail = [];
		this.ride = null;
		this.onGround = false;
		this.resetMoves();
	}

	/** 技の 状態を ぜんぶ やめる */
	private resetMoves(): void {
		this.act = null;
		this.bufB = 0;
		this.holding = false;
		this.holdT = 0;
		this.chargeT = 0;
		this.lagT = 0;
		this.flying = false;
		this.roll = 0;
		this.rollAng = 0;
		this.heavy = false;
		this.airUsed.clear();
	}

	/** 1つ やられて やりなおす とき */
	refill(): void {
		this.hp = MAX_HP;
		this.ability = "none";
	}

	update(w: World, input: Input): void {
		this.t++;
		if (this.inv > 0) this.inv--;
		if (this.guardT > 0) this.guardT--;
		if (this.landT > 0) this.landT--;
		if (this.throwT > 0) this.throwT--;
		if (this.flapT > 0) this.flapT--;
		if (this.jumpBuf > 0) this.jumpBuf--;
		if (this.bufB > 0) this.bufB--;
		this.modeT++;
		// コピールーレットを まわして いる あいだは うごけない（とめた フレームの B も 技に しない）
		const spinning = !!this.roulette;
		if (spinning) this.spinRoulette(w, input);
		const ctl = this.stun === 0 && this.lagT === 0 && !spinning;
		if (this.stun > 0) this.stun--;
		if (this.lagT > 0) this.lagT--;
		const held = (b: Button) => ctl && input.down(b);
		const hit = (b: Button) => ctl && input.pressed(b);
		const ix = (held("right") ? 1 : 0) - (held("left") ? 1 : 0);
		this.jumpHeldNow = held("a");

		this.firing = false;
		this.sparking = false;
		this.freezing = false;
		this.ducking = false;
		this.gliding = false;
		this.updateWater(w);
		if (this.onGround) this.airUsed.clear();
		const icy = this.onGround && this.onTile(w, TILE.ICE);
		const ph: Phys = {
			maxV: WALK,
			acc: this.onGround ? 0.28 : 0.16,
			grav: GRAVITY,
			maxFall: MAX_FALL,
			freeX: false,
		};
		if (this.onGround || this.swimming) this.coyote = 6;
		else if (this.coyote > 0) this.coyote--;
		const canJump = this.onGround || this.coyote > 0;

		// ダッシュ：同じ 向きを すばやく 2回
		for (const d of [-1, 1]) {
			if (!hit(d < 0 ? "left" : "right")) continue;
			if (
				this.tapDir === d &&
				this.t - this.tapT <= DOUBLE_TAP &&
				canJump &&
				!this.swimming &&
				!this.act &&
				(this.mode === "normal" || this.mode === "full")
			) {
				this.dashing = true;
				this.dashDir = d;
				se.dash();
				w.dust(this.cx - d * 4, this.bottom);
			}
			this.tapDir = d;
			this.tapT = this.t;
		}
		this.updateCharge(w, held, ctl);

		if (this.swimming && (this.mode === "normal" || this.mode === "full")) {
			// ───── 水の 中 ─────
			ph.maxV = SWIM_V;
			ph.acc = 0.1;
			ph.grav = SWIM_GRAVITY;
			ph.maxFall = held("down") ? SWIM_FALL * 1.8 : SWIM_FALL;
			if (ix !== 0) this.dir = ix;
			const wy = w.waterY ?? 0;
			if (hit("a")) {
				if (this.cy < wy + 9) {
					// 水面から とびだす
					this.vy = -JUMP * 0.92;
					this.jumpHeld = true;
					se.splash();
				} else {
					this.vy = Math.min(this.vy, -STROKE);
					this.flapT = 10;
					se.swim();
					w.bubble(this.cx, this.y);
				}
			}
			// どの 能力でも B は 水てっぽう。↑で 上・↓で 下へ（下へ うつと すこし うきあがる）
			if (hit("b") && this.throwT === 0) {
				if (this.mode === "full") this.spit(w);
				else {
					const aim = held("up") ? -1 : held("down") ? 1 : 0;
					w.add(
						aim === 0
							? new WaterShot(this.mouthX, this.mouthY, this.dir)
							: new WaterShot(
									this.cx,
									aim < 0 ? this.y - 1 : this.bottom + 1,
									this.dir,
									aim,
								),
					);
					if (aim > 0) this.vy = Math.min(this.vy, -1.4);
					else if (aim < 0) this.vy = Math.max(this.vy, 0.8);
					this.throwT = 12;
					se.water();
				}
			} else if (this.mode === "full" && hit("down")) this.startSwallow();
			if (this.mode === "normal" && hit("c")) this.pressC(w, held);
			// すてる ボタン：いつでも 能力を 星に して すてる
			if (hit("d") && this.ability !== "none") this.dropAbility(w, true);
			if (this.t % 50 === 0) w.bubble(this.mouthX, this.y + 2);
		} else
			switch (this.mode) {
				case "normal":
					this.normal(w, held, hit, ix, canJump, ph);
					break;
				case "puffed":
					ph.maxV = 1.2;
					ph.acc = 0.08;
					ph.grav = PUFF_GRAVITY;
					ph.maxFall = PUFF_FALL;
					if (ix !== 0) this.dir = ix;
					if (hit("a")) {
						this.vy = -FLAP;
						this.flapT = 8;
						se.puff();
					}
					if (hit("b") || hit("c") || hit("down")) this.exhale(w);
					break;
				case "inhale": {
					ph.maxV = 0;
					ph.acc = 0.25;
					const pulling = this.suck(w);
					// 1つ 入っても B を おしたまま まだ 引きよせて いれば まとめて すいこむ
					if (this.mouth) this.gulpT++;
					if (
						this.mouth &&
						(!held("b") || pulling === 0 || this.gulpT > GULP_WAIT)
					) {
						this.mode = "full";
						this.modeT = 0;
						this.gulpT = 0;
						se.gulp();
					} else if (this.mouth) {
						// まだ すいこみ中
					} else if (!held("b") && this.modeT > 16) {
						this.mode = "normal";
						this.modeT = 0;
					} else if (this.modeT % 14 === 0) se.inhale();
					break;
				}
				case "full":
					ph.maxV = this.dashing ? 2 : 1.2;
					if (ix !== 0) this.dir = ix;
					if (hit("a")) {
						if (canJump) this.jump(0.85);
						else if (this.vy > 0.3 && this.groundBelow(w)) this.jumpBuf = 8;
					} else if (this.jumpBuf > 0 && canJump) this.jump(0.85);
					if (hit("b")) this.spit(w);
					else if (hit("down")) this.startSwallow();
					break;
				case "swallow":
					ph.maxV = 0;
					ph.acc = 0.2;
					if (this.modeT >= 18) {
						const ab = this.mouth?.ability ?? "none";
						const kinds = this.mouth?.kinds ?? [];
						this.mouth = null;
						this.mode = "normal";
						this.modeT = 0;
						// ちがう 能力を 2つ 以上 のみこんだら ルーレットで きめる
						if (kinds.length >= 2)
							this.roulette = {
								list: kinds,
								i: Math.floor(Math.random() * kinds.length),
								t: 0,
								at: 0,
							};
						else if (ab !== "none") this.gain(w, ab);
					}
					break;
				case "exhale":
					ph.maxV = 0.6;
					if (this.modeT >= 12) {
						this.mode = "normal";
						this.modeT = 0;
					}
					break;
				case "slide": {
					ph.freeX = true;
					const k = Math.min(1, this.modeT / SLIDE_T);
					this.vx = this.dir * SLIDE * (1 - k * 0.65);
					if (this.modeT % 5 === 0 && this.onGround)
						w.dust(this.cx - this.dir * 5, this.bottom);
					if (this.modeT > 8 && hit("a") && canJump) {
						// すべりながら ジャンプ：いきおいを のこす
						this.mode = "normal";
						this.modeT = 0;
						this.dashing = ix === this.dir;
						this.dashDir = this.dir;
						this.jump(1);
					} else if (this.modeT >= SLIDE_T || !canJump) {
						this.mode = "normal";
						this.modeT = 0;
					}
					break;
				}
				case "stone":
					this.stoneStep(w, hit, ph);
					break;
			}
		this.updateTrail();

		// ダッシュを やめる：手を はなした・ふりかえった・技を 出した
		if (
			this.dashing &&
			(ix !== this.dashDir ||
				(this.mode !== "normal" && this.mode !== "full") ||
				this.act ||
				this.firing ||
				this.freezing ||
				this.sparking ||
				this.ducking ||
				this.swimming)
		)
			this.dashing = false;

		// 短く おすと 低く とぶ
		if (this.jumpHeld && !held("a")) {
			if (this.vy < 0) this.vy *= 0.45;
			this.jumpHeld = false;
		}
		if (this.vy >= 0) this.jumpHeld = false;

		// 横：おした 向きへは acc で 速く、止まる・ふりかえるは 地面なら すばやく（氷の 上は すべる）
		if (!ph.freeX) {
			let acc = ph.acc;
			if (icy) acc = this.dashing ? 0.08 : 0.05;
			const target = ix * ph.maxV;
			const dec = icy ? 0.03 : this.onGround ? Math.max(acc, 0.4) : acc;
			const speedUp =
				this.vx === 0 ||
				(Math.sign(target) === Math.sign(this.vx) &&
					Math.abs(target) > Math.abs(this.vx));
			const a = speedUp ? acc : dec;
			if (this.stun > 0) this.vx *= 0.94;
			else if (this.vx < target) this.vx = Math.min(target, this.vx + a);
			else if (this.vx > target) this.vx = Math.max(target, this.vx - a);
		}
		// たて
		if (this.vy > ph.maxFall) this.vy = Math.max(ph.maxFall, this.vy - 0.35);
		else this.vy = Math.min(ph.maxFall, this.vy + ph.grav);

		// 強風に おされる（その フレームだけ 横に 足す）
		const drift = this.windDrift(w);
		this.vx += drift;
		const wasGround = this.onGround;
		const fallV = this.vy;
		if (this.dropT > 0) this.ride = null;
		const r = w.moveBody(this, this.dropT > 0);
		if (this.dropT > 0) this.dropT--;
		if (r.wallX) {
			this.vx = 0;
			if (this.mode === "slide") {
				this.mode = "normal";
				this.modeT = 0;
			}
			this.bumpWall(w);
		} else this.vx -= drift;
		if (!wasGround && this.onGround) this.landed(w, fallV);
		if (this.onGround && Math.abs(this.vx) > 0.2) this.walkT++;
		else this.walkT = 0;
		if (this.dashing && this.onGround && this.walkT % 6 === 3)
			w.dust(this.cx - this.dir * 5, this.bottom);

		if (this.y > w.level.ph + 16) w.miss();
		else if (w.lavaHit(this.hitbox())) this.hurt(w, this.cx, "lava");
		else if (this.onSpike(w)) this.hurt(w, this.cx, "spike");
		else if (this.onCeilSpike(w)) this.hurt(w, this.cx, "ceil");
	}

	/** ふつうの ときの 入力（技・ジャンプ・はばたき・B・C） */
	private normal(
		w: World,
		held: (b: Button) => boolean,
		hit: (b: Button) => boolean,
		ix: number,
		canJump: boolean,
		ph: Phys,
	): void {
		if (this.act) {
			this.runAct(w, held, hit, ix, canJump, ph);
			return;
		}
		this.holdB(w, held);
		if (this.act) {
			// でんきの 大ほうでん（はなした しゅんかん）
			this.runAct(w, held, hit, ix, canJump, ph);
			return;
		}
		if (this.firing || this.freezing) {
			ph.maxV = 0.3;
			ph.maxFall = 2;
		} else if (this.sparking) {
			ph.maxV = 0;
			ph.maxFall = 1.2;
		}
		const busy = this.firing || this.freezing || this.sparking;
		if (ix !== 0 && !busy) this.dir = ix;
		this.ducking = this.onGround && held("down") && !busy;
		if (this.ducking) ph.maxV = 0;
		else if (this.dashing) ph.maxV = DASH;
		if (this.chargeT >= CHARGE_SHOW && CHARGE[this.ability])
			ph.maxV = Math.min(ph.maxV, 0.9);
		// パラソル：空中では ゆっくり おちる（↓ で はやく）
		if (
			this.ability === "parasol" &&
			!this.onGround &&
			this.vy > 0 &&
			!held("down")
		) {
			this.gliding = true;
			ph.maxFall = 1;
		}
		// ドラゴン：はばたいて 飛ぶ（ふくらむより 速い）
		if (this.flying) {
			if (this.onGround || this.ability !== "dragon") this.flying = false;
			else {
				ph.maxV = this.dashing ? 2.6 : 2.2;
				ph.acc = 0.14;
				ph.grav = 0.1;
				ph.maxFall = busy ? 0.6 : 1.1;
			}
		}

		if (hit("a")) {
			if (canJump) this.groundA(w, held);
			else if (this.vy > 0.3 && this.groundBelow(w)) this.jumpBuf = 8;
			else if (this.ability === "dragon") this.flap();
			else {
				this.mode = "puffed";
				this.modeT = 0;
				this.vy = -FLAP;
				this.flapT = 8;
				this.holding = false;
				se.puff();
			}
		} else if (this.jumpBuf > 0 && canJump) this.groundA(w, held);
		if (this.mode !== "normal") return;
		if (hit("b")) {
			if (this.ducking) this.startSlide(w);
			else this.pressB(w, held);
		}
		if (this.act) {
			this.runAct(w, held, hit, ix, canJump, ph);
			return;
		}
		if (this.mode === "normal" && hit("c")) this.pressC(w, held);
		// すてる ボタン：いつでも 能力を 星に して すてる
		if (hit("d") && this.ability !== "none") this.dropAbility(w, true);
	}

	/** 水に 入った・出た */
	private updateWater(w: World): void {
		const wy = w.waterY;
		const was = this.swimming;
		this.swimming = wy !== null && this.cy > wy + 2;
		if (this.swimming === was || wy === null) return;
		if (this.swimming) {
			se.splash();
			for (let i = 0; i < 4; i++) w.bubble(this.cx + (i - 1.5) * 4, wy + 4);
			this.vy *= 0.35;
			this.dashing = false;
			// 技は 水に 入ると やめる（いしは しずむ）
			const roll = this.roll;
			this.resetMoves();
			if (this.mode === "stone" && roll > 0) this.vx *= 0.3;
			if (this.mode === "puffed" || this.mode === "inhale") {
				// ふくらみは 水の 中で ぬける
				if (this.mode === "puffed")
					w.add(new AirPuff(this.mouthX, this.cy, this.dir));
				this.mode = "normal";
				this.modeT = 0;
			}
		} else if (this.vy < 0) {
			se.splash();
			w.dust(this.cx, wy + 2);
		}
	}

	/** 強風で 横に 流される ぶん */
	private windDrift(w: World): number {
		if (this.mode === "stone" || this.swimming || this.dying) return 0;
		const push = w.windPush(this);
		if (push === 0) return 0;
		let k = this.onGround ? 1.1 : 1.4;
		if (this.ducking) k = 0.2;
		else if (this.mode === "puffed") k = 2;
		else if (this.gliding) k = 2.6;
		else if (this.flying) k = 1.8;
		return push * k;
	}

	/** 着地した */
	private landed(w: World, fallV: number): void {
		// バネキノコ
		if (this.mode !== "stone" && this.onTile(w, TILE.BOUNCE)) {
			this.vy = -(this.jumpHeldNow ? BOUNCE_HI : BOUNCE);
			this.onGround = false;
			this.coyote = 0;
			this.jumpHeld = false;
			this.flying = false;
			if (this.act && MOVES[this.act.id].dive) this.endAct();
			if (this.mode === "puffed") {
				this.mode = "normal";
				this.modeT = 0;
			}
			se.boing();
			w.dust(this.cx, this.bottom);
			return;
		}
		this.flying = false;
		const a = this.act;
		if (a && MOVES[a.id].dive) {
			this.diveLand(w, a.id);
			return;
		}
		if (this.mode === "stone" && fallV > 2.4) {
			// ずしん：下の ひびわれ・くいを こわし、下の 敵を つぶす
			w.shake(8, 2);
			se.thud();
			w.dust(this.cx, this.bottom);
			this.smashBelow(w, "stone");
			hitArea(
				w,
				{ x: this.x - 2, y: this.bottom - 6, w: this.w + 4, h: 10 },
				3,
				this.cx,
			);
			// いんせき（空中で ↓＋B）：地を はう 岩の 波
			if (this.heavy) {
				this.waves(w, "rock", "stone", 2);
				w.shake(12, 3);
				se.quake();
			}
			this.heavy = false;
			return;
		}
		if (fallV > 2.4) {
			this.landT = 8;
			se.land();
			w.dust(this.cx, this.bottom);
		}
	}

	/** 地面で A：雲・動く 床の 上で ↓ なら 下りる・しゃがんで いれば スライディング・ほかは ジャンプ */
	private groundA(w: World, held: (b: Button) => boolean): void {
		this.jumpBuf = 0;
		if (held("down") && (this.onCloud(w) || this.ride)) {
			this.dropT = 10;
			this.ride = null;
			this.onGround = false;
			this.coyote = 0;
		} else if (this.ducking) this.startSlide(w);
		else this.jump(1);
	}

	private jump(k: number): void {
		this.vy = -JUMP * k;
		this.jumpHeld = true;
		this.coyote = 0;
		this.jumpBuf = 0;
		this.landT = 0;
		this.ride = null;
		se.jump();
	}

	/** ドラゴンの はばたき */
	private flap(): void {
		this.flying = true;
		this.vy = -2.4;
		this.flapT = 8;
		this.jumpHeld = false;
		se.flap();
	}

	private startSlide(w: World): void {
		this.mode = "slide";
		this.modeT = 0;
		this.ducking = false;
		this.dashing = false;
		this.holding = false;
		this.vx = this.dir * SLIDE;
		w.dust(this.cx - this.dir * 4, this.bottom);
		se.slide();
	}

	private startSwallow(): void {
		this.mode = "swallow";
		this.modeT = 0;
		se.swallow();
	}

	/** スライディングが 敵に 当たった。効いたら true（そのときは いたくない） */
	slideHit(w: World, e: Entity): boolean {
		if (!e.hurt(w, 2, this.cx)) return false;
		this.guardT = 14;
		if (!e.dead) {
			// たおしきれない 相手（ボスなど）は はねかえる
			this.mode = "normal";
			this.modeT = 0;
			this.vx = -this.dir * 1.6;
			this.vy = -2;
		}
		return true;
	}

	/** 足もとの 少し 下に 立てる 場所が ある（先行入力の 判定） */
	private groundBelow(w: World): boolean {
		for (const dy of [4, 10, 16])
			for (const x of [this.x + 2, this.x + this.w - 2])
				if (w.level.standableAt(x, this.bottom + dy)) return true;
		return false;
	}

	get mouthX(): number {
		return this.dir > 0 ? this.x + this.w + 1 : this.x - 1;
	}
	get mouthY(): number {
		return this.y + this.h * 0.55;
	}

	// ───────── 能力：入力 ─────────

	/** B を おした：能力と 組みあわせ（ダッシュ・空中・↑・空中で ↓）で 技を えらぶ */
	private pressB(w: World, held: (b: Button) => boolean): void {
		const up = held("up");
		const air = !this.onGround;
		const down = air && held("down");
		const dash = this.dashing;
		/** 空中で 1回だけの 技（着地で もどる） */
		const once = (key: string) => !this.airUsed.has(key);
		const go = (id: MoveId, n = 0) => this.startAct(id, n);
		switch (this.ability) {
			case "none":
				this.mode = "inhale";
				this.modeT = 0;
				se.inhale();
				break;
			case "fire":
				if (down) go("fireMeteor");
				else if (up && once("rise")) go("fireRise");
				else if (dash) go("fireDash");
				else this.holding = true;
				break;
			case "ice":
				if (down) go("iceStomp");
				else if (up) go("iceSpikes");
				else if (dash && !air) go("iceSkate");
				else this.holding = true;
				break;
			case "spark":
				if (down) go("sparkDrop");
				else if (up) go("sparkBolt");
				else if (dash) go("sparkRush");
				else this.holding = true;
				break;
			case "cutter":
				if (down) go("cutDrop");
				else if (dash) go("cutDash");
				else if (this.boomerang && !this.boomerang.dead) go("cutChop");
				else this.throwBoomerang(w, { up });
				break;
			case "stone":
				if (dash && !air) this.toStone(w, true, false);
				else if (up && once("rockUp")) go("rockUp");
				else this.toStone(w, false, down);
				break;
			case "parasol":
				if (down) go("paraDive");
				else if (up && once("heli")) go("paraHeli");
				else if (dash) go("paraRush");
				else go("paraSwing");
				break;
			case "hammer":
				if (down) go("hamPound");
				else if (up) go("hamUp");
				else if (dash) go("hamSpin");
				else go("hamSwing");
				break;
			case "sword":
				if (down) go("swPlunge");
				else if (up && once("rise")) go("swRise");
				else if (dash) go("swThrust");
				else if (air) go("swSpin");
				else go("sw1");
				break;
			case "axe":
				if (down) go("axDrop");
				else if (up) this.throwAxe(w);
				else if (air) go("axAir");
				else go("axChop", dash ? 1 : 0);
				break;
			case "dragon":
				if (down) go("dDive");
				else if (up) go("dTriple");
				else this.shootFire(w);
				break;
			case "witch":
				if (down && once("slab")) this.makeSlab(w);
				else if (up && once("lift")) go("wLift");
				else if (dash && once("broom")) go("wBroom");
				else this.castStar(w);
				break;
			case "unicorn":
				if (down) go("uStomp");
				else if (up && once("upper")) go("uUpper");
				else if (air) {
					if (once("gallop")) go("uGallop");
				} else go("uCharge", dash ? 1 : 0);
				break;
		}
	}

	/** ため：B を おしつづけて 光ったら、はなすと 大技 */
	private updateCharge(
		w: World,
		held: (b: Button) => boolean,
		ctl: boolean,
	): void {
		const need = CHARGE[this.ability] ?? 0;
		if (!need || !ctl || this.mode !== "normal" || this.swimming) {
			this.chargeT = 0;
			return;
		}
		if (held("b")) {
			this.chargeT++;
			if (this.chargeT === CHARGE_SHOW) se.charge();
			if (this.chargeT === need) {
				se.chargeReady();
				w.sparkle(this.cx, this.cy, 4);
			}
			if (!this.act && this.chargeT >= CHARGE_SHOW) {
				// 光の つぶが あつまってくる
				if (this.chargeT < need && this.t % 3 === 0) {
					const a = Math.random() * Math.PI * 2;
					w.wind(
						this.cx + Math.cos(a) * 22,
						this.cy + Math.sin(a) * 16,
						this.cx,
						this.cy,
					);
				}
			}
			return;
		}
		if (this.chargeT >= need && !this.act) this.release(w);
		this.chargeT = 0;
	}

	/** ためて はなした */
	private release(w: World): void {
		switch (this.ability) {
			case "sword":
				this.startAct("swWave");
				break;
			case "axe":
				this.startAct("axWhirl");
				break;
			case "hammer":
				this.startAct("hamGiga");
				break;
			case "cutter":
				this.throwBoomerang(w, { big: true });
				break;
			case "witch":
				this.startAct("wBurst");
				break;
		}
	}

	/** B おしっぱなしの 技（火の いき・こおりの いき・でんきの まく・ドラゴンの 火の いき） */
	private holdB(w: World, held: (b: Button) => boolean): void {
		if (!this.holding) {
			this.holdT = 0;
			return;
		}
		if (!held("b")) {
			if (this.ability === "spark" && this.holdT >= SPARK_FULL)
				this.startAct("sparkBurst");
			this.holding = false;
			this.holdT = 0;
			return;
		}
		this.holdT++;
		const h = this.holdT;
		switch (this.ability) {
			case "fire":
				this.firing = true;
				if (h % 3 === 1)
					w.add(new Flame(this.mouthX, this.mouthY, this.dir, this.vx));
				if (h % 10 === 1) se.fire();
				break;
			case "ice":
				this.freezing = true;
				if (h % 3 === 1)
					w.add(new IceShard(this.mouthX, this.mouthY, this.dir, this.vx));
				if (h % 10 === 1) se.icebreath();
				break;
			case "spark": {
				this.sparking = true;
				const full = h >= SPARK_FULL;
				this.sparkHit(w, full ? 30 : 24);
				if (h % 8 === 1) se.spark();
				if (h === SPARK_FULL) se.chargeReady();
				break;
			}
			case "dragon":
				// 火の玉の あとも おしつづけると 火の いき（ほのおより 太い）
				if (h > 14) {
					this.firing = true;
					if (h % 3 === 1)
						w.add(new Flame(this.mouthX, this.mouthY, this.dir, this.vx));
					if (h % 4 === 2)
						w.add(
							new Flame(
								this.mouthX,
								this.mouthY - 2,
								this.dir,
								this.vx + this.dir * 0.8,
							),
						);
					if (h % 10 === 1) se.fire();
				}
				break;
			default:
				this.holding = false;
		}
	}

	private startAct(id: MoveId, n = 0): void {
		this.act = { id, k: 0, len: MOVES[id].len, hit: new Set(), n };
		this.dashing = false;
		this.holding = false;
		this.bufB = 0;
	}

	private endAct(): void {
		this.act = null;
	}

	/** 技を 1フレーム すすめる */
	private runAct(
		w: World,
		held: (b: Button) => boolean,
		hit: (b: Button) => boolean,
		ix: number,
		canJump: boolean,
		ph: Phys,
	): void {
		const a = this.act;
		if (!a) return;
		const m = MOVES[a.id];
		if (hit("b") && a.k > 0) this.bufB = 12;
		ph.maxV = m.mv ?? 0;
		ph.freeX = !!m.free;
		if (m.grav !== undefined) ph.grav = m.grav;
		if (m.fall !== undefined) ph.maxFall = m.fall;
		if (m.dive) ph.grav = 0.5;
		// パラソルは 技の あいだも ふわり
		if (
			this.ability === "parasol" &&
			!m.dive &&
			a.id !== "paraHeli" &&
			!this.onGround &&
			this.vy > 0 &&
			!held("down")
		) {
			this.gliding = true;
			ph.maxFall = Math.min(ph.maxFall, 1);
		}
		if (m.jumpOut && a.k > 2 && hit("a") && canJump) {
			this.endAct();
			this.dashing = ix === this.dir;
			this.dashDir = this.dir;
			this.jump(1);
			return;
		}
		this.step(w, a, held, ix, ph);
		if (this.act !== a) return;
		a.k++;
		if (m.next && this.bufB > 0 && a.k >= (m.link ?? a.len)) {
			this.startAct(m.next);
			return;
		}
		if (m.dive ? a.k > DIVE : a.k >= a.len) this.endAct();
	}

	// ───────── 能力：技の 中身 ─────────

	private step(
		w: World,
		a: Act,
		held: (b: Button) => boolean,
		ix: number,
		ph: Phys,
	): void {
		const k = a.k;
		const d = this.dir;
		switch (a.id) {
			// ───── ハンマー ─────
			case "hamSwing":
				if (k === 6) se.whoosh();
				if (k >= 7 && k <= 12) {
					const got = this.strike(w, this.front(20, 6, 2), 3);
					if (k === 7 && (this.smashFront(w, "hammer", 14) || got.length)) {
						se.hammer();
						w.shake(4, 1);
					}
				}
				break;
			case "hamSpin":
				// ぐるぐるハンマー：まわりながら すすむ
				this.vx = d * Math.max(0.8, 2.6 - k * 0.05);
				if (k % 9 === 0) {
					a.hit.clear();
					se.spin();
				}
				this.strike(w, this.around(16), 2);
				if (k % 6 === 0 && this.smashFront(w, "hammer", 12)) se.hammer();
				break;
			case "hamUp":
				// かちあげ：上の ひびわれ・くいの 下からも こわす
				if (k === 0 && this.onGround) this.vy = -2.6;
				if (k === 4) se.whoosh();
				if (k >= 5 && k <= 11) {
					this.strike(w, this.above(24, 20), 3);
					if (!a.n && this.smashAbove(w, "hammer")) {
						a.n = 1;
						se.hammer();
						w.shake(4, 1);
					}
				}
				break;
			case "hamPound":
				// じならし：まっすぐ おちて 着地で 地を はう 波
				if (k === 0) {
					this.vy = -1.6;
					se.whoosh();
				}
				this.strike(w, this.below(16, 6), 3);
				break;
			case "hamGiga":
				// おおきづち（ため）：2マス 先まで こわす 大ぶり
				if (k === 10) se.whoosh();
				if (k >= 12 && k <= 18) this.strike(w, this.front(30, 14, 2), 6);
				if (k === 12) {
					this.smashFront(w, "hammer", 14);
					this.smashFront(w, "hammer", 30);
					w.add(
						new Shockwave(
							this.cx + d * 14,
							this.bottom,
							d,
							"rock",
							"hammer",
							3,
						),
					);
					w.shake(10, 2);
					se.quake();
					se.hammer();
				}
				break;

			// ───── パラソル ─────
			case "paraSwing":
			case "paraSwing2":
				if (k === 0) se.whoosh();
				if (k < 8) {
					this.strike(w, this.front(16, 6, 0), 2);
					this.smashFront(w, "star", 12);
				}
				break;
			case "paraTwirl":
				// 3回目：くるくる まわって まわり じゅうに 当てる
				if (k === 0) {
					se.spin();
					this.vy = Math.min(this.vy, this.onGround ? -2.2 : -1.4);
				}
				if (k === 13) a.hit.clear();
				this.strike(w, this.around(18), 2);
				break;
			case "paraRush": {
				// かさの たて：前の とびどうぐを はじきながら とっしん
				this.vx = d * (k < 22 ? 3 : 3 - (k - 22) * 0.3);
				if (k % 10 === 0) a.hit.clear();
				this.strike(w, this.front(14, 4, 0), 2);
				const shield = this.front(18, 8, 2);
				for (const e of w.entities)
					if (e.shot && !e.dead && overlap(shield, e)) {
						e.die(w);
						se.block();
					}
				break;
			}
			case "paraHeli":
				// くるくる上昇：かさを まわして ふわっと 上がる
				if (k === 0) se.spin();
				if (k < 14) this.vy = Math.max(this.vy - 0.55, -2.8);
				else {
					ph.grav = 0.06;
					ph.maxFall = 0.6;
				}
				if (k < 20) {
					this.strike(w, this.above(26, 14), 2);
					this.smashAbove(w, "star");
				}
				if (k % 8 === 0) se.glide();
				break;
			case "paraDive": {
				// かさおとし：とじた かさで まっすぐ おりる。敵に 当たると はねる
				const got = this.strike(w, this.below(12, 8), 2);
				if (got.length) {
					this.vy = -4;
					this.endAct();
					se.boing();
				}
				break;
			}

			// ───── ほのお ─────
			case "fireDash":
				// 火の玉タックル：むてきで まっすぐ。こおり・つたを とかして すすむ
				if (k === 0) {
					se.fire();
					this.vy = Math.min(this.vy, 0);
				}
				this.vx = d * (k < 20 ? 4 : 4 - (k - 20) * 0.5);
				this.strike(w, this.around(11), 3);
				this.smashFront(w, "fire", 10);
				if (k % 2 === 0)
					w.ember(this.cx - d * 6, this.cy + (Math.random() - 0.5) * 8);
				if (k % 8 === 0) se.fire();
				break;
			case "fireRise":
				// ほのおの はしら：火を ふきおろして 上へ
				if (k === 0) {
					this.vy = -5.4;
					this.airUsed.add("rise");
					se.fire();
				}
				if (k < 14) {
					this.strike(
						w,
						{ x: this.x - 3, y: this.y - 8, w: this.w + 6, h: this.h + 8 },
						2,
					);
					this.smashAbove(w, "fire");
					if (k % 2 === 0) w.add(new Flame(this.cx, this.bottom - 2, 0, 0));
				}
				break;
			case "fireMeteor":
				// 流星おとし：下の こおりを とかしながら おちる。着地で 火が 走る
				if (k === 0) {
					this.vy = Math.max(this.vy, 2);
					se.fire();
				}
				this.strike(w, this.below(14, 6), 3);
				this.smashBelow(w, "fire");
				if (k % 2 === 0) w.ember(this.cx + (Math.random() - 0.5) * 10, this.y);
				break;

			// ───── こおり ─────
			case "iceSkate": {
				// スケート：氷の 上では ながく すべる。足もとの 溶岩は かためて わたる
				if (k === 0) {
					se.icebreath();
					if (this.onTile(w, TILE.ICE)) a.len += 22;
				}
				const left = a.len - k;
				this.vx = d * (left < 8 ? left * 0.4 : 3.2);
				if (k > 2 && !this.onGround) {
					this.endAct();
					break;
				}
				this.freezeHit(w, this.front(12, 2, 2), 2);
				const ty = Math.floor((this.bottom + 2) / T);
				for (const x of [this.cx, this.cx + d * 10]) {
					const tx = Math.floor(x / T);
					if (w.level.get(tx, ty) === TILE.LAVA) w.coolLava(tx, ty);
				}
				if (k % 4 === 0) w.dust(this.cx - d * 5, this.bottom);
				break;
			}
			case "iceSpikes":
				// つらら三本：上と ななめ上へ
				if (k === 4) {
					for (const [dx, vy] of [
						[0, -3.4],
						[0.55, -3],
						[-0.55, -3],
					])
						w.add(new IceShard(this.cx, this.y, dx * d, 0, vy));
					se.icebreath();
					se.freeze();
				}
				break;
			case "iceStomp":
				// しもふみ：下の 溶岩を かためて その上に おりる
				if (k === 0) {
					this.vy = Math.max(this.vy, 1.5);
					se.icebreath();
				}
				for (const dy of [2, 8]) {
					const ty = Math.floor((this.bottom + dy) / T);
					for (const x of [this.x + 2, this.x + this.w - 2]) {
						const tx = Math.floor(x / T);
						if (w.level.get(tx, ty) === TILE.LAVA) w.coolLava(tx, ty);
					}
				}
				this.freezeHit(w, this.below(14, 6), 2);
				break;

			// ───── でんき ─────
			case "sparkBurst": {
				// 大ほうでん：ひろがる でんきの わ
				if (k === 0) {
					se.burst();
					w.flash(3);
					w.shake(6, 1);
				}
				const r = 8 + k * 2.6;
				a.n = r;
				for (const e of w.entities) {
					if (!e.enemy || e.dead || a.hit.has(e)) continue;
					if (Math.hypot(e.cx - this.cx, e.cy - this.cy) < r + 6) {
						a.hit.add(e);
						e.hurt(w, 3, this.cx);
					}
				}
				if (k % 3 === 0) this.breakStarsAround(w, r);
				break;
			}
			case "sparkRush":
				// いなずまタックル：むてきで まっすぐ
				this.vx = d * (k < 18 ? 3.6 : 3.6 - (k - 18) * 0.5);
				if (k % 6 === 0) {
					a.hit.clear();
					se.spark();
				}
				this.strike(w, this.around(16), 2);
				this.smashFront(w, "star", 10);
				break;
			case "sparkBolt": {
				// かみなりの はしら：頭の 上へ のびる。ほしブロックは つきやぶる
				const tx = Math.floor(this.cx / T);
				const ty0 = Math.floor((this.y - 2) / T);
				let top = this.y - 96;
				for (let ty = ty0; ty >= ty0 - 6; ty--)
					if (w.level.solid(tx, ty)) {
						top = Math.max(top, (ty + 1) * T);
						break;
					}
				a.n = top;
				if (k === 3) se.bolt();
				if (k >= 3 && k <= 20) {
					if (k % 8 === 3) a.hit.clear();
					this.strike(
						w,
						{ x: this.cx - 6, y: top, w: 12, h: Math.max(4, this.y - top) },
						2,
					);
					const hy = Math.floor((top - 1) / T);
					if (k % 4 === 3 && w.level.get(tx, hy) === TILE.STAR)
						w.breakTile(tx, hy);
				}
				break;
			}
			case "sparkDrop":
				// ずどん：おりて 着地で 地を はう でんき
				if (k === 0) {
					this.vy = Math.max(this.vy, 2);
					se.spark();
				}
				this.strike(w, this.below(14, 6), 2);
				if (k % 6 === 0) se.spark();
				break;

			// ───── ブーメラン ─────
			case "cutChop":
				// てがたな（ブーメランが とんでいる あいだ）
				if (k === 0) se.slash();
				if (k >= 2 && k <= 6) this.strike(w, this.front(14, 4, 0), 1);
				if (k === 2) this.smashFront(w, "blade", 10);
				break;
			case "cutDash":
				// せんぷう切り：刃を まわして とっしん
				if (k === 0) se.spin();
				this.vx = d * (k < 16 ? 3.4 : 3.4 - (k - 16) * 0.5);
				if (k % 8 === 0) a.hit.clear();
				this.strike(w, this.around(13), 2);
				if (k % 4 === 0) this.smashFront(w, "blade", 10);
				break;
			case "cutDrop": {
				// 回転おとし：下の つたも 切る。敵で はねる
				if (k === 0) {
					this.vy = Math.max(this.vy, 1.5);
					se.spin();
				}
				this.smashBelow(w, "blade");
				const got = this.strike(w, this.below(16, 8), 2);
				if (got.length) {
					this.vy = -4.4;
					this.endAct();
					se.cutter();
				}
				break;
			}

			// ───── いし ─────
			case "rockUp":
				// いしあたま：頭だけ いしに して とびあがる。上の ひびわれを こわす
				if (k === 0) {
					this.vy = -4.6;
					this.airUsed.add("rockUp");
					se.stoneOn();
				}
				if (k < 16) {
					this.strike(w, this.above(14, 6), 3);
					if (this.smashAbove(w, "stone")) {
						se.thud();
						w.shake(4, 1);
					}
				}
				break;

			// ───── 剣 ─────
			case "sw1":
			case "sw2":
				if (k === 1) se.slash();
				if (k >= 2 && k <= 6)
					this.strike(w, this.front(18, a.id === "sw1" ? 8 : 10, 2), 2);
				if (k === 3) this.smashFront(w, "blade", 12);
				break;
			case "sw3":
				// しめの 大切り：ふみこんで ふりおろす
				this.vx = k < 8 ? d * 2.2 : this.vx * 0.6;
				if (k === 6) {
					se.slashBig();
					w.shake(3, 1);
					this.smashFront(w, "blade", 12);
					this.smashFront(w, "blade", 26);
				}
				if (k >= 6 && k <= 12) this.strike(w, this.front(24, 14, 4), 4);
				break;
			case "swThrust":
				// つき：ダッシュの いきおいで まっすぐ つらぬく
				if (k === 0) se.thrust();
				this.vx = d * (k < 10 ? 4.2 : Math.max(0, 4.2 - (k - 10) * 0.5));
				this.strike(
					w,
					{
						x: d > 0 ? this.x + this.w - 2 : this.x - 18,
						y: this.cy - 4,
						w: 20,
						h: 8,
					},
					3,
				);
				if (k % 3 === 0) this.smashFront(w, "blade", 16);
				break;
			case "swSpin":
				// 回転切り（空中）：はじめの 1回は ふわっと うく
				if (k === 0) {
					se.spin();
					if (!this.airUsed.has("spin")) {
						this.vy = Math.min(this.vy, -1.4);
						this.airUsed.add("spin");
					}
				}
				if (k === 10) a.hit.clear();
				this.strike(w, this.around(18), 2);
				if (k % 5 === 0) {
					this.smashFront(w, "blade", 12, 1);
					this.smashFront(w, "blade", 12, -1);
				}
				break;
			case "swRise":
				// のぼり切り
				if (k === 0) {
					this.vy = -5.6;
					this.airUsed.add("rise");
					se.slashBig();
				}
				if (k < 12) {
					this.strike(w, this.front(16, 22, 0), 3);
					this.smashAbove(w, "blade");
				}
				break;
			case "swPlunge": {
				// したづき：敵に 当たると はねる（空中の 技も もう一度 つかえる）
				if (k === 0) {
					this.vy = Math.max(this.vy, 1.5);
					se.thrust();
				}
				this.smashBelow(w, "blade");
				const got = this.strike(w, this.below(10, 10), 3);
				if (got.length) {
					this.vy = -5;
					this.airUsed.clear();
					this.endAct();
					se.slash();
				}
				break;
			}
			case "swWave":
				// つるぎの 波（ため）
				if (k === 3) {
					w.add(new SwordWave(this.cx + d * 10, this.cy, d));
					se.wave();
				}
				if (k >= 3 && k <= 7) this.strike(w, this.front(18, 8, 2), 2);
				break;

			// ───── 斧 ─────
			case "axChop":
				// まき割り（ダッシュから なら ふみこむ）。まるたを 割る
				this.vx = a.n && k < 8 ? d * 2.4 : this.vx * 0.7;
				if (k === 8) se.whoosh();
				if (k === 10) {
					se.chop();
					if (this.smashFront(w, "axe", 14)) w.shake(3, 1);
				}
				if (k >= 10 && k <= 15) this.strike(w, this.front(24, 10, 2), 4);
				break;
			case "axSlam":
				// たたきつけ：地を はう 波が まるた・つたを 割って すすむ
				if (k === 6) se.whoosh();
				if (k === 12) {
					this.smashFront(w, "axe", 14);
					w.add(
						new Shockwave(
							this.cx + d * 12,
							this.bottom,
							d,
							"rock",
							"axe",
							3,
							30,
						),
					);
					w.shake(8, 2);
					se.quake();
				}
				if (k >= 12 && k <= 16) this.strike(w, this.front(26, 6, 4), 5);
				break;
			case "axAir":
				// 空中わり：前と 下に ふりおろす
				if (k === 4) se.whoosh();
				if (k === 6) {
					se.chop();
					this.smashFront(w, "axe", 12);
				}
				if (k >= 6 && k <= 12) this.strike(w, this.front(22, 8, 10), 4);
				break;
			case "axDrop":
				// 大木おとし：下の まるたを 割りながら おちる
				if (k === 0) {
					this.vy = -2;
					se.whoosh();
				}
				this.smashBelow(w, "axe");
				this.strike(w, this.below(14, 8), 4);
				break;
			case "axWhirl":
				// つむじかぜ（ため）：←→で むきを かえながら まわる。おわると 目が まわる
				if (ix !== 0) this.dir = ix;
				if (k % 10 === 0) {
					a.hit.clear();
					se.spin();
				}
				this.strike(w, this.around(22), 3);
				if (k % 8 === 0) {
					this.smashFront(w, "axe", 14, 1);
					this.smashFront(w, "axe", 14, -1);
				}
				if (k === a.len - 1) this.lagT = 16;
				break;

			// ───── ドラゴン ─────
			case "dTriple":
				// 三つまた火の玉：上・ななめ上・前
				if (k === 3) {
					for (const ang of [-1.2, -0.7, -0.2])
						w.add(
							new Fireball(
								this.mouthX,
								this.mouthY,
								d * Math.cos(ang) * 3.2,
								Math.sin(ang) * 3.2,
							),
						);
					this.throwT = 12;
					se.fireball();
				}
				break;
			case "dDive":
				// ななめ急降下：むてき。ひびわれを こわし、着地で 火が 走る
				if (k === 0) {
					this.flying = false;
					se.swoop();
				}
				this.vx = d * 2.6;
				this.vy = 5.5;
				this.strike(w, this.around(12), 3);
				this.smashBelow(w, "stone");
				this.smashFront(w, "stone", 9);
				if (k % 2 === 0) w.ember(this.cx - d * 6, this.y);
				break;

			// ───── 魔女 ─────
			case "wBroom":
				// ほうき とっしん：おちずに まっすぐ とぶ（すきまを こえられる）
				if (k === 0) {
					se.broom();
					this.airUsed.add("broom");
				}
				this.vx = d * (k < 30 ? 3.6 : 3.6 - (k - 30) * 0.4);
				this.vy = 0;
				if (k % 10 === 0) a.hit.clear();
				this.strike(w, this.front(12, 4, 2), 2);
				if (k % 3 === 0) w.sparkle(this.cx - d * 12, this.bottom, 1);
				break;
			case "wLift":
				// ほうきで 上へ
				if (k === 0) {
					se.broom();
					this.airUsed.add("lift");
				}
				if (k < 18) this.vy = -3.4;
				else ph.grav = GRAVITY;
				this.strike(w, this.above(14, 6), 2);
				if (k % 3 === 0) w.sparkle(this.cx, this.bottom + 4, 1);
				break;
			case "wBurst":
				// 星の はなび（ため）：8ほうこうに 星を とばす
				if (k === 4) {
					for (let i = 0; i < 8; i++) {
						const ang = (i * Math.PI) / 4;
						w.add(
							new MagicStar(
								this.cx,
								this.cy,
								Math.cos(ang) * 2.6,
								Math.sin(ang) * 2.6,
								false,
							),
						);
					}
					se.burst();
					w.flash(2);
				}
				break;

			// ───── ユニコーン ─────
			case "uCharge": {
				// つの とっしん：むてき・とげの 上も 走れる。B を おしつづけると ながく
				if (k === 0) se.neigh();
				if (held("b") && k < 84) a.len = Math.max(a.len, k + 9);
				const left = a.len - k;
				const top = a.n ? 3.8 : 3.4;
				this.vx =
					d * (k < 4 && !a.n ? 1.6 + k * 0.5 : left < 8 ? left * 0.4 : top);
				if (k % 12 === 0) a.hit.clear();
				this.strike(w, this.front(12, 4, 2), 3);
				this.smashFront(w, "star", 10);
				if (k % 8 === 0 && this.onGround) {
					se.gallop();
					w.dust(this.cx - d * 5, this.bottom);
				}
				break;
			}
			case "uUpper":
				// つのアッパー
				if (k === 0) {
					this.vy = -5.2;
					this.airUsed.add("upper");
					se.neigh();
				}
				if (k < 12) {
					this.strike(
						w,
						{
							x: this.x - 2 + d * 4,
							y: this.y - 14,
							w: this.w + 4,
							h: this.h + 10,
						},
						3,
					);
					this.smashAbove(w, "star");
				}
				break;
			case "uGallop":
				// 空かけ：空中を まっすぐ かける
				if (k === 0) {
					se.gallop();
					this.airUsed.add("gallop");
				}
				this.vx = d * 3.8;
				this.vy = 0;
				this.strike(w, this.front(12, 4, 2), 3);
				break;
			case "uStomp": {
				// ひづめふみ：敵に 当たると 高く はねて 空中の 技が もどる
				if (k === 0) this.vy = Math.max(this.vy, 2);
				const got = this.strike(w, this.below(14, 8), 3);
				if (got.length) {
					this.vy = -5;
					this.airUsed.clear();
					this.endAct();
					se.boing();
				}
				break;
			}
		}
	}

	/** おりる 技の 着地 */
	private diveLand(w: World, id: MoveId): void {
		this.endAct();
		w.dust(this.cx, this.bottom);
		switch (id) {
			case "hamPound":
				this.smashBelow(w, "hammer");
				this.waves(w, "rock", "hammer", 2);
				this.landHit(w, 3);
				w.shake(10, 2);
				se.quake();
				this.lagT = 10;
				break;
			case "paraDive":
			case "cutDrop":
				this.smashBelow(w, id === "cutDrop" ? "blade" : "star");
				se.land();
				this.lagT = 4;
				break;
			case "fireMeteor":
				this.smashBelow(w, "fire");
				this.waves(w, "fire", "fire", 2);
				w.shake(5, 1);
				se.fire();
				this.lagT = 6;
				break;
			case "iceStomp":
				this.waves(w, "frost", "none", 1);
				w.shake(4, 1);
				se.shatter();
				this.lagT = 6;
				break;
			case "sparkDrop":
				this.waves(w, "spark", "star", 2, 30);
				se.bolt();
				this.lagT = 6;
				break;
			case "swPlunge":
				this.smashBelow(w, "blade");
				se.land();
				this.lagT = 6;
				break;
			case "axDrop":
				this.smashBelow(w, "axe");
				this.waves(w, "rock", "axe", 3);
				this.landHit(w, 3);
				w.shake(10, 2);
				se.quake();
				this.lagT = 10;
				break;
			case "dDive":
				this.smashBelow(w, "stone");
				this.waves(w, "fire", "fire", 2);
				this.landHit(w, 3);
				w.shake(10, 2);
				se.quake();
				this.lagT = 8;
				break;
			case "uStomp":
				this.waves(w, "star", "star", 2, 14);
				this.vy = -2.6;
				this.onGround = false;
				this.airUsed.clear();
				se.thud();
				break;
			default:
				break;
		}
	}

	/** かべに ぶつかった（とっしん技は はねかえる・ごろごろ岩は とまる） */
	private bumpWall(w: World): void {
		const a = this.act;
		// こわせる かべなら こわして そのまま すすむ
		const tool = this.roll > 0 ? "stone" : a ? MOVES[a.id].tool : undefined;
		if (tool && this.smashFront(w, tool, 8)) return;
		if (a && MOVES[a.id].bump) {
			this.endAct();
			se.thud();
			w.shake(4, 1);
			w.dust(this.cx + this.dir * 6, this.cy);
			this.vx = -this.dir * 1.4;
			if (this.onGround) this.vy = -2;
			this.lagT = 6;
		}
		if (this.mode === "stone" && this.roll > 0) {
			this.roll = 0;
			se.thud();
			w.shake(5, 1);
		}
	}

	/** いしの あいだ（ごろごろ岩も） */
	private stoneStep(w: World, hit: (b: Button) => boolean, ph: Phys): void {
		// いし：うごけない・むてき。B か A で もどる
		ph.freeX = true;
		if (this.roll > 0) {
			// ごろごろ岩：まえの ひびわれ かべを こわして ころがる
			this.roll--;
			this.vx = this.dir * (this.roll > 10 ? 3.2 : this.roll * 0.32);
			this.smashFront(w, "stone", 9);
			if (this.onGround && this.roll % 8 === 0) {
				w.dust(this.cx - this.dir * 5, this.bottom);
				se.gallop();
			}
		} else this.vx *= this.onGround ? 0.7 : 0.96;
		this.rollAng += this.vx / 6;
		ph.grav = this.swimming ? 0.2 : 0.5;
		ph.maxFall = this.swimming ? 3 : 6.5;
		if (this.modeT > 20 && (hit("b") || hit("a"))) {
			this.mode = "normal";
			this.modeT = 0;
			this.roll = 0;
			this.rollAng = 0;
			this.heavy = false;
			se.stoneOn();
			w.poof(this.cx, this.cy);
		}
	}

	private toStone(w: World, roll: boolean, heavy: boolean): void {
		this.mode = "stone";
		this.modeT = 0;
		this.dashing = false;
		this.holding = false;
		this.roll = roll ? 56 : 0;
		this.rollAng = 0;
		this.heavy = heavy;
		if (!roll) this.vx *= 0.3;
		if (!this.onGround) this.vy = Math.max(this.vy, heavy ? 3 : 1);
		se.stoneOn();
		w.dust(this.cx, this.bottom);
	}

	private throwBoomerang(w: World, opt: { big?: boolean; up?: boolean }): void {
		if (this.boomerang && !this.boomerang.dead) return;
		this.boomerang = new Boomerang(this, this.dir, opt);
		w.add(this.boomerang);
		this.throwT = 12;
		if (opt.big) se.slashBig();
		se.cutter();
	}

	/** おのなげ（もどってくるまで つぎは なげられない） */
	private throwAxe(w: World): void {
		if (this.axe && !this.axe.dead) return;
		this.axe = new ThrownAxe(this, this.dir);
		w.add(this.axe);
		this.throwT = 14;
		se.whoosh();
	}

	/** ドラゴンの 火の玉（おしつづけると 火の いきに なる） */
	private shootFire(w: World): void {
		this.holding = true;
		this.holdT = 0;
		if (this.throwT > 0) return;
		w.add(
			new Fireball(
				this.mouthX + this.dir * 2,
				this.mouthY,
				this.dir * 3.4,
				0,
				true,
			),
		);
		this.throwT = 16;
		se.fireball();
	}

	/** 魔女の おいかける 星（3つまで） */
	private castStar(w: World): void {
		this.stars = this.stars.filter((s) => !s.dead);
		if (this.stars.length >= 3 || this.throwT > 6) return;
		const s = new MagicStar(
			this.mouthX,
			this.mouthY - 1,
			this.dir * 2.4,
			-0.6,
			true,
		);
		this.stars.push(s);
		w.add(s);
		this.throwT = 12;
		se.magic();
	}

	/** まほうの 足場（空中で 1回。足もとに 出る） */
	private makeSlab(w: World): void {
		this.airUsed.add("slab");
		if (this.slab && !this.slab.dead) {
			this.slab.dead = true;
			w.sparkle(this.slab.cx, this.slab.cy, 3);
		}
		this.slab = new MagicPlatform(this.cx, this.bottom + 2);
		w.add(this.slab);
		// その場で 止まって 次の フレームで 乗る
		this.vy = 0;
		this.flying = false;
		this.throwT = 10;
		w.sparkle(this.cx, this.bottom + 4, 4);
		se.platform();
	}

	// ───────── 能力：当たり ─────────

	/** 体の 前の 箱：len px 前へ・up px 上へ・dn px 下へ */
	private front(len: number, up = 6, dn = 2): Box {
		return {
			x: this.dir > 0 ? this.x + this.w - 2 : this.x - len + 2,
			y: this.y - up,
			w: len,
			h: this.h + up + dn,
		};
	}
	private around(r: number): Box {
		return { x: this.cx - r, y: this.cy - r, w: r * 2, h: r * 2 };
	}
	private above(wd: number, h: number): Box {
		return { x: this.cx - wd / 2, y: this.y - h, w: wd, h: h + 4 };
	}
	private below(wd: number, h: number): Box {
		return { x: this.cx - wd / 2, y: this.bottom - 4, w: wd, h: h + 4 };
	}

	/** 技の 当たり（同じ 技で 同じ 相手には 1回） */
	private strike(w: World, box: Box, dmg: number): Entity[] {
		return hitArea(w, box, dmg, this.cx, this.act?.hit);
	}

	/** こおらせる 当たり：こおる 敵は 氷に、ほかは いたい */
	private freezeHit(w: World, box: Box, dmg: number): void {
		const once = this.act?.hit;
		for (const e of w.entities) {
			if (!e.enemy || e.dead || !overlap(box, e) || once?.has(e)) continue;
			once?.add(e);
			if (e.freezable) freezeFoe(w, e);
			else e.hurt(w, dmg, this.cx);
		}
	}

	/** 着地の まわりに 当てる（大技の 着地） */
	private landHit(w: World, dmg: number): void {
		hitArea(
			w,
			{ x: this.cx - 24, y: this.bottom - 14, w: 48, h: 16 },
			dmg,
			this.cx,
		);
	}

	/** 左右に 地を はう 波を 出す */
	private waves(
		w: World,
		look: WaveLook,
		tool: Tool,
		dmg: number,
		life?: number,
	): void {
		for (const d of [-1, 1])
			w.add(
				new Shockwave(this.cx + d * 6, this.bottom, d, look, tool, dmg, life),
			);
	}

	/** 前の マス（体の 上と 下の 行）を こわす */
	private smashFront(
		w: World,
		tool: Tool,
		dist: number,
		dir = this.dir,
	): boolean {
		const tx = Math.floor((this.cx + dir * dist) / T);
		let any = false;
		for (const ty of new Set([
			Math.floor((this.y + 2) / T),
			Math.floor((this.bottom - 2) / T),
		]))
			if (smashTile(w, tx, ty, tool)) any = true;
		return any;
	}

	/** 頭の 上の マス */
	private smashAbove(w: World, tool: Tool): boolean {
		const ty = Math.floor((this.y - 6) / T);
		let any = false;
		for (const tx of new Set([
			Math.floor((this.x + 2) / T),
			Math.floor((this.x + this.w - 2) / T),
		]))
			if (smashTile(w, tx, ty, tool)) any = true;
		return any;
	}

	/** 足の 下の マス */
	private smashBelow(w: World, tool: Tool): boolean {
		const ty = Math.floor((this.bottom + 2) / T);
		let any = false;
		for (const tx of new Set([
			Math.floor((this.x + 2) / T),
			Math.floor((this.x + this.w - 2) / T),
		]))
			if (smashTile(w, tx, ty, tool)) any = true;
		return any;
	}

	/** まわりの ほしブロックを こわす */
	private breakStarsAround(w: World, r: number): void {
		const tx0 = Math.floor((this.cx - r) / T);
		const tx1 = Math.floor((this.cx + r) / T);
		const ty0 = Math.floor((this.cy - r) / T);
		const ty1 = Math.floor((this.cy + r) / T);
		for (let ty = ty0; ty <= ty1; ty++)
			for (let tx = tx0; tx <= tx1; tx++)
				if (
					w.level.get(tx, ty) === TILE.STAR &&
					Math.hypot(tx * T + 8 - this.cx, ty * T + 8 - this.cy) < r
				)
					w.breakTile(tx, ty);
	}

	/** すいこみ：口の 前の 扇形に いる すいこめる ものを 引きよせる。まだ 引きよせ中の 数を かえす */
	private suck(w: World): number {
		let pulling = 0;
		const mx = this.mouthX;
		const my = this.mouthY;
		for (const e of w.entities) {
			if (e.dead || !e.inhalable) continue;
			const dx = (e.cx - mx) * this.dir;
			const dy = e.cy - my;
			if (
				dx < -8 ||
				dx > SUCK_RANGE ||
				Math.abs(dy) > 14 + Math.max(0, dx) * 0.3
			)
				continue;
			e.pulledT = 3;
			const d = Math.hypot(e.cx - mx, dy);
			if (d < 8) {
				this.take(w, e);
				continue;
			}
			const step = Math.min(d, 1.3 + (SUCK_RANGE - Math.max(0, dx)) / 13);
			e.x += ((mx - e.cx) / d) * step;
			e.y += ((my - e.cy) / d) * step;
			pulling++;
		}
		// ほしブロックも はがして すいこむ（口の 高さの 行だけ。石の かべの 向こうは とどかない）
		if (this.modeT % 6 === 3) {
			const rows = [
				...new Set([Math.floor((my - 5) / T), Math.floor((my + 5) / T)]),
			];
			for (let i = 0; i < 4; i++) {
				const tx = Math.floor((mx + this.dir * (i * T + 2)) / T);
				let wall = false;
				for (const ty of rows) {
					if (w.level.get(tx, ty) === TILE.STAR) {
						w.level.set(tx, ty, TILE.EMPTY);
						w.add(new FlyingBlock(tx * T, ty * T));
						return pulling + 1;
					}
					if (w.level.solid(tx, ty)) wall = true;
				}
				if (wall) break;
			}
		}
		// 吸いこみの 風
		if (this.modeT % 3 === 0)
			w.wind(
				mx + this.dir * (20 + Math.random() * 36),
				my + (Math.random() - 0.5) * 22,
				mx,
				my,
			);
		return pulling;
	}

	private take(w: World, e: Entity): void {
		e.dead = true;
		const kind = e.ability !== "none" ? [e.ability] : [];
		if (!this.mouth) this.mouth = { ability: e.ability, count: 1, kinds: kind };
		else {
			if (kind.length && !this.mouth.kinds.includes(e.ability))
				this.mouth.kinds.push(e.ability);
			this.mouth.count++;
			if (this.mouth.ability === "none") this.mouth.ability = e.ability;
			// 2つめ 以上：ほっぺが ふくらむ 合図
			se.gulp();
			w.sparkle(this.mouthX, this.mouthY, 3);
		}
		if (e.enemy && e.points) w.addScore(e.points, e.cx, e.y);
	}

	/** はきだす。すいこんだ 数が 多いほど 強い 星（2つで 大きな 星・3つ 以上で きょだい星） */
	private spit(w: World): void {
		const n = this.mouth?.count ?? 1;
		// 大きな 星ほど すこし 高く（床に めりこまないように）
		const sy =
			n >= 3 ? this.bottom - 11 : n >= 2 ? this.bottom - 9 : this.cy - 1;
		w.add(new StarShot(this.mouthX, sy, this.dir, n));
		this.mouth = null;
		this.mode = "exhale";
		this.modeT = 0;
		this.vx -= this.dir * (n >= 3 ? 1.8 : n >= 2 ? 1.2 : 0.8);
		se.spit();
		if (n >= 3) {
			se.boom();
			w.shake(8, 2);
		}
	}

	private exhale(w: World): void {
		w.add(new AirPuff(this.mouthX, this.cy, this.dir));
		this.mode = "exhale";
		this.modeT = 0;
		se.exhale();
	}

	/** コピールーレット：だんだん ゆっくり まわる。B か A で とめる（とめなければ じどうで とまる） */
	private spinRoulette(w: World, input: Input): void {
		const r = this.roulette;
		if (!r) return;
		r.t++;
		const step = r.t < 50 ? 3 : r.t < 80 ? 5 : 8;
		if (r.t - r.at >= step) {
			r.at = r.t;
			r.i = (r.i + 1) % r.list.length;
			se.tick();
		}
		const stop = r.t > 8 && (input.pressed("b") || input.pressed("a"));
		if (stop || r.t >= 110) {
			this.roulette = null;
			this.gain(w, r.list[r.i]);
		}
	}

	private gain(w: World, ab: Ability): void {
		this.ability = ab;
		this.resetMoves();
		w.freeze(40);
		w.flash(6);
		// 文字は 出さない：能力の アイコンを 出す
		w.showAbility(ab);
		w.sparkle(this.cx, this.cy, 10);
		se.copy();
	}

	/** C：なかまを よぶ・もどす・能力を すてる */
	private pressC(w: World, held: (b: Button) => boolean): void {
		if (this.ability !== "none") {
			if (held("down") || w.helper) this.dropAbility(w, true);
			else this.summon(w);
		} else if (w.helper) this.recall(w, w.helper);
	}

	dropAbility(w: World, byChoice: boolean): void {
		w.add(
			new AbilityStar(
				this.cx,
				this.y,
				this.ability,
				byChoice ? this.dir : -this.dir,
			),
		);
		this.ability = "none";
		this.resetMoves();
		if (this.mode === "stone") {
			this.mode = "normal";
			this.modeT = 0;
		}
		se.drop();
	}

	/** 能力を なかまに して よびだす */
	private summon(w: World): void {
		const h = new Helper(this.cx, this.bottom, this.ability, this.dir);
		w.helper = h;
		w.add(h);
		w.sparkle(this.cx, this.cy, 8);
		w.showAbility(this.ability);
		this.ability = "none";
		this.resetMoves();
		this.throwT = 10;
		se.summon();
	}

	/** なかまを もどして、その 能力を もらう */
	private recall(w: World, h: Helper): void {
		h.leave(w);
		this.gain(w, h.ability);
		se.recall();
	}

	/** でんき：まわりの 敵と ほしブロックに 当てる */
	private sparkHit(w: World, r: number): void {
		for (const e of w.entities)
			if (e.enemy && !e.dead && Math.hypot(e.cx - this.cx, e.cy - this.cy) < r)
				e.hurt(w, 1, this.cx);
		if (this.holdT % 6 === 0) this.breakStarsAround(w, r + 2);
	}

	// ───────── ダメージ ─────────

	/** ダメージ。受けたら true。溶岩は むてき中でも はねあがる */
	/** dmg：へる 体力（ボスの 一撃は 2） */
	hurt(w: World, fromX: number, kind: HurtKind = "enemy", dmg = 1): boolean {
		if (this.dying || w.missing) return false;
		if (kind === "lava") {
			this.vy = -5.6;
			this.onGround = false;
			this.endAct();
			this.flying = false;
			if (this.mode === "stone" || this.mode === "puffed") {
				this.mode = "normal";
				this.modeT = 0;
			}
			if (this.t % 6 === 0) w.steam(this.cx, this.bottom);
		}
		if (this.inv > 0 || this.guardT > 0) return false;
		if (this.mode === "stone" && kind !== "lava") return false;
		// むてきの 技（とっしん など）：敵も とげも へいき
		const a = this.act;
		if (a && a.k < (MOVES[a.id].inv ?? 0) && kind !== "lava") return false;
		this.hp = Math.max(0, this.hp - dmg);
		this.inv = 100;
		this.stun = 18;
		this.vx = (this.cx < fromX ? -1 : 1) * 2;
		this.vy =
			kind === "lava"
				? -5.6
				: kind === "spike"
					? -3.6
					: kind === "ceil"
						? 1.5
						: -2.6;
		// 口の 中身は そのまま（ほおばった まま ふっとぶ）。ほかの 動きは やめる（ルーレットも はずれ）
		this.roulette = null;
		if (this.mode !== "full" && this.mode !== "swallow") {
			this.mode = "normal";
			this.modeT = 0;
		}
		this.dashing = false;
		this.ducking = false;
		this.jumpBuf = 0;
		this.resetMoves();
		if (this.ability !== "none") this.dropAbility(w, false);
		if (kind === "lava") {
			se.lava();
			for (let i = 0; i < 4; i++) w.ember(this.cx, this.bottom);
		} else se.hurt();
		w.shake(8, 2);
		if (this.hp <= 0) w.miss();
		return true;
	}

	heal(w: World, n: number): void {
		const before = this.hp;
		this.hp = Math.min(MAX_HP, this.hp + n);
		if (this.hp === before) w.addScore(500, this.cx, this.y);
		se.heal();
	}

	/** 足の 下の マス（左右の 足の どちらか） */
	private onTile(w: World, tile: number): boolean {
		const ty = Math.floor((this.bottom + 1) / T);
		return [this.x + 1, this.x + this.w - 1].some(
			(x) => w.level.get(Math.floor(x / T), ty) === tile,
		);
	}

	private onCloud(w: World): boolean {
		const ty = Math.floor((this.bottom + 1) / T);
		const l = Math.floor((this.x + 1) / T);
		const r = Math.floor((this.x + this.w - 1) / T);
		const cloud = (tx: number) => w.level.get(tx, ty) === TILE.CLOUD;
		return (
			(cloud(l) || cloud(r)) && !w.level.solid(l, ty) && !w.level.solid(r, ty)
		);
	}

	private onSpike(w: World): boolean {
		const ty = Math.floor((this.bottom - 1) / T);
		for (const x of [this.x + 2, this.x + this.w - 2]) {
			const tx = Math.floor(x / T);
			if (w.level.get(tx, ty) === TILE.SPIKE && this.bottom > ty * T + 7)
				return true;
		}
		return false;
	}

	private onCeilSpike(w: World): boolean {
		const ty = Math.floor((this.y + 1) / T);
		for (const x of [this.x + 2, this.x + this.w - 2]) {
			const tx = Math.floor(x / T);
			if (w.level.get(tx, ty) === TILE.SPIKE_DOWN && this.y < (ty + 1) * T - 7)
				return true;
		}
		return false;
	}

	/** にじの あとを すすめる */
	private updateTrail(): void {
		for (const p of this.trail) p.t++;
		this.trail = this.trail.filter((p) => p.t < 14);
		const a = this.act;
		if (a && RAINBOW_MOVES.has(a.id))
			this.trail.push({ x: this.cx - this.dir * 3, y: this.cy, t: 0 });
	}

	// ───────── 描く ─────────

	pose(): PomPose {
		if (this.dying) return "dead";
		if (this.mode === "stone") return "stone";
		if (this.stun > 0) return "hurt";
		const step = Math.floor(this.walkT / 7) % 2 === 0 ? 1 : 2;
		switch (this.mode) {
			case "puffed":
				return this.flapT > 0 ? "puff2" : "puff1";
			case "inhale":
				return "inhale";
			case "full":
				return this.walkT > 0 ? (step === 1 ? "full1" : "full2") : "full";
			case "swallow":
				return "swallow";
			case "exhale":
				return "spit";
			case "slide":
				return "slide";
			case "normal":
				break;
		}
		const a = this.act;
		if (a) {
			if (a.id === "uCharge" || a.id === "uGallop")
				return Math.floor(a.k / 3) % 2 ? "run1" : "run2";
			if (a.id === "rockUp") return a.k < 16 ? "stone" : "fall";
			return MOVES[a.id].pose ?? "attack";
		}
		if (this.lagT > 0) return "land";
		if (this.firing || this.freezing || this.sparking || this.throwT > 0)
			return "attack";
		if (this.swimming)
			return this.flapT > 0 || Math.floor(this.t / 16) % 2 === 0
				? "swim1"
				: "swim2";
		if (this.chargeT >= CHARGE_SHOW && CHARGE[this.ability] && this.onGround)
			return "charge";
		if (this.ducking) return "duck";
		if (!this.onGround) return this.vy < 0 ? "jump" : "fall";
		if (this.landT > 0) return "land";
		if (this.dashing && this.walkT > 0)
			return Math.floor(this.walkT / 4) % 2 === 0 ? "run1" : "run2";
		if (this.walkT > 0) return step === 1 ? "walk1" : "walk2";
		return "stand";
	}

	/** かぶりものの ゆれ（つばさの はばたき など） */
	private flick(): number {
		switch (this.ability) {
			case "dragon":
				return this.flying
					? Math.floor(this.t / (this.flapT > 0 ? 2 : 6))
					: Math.floor(this.t / 24);
			case "witch":
			case "unicorn":
			case "sword":
			case "axe":
				return Math.floor(this.t / 10);
			default:
				return Math.floor(this.t / 5);
		}
	}

	/** いま もっている ぶきの 描きかた */
	private weapon(): WeaponDraw | null {
		if (this.swimming || this.dying || this.stun > 0) return null;
		const a = this.act;
		const cx = this.cx + this.dir * 3;
		const cy = this.cy + 1;
		const at = (step: number, back = false, scale?: number): WeaponDraw => ({
			kind: "sword",
			step,
			x: cx,
			y: cy,
			back,
			scale,
		});
		const pick = (list: number[], k: number) =>
			list[Math.min(list.length - 1, Math.max(0, k))];
		/** 頭の 上に ふりかぶる */
		const raised = (step: number): WeaponDraw => ({
			...at(step),
			x: this.cx - this.dir * 1,
			y: this.cy - 3,
		});
		if (!a) {
			if (this.mode !== "normal") return null;
			// もっているだけ（剣は かまえ・斧は かつぐ）
			if (this.ability === "sword")
				return {
					...at(this.chargeT >= CHARGE_SHOW ? 10 : 13),
					x: this.cx + this.dir * 4,
				};
			if (this.ability === "axe" && !(this.axe && !this.axe.dead))
				return {
					...at(this.chargeT >= CHARGE_SHOW ? 9 : 11, true),
					kind: "axe",
					x: this.cx - this.dir * 1,
					y: this.cy,
				};
			return null;
		}
		const k = a.k;
		switch (a.id) {
			case "hamSwing":
				return { ...at(k < 7 ? 10 : k < 10 ? 15 : 3, true), kind: "hammer" };
			case "hamSpin":
				return { ...at((k * 3) % 16), kind: "hammer" };
			case "hamUp":
				return { ...at(k < 5 ? 4 : k < 8 ? 14 : 12), kind: "hammer" };
			case "hamPound":
				return { ...at(4), kind: "hammer", y: this.cy + 2 };
			case "hamGiga":
				return {
					...at(k < 12 ? 10 : k < 15 ? 0 : 3, k < 12, 1.5),
					kind: "hammer",
				};
			case "paraDive":
				return { ...at(4), kind: "brolly", x: this.cx, y: this.bottom - 3 };
			case "sw1":
				return at(pick([12, 13, 15, 1, 3], k));
			case "sw2":
				return at(pick([4, 3, 1, 15, 13, 12], k));
			case "sw3":
				return k < 6 ? raised(11) : at(pick([12, 14, 1, 3, 4], k - 6));
			case "swThrust":
				return { ...at(0), x: cx + this.dir * 3 };
			case "swSpin":
				return at((k * 3) % 16);
			case "swRise":
				return at(k < 3 ? 2 : pick([14, 13, 12], k - 3));
			case "swPlunge":
				return { ...at(4), x: this.cx, y: this.cy + 3 };
			case "swWave":
				return k < 3 ? raised(11) : at(pick([13, 15, 1, 3], k - 3));
			case "axChop":
				return {
					...at(k < 10 ? 11 : pick([13, 15, 1, 3], k - 10), k < 10),
					kind: "axe",
				};
			case "axSlam":
				return {
					...at(k < 12 ? 9 : pick([12, 14, 1, 4], k - 12), k < 12),
					kind: "axe",
				};
			case "axAir":
				return {
					...at(k < 6 ? 12 : pick([13, 15, 1, 2, 3, 4], k - 6)),
					kind: "axe",
				};
			case "axDrop":
				return { ...at(4), kind: "axe", x: this.cx, y: this.cy + 2 };
			case "axWhirl":
				return { ...at((k * 2) % 16), kind: "axe" };
			case "wBroom":
			case "wLift":
				return {
					...at(0),
					kind: "broom",
					x: this.cx - this.dir * 1,
					y: this.bottom - 1,
				};
			default:
				return null;
		}
	}

	private drawWeapon(c: CanvasRenderingContext2D, wp: WeaponDraw): void {
		const s = weaponSprite(wp.kind, wp.step);
		const flip = this.dir < 0;
		if (wp.scale) {
			c.save();
			c.translate(Math.round(wp.x), Math.round(wp.y));
			c.scale(wp.scale, wp.scale);
			drawSprite(c, s, 0, 0, flip);
			c.restore();
		} else drawSprite(c, s, wp.x, wp.y, flip);
	}

	/** かさを 手に もって ふって いる（drawFx・weapon が かさを かく）とき */
	private brollyOut(): boolean {
		const a = this.act;
		if (this.ability !== "parasol" || !a) return false;
		switch (a.id) {
			case "paraSwing":
			case "paraSwing2":
				return a.k < 10;
			case "paraTwirl":
			case "paraRush":
			case "paraDive":
				return true;
			default:
				return false;
		}
	}

	draw(c: CanvasRenderingContext2D, w: World): void {
		if (
			!this.dying &&
			this.inv > 0 &&
			this.inv < 96 &&
			Math.floor(this.inv / 3) % 2 === 0
		)
			return;
		const it = items();
		const a = this.act;
		let flip = this.dir < 0;
		if (a && MOVES[a.id].spin && Math.floor(a.k / 3) % 2 === 1) flip = !flip;
		this.drawTrail(c);
		const wp = this.weapon();
		if (wp?.back) this.drawWeapon(c, wp);
		// かさを ふって いる あいだは 頭の かさを しまう（かさが 2本に 見えないように）
		const body: Sprite = pomSprite(
			this.pose(),
			this.brollyOut() ? "none" : this.ability,
			this.flick(),
		);
		if (this.mode === "stone" && this.rollAng !== 0) {
			// ごろごろ：90度 きざみで まわす（ドットが くずれない）
			const q = Math.round(this.rollAng / (Math.PI / 2)) * (Math.PI / 2);
			c.save();
			c.translate(Math.round(this.cx), Math.round(this.cy));
			c.rotate(q);
			drawSprite(c, body, 0, this.h / 2, flip);
			c.restore();
		} else drawSprite(c, body, this.cx, this.bottom, flip);
		if (wp && !wp.back) this.drawWeapon(c, wp);
		this.drawFx(c, w, it);
	}

	/** にじの あと（ユニコーン） */
	private drawTrail(c: CanvasRenderingContext2D): void {
		for (const p of this.trail) {
			c.globalAlpha = 1 - p.t / 14;
			RAINBOW.forEach((col, i) => {
				c.fillStyle = col;
				c.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 3 + i, 3, 1);
			});
		}
		c.globalAlpha = 1;
	}

	/** 技の 見た目（切った あと・ほのおの よろい・いなずま など） */
	private drawFx(
		c: CanvasRenderingContext2D,
		w: World,
		it: ReturnType<typeof items>,
	): void {
		const a = this.act;
		const d = this.dir;
		if (this.sparking)
			drawZaps(c, this.cx, this.cy, this.holdT >= SPARK_FULL ? 30 : 24, w.t);
		// ためおわり：光の つぶが まわる
		const need = CHARGE[this.ability];
		if (need && this.chargeT >= need && !a)
			for (const o of [0, Math.PI]) {
				const ang = this.t * 0.3 + o;
				drawSprite(
					c,
					it.sparkle,
					this.cx + Math.cos(ang) * 11,
					this.cy + Math.sin(ang) * 9,
				);
			}
		if (!a) return;
		const k = a.k;
		const cx = this.cx;
		const cy = this.cy;
		switch (a.id) {
			case "sw1":
				if (k >= 2 && k <= 6) slashArc(c, cx, cy, 15, 13, 3, d, k - 2);
				break;
			case "sw2":
				if (k >= 2 && k <= 6) slashArc(c, cx, cy, 15, 4, 13, d, k - 2);
				break;
			case "sw3":
			case "swWave":
				if (k >= 6 && k <= 11) slashArc(c, cx, cy, 20, 11, 4, d, k - 6);
				break;
			case "swSpin":
				ringArc(c, cx, cy, 16, k);
				break;
			case "swRise":
				if (k < 10) slashArc(c, cx, cy - 2, 16, 2, 12, d, k);
				break;
			case "cutChop":
				if (k >= 2 && k <= 6) slashArc(c, cx, cy, 11, 13, 3, d, k - 2);
				break;
			case "axChop":
				if (k >= 10 && k <= 14) slashArc(c, cx, cy, 19, 12, 3, d, k - 10);
				break;
			case "axSlam":
				if (k >= 12 && k <= 16) slashArc(c, cx, cy, 21, 10, 4, d, k - 12);
				break;
			case "axAir":
				if (k >= 6 && k <= 11) slashArc(c, cx, cy, 18, 12, 5, d, k - 6);
				break;
			case "axWhirl":
			case "hamSpin":
				ringArc(c, cx, cy, a.id === "axWhirl" ? 20 : 15, k);
				break;
			case "paraSwing":
			case "paraSwing2":
				if (k < 10) drawSprite(c, it.parasolSwing, cx + d * 6, cy - 2, d < 0);
				break;
			case "paraTwirl":
				drawSprite(
					c,
					it.parasolSwing,
					cx + (Math.floor(k / 3) % 2 ? -6 : 6),
					cy - 2,
					Math.floor(k / 3) % 2 === 1,
				);
				break;
			case "paraRush":
				drawSprite(c, it.parasolSwing, cx + d * 7, cy - 1, d < 0);
				break;
			case "cutDash":
				drawSprite(c, it.boomerang[Math.floor(k / 2) % 4], cx + d * 9, cy);
				break;
			case "cutDrop":
				drawSprite(c, it.boomerang[Math.floor(k / 2) % 4], cx, this.bottom + 3);
				break;
			case "fireDash":
			case "fireMeteor":
			case "fireRise":
				// ほのおの よろい
				for (let i = 0; i < 6; i++) {
					const ang = (i / 6) * Math.PI * 2 + k * 0.4;
					drawSprite(
						c,
						it.flame[(i + Math.floor(k / 3)) % 3],
						cx + Math.cos(ang) * 8,
						cy + Math.sin(ang) * 8,
					);
				}
				break;
			case "dDive":
				for (let i = 0; i < 3; i++)
					drawSprite(
						c,
						it.flame[(i + Math.floor(k / 2)) % 3],
						cx - d * (4 + i * 4),
						cy - 4 - i * 3,
					);
				break;
			case "sparkRush":
				drawZaps(c, cx, cy, 16, w.t);
				break;
			case "sparkDrop":
				drawZaps(c, cx, cy, 12, w.t);
				break;
			case "sparkBurst":
				// ひろがる でんきの わ
				for (let i = 0; i < 28; i++) {
					const ang = (i / 28) * Math.PI * 2 + k * 0.1;
					const r = a.n + Math.sin(i * 2.7 + k) * 2;
					c.fillStyle = (i + k) % 3 === 0 ? "#ffffff" : "#ffe14d";
					c.fillRect(
						Math.round(cx + Math.cos(ang) * r),
						Math.round(cy + Math.sin(ang) * r),
						2,
						2,
					);
				}
				break;
			case "sparkBolt":
				if (k >= 3 && k <= 20) drawBolt(c, cx, this.y, a.n, w.t);
				break;
			case "hamGiga":
			case "hamPound":
			case "axDrop":
			case "iceStomp":
				break;
			default:
				break;
		}
	}
}

/** 切った あとの 弧（from→to は 0〜15 の 向き。p は 0〜4 の すすみ） */
const slashArc = (
	c: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	r: number,
	from: number,
	to: number,
	dir: number,
	p: number,
): void => {
	let span = to - from;
	if (span > 8) span -= 16;
	if (span < -8) span += 16;
	const head = Math.min(1, (p + 1) / 3);
	const tail = Math.max(0, (p - 1) / 4);
	const n = 10;
	for (let i = 0; i <= n; i++) {
		const u = tail + ((head - tail) * i) / n;
		const ang = ((from + span * u) * Math.PI) / 8;
		const x = cx + dir * Math.cos(ang) * r;
		const y = cy + Math.sin(ang) * r;
		c.fillStyle = i > n * 0.6 ? "#ffffff" : "#bfe8ff";
		c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
		c.fillStyle = "#ffffff";
		c.fillRect(
			Math.round(cx + dir * Math.cos(ang) * (r - 2)),
			Math.round(cy + Math.sin(ang) * (r - 2)),
			1,
			1,
		);
	}
};

/** まわる 技の わ */
const ringArc = (
	c: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	r: number,
	k: number,
): void => {
	for (let i = 0; i < 8; i++) {
		const ang = k * 0.9 - i * 0.25;
		c.fillStyle = i < 3 ? "#ffffff" : "#bfe8ff";
		c.fillRect(
			Math.round(cx + Math.cos(ang) * r) - 1,
			Math.round(cy + Math.sin(ang) * r * 0.6) - 1,
			2,
			2,
		);
	}
};

/** いなずま（下から 上へ ぎざぎざ） */
const drawBolt = (
	c: CanvasRenderingContext2D,
	cx: number,
	y0: number,
	y1: number,
	t: number,
): void => {
	let x = cx;
	for (let y = y0; y > y1; y -= 6) {
		const nx = cx + Math.sin(y * 0.7 + t * 1.3) * 4;
		const ny = Math.max(y1, y - 6);
		const n = Math.max(1, Math.abs(ny - y));
		for (let i = 0; i <= n; i++) {
			const px = Math.round(x + ((nx - x) * i) / n);
			const py = Math.round(y + ((ny - y) * i) / n);
			c.fillStyle = "#fff6c0";
			c.fillRect(px - 1, py, 3, 1);
			c.fillStyle = "#ffffff";
			c.fillRect(px, py, 1, 1);
		}
		x = nx;
	}
};
