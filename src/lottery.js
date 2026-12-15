// 印の並び（この順に抽選する）。◎は勝率、それ以外は複勝率で選ぶ
export const MARKS = ['◎', '○', '▲', '▲', '△', '△'];
export const MAX_HORSES = 18;
export const FRAMES = 8;

// 縮小推定の事前の強さ（走数換算）。大きいほど平均に寄る
export const PRIOR = { win: 200, show: 120 };
// モンテカルロの回数
export const MC_RUNS = 10000;

// probabilities.csv を読み込んで行の配列にする
// 列：競馬場,芝ダ,距離,区分,出走数,勝率_1枠..勝率_8枠,複勝率_1枠..複勝率_8枠（空欄は null）
export function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  const num = (v) => {
    if (v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const rows = [];
  for (const line of lines.slice(1)) {
    const c = line.split(',').map((x) => x.trim());
    const [place, surface, distance, section, starts] = c;
    if (!place || !surface || !distance) continue;
    rows.push({
      place,
      surface,
      distance: Number(distance),
      section: section || '',
      starts: num(starts),
      win: c.slice(5, 5 + FRAMES).map(num),
      show: c.slice(5 + FRAMES, 5 + FRAMES * 2).map(num),
    });
  }
  return rows;
}

// JRAの枠の割り当て：9頭以上は外の枠から2頭（17頭以上は3頭）になる
export function frameOf(num, horses) {
  if (horses <= FRAMES) return num;
  const base = Math.floor(horses / FRAMES);
  const extra = horses % FRAMES; // 外側の extra 個の枠が1頭多い
  let n = 0;
  for (let f = 1; f <= FRAMES; f++) {
    n += base + (f > FRAMES - extra ? 1 : 0);
    if (num <= n) return f;
  }
  return FRAMES;
}

// 重みを取るときに参照する枠。7頭以下は相対位置で1〜8枠に当てる（表示上の枠番は frameOf のまま）
export function refFrame(num, horses) {
  if (horses <= FRAMES - 1 && horses >= 2) return Math.round(1 + ((FRAMES - 1) * (num - 1)) / (horses - 1));
  return frameOf(num, horses);
}

// 縮小推定：p̃_k = (率_k × n_k + m × p̄) ÷ (n_k + m)、n_k = 出走数 ÷ 8
// 空欄の枠は W_k = 0, n_k = 0 として同じ式（結果は p̄）
export function shrink(rates, starts, m) {
  const filled = rates.filter((x) => x !== null && x !== undefined);
  if (filled.length === 0) return null;
  const mean = filled.reduce((a, b) => a + b, 0) / filled.length;
  const nk = starts ? starts / FRAMES : 0;
  const rate = rates.map((r) => {
    const has = r !== null && r !== undefined;
    const n = has ? nk : 0;
    const w = has ? r * nk : 0;
    return (w + m * mean) / (n + m);
  });
  return { rate, mean };
}

// 馬番ごとの重み（等分しない）と枠の有利度。除外した馬は重み0（同じ枠の馬の重みは変えない）
export function weights(row, horses, exclude = new Set()) {
  const nums = Array.from({ length: horses }, (_, i) => i + 1);
  const win = row ? shrink(row.win, row.starts, PRIOR.win) : null;
  const show = row ? shrink(row.show, row.starts, PRIOR.show) : null;
  const hasData = Boolean(win && show);
  const pick = (s) => nums.map((n) => (exclude.has(n) ? 0 : s ? s.rate[refFrame(n, horses) - 1] : 1));
  const ratio = (s) => nums.map((n) => (s && s.mean > 0 ? s.rate[refFrame(n, horses) - 1] / s.mean : 1));
  return {
    win: pick(win),
    show: pick(show),
    advWin: ratio(win),
    advShow: ratio(show),
    hasData,
  };
}

// 残りの馬から重みに従って1頭選ぶ（残りの重みがすべて0なら同じ確率：保険）
function pickOne(left, w, rand) {
  let total = left.reduce((a, n) => a + w[n - 1], 0);
  const even = total <= 0;
  if (even) total = left.length;
  let r = rand() * total;
  for (let i = 0; i < left.length; i++) {
    r -= even ? 1 : w[left[i] - 1];
    if (r < 0) return i;
  }
  return left.length - 1;
}

// ◎は勝率、○▲▲△△は複勝率の重みで、非復元抽出
export function drawMarks(win, show, { exclude = new Set(), rand = Math.random } = {}) {
  const left = win.map((_, i) => i + 1).filter((n) => !exclude.has(n));
  const picks = [];
  const count = Math.min(MARKS.length, left.length);
  for (let k = 0; k < count; k++) {
    const w = k === 0 ? win : show;
    const [num] = left.splice(pickOne(left, w, rand), 1);
    picks.push({ mark: MARKS[k], num, basis: k === 0 ? '勝率' : '複勝率' });
  }
  return picks;
}

// モンテカルロ：「◎になる確率」と「いずれかの印が付く確率」
export function monteCarlo(win, show, { exclude = new Set(), runs = MC_RUNS, rand = Math.random } = {}) {
  const top = Array(win.length).fill(0);
  const any = Array(win.length).fill(0);
  for (let t = 0; t < runs; t++) {
    const picks = drawMarks(win, show, { exclude, rand });
    picks.forEach((x, k) => {
      if (k === 0) top[x.num - 1]++;
      any[x.num - 1]++;
    });
  }
  return { top: top.map((c) => c / runs), any: any.map((c) => c / runs) };
}

// 見出しつきCSVを「コース → {列名: 値}」の表にする（脚質別・人気別用）
export function parseTable(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  const head = lines[0].split(',').map((x) => x.trim());
  const table = new Map();
  for (const line of lines.slice(1)) {
    const c = line.split(',').map((x) => x.trim());
    const rec = {};
    head.forEach((h, i) => {
      if (i < 4) return;
      const v = c[i];
      rec[h] = v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
    });
    table.set(courseId(c[0], c[1], c[2], c[3] || ''), rec);
  }
  return table;
}

export const courseId = (place, surface, distance, section) => `${place}|${surface}|${distance}|${section || ''}`;
