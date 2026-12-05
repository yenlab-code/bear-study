import test from 'node:test';
import assert from 'node:assert/strict';
import {curriculumStart, curriculumTasks, examCountdown, lastBookDay} from '../site/gezhi-curriculum.mjs';
import {examDate, shiftDay} from '../site/gezhi-plan.mjs';
import {curriculumReward, taipeiDay} from '../site/rewards.mjs';

test('four books have complete page coverage with no duplicates', () => {
  const tasks = curriculumTasks();
  const expected = {english: [208, [1, 10, 11, 12]], math: [168, [1, 2, 3]],
    chinese: [206, [1, 9, 10]], aptitude: [62, [1, 2, 62]]};
  for (const [book, [length, frontMatter]] of Object.entries(expected)) {
    const pages = tasks.flatMap(task => (task.bookPages?.[book] || []).flatMap(([first, last]) =>
      Array.from({length: last - first + 1}, (_, index) => first + index))).sort((a, b) => a - b);
    assert.deepEqual(pages, Array.from({length}, (_, index) => index + 1).filter(page => !frontMatter.includes(page)), book);
  }
  assert.equal(new Set(tasks.map(task => task.id)).size, tasks.length);
  assert.ok(tasks.every(task => !task.bookPages || task.date <= lastBookDay));
  assert.ok(tasks.every(task => task.date < examDate && /^task-gz116-v1-\d{4}-\d{2}-\d{2}-[a-zA-Z]+$/.test(task.id)));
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
  assert.equal(tasks.filter(task => task.date === '2027-02-27').reduce((sum, task) => sum + task.minutes, 0) + 45 + 10, 175);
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
  assert.deepEqual(curriculumReward(task, task.date), {completedOn: '', earned: 0, deducted: 0});
  assert.equal(curriculumReward(task, '2026-12-25').deducted, 1);
  const completedAt = {toDate: () => new Date('2026-12-06T16:00:00Z')};
  const done = curriculumTasks({[task.id]: {completedAt}}).find(record => record.id === task.id);
  assert.deepEqual(curriculumReward(done, '2026-12-25'), {completedOn: '2026-12-07', earned: 3, deducted: 1});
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
  assert.deepEqual(curriculumReward(reviewed, '2026-12-07'), {completedOn: '2026-12-06', earned: 3, deducted: 0});
  reviewed.log.completedAt = null;
  assert.deepEqual(curriculumReward(reviewed, '2026-12-07'), {completedOn: '', earned: 0, deducted: 1});
});
