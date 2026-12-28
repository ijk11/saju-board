/* index.html 안의 계산 엔진만 잘라내어 알려진 값과 대조한다.
   실행: node tools/selftest.mjs                                           */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const engine = html.slice(
  html.indexOf('/*#ENGINE-START'), html.indexOf('/*#ENGINE-END*/'));
if (engine.length < 1000) { console.error('엔진 구간을 찾지 못했다.'); process.exit(2); }

const M = new Function(engine + `
  return { termsOfYear, buildChart, fromJD, toJD, dayNumber, sexCn, sexName,
           analyseBranches, analyseStems, analyseGeok, equationOfTime, BRANCHES, STEMS,
           luckPillars, seunSex, judgeRun, tenGod, RUN_RULES, runGods, digest, TIERS };`)();

let pass = 0, fail = 0;
const ok = (name, got, want) => {
  const good = String(got) === String(want);
  good ? pass++ : fail++;
  console.log(`${good ? '  ok  ' : '  FAIL'} ${name}${good ? '' : `  → ${got} (기대: ${want})`}`);
};
const kstClock = (jd) => {
  const c = M.fromJD(jd + 9 / 24);
  return `${c.month}-${String(c.day).padStart(2, '0')} ${String(c.hour).padStart(2, '0')}:${String(c.minute).padStart(2, '0')}`;
};
const chart = (o) => M.buildChart({ longitude: 126.978, calendar: 'modern', minute: 0, ...o });
const four = (c) => c.pillars.map((p) => M.sexCn(p.sex)).join(' ');

/* ── 1. 절기 시각 ──────────────────────────────────────────────────────
   공개된 2026년 값과 대조한다(KST, ±1분 허용). */
console.log('\n[1] 2026년 절기 시각 (KST)');
{
  const want = {
    입춘: '2-04 05:02', 우수: '2-19 00:51', 경칩: '3-05 22:58', 청명: '4-05 03:39',
    곡우: '4-20 10:39', 하지: '6-21 17:24', 입추: '8-07 20:42', 처서: '8-23 11:18',
    추분: '9-23 09:05', 동지: '12-22 05:50',
  };
  const got = Object.fromEntries(M.termsOfYear(2026).map((t) => [t.ko, kstClock(t.jd)]));
  for (const [k, v] of Object.entries(want)) {
    const g = got[k];
    const near = g === v || Math.abs(minOf(g) - minOf(v)) <= 1;
    near ? pass++ : fail++;
    console.log(`${near ? '  ok  ' : '  FAIL'} ${k} ${g}${near ? '' : ` (기대: ${v})`}`);
  }
  function minOf(s) {
    const m = s.match(/(\d+)-(\d+) (\d+):(\d+)/);
    return ((+m[1] * 31 + +m[2]) * 24 + +m[3]) * 60 + +m[4];
  }
}

/* ── 2. 일진 ─────────────────────────────────────────────────────────── */
console.log('\n[2] 일진');
ok('2000-01-01 은 戊午일', M.sexCn(chart({ year: 2000, month: 1, day: 1, hour: 12 })
  .pillars.find((p) => p.key === 'day').sex), '戊午');
ok('1900-01-01 은 甲戌일', M.sexCn(chart({ year: 1900, month: 1, day: 1, hour: 12 })
  .pillars.find((p) => p.key === 'day').sex), '甲戌');

/* ── 3. 입춘 경계에서 년주·월주가 함께 바뀐다 ────────────────────────── */
console.log('\n[3] 입춘 경계 (2026-02-04 05:02 KST)');
ok('05:00 → 乙巳년 己丑월', four(chart({ year: 2026, month: 2, day: 4, hour: 5, minute: 0 }))
  .split(' ').slice(2).join(' '), '己丑 乙巳');
ok('05:05 → 丙午년 庚寅월', four(chart({ year: 2026, month: 2, day: 4, hour: 5, minute: 5 }))
  .split(' ').slice(2).join(' '), '庚寅 丙午');

