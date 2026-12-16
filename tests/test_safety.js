#!/usr/bin/env node
"use strict";
/*
 * 連打・細工した値・改ざんへの備え(v1.56.1 の監査で直した所)。
 *
 * 守ること:
 *   - 書き出したCSVを表計算ソフトで開いても、値が式として動かない。読み戻すと元の値に戻る
 *   - まとめ書き出しを2回押しても、「実行中」の印が残らない。書き出しの最中は読み込みを受け付けない
 *   - 処理中の覆いと確認の窓は、画面全体にかかる(左のパネルを押せない)
 *   - 値を鍵にする辞書は、元から中身を持たない作り(Object.create(null))にする
 *   - 外部ライブラリには integrity が付いている
 */
const fs = require("fs");
const path = require("path");
const F = require("./extracted.js");

let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log(`  ${c ? "OK" : "NG!!"}: ${n}`); };
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8").replace(/\r\n/g, "\n");
const fnBody = (name) => {
  const i = html.indexOf("function " + name + "(");
  return i < 0 ? "" : html.slice(i, html.indexOf("\n}\n", i));
};

/* ---------- CSVの式の埋め込み ---------- */
const G = F.csvFormulaGuard, U = F.csvFormulaUnguard;
for (const v of ["=HYPERLINK(\"http://x\")", "+81-3-0000", "-x", "@SUM(A1)", "\t=1", "=1+1"]) {
  ok(G(v) === "'" + v, "式として動く形には「'」を付ける: " + JSON.stringify(v));
  ok(U(G(v)) === v, "読み戻すと元に戻る: " + JSON.stringify(v));
}
for (const v of ["-1.5", "+3", "-0", "1e-3", "-", "=", "", "花崗岩", "石-1", " =1", "メモ=あり"]) {
  ok(G(v) === v, "式にならない値には付けない: " + JSON.stringify(v));
  ok(U(v) === v, "付けていない値は読み戻しでも変わらない: " + JSON.stringify(v));
}
for (const v of ["'=1", "''=x", "'-5", "'", "'a", "'-"]) {
  ok(U(G(v)) === v, "もともと「'」で始まる値も往復で変わらない: " + JSON.stringify(v));
}
ok(G("'=1") === "''=1", "「'=」は「''=」と書く(読み戻すと「'=」)");
ok(U(123) === 123 && U(null) === null, "文字でない値はそのまま");
ok(F.csvEscape("=1+1") === "'=1+1", "CSVに書くときに「'」が付く");
ok(F.csvEscape("=A1,B1") === "\"'=A1,B1\"", "カンマを含む値は、付けてから引用符で囲む");
ok(F.csvEscape(-1.5) === "-1.5", "数はそのまま書く");
const parsedOpts = html.match(/const CSV_PARSE_OPTS = \{[\s\S]*?\};/);
ok(parsedOpts && /transformHeader: \(h\) => csvFormulaUnguard\(h\)/.test(parsedOpts[0]) &&
   /transform: \(v\) => csvFormulaUnguard\(v\)/.test(parsedOpts[0]), "CSVを読むときは見出しと値の両方から「'」を外す");
const parses = [...html.matchAll(/Papa\.parse\(([^\n]*)/g)].map((m) => m[1]);
const parseCtx = [...html.matchAll(/Papa\.parse\([\s\S]{0,160}/g)].map((m) => m[0]);
ok(parses.length >= 3 && parseCtx.every((c) => c.includes("CSV_PARSE_OPTS")), "CSVを読む所はどれも同じ設定を使う(" + parses.length + "か所)");

/* ---------- 連打・同時操作 ---------- */
const render = fnBody("renderBatchSheets");
ok(render.includes("const owner = !batchRunning;") && render.includes("if (owner) batchRunning = false;"),
   "印を下ろすのは、立てた側だけ(2回押しても印が残らない)");
ok(!render.includes("wasRunning"), "「始めたときの値に戻す」作りに戻していない");
ok(/async function exportBatchSVG\(\) \{\n  if \(!beginExport\(\)\) return;/.test(html), "まとめ書き出しは、最中なら2回目を受け付けない");
ok(/async function exportMultiDXF\(fileList\) \{\n  if \(!beginExport\(\)\) return;/.test(html), "複数DXFの書き出しも、最中なら受け付けない");
ok(/finally \{ exportBusy = false; \}/.test(html), "終わったら(失敗しても)最中の印を下ろす");
ok(fnBody("beginLoading").includes("if (exportBusy)"), "書き出しの最中は、ファイルの読み込みを受け付けない");
ok(/#progress-overlay \{\n    position: fixed;/.test(html), "読み込み中の覆いは画面全体にかかる");
ok(/#range-dialog, #bg-dialog, #multi-dialog \{\n    position: fixed;/.test(html), "確認の窓も画面全体にかかる");

/* ---------- 値を鍵にする辞書 ---------- */
ok(/let categoryColorCache = Object\.create\(null\);/.test(html) && /  categoryColorCache = Object\.create\(null\);/.test(html),
   "色の割り当ての辞書は、元から中身を持たない");
ok(/const counts = Object\.create\(null\);/.test(html), "値の数を数える辞書も同じ");
ok(!/categoryColorCache = \{\}/.test(html), "ふつうの {} に戻していない");

/* ---------- 外部ライブラリの改ざん ---------- */
const scripts = [...html.matchAll(/<script src="(https:[^"]+)"([^>]*)><\/script>/g)];
ok(scripts.length === 2, "外部ライブラリは2つ(Three.js・PapaParse)");
for (const [, url, attrs] of scripts) {
  ok(/integrity="sha512-[A-Za-z0-9+/=]{88}"/.test(attrs), "integrity が付いている: " + url);
  ok(/crossorigin="anonymous"/.test(attrs), "crossorigin が付いている(付けないと integrity を確かめられない): " + url);
}
const build = fs.readFileSync(path.join(__dirname, "..", "tools", "build_offline.js"), "utf8");
ok(build.includes("中身が integrity と一致しません"), "オフライン版を作るときも、取得した中身を integrity と照らす");

console.log(`\n===== ${pass}成功 / ${fail}失敗 =====`);
process.exit(fail ? 1 : 0);
