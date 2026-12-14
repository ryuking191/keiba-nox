// node src/lottery.test.mjs で実行
import assert from 'node:assert/strict';
import { parseCsv, probabilities, drawMarks, MARKS } from './lottery.js';

const csv = '競馬場,芝ダ,距離,1番,2番,3番\n東京,芝,1600,10,0,30\n中山,ダ,1200,,,\n';
const rows = parseCsv(csv);
assert.equal(rows.length, 2);
assert.equal(rows[0].weights[0], 10);
assert.equal(rows[1].weights[0], null);

// 空欄だけなら全馬同じ確率
const even = probabilities(rows[1], 8);
assert.equal(even.hasData, false);
even.p.forEach((x) => assert.ok(Math.abs(x - 1 / 8) < 1e-9));

// 一部入力：4番以降は入力済みの平均（40/3）で埋まる
const part = probabilities(rows[0], 6);
assert.equal(part.partial, true);
assert.ok(Math.abs(part.p.reduce((a, b) => a + b, 0) - 1) < 1e-9);

// 重複なしで6頭、印の順番どおり
for (let t = 0; t < 2000; t++) {
  const picks = drawMarks(probabilities(rows[1], 6 + (t % 13)).p);
  assert.equal(picks.length, 6);
  assert.deepEqual(picks.map((x) => x.mark), MARKS);
  assert.equal(new Set(picks.map((x) => x.num)).size, 6);
}

// 頭数が印より少なければ頭数ぶんだけ
assert.equal(drawMarks([0.5, 0.5, 0, 0, 0]).length, 5);

// 確率0の馬は、ほかに候補がある限り選ばれない
const zero = drawMarks([0.25, 0, 0.25, 0.25, 0.25, 0, 0]);
assert.ok(zero.slice(0, 4).every((x) => x.num !== 2 && x.num !== 6));

// ◎の出る割合が確率に近いか（2番が50%）
const p = [0.1, 0.5, 0.1, 0.1, 0.1, 0.1];
let hit = 0; const N = 20000;
for (let i = 0; i < N; i++) if (drawMarks(p)[0].num === 2) hit++;
assert.ok(Math.abs(hit / N - 0.5) < 0.02, `◎=2番の割合 ${hit / N}`);

console.log('all tests passed');