/* ── 4. 五虎遁·五鼠遁 ────────────────────────────────────────────────── */
console.log('\n[4] 둔법');
{
  const c = chart({ year: 2000, month: 1, day: 1, hour: 12 });
  ok('己卯년 子월은 丙子 (甲己年丙寅月)', M.sexCn(c.pillars.find((p) => p.key === 'month').sex), '丙子');
  ok('戊午일 午시는 戊午 (戊癸日壬子時)', M.sexCn(c.pillars.find((p) => p.key === 'hour').sex), '戊午');
}

/* ── 5. 시간 틀에 따른 갈림 ──────────────────────────────────────────── */
console.log('\n[5] 역법 프리셋');
{
  const base = { year: 2026, month: 3, day: 10, hour: 23, minute: 30 };
  const a = chart({ ...base, calendar: 'modern' });
  const b = chart({ ...base, calendar: 'ziping' });
  ok('현대 기준은 23:30 을 다음 날 子시로 본다',
    M.sexCn(a.pillars.find((p) => p.key === 'hour').sex), '甲子');
  ok('당시 기준은 진태양시 22:47 이라 아직 亥시',
    M.sexCn(b.pillars.find((p) => p.key === 'hour').sex), '癸亥');
  ok('년·월주는 시간 틀과 무관하다',
    four(a).split(' ').slice(2).join(' '), four(b).split(' ').slice(2).join(' '));
}

/* ── 6. 표준시 이력·서머타임 ─────────────────────────────────────────── */
console.log('\n[6] 표준시');
{
  const c = chart({ year: 1988, month: 6, day: 1, hour: 14 });
  ok('1988-06-01 은 서머타임(UTC+10)', c.tz.offset, 10);
  ok('1957-06-01 은 UTC+8.5 에 서머타임',
    chart({ year: 1957, month: 6, day: 1, hour: 14 }).tz.offset, 9.5);
  ok('1900 년은 표준시 이전', chart({ year: 1900, month: 6, day: 1, hour: 14 }).tz.pre, true);
}

/* ── 7. 형충회합과 해법 ──────────────────────────────────────────────── */
console.log('\n[7] 판정');
{
  const opts = { showPoHai: false, showYuanJin: false, useChongSolvesHe: true };
  const c = chart({ year: 1977, month: 11, day: 3, hour: 6, minute: 20 });
  const br = M.analyseBranches(c.branches, opts);
  const xing = br.find((f) => f.name === '子卯 형');
  ok('卯戌 육합을 잡는다', !!br.find((f) => f.name === '卯戌 육합' && f.live), true);
  ok('子卯 형이 회합으로 풀린다', xing && xing.resolved, true);
  ok('푼 근거의 출처는 원문', xing && xing.solvedBy[0].src, '원문');

  const c2 = chart({ year: 2000, month: 1, day: 1, hour: 12 });
  const br2 = M.analyseBranches(c2.branches, opts);
  ok('午가 둘이라 子午 충이 둘로 나뉜다',
    br2.filter((f) => f.name === '子午 충').length, 2);
  const ch2 = br2.find((f) => f.name === '子午 충');
  ok('二冲一은 「兩申並而不冲一寅」에 따라 해소로 적는다',
    ch2.solvedBy.some((z) => z.kind === '이대일'), true);
  ok('그 근거의 출처는 원문',
    ch2.solvedBy.find((z) => z.kind === '이대일').src, '원문');
  ok('그래서 충이 성립하지 않는다', ch2.live, false);
}

/* ── 8. 격국 ─────────────────────────────────────────────────────────── */
console.log('\n[8] 격국');
{
  const opts = { showPoHai: false, showYuanJin: false, useChongSolvesHe: true };
  const g = (o) => {
    const c = chart(o);
    return M.analyseGeok(c, {
      branches: M.analyseBranches(c.branches, opts), stems: M.analyseStems(c.stems),
    });
  };
  ok('辛 투출한 酉월 甲일은 정관격', g({ year: 1993, month: 9, day: 20, hour: 10 }).name, '정관격');
  ok('투출한 비겁으로는 격을 삼지 않는다',
    g({ year: 1990, month: 5, day: 15, hour: 14, minute: 30 }).name, '편관격');
}

/* ── 9. 균시차 ───────────────────────────────────────────────────────── */
console.log('\n[9] 균시차');
{
  const e = (m, d) => M.equationOfTime(M.toJD(2000, m, d + 0.5));
  ok('2월 둘째 주에 가장 뒤진다 (−14분 안팎)', Math.round(e(2, 11)), -14);
  ok('11월 초에 가장 앞선다 (+16분 안팎)', Math.round(e(11, 3)), 16);
}

