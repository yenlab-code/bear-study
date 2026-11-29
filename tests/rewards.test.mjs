import test from 'node:test';
import assert from 'node:assert/strict';
import {rewardFor, taipeiDay} from '../site/rewards.mjs';

const task = {kind: 'listening', date: '2026-11-30'};
const stamp = day => ({toDate: () => new Date(day + 'T12:00:00+08:00')});

test('unfinished tasks accumulate one dollar per overdue day and stop on the full completion date', () => {
  assert.equal(rewardFor(task, {}, {}, '2026-11-30').deducted, 0);
  assert.equal(rewardFor(task, {}, {}, '2026-12-01').deducted, 1);
  assert.equal(rewardFor(task, {}, {}, '2026-12-03').deducted, 3);
  const result = rewardFor(task, {earned: 5, firstCompletedAt: stamp('2026-12-02'), completedAt: stamp('2026-12-03')}, {}, '2026-12-10');
  assert.equal(result.deducted, 3);
  assert.equal(result.earned, 0);
});

test('first stage gets three dollars on time and late correction gets no bonus', () => {
  const state = {earned: 3, firstCompletedAt: stamp('2026-11-30')};
  assert.equal(rewardFor(task, state, {}, '2026-11-30').earned, 3);
  assert.equal(rewardFor(task, state, {}, '2026-12-01').deducted, 1);
  const result = rewardFor(task, {...state, earned: 5, completedAt: stamp('2026-12-02')}, {}, '2026-12-07');
  assert.equal(result.earned, 3);
  assert.equal(result.deducted, 2);
  assert.equal(result.earned - result.deducted, 1);
});

test('full completion on time and the confirmed prelaunch record get five dollars once', () => {
  const full = {earned: 5, firstCompletedAt: stamp('2026-11-29'), completedAt: stamp('2026-11-30')};
  const history = {earned: 5, completedOn: '2026-11-29'};
  assert.equal(rewardFor(task, full, {}, '2026-12-10').earned, 5);
  assert.equal(rewardFor(task, {}, history, '2026-12-10').earned, 5);
  assert.equal(rewardFor(task, full, history, '2026-12-10').earned, 5);
  assert.equal(rewardFor(task, full, history, '2026-12-10').deducted, 0);
});

test('time zone, future assignments, invalid dates and legacy records are handled', () => {
  assert.equal(taipeiDay(new Date('2026-11-30T16:00:00Z')), '2026-12-01');
  assert.equal(rewardFor(task, {}, {}, '2026-11-29').deducted, 0);
  assert.equal(rewardFor({...task, date: '2026-02-30'}, {}, {}, '2026-12-01').deducted, 0);
  assert.equal(rewardFor({...task, kind: 'study'}, {}, {}, '2026-12-01').deducted, 0);
  const old = {earned: 5, updatedAt: stamp('2026-11-30')};
  assert.equal(rewardFor(task, old, {}, '2026-12-05').earned, 5);
  assert.equal(rewardFor(task, {earned: 5}, {}, '2026-12-05').unknown, true);
  assert.equal(rewardFor(task, {earned: 5}, {}, '2026-12-05').deducted, 0);
});
