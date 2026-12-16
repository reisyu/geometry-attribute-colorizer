#!/usr/bin/env node
/*
 * すべてのテストをまとめて実行する。
 *
 * 使い方:  node tests/run_all.js
 *
 * 冒頭で extract_for_tests.js を必ず実行し、index.html から
 * テスト対象の関数を抽出し直してから走らせる。
 * 以前は再生成を手動に任せていたため、index.html を壊しても
 * 古い extracted.js に対してテストが全て成功してしまう状態だった
 * (normalizeId を常に "BROKEN" を返すよう改変しても94件全て成功した)。
 * 自動化は必ず維持すること。
 */
"use strict";
const { execFileSync } = require("child_process");
const path = require("path");

// --- テスト対象を index.html から抽出し直す(古いコードを検証しないため) ---
try {
  execFileSync("node", [path.join(__dirname, "..", "extract_for_tests.js")], { encoding: "utf8" });
} catch (e) {
  console.error("extracted.js の生成に失敗しました。index.html を確認してください。");
  console.error((e.stdout || "") + (e.stderr || ""));
  process.exit(1);
}

const TESTS = [
  ["test_version.js", "バージョン表記の一致"],
  ["test_markdown.js", "日本語の強調"],
  ["test_suite.js", "幾何計算・色計算"],
  ["test_rectline.js", "傾きライン"],
  ["test_anglehist.js", "傾きの分布"],
  ["test_legend.js", "凡例の集計"],
  ["test_bgimage.js", "図面に入れる背景の画像"],
  ["test_palette.js", "カテゴリ色パレット"],
  ["test_fitview.js", "全体表示のフィット"],
  ["test_winding.js", "GLB法線の巻き順"],
  ["test_normal.js", "壁の表向きの復元"],
  ["test_contour.js", "輪郭モデルの見分け"],
  ["test_adversarial.js", "異常入力への耐性"],
  ["test_badinput.js", "壊れた入力とメッセージ"],
  ["test_rhino_dxf.js", "Rhino形式DXF"],
  ["test_lwpolyline.js", "LWPOLYLINE形式DXF"],
  ["test_aspect.js", "アスペクト比"],
  ["test_zip.js", "ZIP書き出し"],
  ["test_multidxf.js", "複数のDXFから書き出す"],
  ["test_safety.js", "連打・細工した値・改ざんへの備え"],
  ["test_unzip.js", "ZIP読み込み(往復)"],
  ["test_bundlecsv.js", "作業データのCSV"],
  ["test_thickline.js", "選択の輪郭線(太線)"],
  ["test_selection.js", "ブラシ選択の当たり判定"],
  ["test_lasso.js", "投げ縄で選ぶ"],
  ["test_tour.js", "操作の案内"],
  ["test_sheet.js", "スマホのシートと凡例の札"],
  ["test_classify.js", "分類の列(手入力)"],
  ["test_colkind.js", "属性と点検項目の分離"],
  ["test_derived.js", "今回の入力から作る列"],
  ["test_geoloc.js", "現在地(平面直角座標)"],
  ["test_minimap.js", "俯瞰ミニマップ"],
  ["test_uiscale.js", "文字の大きさ"],
  ["test_devhost.js", "開発版の印"],
  ["test_i18n.js", "表示の言語(English)"],
  ["integration_test.js", "実データ統合"],
];

let failed = 0;
for (const [file, label] of TESTS) {
  process.stdout.write(`${label.padEnd(20, "　")} `);
  try {
    const out = execFileSync("node", [path.join(__dirname, file)], { encoding: "utf8" });
    const summary = out.trim().split("\n").filter((l) => l.includes("=====")).pop() || "完了";
    console.log(summary.replace(/=/g, "").trim());
  } catch (e) {
    failed++;
    console.log("失敗");
    // 失敗の詳細を表示する
    const out = (e.stdout || "") + (e.stderr || "");
    out.trim().split("\n").filter((l) => l.includes("NG") || l.includes("Error")).forEach((l) => {
      console.log(`    ${l.trim()}`);
    });
  }
}

console.log();
if (failed === 0) {
  console.log("すべてのテストが成功しました。");
} else {
  console.log(`${failed} 個のテストファイルが失敗しました。`);
  process.exit(1);
}