/* ── 10. 대운 ────────────────────────────────────────────────────────── */
console.log('\n[10] 대운');
{
  const c = chart({ year: 1990, month: 5, day: 15, hour: 14, minute: 30 });
  const m = M.luckPillars(c, 'male');
  const f = M.luckPillars(c, 'female');
  ok('庚午년(양) 남자는 순행', m.forward, true);
  ok('같은 해 여자는 역행', f.forward, false);
  ok('순행 첫 대운은 월주 다음 칸 壬午', M.sexCn(m.list[0].sex), '壬午');
  ok('역행 첫 대운은 월주 앞 칸 庚辰', M.sexCn(f.list[0].sex), '庚辰');
  ok('다음 절 망종까지로 재어 대운수 7', m.su, 7);
  ok('지난 절 입하부터 재어 대운수 3', f.su, 3);

  const c2 = chart({ year: 1977, month: 11, day: 3, hour: 6, minute: 20 });
  ok('丁巳년(음) 남자는 역행', M.luckPillars(c2, 'male').forward, false);
  ok('2026년 세운은 丙午', M.sexCn(M.seunSex(2026)), '丙午');
}

/* ── 11. 운과 원국이 걸리는지 ────────────────────────────────────────── */
console.log('\n[11] 운과의 상호작용');
{
  const opts = { showPoHai: false, showYuanJin: false, useChongSolvesHe: true };
  const c = chart({ year: 1990, month: 5, day: 15, hour: 14, minute: 30 });
  const d = M.luckPillars(c, 'male').list[2];                 // 甲申
  const slots = [...c.branches,
    { pillar: 'luck', idx: d.sex % 12 }, { pillar: 'yearly', idx: M.seunSex(2026) % 12 }];
  const br = M.analyseBranches(slots, opts);
  const he = br.find((x) => x.name === '巳申 육합');
  ok('대운 申이 월지 巳와 육합한다', he && he.scope, '원국↔대운');
  ok('세운 午가 년지 午와 자형을 이룬다',
    !!br.find((x) => x.name === '午午 자형' && x.scope === '원국↔세운'), true);
  const jahyeong = br.find((x) => x.name === '午午 자형');
  ok('같은 해법이 두 번 적히지 않는다',
    new Set([...jahyeong.solvedBy, ...jahyeong.weakBy].map((z) => z.text)).size,
    jahyeong.solvedBy.length + jahyeong.weakBy.length);
  ok('운까지 넣어도 모든 관계가 지워지지는 않는다',
    br.some((x) => x.live && !x.weak), true);
  ok('반합만으로는 충이 풀리지 않는다',
    br.filter((x) => x.group === '충' || x.group === '형')
      .every((x) => x.solvedBy.every((z) => !/반합|반방합/.test(z.text))), true);

  const g = M.analyseGeok(c, { branches: br },
    { slots: [{ key: 'luck', sex: d.sex }, { key: 'yearly', sex: M.seunSex(2026) }] });
  const sik = g.checklist.find((x) => x.key === '식신');
  ok('식신은 원국에 없고 운에서 들어온다', `${sik.state}/${sik.withLuck}`, 'false/true');
}


