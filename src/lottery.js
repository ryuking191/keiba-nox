// 印の並び（この順に抽選する）。◎は勝率、それ以外は複勝率で選ぶ
export const MARKS = ['◎', '○', '△', '△', '▲', '▲'];
export const MAX_HORSES = 18;
export const FRAMES = 8;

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

// 枠ごとの率を馬番に配り、頭数ぶんの合計が100%になるように割り直す
function share(rates, horses) {
  const filled = rates.filter((x) => x !== null);
  const hasData = filled.length > 0;
  const fill = hasData ? filled.reduce((a, b) => a + b, 0) / filled.length : 1;
  const w = Array.from({ length: horses }, (_, i) => {
    const r = rates[frameOf(i + 1, horses) - 1];
    return r === null || r === undefined ? fill : r;
  });
  const total = w.reduce((a, b) => a + b, 0);
  return { p: total > 0 ? w.map((x) => x / total) : w.map(() => 1 / horses), hasData };
}

// ◎用（勝率）と○▲△用（複勝率）の確率
export function probabilities(row, horses) {
  const win = share(row ? row.win : [], horses);
  const show = share(row ? row.show : [], horses);
  return { win: win.p, show: show.p, hasData: win.hasData && show.hasData };
}

// 残りの馬から確率に従って1頭選ぶ（残りが全部0なら同じ確率）
function pickOne(left, p, rand) {
  let total = left.reduce((a, n) => a + p[n - 1], 0);
  const even = total <= 0;
  if (even) total = left.length;
  let r = rand() * total;
  for (let i = 0; i < left.length; i++) {
    r -= even ? 1 : p[left[i] - 1];
    if (r < 0) return i;
  }
  return left.length - 1;
}

// ◎は勝率、○▲△は複勝率で、重複なしに選ぶ
export function drawMarks(win, show, rand = Math.random) {
  const left = win.map((_, i) => i + 1);
  const picks = [];
  const count = Math.min(MARKS.length, left.length);
  for (let k = 0; k < count; k++) {
    const p = k === 0 ? win : show;
    const [num] = left.splice(pickOne(left, p, rand), 1);
    picks.push({ mark: MARKS[k], num, prob: p[num - 1], basis: k === 0 ? '勝率' : '複勝率' });
  }
  return picks;
}
