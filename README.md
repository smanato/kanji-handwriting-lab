# Kanji Handwriting Lab

塾テキストの漢字を、手書きの学習・テスト・間違い復習に変える静的Webアプリです。

サーバーは不要。ブラウザの localStorage に問題と進捗を保存します。

## 公開URL

GitHub Pages: https://smanato.github.io/kanji-handwriting-lab/

## ローカル確認

```bash
cd kanji-handwriting-lab
python3 -m http.server 4141
```

ブラウザで http://localhost:4141 を開きます。

## ファイル構成

- `index.html` — UIマークアップ
- `styles.css` — 見た目
- `questionBank.js` — 学年別の標準漢字バンク（小1〜中学）
- `db.js` — localStorage を使ったデータ操作
- `app.js` — 画面ロジック（学習・テスト・採点・成績）

## 教材インポート形式

教材管理 → 「塾テキストを登録」に貼り付けます。

```csv
単元,読み,正解,問題文,例文,画数
第1回,どくしょ,読書,休日に本を読むこと,読書の時間を決める,24
```

```csv
どくしょ,読書,休日に本を読むこと,読書の時間を決める
```

## 採点について

ブラウザ内の **形状スコア**（書いた字のマスクと正解漢字フォントのマスクの一致率）で採点します。完全な検定採点ではないので、家庭学習・塾内チェック用として使ってください。

## データ保存

- データは閲覧している端末のブラウザ（localStorage）にのみ保存されます
- 別の端末からは見えません
- ブラウザのキャッシュ／サイトデータを消すと初期化されます

## デプロイフロー

`main` への push で GitHub Pages が自動再ビルド（1〜2分）。