/* ── 12. 자평진전이 든 보기 그대로 ──────────────────────────────────── */
{
  console.log('\n[12] 자평진전이 든 보기');
  const B = { 子: 0, 丑: 1, 寅: 2, 卯: 3, 辰: 4, 巳: 5, 午: 6, 未: 7, 申: 8, 酉: 9, 戌: 10, 亥: 11 };
  const S = (...pairs) => pairs.map(([p, b]) => ({ pillar: p, idx: B[b] }));
  const opts = { showPoHai: false, showYuanJin: false, useChongSolvesHe: false };
  const an = (slots) => M.analyseBranches(slots, opts);

  /* 「假如甲生酉月，逢卯則冲，而或支中有戌，則卯與戌合而不冲」 */
  const a = an(S(['month', '酉'], ['day', '卯'], ['hour', '戌']));
  ok('戌이 있어 卯가 묶이니 卯酉가 충하지 않는다',
    a.find((f) => f.name === '卯酉 충').live, false);

  /* 「有亥與未，則卯與亥未會而不冲」 — 삼합이 온전히 모여야 푼다 */
  const b = an(S(['year', '亥'], ['month', '酉'], ['day', '卯'], ['hour', '未']));
  ok('亥未가 모여 卯가 회국에 들면 충하지 않는다',
    b.find((f) => f.name === '卯酉 충').live, false);

  /* 「日坐丑位，丑與子合，可以解冲，而時逢巳酉，則丑與巳酉會，而子復冲午」
     ─ 넉 자로는 巳酉丑이 모이지 않는다. 운을 올려야 원문의 자리가 선다. */
  const c = an(S(['year', '子'], ['month', '午'], ['day', '丑'],
    ['luck', '巳'], ['yearly', '酉']));
  const c1 = c.find((f) => f.name === '子午 충');
  ok('丑이 巳酉丑으로 끌려가 子午 충이 되살아난다', c1.live, true);
  ok('그 근거를 원문으로 적는다',
    c1.weakBy.some((z) => z.kind === '불능해' && z.src === '원문'), true);

  /* 「丙生子月，卯以刑子，而支又逢酉，則卯與酉冲，不刑月令之官」 */
  const d = an(S(['month', '子'], ['day', '卯'], ['hour', '酉']));
  const d1 = d.find((f) => f.name === '子卯 형');
  ok('卯가 酉에게 끌려가 월령을 형하지 못한다', d1.live, false);
  ok('그 근거는 以刑冲解刑冲',
    d1.solvedBy.some((z) => z.kind === '형충해형충' && z.src === '원문'), true);

  /* 「兩申並而不冲一寅」 → 「運又逢寅，則合成二寅，以冲二申」 */
  const e = an(S(['year', '申'], ['month', '申'], ['day', '寅']));
  ok('申이 둘이라 寅 하나를 충하지 못한다',
    e.filter((f) => f.name === '寅申 충').every((f) => !f.live), true);
  const f2 = an(S(['year', '申'], ['month', '申'], ['day', '寅'], ['yearly', '寅']));
  ok('운에서 寅이 하나 더 들어오면 둘 대 둘로 충이 선다',
    f2.filter((x) => x.name === '寅申 충').every((x) => x.live), true);
  ok('一冲而得兩冲이라 적는다',
    /一冲而得兩冲/.test(f2.find((x) => x.name === '寅申 충').note || ''), true);

  /* 「支逢二卯相並 … 支又逢戌 … 合去其一，則一合而一刑」 */
  const g = an(S(['month', '子'], ['day', '卯'], ['hour', '卯'], ['year', '戌']));
  ok('戌은 두 卯 가운데 하나만 묶는다',
    g.filter((x) => x.type === '육합').every((x) => /合去其一/.test(x.note || '')), true);
  ok('그래서 子卯 형이 다 풀리지는 않는다',
    g.filter((x) => x.name === '子卯 형').some((x) => x.live), true);
}


