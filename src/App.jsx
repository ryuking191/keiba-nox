import { useEffect, useMemo, useState } from 'react';
import { parseCsv, probabilities, drawMarks, MAX_HORSES } from './lottery.js';
import horseUrl from './horse.svg';
import './styles.css';

const PLACES = ['札幌', '函館', '福島', '新潟', '東京', '中山', '中京', '京都', '阪神', '小倉'];
const MIN_HORSES = 5;
const DATA_URL = `${import.meta.env.BASE_URL}data/probabilities.csv`;

const courseKey = (r) => `${r.surface}${r.distance}`;

export default function App() {
  const [rows, setRows] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [place, setPlace] = useState('東京');
  const [course, setCourse] = useState('');
  const [horses, setHorses] = useState(16);
  const [picks, setPicks] = useState(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    fetch(DATA_URL)
      .then((r) => { if (!r.ok) throw new Error(); return r.text(); })
      .then((t) => setRows(parseCsv(t)))
      .catch(() => setLoadError('確率データ（data/probabilities.csv）を読み込めませんでした。全馬同じ確率で抽選します。'));
  }, []);

  const courses = useMemo(
    () => rows.filter((r) => r.place === place).sort((a, b) => (a.surface === b.surface ? a.distance - b.distance : a.surface === '芝' ? -1 : 1)),
    [rows, place],
  );

  // 競馬場を変えたら、その競馬場の最初のコースにそろえる
  const selected = courses.find((r) => courseKey(r) === course) || courses[0] || null;

  const { p, hasData, partial } = useMemo(() => probabilities(selected, horses), [selected, horses]);

  const reset = () => setPicks(null);

  const run = () => {
    setPicks(drawMarks(p));
    setRound((n) => n + 1);
  };

  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  const maxP = Math.max(...p);
  const pickedOf = new Map((picks || []).map((x) => [x.num, x.mark]));

  return (
    <div className="page">
      <header className="top">
        <div className="flag" aria-hidden="true"><i /><i /><i /></div>
        <div className="mascot" key={round}>
          <img src={horseUrl} alt="トリコロールのリボンをつけた黒い馬" width="240" height="190" />
        </div>
        <h1>KEIBA NOX</h1>
        <p>条件を選ぶと、馬番ごとの確率で印を抽選します</p>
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
                <option key={courseKey(r)} value={courseKey(r)}>{r.surface === '芝' ? '芝' : 'ダート'} {r.distance}m</option>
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
          <button className="go" onClick={run}>{picks ? 'もう一度抽選する' : '印を出す'}</button>
        </section>

        {loadError && <p className="note">{loadError}</p>}
        {!loadError && rows.length > 0 && !hasData && (
          <p className="note">この条件の確率データはまだ入っていないため、全馬同じ確率で抽選します。</p>
        )}
        {partial && <p className="note">空欄の馬番は、入力済みの馬番の平均値で抽選します。</p>}

        {picks && (
          <section className="card result" aria-live="polite">
            <h2>
              {place} {selected ? `${selected.surface === '芝' ? '芝' : 'ダート'}${selected.distance}m` : ''} {horses}頭
              <small>{round}回目</small>
            </h2>
            <ol className="marks" key={round}>
              {picks.map((x, i) => (
                <li key={i} className={`m${i}`} style={{ animationDelay: `${i * 90}ms` }}>
                  <span className="mark">{x.mark}</span>
                  <span className="num">{x.num}<small>番</small></span>
                  <span className="prob">{pct(x.prob)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="card table" aria-label="馬番ごとの確率">
          <h2>馬番ごとの確率</h2>
          <ul className="bars">
            {p.map((x, i) => (
              <li key={i} className={pickedOf.has(i + 1) ? 'on' : ''}>
                <span className="bn">{i + 1}</span>
                <span className="bar"><b style={{ width: `${maxP > 0 ? (x / maxP) * 100 : 0}%` }} /></span>
                <span className="bp">{pct(x)}</span>
                <span className="bm">{pickedOf.get(i + 1) || ''}</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="foot">印は確率にもとづく抽選です。馬券の購入は自己責任でお願いします。</p>
      </main>
    </div>
  );
}
