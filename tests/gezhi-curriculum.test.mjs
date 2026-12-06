import test from 'node:test';
import assert from 'node:assert/strict';
import {curriculum, curriculumStart, curriculumTasks, examCountdown, lastBookDay, subjects} from '../site/gezhi-curriculum.mjs';
import {examDate, shiftDay} from '../site/gezhi-plan.mjs';
import {curriculumReward, taipeiDay} from '../site/rewards.mjs';

test('all 631 pages are assigned and every shared page has a matching section boundary', () => {
  const tasks = curriculumTasks();
  const expected = {english: [208, [1, 10, 11, 12]], math: [168, [1, 2, 3]],
    chinese: [206, [1, 9, 10]], aptitude: [62, [1, 2, 62]]};
  for (const [book, [length, frontMatter]] of Object.entries(expected)) {
    const sections = tasks.flatMap(task => {
      const ranges = task.bookPages?.[book] || [];
      return ranges.map(([first, last], i) => ({first, last,
        startAt: i === 0 ? task.bookBoundaries?.[book]?.startAt : undefined,
        endBefore: i === ranges.length - 1 ? task.bookBoundaries?.[book]?.endBefore : undefined}));
    }).sort((a, b) => a.first - b.first);
    for (const [index, section] of sections.entries()) {
      const next = sections[index + 1];
      if (next?.first <= section.last) {
        assert.equal(next.first, section.last, book);
        assert.ok(section.endBefore, book + ' p.' + section.last);
        assert.equal(next.startAt, section.endBefore);
      } else {
        assert.equal(section.endBefore, undefined);
        assert.equal(next?.startAt, undefined);
      }
    }
    const pages = sections.flatMap(({first, last}) =>
      Array.from({length: last - first + 1}, (_, index) => first + index));
    assert.deepEqual([...new Set(pages)],
      Array.from({length}, (_, index) => index + 1).filter(page => !frontMatter.includes(page)), book);
  }
  assert.equal(new Set(tasks.map(task => task.id)).size, tasks.length);
  assert.ok(tasks.every(task => !task.bookPages || task.date <= lastBookDay));
  assert.ok(tasks.every(task => task.date < examDate && /^task-gz116-v1-\d{4}-\d{2}-\d{2}-[a-zA-Z]+$/.test(task.id)));
});

test('diagnostics, first math unit boundaries and full mock sets follow the book', () => {
  const tasks = curriculumTasks();
  const ranges = (date, book) => tasks.find(task => task.date === date && task.bookPages?.[book]).bookPages[book];
  assert.deepEqual(ranges('2026-12-06', 'english'), [[2, 9]]);
  assert.deepEqual(ranges('2026-12-07', 'math'), [[8, 10]]);
  assert.deepEqual(ranges('2026-12-09', 'math'), [[11, 14]]);
  assert.deepEqual(ranges('2026-12-12', 'math'), [[15, 18]]);
  assert.deepEqual(ranges('2026-12-13', 'math'), [[19, 22]]);
  assert.deepEqual(ranges('2027-02-27', 'math'), [[163, 168]]);
  assert.deepEqual(ranges('2027-02-27', 'aptitude'), [[58, 61]]);
  assert.deepEqual(ranges('2027-02-28', 'english'), [[199, 204], [207, 208]]);
  assert.deepEqual(ranges('2027-02-28', 'chinese'), [[204, 206]]);
});

test('weekly page totals match the daily tasks and weekend time fits the plan', () => {
  const tasks = curriculumTasks();
  const flattenPages = ranges => ranges.flatMap(([first, last]) =>
    Array.from({length: last - first + 1}, (_, i) => first + i));
  for (const {first, last, pages} of curriculum) {
    const week = tasks.filter(task => task.date >= first && task.date <= last);
    Object.keys(subjects).forEach((book, i) => {
      const dailyPages = week.flatMap(task => flattenPages(task.bookPages?.[book] || []));
      assert.deepEqual(flattenPages(pages[i]), [...new Set(dailyPages)].sort((a, b) => a - b), book + ' ' + first);
    });
    if (first === last) continue;
    const saturday = week.filter(task => task.date === shiftDay(last, -1));
    assert.ok(saturday.reduce((minutes, task) => minutes + task.minutes, 45 + 10) <= 180, first);
    const sunday = week.filter(task => task.date === last && !task.bookPages?.english);
    assert.ok(sunday.reduce((minutes, task) => minutes + task.minutes, 0) <= 60, first);
  }
});