/* ── 13. 운의 희기 — 「論行運」 ──────────────────────────────────────── */
{
  console.log('\n[13] 운의 희기');
  /* 원문: 「官用印以制傷，而運助印」 — 정관격이 인수로 상관을 누르는데 운이 인수를 돕는다 */
  const c = chart({ year: 1990, month: 5, day: 15, hour: 14, minute: 30 });
  const gods = new Set(['정관', '상관', '정인']);
  const dayStem = c.dayStem;
  /* 일간을 기준으로 정인이 되는 천간을 찾아 그것을 운의 간으로 세운다 */
  let inStem = -1;
  for (let i = 0; i < 10; i++) if (M.tenGod(dayStem, i) === '정인') inStem = i;
  const sex = ((inStem % 10) + 10) % 10;          // 간이 맞는 60갑자 한 칸
  let pick = -1;
  for (let k = 0; k < 60; k++) if (k % 10 === sex) { pick = k; break; }
  const slots = [{ key: 'luck', label: '대운', sex: pick },
    { key: 'yearly', label: '세운', sex: pick }];
  const j = M.judgeRun(c, '정관격', gods, slots, { branches: [], stems: [] });
  ok('정관격 + 상관 + 인수에 인수운이면 美運에 걸린다',
    j.hits.some((h) => h.s === '美' && h.cn === '官用印以制傷，而運助印'), true);
  ok('그 근거가 운의 어느 자리에서 왔는지 적는다',
    typeof (j.hits.find((h) => h.cn === '官用印以制傷，而運助印') || {}).by, 'object');

  /* 원문: 「正官無印，而運行傷」 — 인수가 없을 때라야 敗運이다 */
  let sgStem = -1;
  for (let i = 0; i < 10; i++) if (M.tenGod(dayStem, i) === '상관') sgStem = i;
  let pick2 = -1;
  for (let k = 0; k < 60; k++) if (k % 10 === sgStem) { pick2 = k; break; }
  const s2 = [{ key: 'yearly', label: '세운', sex: pick2 }];
  const noIn = M.judgeRun(c, '정관격', new Set(['정관']), s2, { branches: [], stems: [] });
  ok('인수가 없는 정관격에 상관운이면 敗運에 걸린다',
    noIn.hits.some((h) => h.s === '敗' && h.cn === '正官無印，而運行傷'), true);
  const withIn = M.judgeRun(c, '정관격', new Set(['정관', '정인']), s2, { branches: [], stems: [] });
  ok('인수가 있으면 그 敗運은 걸리지 않는다',
    withIn.hits.some((h) => h.cn === '正官無印，而運行傷'), false);

  ok('격이 다르면 그 격의 항목만 본다',
    M.judgeRun(c, '식신격', new Set(['정관']), s2, { branches: [], stems: [] })
      .hits.some((h) => h.cn === '正官無印，而運行傷'), false);

  /* 원문이 신강·신약을 전제한 항목은 전제를 밝혀 둔다 */
  ok('신강약을 전제한 항목에는 전제를 적어 둔다',
    M.RUN_RULES.filter((r) => r.premise).length, 3);
  ok('원문이 든 희·기 항목을 더도 덜도 없이 옮겼다 (食帶煞은 두 갈래라 여덟)',
    [M.RUN_RULES.filter((r) => r.s === '美').length,
      M.RUN_RULES.filter((r) => r.s === '敗').length].join('/'), '8/8');
}


/* ── 14. 경중 — 「傷相甚於傷用」 ─────────────────────────────────────── */
{
  console.log('\n[14] 경중의 서열');
  ok('서열을 원문에서 가져온 열한 자리로 둔다', M.TIERS.length, 11);
  ok('상신이 맨 위다', M.TIERS[0].key, '상신');
  ok('그 근거는 傷相甚於傷用', M.TIERS[0].cn, '傷相甚於傷用');
  ok('용신(월령)이 그다음이다', M.TIERS[1].key, '월령');
  ok('신살이 맨 아래다', M.TIERS[M.TIERS.length - 1].key, '신살');
  ok('자리마다 원문 구절이 달려 있다',
    M.TIERS.every((t) => t.cn && t.gloss), true);

  const c = chart({ year: 1990, month: 5, day: 15, hour: 14, minute: 30 });
  const br = M.analyseBranches(c.branches, { showPoHai: false, showYuanJin: false, useChongSolvesHe: false });
  const st = M.analyseStems(c.stems);
  const gk = M.analyseGeok(c, { branches: br, stems: st }, { slots: [] });
  const d = M.digest(c, { branches: br, stems: st }, gk, null, []);
  ok('무거운 것부터 내려간다',
    d.every((x, i) => i === 0 || d[i - 1].tier.n <= x.tier.n), true);
  ok('격의 뿌리는 반드시 한 줄 선다',
    d.some((x) => x.tier.key === '격'), true);
  ok('줄마다 펼칠 속이 있다', d.every((x) => Array.isArray(x.detail)), true);
  ok('운을 올리지 않으면 운 항목은 서지 않는다',
    d.some((x) => x.tier.key === '운'), false);

  /* 상신은 한 글자다 — 같은 자리가 두 번 서지 않는다 */
  const sangs = d.filter((x) => x.tier.key === '상신').map((x) => x.sub);
  ok('상신이 상한 자리는 글자마다 한 번씩만 선다',
    sangs.length, new Set(sangs).size);
}

console.log(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}\n`);
process.exit(fail ? 1 : 0);
