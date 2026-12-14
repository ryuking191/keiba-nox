// 印の並び（この順に抽選する）
export const MARKS = ['◎', '○', '△', '△', '▲', '▲'];
export const MAX_HORSES = 18;

// probabilities.csv を読み込んで行の配列にする
// 1行 = { place, surface, distance, weights: [1番..18番]（空欄は null） }
export function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  const rows = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(',').map((c) => c.trim());
    const [place, surface, distance] = cells;
    if (!place || !surface || !distance) continue;
    const weights = [];
    for (let i = 0; i < MAX_HORSES; i++) {
      const v = cells[3 + i];
      const n = v === undefined || v === '' ? null : Number(v);
      weights.push(Number.isFinite(n) && n >= 0 ? n : null);
    }
    rows.push({ place, surface, distance: Number(distance), weights });
  }
  return rows;
}

// 頭数ぶんの確率（合計1）を返す。空欄は「全馬同じ」の扱い
export function probabilities(row, horses) {
  const raw = row ? row.weights.slice(0, horses) : [];
  const filled = raw.filter((w) => w !== null);
  const hasData = filled.length > 0;
  // 一部だけ空欄のときは、入力済みの平均値で埋める
  const fill = hasData ? filled.reduce((a, b) => a + b, 0) / filled.length : 1;
  const w = Array.from({ length: horses }, (_, i) => (raw[i] ?? null) === null ? fill : raw[i]);
  const total = w.reduce((a, b) => a + b, 0);
  const p = total > 0 ? w.map((x) => x / total) : w.map(() => 1 / horses);
  return { p, hasData, partial: hasData && filled.length < horses };
}

// 確率に従って、重複なしで印の数だけ馬番を選ぶ
export function drawMarks(p, rand = Math.random) {
  const left = p.map((prob, i) => ({ num: i + 1, prob }));
  const picks = [];
  const count = Math.min(MARKS.length, left.length);
  for (let k = 0; k < count; k++) {
    let total = left.reduce((a, h) => a + h.prob, 0);
    // 残りが全部0なら、残りの中から同じ確率で選ぶ
    const useEven = total <= 0;
    if (useEven) total = left.length;
    let r = rand() * total;
    let idx = left.length - 1;
    for (let i = 0; i < left.length; i++) {
      r -= useEven ? 1 : left[i].prob;
      if (r < 0) { idx = i; break; }
    }
    const [h] = left.splice(idx, 1);
    picks.push({ mark: MARKS[k], num: h.num, prob: h.prob });
  }
  return picks;
}
