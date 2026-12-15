import { useEffect, useMemo, useState } from 'react';
import { parseCsv, parseTable, courseId, weights, drawMarks, monteCarlo, frameOf, MAX_HORSES, MC_RUNS } from './lottery.js';
import horseUrl from './horse.svg';
import './styles.css';

const PLACES = ['札幌', '函館', '福島', '新潟', '東京', '中山', '中京', '京都', '阪神', '小倉'];
const MIN_HORSES = 5;
const DATA_URL = `${import.meta.env.BASE_URL}data/probabilities.csv`;
const STYLE_URL = `${import.meta.env.BASE_URL}data/style.csv`;
const POP_URL = `${import.meta.env.BASE_URL}data/popularity.csv`;
const STYLES = ['逃げ', '先行', '差し', '追込'];
const POPS = [...Array.from({ length: 9 }, (_, i) => `${i + 1}人気`), '10人気以下'];

const courseKey = (r) => `${r.surface}${r.distance}${r.section}`;
const courseName = (r) => `${r.surface === '芝' ? '芝' : 'ダート'}${r.distance}m${r.section ? `（${r.section}）` : ''}`;
const SMALL_SAMPLE = 300;

export default function App() {
  const [rows, setRows] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [place, setPlace] = useState('東京');
  const [course, setCourse] = useState('');
  const [horses, setHorses] = useState(16);
  const [excluded, setExcluded] = useState(() => new Set());
  const [picks, setPicks] = useState(null);
  const [round, setRound] = useState(0);
  const [styleTable, setStyleTable] = useState(null);
  const [popTable, setPopTable] = useState(null);

  useEffect(() => {
    fetch(DATA_URL)
      .then((r) => { if (!r.ok) throw new Error(); return r.text(); })
      .then((t) => setRows(parseCsv(t)))
      .catch(() => setLoadError('確率データ（data/probabilities.csv）を読み込めませんでした。全馬同じ確率で抽選します。'));
    const load = (url, set) => fetch(url).then((r) => (r.ok ? r.text() : '')).then((t) => t && set(parseTable(t))).catch(() => {});
    load(STYLE_URL, setStyleTable);
    load(POP_URL, setPopTable);
  }, []);

  const courses = useMemo(
    () => rows.filter((r) => r.place === place).sort((a, b) => (a.surface !== b.surface ? (a.surface === '芝' ? -1 : 1) : a.distance - b.distance || a.section.localeCompare(b.section))),
    [rows, place],
  );

  // 競馬場を変えたら、その競馬場の最初のコースにそろえる
  const selected = courses.find((r) => courseKey(r) === course) || courses[0] || null;

  // 頭数より大きい馬番の除外は無視する
  const exclude = useMemo(() => new Set([...excluded].filter((n) => n <= horses)), [excluded, horses]);
  const liveCount = horses - exclude.size;
  const { win, show, advWin, advShow, hasData } = useMemo(() => weights(selected, horses, exclude), [selected, horses, exclude]);
  // 入力が変わったときだけ1万回抽選して見込みを出す（抽選ボタンでは再計算しない）
  const mc = useMemo(() => (liveCount > 0 ? monteCarlo(win, show, { exclude }) : null), [win, show, exclude, liveCount]);

  const reset = () => setPicks(null);

  const run = () => {
    if (liveCount <= 0) return;
    setPicks(drawMarks(win, show, { exclude }));
    setRound((n) => n + 1);
  };

  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  const times = (x) => `${x.toFixed(2)}倍`;
  const id = selected ? courseId(selected.place, selected.surface, selected.distance, selected.section) : '';
  const style = styleTable?.get(id) || null;
  const pop = popTable?.get(id) || null;
  const rate = (v) => (v === null || v === undefined ? '—' : `${v.toFixed(1)}%`);
  const maxTop = mc ? Math.max(...mc.top) : 0;
  const pickedOf = new Map((picks || []).map((x) => [x.num, x.mark]));

  return (
    <div className="page">
      <header className="top">
        <div className="flag" aria-hidden="true"><i /><i /><i /></div>
        <div className="mascot" key={round}>
          <img src={horseUrl} alt="トリコロールのリボンをつけた黒い馬" width="240" height="190" />
        </div>
        <h1>KEIBA NOX</h1>
        <p>条件を選ぶと、枠順の傾向にもとづいて印を抽選します</p>
      </header>

      <main className="wrap">
        <section className="card form" aria-label="条件">
          <label>
            <span>競馬場</span>
            <select value={place} onChange={(e) => { setPlace(e.target.value); setCourse(''); reset(); }}>
              {PLACES.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label>
            <span>距離</span>
            <select
              value={selected ? courseKey(selected) : ''}
              onChange={(e) => { setCourse(e.target.value); reset(); }}
              disabled={courses.length === 0}
            >
              {courses.length === 0 && <option value="">データなし</option>}
              {courses.map((r) => (
                <option key={courseKey(r)} value={courseKey(r)}>{courseName(r)}</option>
              ))}
            </select>
          </label>
          <label>
            <span>頭数</span>
            <select value={horses} onChange={(e) => { setHorses(Number(e.target.value)); reset(); }}>
              {Array.from({ length: MAX_HORSES - MIN_HORSES + 1 }, (_, i) => MAX_HORSES - i).map((n) => (
                <option key={n} value={n}>{n}頭</option>
              ))}
            </select>
          </label>
          <fieldset className="exclude">
            <legend>
              除外する馬番<small>{exclude.size > 0 ? `${[...exclude].sort((a, b) => a - b).join('・')}番を除外中` : 'タップで選択'}</small>
            </legend>
            <div className="chips">
              {Array.from({ length: horses }, (_, i) => i + 1).map((n) => {
                const on = exclude.has(n);
                return (
                  <button
                    key={n}
                    type="button"
                    className={`chip f${frameOf(n, horses)}${on ? ' off' : ''}`}
                    aria-pressed={on}
                    aria-label={`${n}番を${on ? '除外から戻す' : '除外する'}`}
                    onClick={() => {
                      setExcluded((prev) => {
                        const next = new Set(prev);
                        if (next.has(n)) next.delete(n); else next.add(n);
                        return next;
                      });
                      reset();
                    }}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
            {exclude.size > 0 && (
              <button type="button" className="clear" onClick={() => { setExcluded(new Set()); reset(); }}>除外をすべて解除</button>
            )}
          </fieldset>
          <button className="go" disabled={liveCount <= 0} onClick={run}>{picks ? 'もう一度抽選する' : '印を出す'}</button>
        </section>

        {loadError && <p className="note">{loadError}</p>}
        {!loadError && rows.length > 0 && !hasData && (
          <p className="note">この条件の確率データはまだ入っていないため、全馬同じ確率で抽選します。</p>
        )}
        {selected && hasData && selected.starts !== null && selected.starts < SMALL_SAMPLE && (
          <p className="note">このコースはデータが{selected.starts}走ぶんと少ないため、平均に寄せて補正しています。</p>
        )}

        {picks && (
          <section className="card result" aria-live="polite">
            <h2>
              {place} {selected ? courseName(selected) : ''} {horses}頭{exclude.size > 0 ? `（${[...exclude].sort((x, y) => x - y).join('・')}番除外）` : ''}
              <small>{round}回目</small>
            </h2>
            <ol className="marks" key={round}>
              {picks.map((x, i) => (
                <li key={i} className={`m${i} f${frameOf(x.num, horses)}`} style={{ animationDelay: `${i * 90}ms` }} title={`${frameOf(x.num, horses)}枠`}>
                  <span className="mark">{x.mark}</span>
                  <span className="num">{x.num}<small>番</small></span>
                  <span className="prob">枠の有利度<br />{x.basis} {times((x.mark === '◎' ? advWin : advShow)[x.num - 1])}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {picks && (style || pop) && (
          <section className="card trend" aria-label="コースの傾向">
            <h2>コースの傾向<small>{place}{selected ? courseName(selected) : ''}・抽選には使っていません</small></h2>
            <p className="legend">
              <span><i className="lw" />勝率</span>
              <span><i className="ls" />複勝率</span>
            </p>
            {style && (
              <>
                <h3>脚質別</h3>
                <ul className="rates">
                  {STYLES.map((k) => {
                    const w = style[`${k}_勝率`];
                    const sh = style[`${k}_複勝率`];
                    const n = style[`${k}_出走`];
                    return (
                      <li key={k}>
                        <span className="rk">{k}{n !== null && n !== undefined && <small>{n.toLocaleString()}走</small>}</span>
                        <span className="bar">
                          <b className="bw" style={{ width: `${w ?? 0}%` }} />
                          <b className="bs" style={{ width: `${sh ?? 0}%` }} />
                        </span>
                        <span className="bp">{rate(w)}<br /><em>{rate(sh)}</em></span>
                      </li>
                    );
                  })}
                </ul>
                {STYLES.some((k) => style[`${k}_勝率`] === null) && <p className="src">「—」はデータを読み取れなかった値です。</p>}
              </>
            )}
            {pop && (
              <>
                <h3>人気別</h3>
                <ul className="rates">
                  {POPS.map((k) => {
                    const w = pop[`${k}_勝率`];
                    const sh = pop[`${k}_複勝率`];
                    return (
                      <li key={k}>
                        <span className="rk">{k}</span>
                        <span className="bar">
                          <b className="bw" style={{ width: `${w ?? 0}%` }} />
                          <b className="bs" style={{ width: `${sh ?? 0}%` }} />
                        </span>
                        <span className="bp">{rate(w)}<br /><em>{rate(sh)}</em></span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            <p className="src">データ：2021〜2025年の成績。</p>
          </section>
        )}

        <section className="card table" aria-label="馬番ごとの見込み">
          <h2>馬番ごとの見込み<small>{MC_RUNS.toLocaleString()}回抽選した結果</small></h2>
          <p className="legend">
            <span><i className="lw" />◎になる確率</span>
            <span><i className="ls" />いずれかの印が付く確率</span>
          </p>
          <ul className="bars">
            {win.map((_, i) => {
              const n = i + 1;
              const f = frameOf(n, horses);
              const top = mc ? mc.top[i] : 0;
              const any = mc ? mc.any[i] : 0;
              return (
                <li key={n} className={`${pickedOf.has(n) ? 'on' : ''}${exclude.has(n) ? ' out' : ''}`}>
                  <span className={`bn f${f}`} title={`${f}枠`}>{n}</span>
                  <span className="bar">
                    <b className="bw" style={{ width: `${maxTop > 0 ? (top / maxTop) * 100 : 0}%` }} />
                    <b className="bs" style={{ width: `${any * 100}%` }} />
                  </span>
                  <span className="bp">{exclude.has(n) ? '—' : <>◎ {pct(top)}<br /><em>印 {pct(any)}</em></>}</span>
                  <span className="ba" title="枠の有利度（勝率／複勝率）">{exclude.has(n) ? '—' : times(advWin[i])}<br /><em>{exclude.has(n) ? '' : times(advShow[i])}</em></span>
                  <span className="bm">{exclude.has(n) ? '除外' : pickedOf.get(n) || ''}</span>
                </li>
              );
            })}
          </ul>
          <p className="src">右の「倍」は枠の有利度です。上が勝率、下が複勝率で、そのコースの平均を1.00倍としています。</p>
          {selected && hasData && (
            <p className="src">
              データ：枠順別成績（2021〜2025年、{place}{courseName(selected)} {selected.starts?.toLocaleString()}走）。出走数の少ないコースほど、枠の率を平均に寄せて補正しています。
            </p>
          )}
        </section>

        <ul className="cautions">
          <li>枠順の傾向だけで抽選しています。馬の能力は考慮していません。</li>
          <li>枠別成績は全頭数をまとめた値です。多頭数のレースで出走の多い外枠は、率が低めに出る傾向があります。</li>
        </ul>

        <p className="foot">印は確率にもとづく抽選です。馬券の購入は自己責任でお願いします。</p>
      </main>
    </div>
  );
}
