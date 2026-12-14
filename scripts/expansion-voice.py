"""淫夢・クッキー☆拡張パックのキャラのボイスを作る。

素材は D:/音MAD素材（「Pandora's Box」「クッキー☆音声スターターパック」「簡易版BB・音声スターターパック」）。
無音を切り、音量をそろえ、長いものは5秒で切って public/hoshifuda/voice/<カードid>-<種類>.mp3 に書き出す。
src/hoshifuda/voices.ts（どのカードにどのボイスがあるか）もここで書き出す。

種類：summon（召喚）・attack（攻撃）・hurt（ダメージを受けた）・death（死亡）・effect（効果が起きた）、
ally:<id>／enemy:<id>（召喚したとき、その id のキャラが味方／敵の場にいたら召喚ボイスのかわりに鳴るかけあい）。
かけあいは書いた順が優先（味方を先に見る）。

    python scripts/expansion-voice.py
"""

import os
import subprocess

ROOT = "D:/音MAD素材"
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "hoshifuda", "voice")
TS = os.path.join(os.path.dirname(__file__), "..", "src", "hoshifuda", "voices.ts")

VOICE = [
    ("im_yajuu", "summon", "淫夢/簡易版BB・音声スターターパック/迫真空手部feat.遠野/音声/野獣先輩/4章/いいよ！こいよ！.mp3"),
    ("im_yajuu", "attack", "Pandora's Box/淫夢/空手部/野獣/野獣「ホラホラホラホラ(迫真)」.wav"),
    ("im_yajuu", "hurt", "Pandora's Box/淫夢/真夏の夜の淫夢 四章/野獣/ンアッー！.wav"),
    ("im_yajuu", "death", "Pandora's Box/淫夢/空手部/野獣/野獣「ぬわああああああああん疲れたもおおおおおおおおおおおん(ﾁｶﾚﾀ…)」.wav"),
    ("im_yajuu", "ally:im_mur", "Pandora's Box/淫夢/空手部/野獣/野獣「MUR夜中腹減んないすか？」.wav"),
    ("im_yajuu", "ally:im_kmr", "Pandora's Box/淫夢/空手部/野獣/野獣「気持ちいいか～KMR」.wav"),
    ("im_mur", "summon", "Pandora's Box/淫夢/空手部/MUR/MUR「いいゾ～これ」.wav"),
    ("im_mur", "attack", "Pandora's Box/淫夢/空手部準完全版/MUR/おらおらぁ！.wav"),
    ("im_mur", "hurt", "Pandora's Box/淫夢/空手部/MUR/MUR「あっつー」.wav"),
    ("im_mur", "ally:im_kmr", "Pandora's Box/淫夢/空手部/MUR/MUR「あっ、そうだ。おいKMRァ！」.wav"),
    ("im_kmr", "summon", "Pandora's Box/淫夢/空手部準完全版/KMR/えっ僕もやるんですか？.wav"),
    ("im_kmr", "attack", "Pandora's Box/淫夢/空手部準完全版/KMR/はい！.wav"),
    ("im_kmr", "hurt", "Pandora's Box/淫夢/空手部準完全版/KMR/ひぎぃ！.wav"),
    ("im_kmr", "death", "Pandora's Box/淫夢/空手部準完全版/KMR/疲れました・・・.wav"),
    ("im_kmr", "ally:im_yajuu", "Pandora's Box/淫夢/空手部/KMR/KMR「いや、見てないですよ」.wav"),
    ("im_tdn", "summon", "Pandora's Box/淫夢/真夏の夜の淫夢 一章/TDN/TDN「(おい)オナシャス！」.wav"),
    ("im_tdn", "hurt", "Pandora's Box/淫夢/真夏の夜の淫夢 一章/TDN/TDN「アァッ！」.wav"),
    ("im_tdn", "death", "Pandora's Box/淫夢/真夏の夜の淫夢 一章/TDN/TDN「アァァァ…」.wav"),
    ("im_hide", "summon", "淫夢/簡易版BB・音声スターターパック/三銃士＋ひで/音声/ひで/であいたい！.mp3"),
    ("im_hide", "attack", "淫夢/簡易版BB・音声スターターパック/三銃士＋ひで/音声/ひで/だらしねぇ！.mp3"),
    ("im_hide", "hurt", "淫夢/簡易版BB・音声スターターパック/三銃士＋ひで/音声/ひで/低音（-10）/いたいんだよ！.wav"),
    ("im_hide", "death", "淫夢/簡易版BB・音声スターターパック/三銃士＋ひで/音声/ひで/低音（-10）/あー逃れられない！.wav"),
    ("im_hide", "enemy:im_ojisan", "Pandora's Box/淫夢/朴秀/ひで/ひで「おじさんやめちくり～」.wav"),
    ("t_im_darkhide", "summon", "Pandora's Box/淫夢/朴秀/ひで/ひで「だらしねぇ！(レ)」.wav"),
    ("t_im_darkhide", "hurt", "淫夢/簡易版BB・音声スターターパック/三銃士＋ひで/音声/ひで/あーもういったい.mp3"),
    ("t_im_darkhide", "death", "淫夢/簡易版BB・音声スターターパック/三銃士＋ひで/音声/ひで/うわーやめてｱｰ.mp3"),
    ("im_tnok", "summon", "Pandora's Box/淫夢/真夏の夜の淫夢 一章/TNOK/あくしろよ.wav"),
    ("im_tnok", "attack", "Pandora's Box/淫夢/真夏の夜の淫夢 一章/TNOK/TNOK「おい」.wav"),
    ("im_tnok", "ally:im_yajuu", "Pandora's Box/淫夢/真夏の夜の淫夢 一章/TNOK/TNOK「おいお前先輩のケツの中で出してやれよ」.wav"),
    ("im_cyberz", "summon", "Pandora's Box/淫夢/超人サイバーZ/EMT/変身Z！.wav"),
    ("im_cyberz", "attack", "Pandora's Box/淫夢/超人サイバーZ/EMT/暴れてやるよ.wav"),
    ("im_cyberz", "hurt", "Pandora's Box/淫夢/超人サイバーZ/サイバーZ1/なんだとー.wav"),
    ("im_cyberz", "death", "Pandora's Box/淫夢/超人サイバーZ/サイバーZ1/な、なんだと.wav"),
    ("im_kbtit", "summon", "Pandora's Box/淫夢/☆KBTIT詰め合わせ/ついに声のバランスさえ悪くなってしまったKBTIT/KBTIT/(8)ありがとナス！.wav"),
    ("im_kbtit", "attack", "Pandora's Box/淫夢/☆KBTIT詰め合わせ/ホモ捨て山（KBTIT）/KBTIT/おらぁ！.wav"),
    ("im_kbtit", "hurt", "Pandora's Box/淫夢/☆KBTIT詰め合わせ/闘病KBTIT ドラマCD FULL/KBTIT/あぁん！.wav"),
    ("im_kbtit", "death", "Pandora's Box/淫夢/☆KBTIT詰め合わせ/ホモ捨て山（KBTIT）/KBTIT/え～！？.wav"),
    ("im_akys", "summon", "Pandora's Box/淫夢/AKYS詰め合わせ/AKYSのKRT/AKYS/AKYS「よし」.wav"),
    ("im_akys", "attack", "淫夢/簡易版BB・音声スターターパック/迫真空手部feat.遠野/音声/AKYS/第5章「青少年更正施設」/オラオラオラ.mp3"),
    ("im_ojisan", "summon", "淫夢/簡易版BB・音声スターターパック/三銃士＋ひで/音声/虐待おじさん/かわいい僕たちを犯して2/待たんかいゴルァ！.wav"),
    ("im_ojisan", "attack", "淫夢/簡易版BB・音声スターターパック/三銃士＋ひで/音声/虐待おじさん/おじさん/ざけんじゃねぇよおら！.mp3"),
    ("im_ojisan", "hurt", "Pandora's Box/淫夢/☆虐待おじさん詰め合わせ/プラネアール木更津スタジオ2作/ンッンッ！アッー！.wav"),
    ("im_pinky", "summon", "Pandora's Box/淫夢/蟲戦士ヘルワーム/ピンキー（仮）/んふふふふ.wav"),
    ("im_pinky", "death", "Pandora's Box/淫夢/蟲戦士ヘルワーム/ピンキー（仮）/ダメ、寝ないで ね？.wav"),
    ("im_ondisk", "summon", "淫夢/簡易版BB・音声スターターパック/他/音声/ONDISK/ONDISK　これって･･･勲章ですよ～/ブラック企業　おめぇの為に何人死んだと思ってんだ？/おい、なんか言え.mp3"),
    ("im_ondisk", "attack", "Pandora's Box/淫夢/☆ONDISK詰め合わせ/探検家ONDISK/待てよぉオイ！（サイコパス）.wav"),
    ("im_ondisk", "hurt", "Pandora's Box/淫夢/☆ONDISK詰め合わせ/拡張パック/痛ッ！.wav"),
    ("im_ondisk", "death", "Pandora's Box/淫夢/☆ONDISK詰め合わせ/拡張パック/負けましたホントに.wav"),
    ("im_ondisk", "ally:im_mur", "Pandora's Box/淫夢/☆ONDISK詰め合わせ/探検家ONDISK/腹減ったなぁ…（MURリスペクト）.wav"),
    ("im_ondisk", "enemy:im_kmr", "Pandora's Box/淫夢/☆ONDISK詰め合わせ/拡張パック/木村？.wav"),
    ("im_hirano", "summon", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/平野ツイキャス五郎/平野ツイキャス02/SMは芸術じゃ.wav"),
    ("im_hirano", "attack", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/コンボ編/苦しいかオラ.wav"),
    ("im_hirano", "hurt", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/悶絶平野/ヴァアー！アアッ….wav"),
    ("im_hirano", "death", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/平野ツイキャス五郎/平野ツイキャス03/終わったんじゃな.wav"),
    ("im_hirano", "ally:im_yajuu", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/平野ツイキャス五郎/平野ツイキャス17-9-10 - コピー/04/田所氏というのは野獣先輩の事なんじゃな.wav"),
    ("im_hirano", "ally:im_kbtit", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/平野ツイキャス五郎/平野ツイキャス17-9-10 - コピー/04/拓也は生きているぞ.wav"),
    ("im_hirano", "ally:im_hide", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/平野ツイキャス五郎/ポプテピピック/ひでもな・・・ゾンビだよあいつ.wav"),
    ("im_hirano", "ally:im_pinky", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/平野ツイキャス五郎/平野ツイキャス17-9-10 - コピー/02/ピンキーを調べてみますぞ.wav"),
    ("im_hirano", "enemy:im_go", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/平野ツイキャス五郎/平野ツイキャス17-9-10 - コピー/03/GO IS GOT.wav"),
    ("im_hirano", "enemy:im_ojisan", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/平野ツイキャス五郎/ポプテピピック/おじさんだとォ！？お兄さんだﾙｫｫｫ！？.wav"),
    ("im_go", "summon", "淫夢/簡易版BB・音声スターターパック/他/音声/3章/GO/SIY編・インタビュー/GO/GO「あ＾～いいねぇ！(恍惚)」.wav"),
    ("im_go", "attack", "淫夢/簡易版BB・音声スターターパック/他/音声/3章/GO/SIY編・インタビュー/GO/GO「おとなしくしろ！」.wav"),
    ("im_go", "hurt", "淫夢/簡易版BB・音声スターターパック/他/音声/3章/GO/SIY編・インタビュー/GO/GO「何やってんだよお前」.wav"),
    ("im_go", "death", "淫夢/簡易版BB・音声スターターパック/他/音声/3章/GO/3章/GO/GO「行っちゃったよ…」.wav"),
    ("im_cyclops", "summon", "Pandora's Box/淫夢/サイクロップス先輩/サイクロップス先輩/ｲｷｿｲｷｿ.wav"),
    ("im_cyclops", "hurt", "Pandora's Box/淫夢/サイクロップス先輩/サイクロップス先輩/アッ・・・.wav"),
    ("ck_ri", "summon", "Pandora's Box/クッキー☆/★クッキー☆☆3期/RI姉貴/よぉー.wav"),
    ("ck_ri", "hurt", "Pandora's Box/クッキー☆/RI姉貴/アッパー演技声/グアッ！.wav"),
    ("ck_ri", "death", "Pandora's Box/クッキー☆/RI姉貴/アッパー演技声/気づいたらお墓行き.wav"),
    ("ck_ri", "ally:ck_alc", "Pandora's Box/クッキー☆/★クッキー☆☆3期/RI姉貴/アリス、私達も行こうぜ？.wav"),
    ("ck_ri", "ally:im_yajuu", "Pandora's Box/クッキー☆/RI姉貴/アッパー演技声/先輩！チョコレート、受け取ってください！.wav"),
    ("ck_ri", "enemy:im_ojisan", "Pandora's Box/クッキー☆/RI姉貴/アッパー演技声/おじさん頭固いねー.wav"),
    # 「霊夢役BNKRG、行きます」のうち「BNKRG、行きます」だけ
    ("ck_bnkrg", "summon", "Pandora's Box/クッキー☆/TIS姉貴/東方クリスマス！ｳﾞｫｲｽﾄﾞﾗﾏｷﾞｶﾞｸﾞ霊夢役BNKRG、行きます霧雨魔理沙役、MZです-2.wav@7.6-9.75"),
    ("ck_bnkrg", "attack", "Pandora's Box/クッキー☆/BNKRG姉貴/オラァ！.wav"),
    ("ck_bnkrg", "hurt", "Pandora's Box/クッキー☆/BNKRG姉貴/BNKRG吸血編/いたかったって….wav"),
    ("ck_bnkrg", "death", "クッキー☆/クッキー☆音声スターターパック/BNKRG姉貴/じゃあねばいばいまたね.wav"),
    ("ck_azs", "summon", "Pandora's Box/クッキー☆/★クッキー☆☆2期/AZS姉貴/行ってやるぜ！.wav"),
    ("ck_azs", "attack", "Pandora's Box/クッキー☆/AZS姉貴/オッスおら悟空.wav"),
    ("ck_azs", "death", "Pandora's Box/クッキー☆/AZS姉貴/ダメ？.wav"),
    ("ck_azs", "ally:ck_alc", "Pandora's Box/クッキー☆/★クッキー☆☆2期/AZS姉貴/アリスの家に行って本借りて….wav"),
    ("ck_ru", "summon", "Pandora's Box/クッキー☆/★クッキー☆/立教大学前まで/RU/はいはい、九番茶でいいわね？.wav"),
    ("ck_ru", "attack", "Pandora's Box/クッキー☆/RU姉貴/オーラオラオラー.wav"),
    ("ck_ru", "hurt", "Pandora's Box/クッキー☆/RU姉貴/やめちくり.wav"),
    ("ck_ru", "death", "Pandora's Box/クッキー☆/RU姉貴/ンアッー！って、ンアッー！.wav"),
    ("ck_ru", "ally:ck_udk", "Pandora's Box/クッキー☆/RU姉貴/UDKとより戻そうよって・・・付き合ってねえから.wav"),
    ("ck_ru", "enemy:ck_udk", "Pandora's Box/クッキー☆/RU姉貴/UDKに嫌われすぎんよー.wav"),
    ("ck_ru", "ally:ck_alc", "Pandora's Box/クッキー☆/RU姉貴/ALCかわいいよね.wav"),
    ("ck_ru", "ally:ck_sik", "Pandora's Box/クッキー☆/RU姉貴/東方で好きなキャラはねぇ息吹SIKさんだよ.wav"),
    ("ck_ru", "ally:im_yajuu", "Pandora's Box/クッキー☆/RU姉貴/野獣先輩は人間の鑑.wav"),
    ("ck_ru", "enemy:im_go", "Pandora's Box/クッキー☆/RU姉貴/GO is not GOD.wav"),
    ("ck_udk", "summon", "Pandora's Box/クッキー☆/UDK姉貴/オイーッス.wav"),
    ("ck_udk", "attack", "Pandora's Box/クッキー☆/UDK姉貴/やるかぁ！.wav"),
    ("ck_udk", "hurt", "クッキー☆/クッキー☆音声スターターパック/UDK姉貴/痛て！痛て！痛ててて！.wav"),
    ("ck_udk", "death", "Pandora's Box/クッキー☆/UDK姉貴/やってくれたなぁおい.wav"),
    ("ck_udk", "enemy:ck_alc", "Pandora's Box/クッキー☆/UDK姉貴/えーっ？えーはぐれものアリス.wav"),
    ("ck_nyn", "summon", "Pandora's Box/クッキー☆/NYN姉貴/仲よくしよ.wav"),
    ("ck_nyn", "attack", "クッキー☆/クッキー☆音声スターターパック/NYN姉貴/お前ーぶっ殺すよ？逆に？.wav"),
    ("ck_nyn", "hurt", "Pandora's Box/クッキー☆/NYN姉貴/ワアッー！.wav"),
    ("ck_nyn", "death", "Pandora's Box/クッキー☆/NYN姉貴/だめ～.wav"),
    ("ck_nyn", "ally:ck_icg", "クッキー☆/クッキー☆音声スターターパック/NYN姉貴/ICG食べたい！笑い。NYNたんICG食べたい！.wav"),
    ("ck_nyn", "ally:ck_sik", "クッキー☆/クッキー☆音声スターターパック/NYN姉貴/SIKって誰だ萃香？.wav"),
    ("ck_nyn", "enemy:ck_alc", "Pandora's Box/クッキー☆/NYN姉貴/アリスの嫌な所は・・・.wav"),
    ("ck_nyn", "enemy:im_yajuu", "クッキー☆/クッキー☆音声スターターパック/NYN姉貴/ビーストって何？野獣？.wav"),
    ("ck_mz", "summon", "Pandora's Box/クッキー☆/MZ姉貴/すわわっ！.wav"),
    ("ck_mz", "attack", "Pandora's Box/クッキー☆/MZ姉貴/MZ姉貴 単品 生放送 音声素材/まーず 単品 2月24日 2枠目/じゃいくぞ.wav"),
    ("ck_mz", "hurt", "Pandora's Box/クッキー☆/MZ姉貴/MZ姉貴 単品 生放送 音声素材/まーず 単品 2月24日 2枠目/やめて、やめて.wav"),
    ("ck_mz", "death", "Pandora's Box/クッキー☆/MZ姉貴/MZ姉貴 単品 生放送 音声素材/まーず 単品 2月24日 1枠目/死んでくるゴメン.wav"),
    ("ck_mz", "ally:ck_alc", "Pandora's Box/クッキー☆/MZ姉貴/MZ姉貴 単品 生放送 音声素材/まーず 1月2日放送 2枠目/やっぱアリスの作るブラウニーはうまいなー.wav"),
    ("ck_mz", "enemy:ck_udk", "Pandora's Box/クッキー☆/MZ姉貴/MZ姉貴 単品 生放送 音声素材/まーず 単品 2月24日 1枠目/いや～それはあのUDKさんに失礼だから.wav"),
    ("ck_icg", "summon", "Pandora's Box/クッキー☆/ICG姉貴/ICG姉貴こえ部分割/きゃぴっ☆.wav"),
    ("ck_icg", "attack", "Pandora's Box/クッキー☆/ICG姉貴/UDK役ICG姉貴 音声素材集/おいおい.wav"),
    ("ck_icg", "death", "Pandora's Box/クッキー☆/ICG姉貴/UDK役ICG姉貴 音声素材集/ダメだ….wav"),
    ("ck_icg", "enemy:ck_alc", "Pandora's Box/クッキー☆/ICG姉貴/UDK役ICG姉貴 音声素材集/なんだよアリス.wav"),
    ("ck_snnn", "summon", "Pandora's Box/クッキー☆/★クッキー☆☆3期/SNNN姉貴/ほっときなさいよ.wav"),
    ("ck_sz", "summon", "Pandora's Box/クッキー☆/SZ姉貴/ツイキャス/やるか～.wav"),
    ("ck_sz", "attack", "Pandora's Box/クッキー☆/SZ姉貴/いっけぇ～！.wav"),
    ("ck_sz", "hurt", "Pandora's Box/クッキー☆/SZ姉貴/痛ってぇ！.wav"),
    ("ck_sz", "death", "Pandora's Box/クッキー☆/SZ姉貴/ツイキャス2/もうだめだわ.wav"),
    ("ck_sz", "enemy:im_hide", "Pandora's Box/クッキー☆/SZ姉貴/ツイキャス2/うわぁーひでぇな.wav"),
    ("ck_rrm", "summon", "クッキー☆/クッキー☆音声スターターパック/RRM姉貴/0008.その通りでございます。Exactly！.wav"),
    ("ck_rrm", "attack", "クッキー☆/クッキー☆音声スターターパック/RRM姉貴/これでもくらえ！.wav"),
    ("ck_rrm", "hurt", "クッキー☆/クッキー☆音声スターターパック/RRM姉貴/い、痛いよ.wav"),
    ("ck_rrm", "death", "Pandora's Box/クッキー☆/RRM姉貴/るりまさん/124-4うわー！.wav"),
    ("ck_rrm", "ally:ck_alc", "Pandora's Box/クッキー☆/RRM姉貴/るりまさん/105-4はいはい、よく来たねぇ、アリス。.wav"),
    ("ck_rrm", "ally:im_yajuu", "Pandora's Box/クッキー☆/RRM姉貴/るりまさん/029-05先輩！アオイがお手伝いします！.wav"),
    ("ck_knn", "summon", "Pandora's Box/クッキー☆/KNN姉貴/はいはーい.wav"),
    ("ck_knn", "attack", "Pandora's Box/クッキー☆/KNN姉貴/KNN姉貴スマブラ実況/KNNスマブラ実況Part2/やばいわこれはぶっとぶわ.wav"),
    ("ck_knn", "hurt", "Pandora's Box/クッキー☆/KNN姉貴/KNN姉貴スマブラ実況/KNNスマブラ実況Part2/いたいわ.wav"),
    ("ck_knn", "death", "Pandora's Box/クッキー☆/KNN姉貴/母親委員会/死にました＾～.wav"),
    ("ck_knn", "ally:im_go", "Pandora's Box/クッキー☆/KNN姉貴/KNN姉貴スマブラ実況/157.KNN姉貴「GO」(1).wav"),
    ("t_ck_knn", "summon", "Pandora's Box/クッキー☆/KNN姉貴/KNN姉貴スマブラ実況/KNNスマブラ実況Part2/こいや.wav"),
    ("t_ck_knn", "hurt", "Pandora's Box/クッキー☆/KNN姉貴/KNN姉貴スマブラ実況/KNNスマブラ実況Part2/いたぁい.wav"),
    ("t_ck_knn", "death", "クッキー☆/クッキー☆音声スターターパック/KNN姉貴/さよならばいばい.wav"),
    ("ck_sik", "summon", "Pandora's Box/クッキー☆/★クッキー☆/立教大学前まで/YMN/SIK「RIM～客かぁ？」.wav"),
    ("ck_alc", "summon", "Pandora's Box/クッキー☆/★クッキー☆/立教大学前まで/HNS/SIKこんにちは、よかったらこれどう？.wav"),
    ("ck_alc", "attack", "Pandora's Box/クッキー☆/★クッキー☆/立教大学前まで/HNS/バカぁ！.wav"),
    ("ck_alc", "hurt", "Pandora's Box/クッキー☆/★クッキー☆/立教大学前まで/HNS/きゃ.wav"),
    ("ck_alc", "death", "Pandora's Box/クッキー☆/★クッキー☆/立教大学前まで/HNS/お粗末さまでした.wav"),
    ("ck_alc", "effect", "Pandora's Box/クッキー☆/★クッキー☆/立教大学前まで/HNS/じゃあ、RIMにもう一回.wav"),
    ("ck_alc", "ally:ck_mz", "Pandora's Box/クッキー☆/★クッキー☆/立教大学前まで/HNS/わ、ちょっとMRS.wav"),
    ("ck_alc", "ally:ck_ru", "Pandora's Box/クッキー☆/★クッキー☆/立教大学前まで/HNS/あ、RIMまたサボリ？.wav"),
    ("ck_alc", "ally:ck_sik", "Pandora's Box/クッキー☆/★クッキー☆/立教大学前まで/HNS/はい、SIK.wav"),
    ("ck_diyusi", "summon", "Pandora's Box/クッキー☆/★クッキー☆/0075大妖精「あっ！・・・どっ、どうも」.wav"),
    ("ck_spark", "summon", "Pandora's Box/クッキー☆/★クッキー☆☆1期/MZ/マスタースパーク！.wav"),
    ("ck_rest", "summon", "Pandora's Box/クッキー☆/☆未整理/休憩の日.wav"),
    ("im_yajuu", "effect", "淫夢/簡易版BB・音声スターターパック/迫真空手部feat.遠野/音声/野獣先輩/王道インタビューYJ/やりますね！.mp3"),
    ("im_mur", "effect", "Pandora's Box/淫夢/空手部準完全版/MUR/あっそうだ(唐突).wav"),
    ("im_kmr", "effect", "Pandora's Box/淫夢/空手部準完全版/KMR/あっはいわかりましたwav.wav"),
    ("im_hide", "effect", "淫夢/簡易版BB・音声スターターパック/三銃士＋ひで/音声/ひで/あー逃れられない！（高音）.wav"),
    ("im_tnok", "effect", "Pandora's Box/淫夢/真夏の夜の淫夢 一章/TNOK/TNOK「おらあくしろよ」.wav"),
    ("im_cyclops", "effect", "Pandora's Box/淫夢/サイクロップス先輩/サイクロップス先輩/ｲｷｿ.wav"),
    ("im_kbtit", "effect", "Pandora's Box/淫夢/☆KBTIT詰め合わせ/KBTITのポイテーロ調教/通常版シリーズ/2.屋外その1（ムチ/KBTIT/(1)おら叫べ！.wav"),
    ("im_ojisan", "effect", "Pandora's Box/淫夢/☆虐待おじさん詰め合わせ/プラネアール木更津スタジオ2作/待たんかいオイ.wav"),
    ("im_pinky", "effect", "Pandora's Box/淫夢/蟲戦士ヘルワーム/ピンキー（仮）/んふふ、何寝てんの.wav"),
    ("im_ondisk", "effect", "淫夢/簡易版BB・音声スターターパック/他/音声/ONDISK/ONDISK　これって･･･勲章ですよ～/ブラック企業　おめぇの為に何人死んだと思ってんだ？/あせるなって.mp3"),
    ("im_hirano", "effect", "Pandora's Box/淫夢/☆平野源五郎詰め合わせ/平野ツイキャス五郎/平野ツイキャス01/依頼があれば何でもするぞ(ヒットマン平野).wav"),
    ("im_go", "effect", "淫夢/簡易版BB・音声スターターパック/他/音声/3章/GO/SIY編・インタビュー/GO/GO「うし、決まり！」.wav"),
    ("ck_azs", "effect", "Pandora's Box/クッキー☆/★クッキー☆☆2期/AZS姉貴/さあな.wav"),
    ("ck_ru", "effect", "Pandora's Box/クッキー☆/RU姉貴/かしこまり.wav"),
    ("ck_udk", "effect", "Pandora's Box/クッキー☆/UDK姉貴/がおー.wav"),
    ("ck_nyn", "effect", "Pandora's Box/クッキー☆/NYN姉貴/あります.wav"),
    ("ck_mz", "effect", "Pandora's Box/クッキー☆/MZ姉貴/MZ姉貴 単品 生放送 音声素材/まーず 単品 2月24日 2枠目/がんばれ.wav"),
    ("ck_icg", "effect", "Pandora's Box/クッキー☆/ICG姉貴/UDK役ICG姉貴 音声素材集/ほらな.wav"),
    ("ck_sz", "effect", "Pandora's Box/クッキー☆/SZ姉貴/ツイキャス2/記憶を消す.wav"),
    ("ck_rrm", "effect", "Pandora's Box/クッキー☆/RRM姉貴/るりまさん/117-7花が咲いたー！.wav"),
    ("ck_knn", "effect", "Pandora's Box/クッキー☆/KNN姉貴/母親委員会/く～ら～せ.wav"),
    ("im_karate", "summon", "Pandora's Box/淫夢/空手部/野獣/野獣「見とけよ見とけよ～」.wav"),
    ("im_tono", "summon", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その１/遠野まとめ/遠野音声/COAT 『BS34 真夏の夜の夢 ～the IMP～ 第４章 昏睡レイプ！野獣と化した先輩』　遠野音声/トオノ「先輩！」.wav"),
    ("im_tono", "attack", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その１/遠野まとめ/遠野音声/COAT 『BS34 真夏の夜の夢 ～the IMP～ 第４章 昏睡レイプ！野獣と化した先輩』　遠野音声/トオノ「いやっ、ちょっ、本当！」.wav"),
    ("im_tono", "hurt", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その１/遠野まとめ/遠野音声/COAT 『BS34 真夏の夜の夢 ～the IMP～ 第４章 昏睡レイプ！野獣と化した先輩』　遠野音声/トオノ「やめてくださいよ…」.wav"),
    ("im_tono", "death", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その１/遠野まとめ/遠野音声/COAT 『BS34 真夏の夜の夢 ～the IMP～ 第４章 昏睡レイプ！野獣と化した先輩』　遠野音声/トオノ「今日は本当疲れましたよ～」.wav"),
    ("im_tono", "ally:im_yajuu", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その１/遠野まとめ/遠野音声/COAT 『BS34 真夏の夜の夢 ～the IMP～ 第４章 昏睡レイプ！野獣と化した先輩』　遠野音声/トオノ「田所さん！ちょっと、まずいですよ！」.wav"),
    ("im_itten", "summon", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その２/囚人トリオ(16番、一転攻勢、18番)まとめ/一転攻勢(シャブラサレータ、17番)まとめ/一転攻勢(シャブラサレータ、17番)音声/COAT 『BS31 罪と× 第五章 青少年更生施設』　一転攻勢(シャブラサレータ、17番)音声/17番「おい、お前調子に乗んなよこの野郎！」.wav"),
    ("im_itten", "attack", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その２/囚人トリオ(16番、一転攻勢、18番)まとめ/一転攻勢(シャブラサレータ、17番)まとめ/一転攻勢(シャブラサレータ、17番)音声/COAT 『BS31 罪と× 第五章 青少年更生施設』　一転攻勢(シャブラサレータ、17番)音声/17番「おう、ほらよ」.wav"),
    ("im_itten", "hurt", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その２/囚人トリオ(16番、一転攻勢、18番)まとめ/一転攻勢(シャブラサレータ、17番)まとめ/一転攻勢(シャブラサレータ、17番)音声/COAT 『BS31 罪と× 第五章 青少年更生施設』　一転攻勢(シャブラサレータ、17番)音声/17番「痛い！」.wav"),
    ("im_itten", "death", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その２/囚人トリオ(16番、一転攻勢、18番)まとめ/一転攻勢(シャブラサレータ、17番)まとめ/一転攻勢(シャブラサレータ、17番)音声/COAT 『BS30 俺達の復讐 第一章 餌食』　一転攻勢(シャブラサレータ、17番)音声/一転攻勢「あ～」.wav"),
    ("im_itten", "enemy:im_akys", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その２/囚人トリオ(16番、一転攻勢、18番)まとめ/一転攻勢(シャブラサレータ、17番)まとめ/一転攻勢(シャブラサレータ、17番)音声/COAT 『BS30 俺達の復讐 第一章 餌食』　一転攻勢(シャブラサレータ、17番)音声/一転攻勢「すいませんちょっと、やめてください！」.wav"),
    ("im_dokata", "summon", "淫夢/淫夢アルティメットスターターパック2024ver1.1/その他bb/変態糞土方まとめ/変態糞土方音声/変態糞土方/1.やったぜ.wav"),
    ("im_dokata", "attack", "淫夢/淫夢アルティメットスターターパック2024ver1.1/その他bb/変態糞土方まとめ/変態糞土方音声/変態糞土方/34.ああ～～たまらねぇぜ.wav"),
    ("im_dokata", "death", "淫夢/淫夢アルティメットスターターパック2024ver1.1/その他bb/変態糞土方まとめ/変態糞土方音声/変態糞土方/49.もう一度やりたいぜ.wav"),
    ("im_megadeath", "summon", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その３/メガデス怪人まとめ/メガデス怪人音声/お仕置きだ！.wav"),
    ("im_megadeath", "attack", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その３/メガデス怪人まとめ/メガデス怪人音声/これでも浴びろ！.wav"),
    ("im_megadeath", "hurt", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その３/メガデス怪人まとめ/メガデス怪人音声/キィ！.wav"),
    ("im_megadeath", "death", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その３/メガデス怪人まとめ/メガデス怪人音声/エィ・・・.wav"),
    ("im_megadeath", "enemy:im_cyberz", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その３/メガデス怪人まとめ/メガデス怪人音声/俺様の催眠光線を浴びた気分はどうだ.wav"),
    ("im_mnr", "summon", "淫夢/淫夢SPパック/淫夢SPパック_分割①/Fatherless/MNR/じゃあ、死のうか（暗黒微笑）01.wav"),
    ("im_mnr", "attack", "淫夢/淫夢SPパック/淫夢SPパック_分割①/Fatherless/MNR/わかってくれないみたいだね01.wav"),
    ("im_mnr", "hurt", "淫夢/淫夢SPパック/淫夢SPパック_分割①/Fatherless/MNR/痛いの我慢するから許して01.wav"),
    ("im_mnr", "death", "淫夢/淫夢SPパック/淫夢SPパック_分割①/Fatherless/MNR/やめてお父さん、お願いだからやめて(弱気)01.wav"),
    ("im_kmr2", "summon", "淫夢/淫夢SPパック/淫夢SPパック_分割⑤/超覚醒KMR/KMR/よう、どうした、ホモの兄ちゃん.wav"),
    ("im_kmr2", "attack", "淫夢/淫夢SPパック/淫夢SPパック_分割⑤/超覚醒KMR/KMR/おら、なめてんじゃねえぞ.wav"),
    ("im_kmr2", "effect", "淫夢/淫夢SPパック/淫夢SPパック_分割⑤/超覚醒KMR/KMR/サービス料は貰っておくぜ.wav"),
    ("im_higekuma", "summon", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その２/ヒゲクマ調教師まとめ/ヒゲクマ調教師音声/ヒゲクマ「じゃあ、試練を与えましょう…」.wav"),
    ("im_higekuma", "attack", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その２/ヒゲクマ調教師まとめ/ヒゲクマ調教師音声/ヒゲクマ1/うりゃあ！.wav"),
    ("im_higekuma", "hurt", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その２/ヒゲクマ調教師まとめ/ヒゲクマ調教師音声/ヒゲクマ「熱い？生きてる証拠だよ！ううん？」.wav"),
    ("im_higekuma", "death", "淫夢/淫夢アルティメットスターターパック2024ver1.1/一軍その２/ヒゲクマ調教師まとめ/ヒゲクマ調教師音声/ヒゲクマ1/あぁははは～ん（泣き真似）.wav"),
    ("im_murkakka", "summon", "淫夢/淫夢SPパック/淫夢SPパック_分割②/MUR閣下/彼らに日本の空手というものを知らしめてやるのだ.wav"),
    ("im_murkakka", "attack", "淫夢/淫夢SPパック/淫夢SPパック_分割②/MUR閣下/フンッ！.wav"),
    ("im_murkakka", "hurt", "淫夢/淫夢SPパック/淫夢SPパック_分割②/MUR閣下/この畜生めが！！.wav"),
    ("im_murkakka", "death", "淫夢/淫夢SPパック/淫夢SPパック_分割②/MUR閣下/私が負ける事などありえん（慢心）.wav"),
    ("im_murkakka", "effect", "淫夢/淫夢SPパック/淫夢SPパック_分割②/MUR閣下/フッフッフ・・・.wav"),
    ("ck_hsi", "summon", "Pandora's Box/クッキー☆/HSI姉貴/HSIと申します！.wav"),
    ("ck_hsi", "attack", "クッキー☆/クッキー☆音声スターターパック/HSI姉貴/イエーイ.wav"),
    ("ck_hsi", "hurt", "クッキー☆/クッキー☆音声スターターパック/HSI姉貴/ひぃ.wav"),
    ("ck_hsi", "death", "クッキー☆/クッキー☆音声スターターパック/HSI姉貴/あ、やっぱり駄目だったよ（エルシャダイ）ヌッ！.wav"),
    ("ck_metalhsi", "summon", "クッキー☆/クッキー☆音声スターターパック/HSI姉貴/メカHSI.wav"),
    ("ck_metalhsi", "attack", "クッキー☆/クッキー☆音声スターターパック/HSI姉貴/ふぅ～！.wav"),
    ("ck_metalhsi", "hurt", "クッキー☆/クッキー☆音声スターターパック/HSI姉貴/ぱりーん.wav"),
    ("ck_metalhsi", "death", "クッキー☆/クッキー☆音声スターターパック/HSI姉貴/固まったよー動いてー.wav"),
    ("ck_mgr", "summon", "クッキー☆/クッキー☆音声スターターパック/MGR姉貴/MGRです.wav"),
    ("ck_mgr", "attack", "クッキー☆/クッキー☆音声スターターパック/MGR姉貴/覚悟しいや！.wav"),
    ("ck_mgr", "hurt", "クッキー☆/クッキー☆音声スターターパック/MGR姉貴/ふざけんなよ！.wav"),
    ("ck_mgr", "death", "クッキー☆/クッキー☆音声スターターパック/MGR姉貴/あばよ！.wav"),
    ("ck_rma", "summon", "クッキー☆/クッキー☆音声スターターパック/NDK姉貴/そーなのかー.wav"),
    ("ck_rma", "hurt", "クッキー☆/クッキー☆音声スターターパック/NDK姉貴/いてっ.wav"),
    ("ck_rma", "death", "クッキー☆/クッキー☆音声スターターパック/NDK姉貴/あいてて.wav"),
    ("ck_gnh", "summon", "クッキー☆/クッキー☆音声スターターパック/NDK姉貴/知らなーい.wav"),
    ("ck_gnh", "attack", "クッキー☆/クッキー☆音声スターターパック/NDK姉貴/んんああああ.wav"),
    ("ck_gnh", "hurt", "クッキー☆/クッキー☆音声スターターパック/NDK姉貴/いたたたた！どけと言われてどくやつがあるか？.wav"),
    ("ck_gnh", "death", "クッキー☆/クッキー☆音声スターターパック/NDK姉貴/うにゅ？.wav"),
    ("ck_genpatsu", "summon", "クッキー☆/クッキー☆音声スターターパック/原発姉貴/あぁん！？.wav"),
    ("ck_genpatsu", "attack", "クッキー☆/クッキー☆音声スターターパック/原発姉貴/はあああああ！.wav"),
    ("ck_genpatsu", "hurt", "クッキー☆/クッキー☆音声スターターパック/原発姉貴/馬鹿！.wav"),
    ("ck_joker", "summon", "Pandora's Box/クッキー☆/JOKER姉貴/妬ましいわね。.wav"),
    ("ck_joker", "attack", "Pandora's Box/クッキー☆/JOKER姉貴/見せつけてんのか？あぁ？見せつけるために呼んだのか？.wav"),
    ("ck_joker", "hurt", "Pandora's Box/クッキー☆/JOKER姉貴/はぁ・・・(1).wav"),
    ("ck_joker", "death", "Pandora's Box/クッキー☆/JOKER姉貴/横になるわ。.wav"),
    ("ck_blackknn", "summon", "Pandora's Box/クッキー☆/KNN姉貴/KNN姉貴スマブラ実況/147.KNN姉貴「フッ、フハハハ、フフフフ…」.wav"),
    ("ck_blackknn", "attack", "Pandora's Box/クッキー☆/KNN姉貴/幸せじゃないなら―フフッ！死ね.wav"),
    ("ck_blackknn", "death", "Pandora's Box/クッキー☆/KNN姉貴/死にましたー.wav"),
    ("ck_blackknn", "enemy:ck_knn", "Pandora's Box/クッキー☆/KNN姉貴/八つ裂きにしてあげるわ…フハハハハ.wav"),
]

FILTER = (
    "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,"
    "areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse,"
    "atrim=0:5,afade=t=out:st=4.8:d=0.2,loudnorm=I=-16:TP=-1.5:LRA=11"
)


def fname(cid: str, kind: str) -> str:
    return f"{cid}-{kind.replace(':', '-')}.mp3"


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for cid, kind, src in VOICE:
        # 「パス@開始-終了」（秒）なら、その部分だけを切りだす
        cut = []
        if "@" in src:
            src, rng = src.rsplit("@", 1)
            a, b = rng.split("-")
            cut = ["-ss", a, "-to", b]
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", *cut, "-i", os.path.join(ROOT, src), "-af", FILTER,
             "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "64k", os.path.join(OUT, fname(cid, kind))],
            check=True,
        )
    cards: dict[str, dict] = {}
    for cid, kind, _ in VOICE:
        c = cards.setdefault(cid, {"talk": []})
        if ":" in kind:
            side, to = kind.split(":")
            c["talk"].append((side, to, fname(cid, kind)))
        else:
            c[kind] = fname(cid, kind)
    lines = [
        "// scripts/expansion-voice.py が書き出す（手で直さない）。",
        "// 拡張パックのキャラのボイス（public/hoshifuda/voice/ のファイル名）。",
        'import type { CardVoice } from "./voice";',
        "",
        "export const VOICES: Record<string, CardVoice> = {",
    ]
    for cid, c in cards.items():
        parts = [f'{k}: "{c[k]}"' for k in ("summon", "attack", "hurt", "death", "effect") if k in c]
        if c["talk"]:
            talk = ", ".join(f'{{ side: "{s}", to: "{t}", file: "{f}" }}' for s, t, f in sorted(c["talk"], key=lambda x: x[0] != "ally"))
            parts.append(f"talk: [{talk}]")
        lines.append(f"\t{cid}: {{ {', '.join(parts)} }},")
    lines.append("};")
    open(TS, "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n")
    print(len(VOICE), "voices")