test('diagnostic Sunday has no lesson, regular Sunday lesson has its own task', () => {
  const tasks = curriculumTasks();
  assert.deepEqual(tasks.filter(task => task.date === curriculumStart).map(task => task.key), ['bookmath', 'bookenglish']);
  const sundays = tasks.filter(task => task.key === 'tutor');
  assert.equal(sundays.length, 12);
  for (const [i, lesson] of sundays.entries()) {
    assert.equal(lesson.date, shiftDay(curriculumStart, 7 * (i + 1)));
    assert.equal(lesson.duration, '4 小時');
    assert.ok(tasks.some(task => task.date === lesson.date && task.bookPages?.english));
  }
  assert.ok(tasks.every(task => task.kind !== 'listening'));
  assert.equal(tasks.filter(task => task.date === '2027-02-27').reduce((sum, task) => sum + task.minutes, 0) + 45 + 10, 155);
  assert.equal(tasks.find(task => task.key === 'combined').date, '2027-02-28');
});

test('Taiwan exam countdown uses real calendar days', () => {
  const taiwan = taipeiDay(new Date('2026-12-05T16:00:00Z'));
  assert.deepEqual(examCountdown(taiwan), {days: 90, weeks: 12, extraDays: 6});
  assert.equal(examCountdown(examDate).days, 0);
  assert.equal(examCountdown(shiftDay(examDate, 1)).days, -1);
});

test('new task penalty is once, with one three-dollar reward after late completion', () => {
  const [task] = curriculumTasks();
  assert.deepEqual(curriculumReward(task, task.date), {completedOn: '', correctionBonus: 0, earned: 0, deducted: 0});
  assert.equal(curriculumReward(task, '2026-12-25').deducted, 1);
  const completedAt = {toDate: () => new Date('2026-12-06T16:00:00Z')};
  const done = curriculumTasks({[task.id]: {completedAt}}).find(record => record.id === task.id);
  assert.deepEqual(curriculumReward(done, '2026-12-25'), {completedOn: '2026-12-07', correctionBonus: 0, earned: 3, deducted: 1});
  const moved = curriculumTasks({[task.id]: {scheduledDate: '2026-12-07', completedAt}})
    .filter(record => record.id === task.id);
  assert.equal(moved.length, 1);
  assert.equal(curriculumReward(moved[0], '2026-12-25').deducted, 0);
});

test('date corrections and cleared checkmarks recalculate the same task reward', () => {
  const [task] = curriculumTasks();
  const completedAt = new Date('2026-12-06T16:00:00Z');
  const dateOverride = new Date('2026-12-05T16:00:00Z');
  const reviewed = {...task, log: {completedAt, dateOverride, notes: '保留備註'}};
  assert.deepEqual(curriculumReward(reviewed, '2026-12-07'), {completedOn: '2026-12-06', correctionBonus: 0, earned: 3, deducted: 0});
  reviewed.log.completedAt = null;
  assert.deepEqual(curriculumReward(reviewed, '2026-12-07'), {completedOn: '', correctionBonus: 0, earned: 0, deducted: 1});
});

test('eligible practice gets one two-dollar bonus even when the correction is done later', () => {
  const tasks = curriculumTasks();
  const completedAt = new Date('2026-12-07T09:00:00+08:00');
  const correctedAt = new Date('2026-12-15T17:00:00+08:00');
  for (const key of ['bookchinese', 'bookenglish', 'bookmath', 'combined']) {
    const task = {...tasks.find(item => item.key === key), date: '2026-12-06'};
    const log = {completedAt, correctedAt};
    assert.deepEqual(curriculumReward({...task, log}, '2026-12-15'),
      {completedOn: '2026-12-07', correctionBonus: 2, earned: 5, deducted: 1});
    assert.equal(curriculumReward({...task, log: {completedAt}}, '2026-12-15').earned, 3);
    assert.equal(curriculumReward({...task, log: {correctedAt}}, '2026-12-15').earned, 0);
    assert.equal(curriculumReward({...task, date: '2026-12-07', log}, '2026-12-15').deducted, 0);
  }
  for (const key of ['bookaptitude', 'tutor', 'recap']) {
    const task = tasks.find(item => item.key === key);
    assert.equal(curriculumReward({...task, log: {completedAt, correctedAt}}, '2026-12-15').earned, 3);
  }
});
