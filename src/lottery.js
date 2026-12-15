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

// 枠の中の頭数
export function frameSizes(horses) {
  const size = Array(FRAMES).fill(0);
  for (let n = 1; n <= horses; n++) size[frameOf(n, horses) - 1]++;
  return size;
}

// 枠の率を「枠全体で1頭分」とし、同じ枠の（除外されていない）馬で等分する。
// そのあと出走する馬の合計が100%になるように割り直す。除外した馬番は0%
function share(rates, horses, exclude) {
  const out = (n) => exclude.has(n);
  const live = Array.from({ length: horses }, (_, i) => i + 1).filter((n) => !out(n));
  const even = () => Array.from({ length: horses }, (_, i) => (out(i + 1) || live.length === 0 ? 0 : 1 / live.length));
  const filled = rates.filter((x) => x !== null);
  const hasData = filled.length > 0;
  // データがなければ出走する馬は全頭同じ確率
  if (!hasData || live.length === 0) return { p: even(), hasData };
  const fill = filled.reduce((a, b) => a + b, 0) / filled.length;
  const size = Array(FRAMES).fill(0);
  for (const n of live) size[frameOf(n, horses) - 1]++;
  const w = Array.from({ length: horses }, (_, i) => {
    if (out(i + 1)) return 0;
    const f = frameOf(i + 1, horses);
    const r = rates[f - 1];
    return (r === null || r === undefined ? fill : r) / size[f - 1];
  });
  const total = w.reduce((a, b) => a + b, 0);
  return { p: total > 0 ? w.map((x) => x / total) : even(), hasData };
}

// ◎用（勝率）と○▲△用（複勝率）の確率。exclude は除外する馬番の Set
export function probabilities(row, horses, exclude = new Set()) {
  const win = share(row ? row.win : [], horses, exclude);
  const show = share(row ? row.show : [], horses, exclude);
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
export function drawMarks(win, show, { exclude = new Set(), rand = Math.random } = {}) {
  const left = win.map((_, i) => i + 1).filter((n) => !exclude.has(n));
  const picks = [];
  const count = Math.min(MARKS.length, left.length);
  for (let k = 0; k < count; k++) {
    const p = k === 0 ? win : show;
    const [num] = left.splice(pickOne(left, p, rand), 1);
    picks.push({ mark: MARKS[k], num, prob: p[num - 1], basis: k === 0 ? '勝率' : '複勝率' });
  }
  return picks;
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
