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
           luckPillars, seunSex };`)();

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
  ok('二冲一은 풀리는 것이 아니라 약화로 적는다',
    br2.find((f) => f.name === '子午 충').weakBy[0].kind, '이충일');
  ok('약화된 충은 그대로 성립해 있다',
    br2.find((f) => f.name === '子午 충').live, true);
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

console.log(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}\n`);
process.exit(fail ? 1 : 0);
