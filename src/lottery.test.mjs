// node src/lottery.test.mjs で実行
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv, parseTable, courseId, probabilities, drawMarks, frameOf, frameSizes, MARKS } from './lottery.js';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// 枠の割り当て（JRA）
const frames = (n) => Array.from({ length: n }, (_, i) => frameOf(i + 1, n)).join('');
assert.equal(frames(8), '12345678');
assert.equal(frames(5), '12345');
assert.equal(frames(10), '1234567788'); // 7枠・8枠が2頭
assert.equal(frames(16), '1122334455667788');
assert.equal(frames(18), '112233445566777888');
assert.equal(frames(17), '11223344556677888');

// CSVの読み込み
const csv = [
  '競馬場,芝ダ,距離,区分,出走数,勝率_1枠,勝率_2枠,勝率_3枠,勝率_4枠,勝率_5枠,勝率_6枠,勝率_7枠,勝率_8枠,複勝率_1枠,複勝率_2枠,複勝率_3枠,複勝率_4枠,複勝率_5枠,複勝率_6枠,複勝率_7枠,複勝率_8枠',
  '東京,芝,1600,,1000,10,10,10,10,10,10,10,50,20,20,20,20,20,20,20,0',
  '中山,ダ,1200,,,,,,,,,,,,,,,,,,',
].join('\n');
const rows = parseCsv(csv);
assert.equal(rows.length, 2);
assert.equal(rows[0].win[7], 50);
assert.equal(rows[0].show[7], 0);
assert.equal(rows[1].win[0], null);

// 8頭：勝率は 8枠だけ 50/120
const p8 = probabilities(rows[0], 8);
assert.ok(near(p8.win[7], 50 / 120));
assert.ok(near(p8.win.reduce((a, b) => a + b, 0), 1));
// 16頭：枠全体で1頭分。2頭の枠は半分ずつ
const p16 = probabilities(rows[0], 16);
assert.ok(near(p16.win[14], p16.win[15]));
assert.ok(near(p16.win[14] + p16.win[15], 50 / 120));
// 10頭：7枠・8枠が2頭。8枠の2頭で 50/120 を分け合う
assert.deepEqual(frameSizes(10), [1, 1, 1, 1, 1, 1, 2, 2]);
const p10 = probabilities(rows[0], 10);
assert.ok(near(p10.win[8], 25 / 120));
assert.ok(near(p10.win[0], 10 / 120));
// データなしは全馬同じ
const pe = probabilities(rows[1], 12);
assert.equal(pe.hasData, false);
pe.win.forEach((x) => assert.ok(near(x, 1 / 12)));

// 重複なし・印の順番どおり
for (let t = 0; t < 3000; t++) {
  const n = 6 + (t % 13);
  const { win, show } = probabilities(rows[0], n);
  const picks = drawMarks(win, show);
  assert.deepEqual(picks.map((x) => x.mark), MARKS);
  assert.equal(new Set(picks.map((x) => x.num)).size, 6);
  // 複勝率0の8枠は○以下に入らない（ほかに候補がある限り）
  picks.slice(1).forEach((x) => assert.notEqual(frameOf(x.num, n), 8));
}
assert.equal(drawMarks([0.2, 0.2, 0.2, 0.2, 0.2], [0.2, 0.2, 0.2, 0.2, 0.2]).length, 5);

// ◎の出る割合が勝率の配分に近いか（8頭で8番が 50/120）
let hit = 0; const N = 30000;
for (let i = 0; i < N; i++) if (drawMarks(p8.win, p8.show)[0].num === 8) hit++;
assert.ok(Math.abs(hit / N - 50 / 120) < 0.015, `◎=8番の割合 ${hit / N}`);

// 実データ：102コースすべてが読めて、確率の合計が1
const real = parseCsv(readFileSync(new URL('../public/data/probabilities.csv', import.meta.url), 'utf8'));
assert.equal(real.length, 102);
for (const r of real) {
  for (const n of [5, 10, 16, 18]) {
    const { win, show, hasData } = probabilities(r, n);
    assert.ok(hasData, `${r.place}${r.surface}${r.distance}`);
    assert.ok(near(win.reduce((a, b) => a + b, 0), 1, 1e-6));
    assert.ok(near(show.reduce((a, b) => a + b, 0), 1, 1e-6));
  }
}

// 脚質別・人気別のCSV
const style = parseTable(readFileSync(new URL('../public/data/style.csv', import.meta.url), 'utf8'));
const pop = parseTable(readFileSync(new URL('../public/data/popularity.csv', import.meta.url), 'utf8'));
assert.equal(style.size, 102);
assert.equal(pop.size, 102);
for (const r of real) {
  const id = courseId(r.place, r.surface, r.distance, r.section);
  assert.ok(style.has(id), id);
  assert.ok(pop.has(id), id);
}
assert.equal(style.get(courseId('函館', '芝', 1000, ''))['逃げ_勝率'], null);
assert.equal(pop.get(courseId('札幌', '芝', 1200, ''))['1人気_勝率'], 26.7);

// 除外：除外した馬番は0%で、印にも入らない
const ex = new Set([1, 2, 3]);
const pe16 = probabilities(rows[0], 16, ex);
assert.equal(pe16.win[0], 0);
assert.ok(near(pe16.win.reduce((a, b) => a + b, 0), 1));
// 2枠（3,4番）は3番を除外 → 4番が2枠の分をまるごと持つ
assert.ok(near(pe16.win[3], 2 * pe16.win[4]));
for (let t = 0; t < 2000; t++) {
  const picks = drawMarks(pe16.win, pe16.show, { exclude: ex });
  assert.equal(picks.length, 6);
  picks.forEach((x) => assert.ok(!ex.has(x.num)));
}
// 除外で残りが6頭未満なら残りの頭数だけ
const ex2 = new Set([1, 2, 3, 4]);
const p8x = probabilities(rows[0], 8, ex2);
assert.equal(drawMarks(p8x.win, p8x.show, { exclude: ex2 }).length, 4);
// データなし＋除外：残りの馬で等分
const pne = probabilities(rows[1], 10, new Set([10]));
assert.equal(pne.win[9], 0);
assert.ok(near(pne.win[0], 1 / 9));

console.log('all tests passed');
