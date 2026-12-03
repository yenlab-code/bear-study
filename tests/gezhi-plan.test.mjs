import test from 'node:test';
import assert from 'node:assert/strict';
import {baseMinutes, dayMinutes, examDate, mondayOf, planEnd, planStart, resolvePlan, reviewDates,
  shiftDay, speakingPrompt, taskId, tasksFor, weekNumber, weeks} from '../site/gezhi-plan.mjs';
import {rewardFor, taipeiDay} from '../site/rewards.mjs';

test('diagnostics, Taiwan midnight and 13 weeks align across the year boundary', () => {
  assert.equal(planStart, '2026-12-04');
  assert.deepEqual(tasksFor(planStart).map(x => x.key), ['talk']);
  assert.equal(tasksFor('2026-12-05').reduce((sum, t) => sum + t.minutes, 0), 100);
  assert.equal(tasksFor('2026-12-06').reduce((sum, t) => sum + t.minutes, 0), 60);
  assert.equal(weekNumber('2027-01-01'), 4);
  assert.equal(mondayOf('2027-01-01'), '2026-12-28');
  assert.equal(taipeiDay(new Date('2026-12-03T16:00:00Z')), planStart);
  assert.equal(weeks.length, 13);
  assert.equal(weekNumber(planEnd), 13);
  assert.deepEqual(tasksFor(examDate), []);
  assert.deepEqual(reviewDates('2026-12-30'), ['2026-12-31', '2027-01-02', '2027-01-06']);
});

test('regular week budgets one existing listening task; Saturday preserves breaks and Sunday can log in-class speaking', () => {
  assert.deepEqual(baseMinutes, [60, 45, 70, 45, 30, 150, 150]);
  const days = Array.from({length: 7}, (_, i) => shiftDay('2026-12-07', i));
  const budgets = days.map(day => {
    const tasks = tasksFor(day, {hasListening: true});
    assert.ok(!tasks.some(task => task.key === 'listen' || task.kind === 'listening'));
    assert.ok(tasks.every(task => rewardFor(task, {}, {}, planEnd).deducted === 0));
    return dayMinutes(tasks, 1);
  });
  assert.deepEqual(budgets, [80, 50, 90, 55, 50, 160, 170]);
  const sunday = tasksFor('2026-12-13', {hasListening: true});
  assert.equal(dayMinutes(sunday.map(t => t.classOption ? {...t, log: {inClass: true}} : t), 1), 150);
});

test('exactly three Saturday mocks replace regular work and use the original listening round', () => {
  const plan = resolvePlan({}, new Set(['2027-01-30', '2027-02-13', '2027-02-27']));
  const mockDays = [...plan].filter(([, tasks]) => tasks.some(task => task.key === 'mock')).map(([date]) => date);
  assert.deepEqual(mockDays, ['2027-01-30', '2027-02-13', '2027-02-27']);
  for (const date of mockDays) {
    assert.deepEqual(plan.get(date).map(task => task.key), ['mock', 'talk']);
    assert.equal(dayMinutes(plan.get(date), 1), 160);
  }
  const early = resolvePlan({}, new Set(), '2027-03-01');
  assert.equal(early.get('2027-02-20')[0].key, 'mock');
  assert.equal(early.get('2027-02-28')[0].minutes, 0);
  assert.ok(!early.has('2027-03-01'));
});

test('short mode, live records, postponement and cancellation keep stable IDs and original dates', () => {
  const date = '2026-12-07';
  const math = taskId(date, 'math');
  const talk = taskId(date, 'talk');
  const chinese = taskId(date, 'chinese');
  const records = {
    ['day-' + date]: {mode: 'short'},
    [math]: {originalDate: date, plannedMinutes: 30, completedAt: 'server-time', firstCorrect: 0, firstTotal: 6},
    [talk]: {originalDate: date, plannedMinutes: 8, scheduledDate: '2026-12-08', adjustReason: '社團'},
    [chinese]: {originalDate: date, plannedMinutes: 15, cancelled: true, adjustReason: '減量'}
  };
  const first = resolvePlan(records, new Set([date]));
  assert.deepEqual(resolvePlan(records, new Set([date])), first);
  assert.equal(first.get(date).find(t => t.id === math).log.firstCorrect, 0);
  assert.equal(first.get(date).find(t => t.id === chinese).excluded, true);
  assert.equal(first.get(date).find(t => t.id === talk).excluded, true);
  assert.equal(first.get('2026-12-08').find(t => t.id === talk).originalDate, date);
  assert.equal(tasksFor(date, {mode: 'short'}).reduce((sum, t) => sum + t.minutes, 0), 20);
});

test('prior completed records survive a change that removes their generated day', () => {
  const date = '2027-03-03';
  const id = taskId(date, 'talk');
  const data = {[id]: {originalDate: date, taskTitle: '舊課標題', taskSubject: '口說', taskDescription: '保留項目',
    plannedMinutes: 8, completedAt: 'server-time', goal1: '舊句重說'}};
  const kept = resolvePlan(data, new Set(), '2027-03-01').get(date);
  assert.equal(kept[0].title, '舊課標題');
  assert.equal(kept[0].log.goal1, '舊句重說');
  assert.equal(kept[0].status, '保留已完成紀錄');
});

test('speaking prompt fills in the selected week and waits for the student', () => {
  assert.match(speakingPrompt('2026-12-15'), /人物與興趣/);
  assert.match(speakingPrompt('2026-12-15'), /等我答完/);
});
