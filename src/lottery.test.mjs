// node src/lottery.test.mjs で実行
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseCsv, parseTable, courseId, weights, shrink, drawMarks, monteCarlo, frameOf, refFrame, MARKS, PRIOR,
} from './lottery.js';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const real = parseCsv(readFileSync(new URL('../public/data/probabilities.csv', import.meta.url), 'utf8'));
const find = (place, surface, distance, section = '') =>
  real.find((r) => r.place === place && r.surface === surface && r.distance === distance && r.section === section);

// 枠の割り当て（JRA、変更なし）
const frames = (n) => Array.from({ length: n }, (_, i) => frameOf(i + 1, n)).join('');
assert.equal(frames(8), '12345678');
assert.equal(frames(10), '1234567788');
assert.equal(frames(16), '1122334455667788');
assert.equal(frames(18), '112233445566777888');

// 印の順番
assert.deepEqual(MARKS, ['◎', '○', '▲', '▲', '△', '△']);

const sapporo = find('札幌', '芝', 1200);
assert.equal(sapporo.starts, 1806);

// テスト1：札幌 芝1200 の縮小後の勝率
const s = shrink(sapporo.win, sapporo.starts, PRIOR.win);
assert.ok(near(s.mean, 7.2, 1e-9));
assert.ok(near(s.rate[0], 8.2, 0.05), `1枠 ${s.rate[0]}`);
assert.ok(near(s.rate[1], 5.4, 0.06), `2枠 ${s.rate[1]}`);
assert.ok(near(s.rate[7], 9.6, 0.05), `8枠 ${s.rate[7]}`);
// 空欄の枠は p̄ になる
const blank = shrink([10, null, 20, 30, 40, 50, 60, 70], 800, 200);
assert.ok(near(blank.rate[1], blank.mean));

// テスト2：10頭立てで 9・10番（8枠）の◎重みが 1番（1枠）より大きい
const w10 = weights(sapporo, 10);
assert.ok(w10.win[8] > w10.win[0] && w10.win[9] > w10.win[0]);

// テスト3：16頭立てで同じ枠の2頭は同じ重み、各枠の重みは縮小後の率そのもの（等分しない）
const w16 = weights(sapporo, 16);
for (let f = 0; f < 8; f++) {
  assert.ok(near(w16.win[2 * f], w16.win[2 * f + 1]));
  assert.ok(near(w16.win[2 * f], s.rate[f]));
}

// テスト4：18頭立てで 17・18番を除外しても 16番の重みは変わらない
const w18 = weights(sapporo, 18);
const w18x = weights(sapporo, 18, new Set([17, 18]));
assert.ok(near(w18.win[15], w18x.win[15]));
assert.ok(near(w18.show[15], w18x.show[15]));
assert.equal(w18x.win[16], 0);

// テスト5：勝率0%の枠があるコースでも、その枠の馬の重みは0より大きい
const zeroCourse = find('中山', '芝', 3600);
assert.equal(zeroCourse.win[0], 0);
const wz = weights(zeroCourse, 16);
wz.win.forEach((x) => assert.ok(x > 0));
wz.show.forEach((x) => assert.ok(x > 0));

// テスト6：5頭立てで 5番は8枠を参照（1→1, 2→3, 3→5, 4→6, 5→8）
assert.deepEqual([1, 2, 3, 4, 5].map((n) => refFrame(n, 5)), [1, 3, 5, 6, 8]);
const w5 = weights(sapporo, 5);
assert.ok(near(w5.win[4], s.rate[7]));
assert.equal(refFrame(3, 8), 3); // 8頭は馬番＝枠

// テスト7：「いずれかの印が付く確率」の合計 ≈ 印の数
for (const [n, ex] of [[16, new Set()], [7, new Set()], [10, new Set([1, 2, 3, 4, 5])]]) {
  const w = weights(sapporo, n, ex);
  const mc = monteCarlo(w.win, w.show, { exclude: ex, runs: 4000 });
  const marks = Math.min(6, n - ex.size);
  assert.ok(near(mc.any.reduce((a, b) => a + b, 0), marks, 1e-9), `${n}頭 合計 ${mc.any.reduce((a, b) => a + b, 0)}`);
  assert.ok(near(mc.top.reduce((a, b) => a + b, 0), 1, 1e-9));
  ex.forEach((x) => assert.equal(mc.any[x - 1], 0));
}

// 抽選：重複なし・印の順番どおり・除外馬は入らない
for (let t = 0; t < 2000; t++) {
  const ex = new Set([1, 2]);
  const w = weights(sapporo, 12, ex);
  const picks = drawMarks(w.win, w.show, { exclude: ex });
  assert.deepEqual(picks.map((x) => x.mark), MARKS);
  assert.equal(new Set(picks.map((x) => x.num)).size, 6);
  picks.forEach((x) => assert.ok(!ex.has(x.num)));
}

// データなしのコースは全馬同じ重み
const none = weights(null, 9);
assert.equal(none.hasData, false);
none.win.forEach((x) => assert.equal(x, 1));

// 有利度 = p̃ ÷ p̄
assert.ok(near(w16.advWin[0], s.rate[0] / s.mean));

// 実データ：102コースすべてで重みが正、脚質別・人気別も対応
assert.equal(real.length, 102);
const style = parseTable(readFileSync(new URL('../public/data/style.csv', import.meta.url), 'utf8'));
const pop = parseTable(readFileSync(new URL('../public/data/popularity.csv', import.meta.url), 'utf8'));
for (const r of real) {
  for (const n of [5, 8, 12, 18]) {
    const w = weights(r, n);
    assert.ok(w.hasData);
    w.win.concat(w.show).forEach((x) => assert.ok(x > 0, `${r.place}${r.surface}${r.distance}`));
  }
  const id = courseId(r.place, r.surface, r.distance, r.section);
  assert.ok(style.has(id) && pop.has(id), id);
}

console.log('all tests passed');
