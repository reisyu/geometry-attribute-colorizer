#!/usr/bin/env node
"use strict";
/*
 * 複数のDXFからまとめて書き出す(SPECIFICATION §8.7.5)の検証。
 *
 * 守ること:
 *   - ZIPの中のフォルダ名が、DXFごとに別になる(同じ名前でも上書きしない)
 *   - 「範囲を揃える」は、自動で決まる側だけを全部のDXFの最小・最大にする。
 *     利用者が入力した側は、どちらの選び方でもその値を使う
 *   - 範囲を全部入力してあれば、選び方を訊かない(どちらでも同じ図になるため)
 *   - 結果の一覧に、読めなかったDXFと飛ばした図が出る
 */
const F = require("./extracted.js");

let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log(`  ${c ? "OK" : "NG!!"}: ${n}`); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- フォルダ名 ---------- */
ok(eq(F.batchFolderNames(["本丸東面.dxf", "本丸西面.DXF"]), ["本丸東面", "本丸西面"]),
   "拡張子を外した名前がフォルダ名になる(大文字の .DXF も外す)");
ok(eq(F.batchFolderNames(["a.dxf", "A.dxf", "a.dxf"]), ["a", "A_2", "a_3"]),
   "大文字と小文字の違いだけの名前も別のフォルダに分ける(Windowsでは同じフォルダになるため)");
ok(eq(F.batchFolderNames(["石垣 1.dxf", "石垣:2.dxf"]), ["石垣_1", "石垣_2"]),
   "ファイル名に使えない文字と空白は _ にする");
ok(eq(F.batchFolderNames(["石垣_1.dxf", "石垣 1.dxf"]), ["石垣_1", "石垣_1_2"]),
   "置き換えた結果がほかと同じになっても分ける");
ok(eq(F.batchFolderNames(["...dxf", "???.dxf"]), ["dxf1", "dxf2"]),
   "記号だけで空になったら連番");
ok(eq(F.batchFolderNames(["dxf2.dxf", "???.dxf"]), ["dxf2", "dxf2_2"]),
   "連番がほかのDXFの名前と同じになっても分ける");
ok(F.batchFolderNames(["x".repeat(200) + ".dxf"])[0].length === 80, "長すぎる名前は80文字で切る");
ok(eq(F.batchFolderNames([]), []), "空なら空");

/* ---------- 列の最小・最大 ---------- */
const rows = [{ W: "0.5" }, { W: "" }, { W: "1.25" }, { W: " 0.2 " }, {}, { W: "abc" }];
ok(eq(F.columnMinMax(rows, "W"), { min: 0.2, max: 1.25 }), "空欄・読めない値を除いて最小・最大を取る");
ok(F.columnMinMax([{ W: "" }, {}], "W") === null, "数が1つも無ければ null");
ok(eq(F.columnMinMax([{ T: "-12" }, { T: "30" }], "T"), { min: -12, max: 30 }), "負の値も扱う");

/* ---------- 範囲を合わせる ---------- */
ok(eq(F.unionRange({ min: 1, max: 3 }, { min: 0.5, max: 2 }), { min: 0.5, max: 3 }), "2つのDXFの範囲を合わせる");
ok(eq(F.unionRange(null, { min: 1, max: 2 }), { min: 1, max: 2 }), "最初の1本はそのまま");
ok(eq(F.unionRange({ min: 1, max: 2 }, null), { min: 1, max: 2 }), "数の無いDXFは範囲を変えない");
ok(F.unionRange(null, null) === null, "どちらも無ければ null");
ok(F.unionRange(undefined, null) === null, "まだ1本も無いとき(undefined)も null");

/* ---------- 自動の側があるか ---------- */
ok(F.rangeHasAutoSide(null) === true, "「範囲を手動で指定」を切ってあれば両側とも自動");
ok(F.rangeHasAutoSide({ min: "0.1", max: "1.5" }) === false, "両側を入力してあれば自動の側は無い");
ok(F.rangeHasAutoSide({ min: "", max: "1.5" }) === true, "片側が空欄なら自動の側がある");
ok(F.rangeHasAutoSide({ min: "0", max: "abc" }) === true, "読めない入力は自動の側として扱う(色分けと同じ)");
ok(F.rangeHasAutoSide({ min: " 0 ", max: "-0.5" }) === false, "前後の空白・負の数・0 も入力として読む");

/* ---------- 揃える範囲 ---------- */
const all = { min: 0.05, max: 2.4 };
ok(eq(F.sharedBatchRange(null, all), all), "手動指定を切ってあれば全部のDXFの最小・最大");
ok(eq(F.sharedBatchRange({ min: "", max: "" }, all), all), "両側が空欄でも全部のDXFの最小・最大");
ok(eq(F.sharedBatchRange({ min: "0.1", max: "" }, all), { min: 0.1, max: 2.4 }), "入力した側はその値、空欄の側は全部のDXF");
ok(eq(F.sharedBatchRange({ min: "x", max: "1" }, all), { min: 0.05, max: 1 }), "読めない入力の側は全部のDXF");
ok(eq(F.sharedBatchRange({ min: "0.1", max: "1.5" }, all), { min: 0.1, max: 1.5 }), "両側を入力してあれば入力どおり");
ok(F.sharedBatchRange({ min: "0.1", max: "1.5" }, null) === null, "どのDXFにも数が無い属性は null(塗れないので飛ばす)");

/* ---------- 結果の一覧 ---------- */
const results = [
  { file: "本丸東面.dxf", folder: "本丸東面", ok: true, reason: "", sheets: 7, stones: 123, skipped: [], missing: [] },
  { file: "壊れ.dxf", folder: "壊れ", ok: false, reason: "輪郭になるポリラインが見つかりませんでした",
    sheets: 0, stones: 0, skipped: [], missing: [] },
  { file: "西面.dxf", folder: "西面", ok: true, reason: "", sheets: 5, stones: 80,
    skipped: ["Aspect(アスペクト比)"], missing: ["石種"] },
];
const each = F.multiDXFReportLines(results, null);
ok(each.includes("色の範囲: ファイルごと"), "ファイルごとの範囲だったことを書く");
ok(each.includes("本丸東面.dxf: フォルダ 本丸東面 に 7 枚(石 123 個)"), "DXFごとに、フォルダ・枚数・石の数を書く");
ok(each.includes("壊れ.dxf: 読み込めませんでした(輪郭になるポリラインが見つかりませんでした)"), "読めなかったDXFと理由を書く");
ok(each.includes("  範囲が成立しないため飛ばした属性: Aspect(アスペクト比)"), "範囲が成立せず飛ばした図を書く");
ok(each.includes("  このDXFに無い属性: 石種"), "そのDXFに無かった属性を書く");
const shared = F.multiDXFReportLines(results.slice(0, 1),
  [{ label: "Width(幅)", min: 0.1, max: 1.5 }, { label: "Tilt(傾斜角)", min: 12.3456789, max: -0.000001 }]);
ok(shared.includes("色の範囲: 全部のDXFで揃える"), "揃えたことを書く");
ok(shared.includes("  Width(幅): 0.1 〜 1.5"), "揃えた範囲を属性ごとに書く");
ok(shared.includes("  Tilt(傾斜角): 12.3457 〜 -0.000001"), "範囲の数は6桁に丸める(小さな数も消さない)");

console.log(`\n===== ${pass}成功 / ${fail}失敗 =====`);
process.exit(fail ? 1 : 0);
