import test from 'node:test';
import assert from 'node:assert/strict';
import {listeningScorePage, listeningScores} from '../site/listening-scores.mjs';

const keys = Array(18).fill('A');
const complete = {answers: keys, wrong: [], retry: [], earned: 5};

test('first scores, partial attempts and historical completions remain distinct', () => {
  const scores = listeningScores({L012: {keys, version: 'current'}}, {
    L002: {answers: [], earned: 0},
    L011: {answers: keys.slice(0, 8), wrong: [], earned: 0},
    L012: {answers: keys, wrong: [0, 2, 4], retry: ['A'], earned: 3, version: 'current'},
    L013: complete,
    L014: {answers: Array(18).fill('B'), wrong: keys.map((_, i) => i), earned: 3}
  }, {L001: {earned: 5, completedOn: '2026-11-29'}, L003: {earned: 3}});
  assert.deepEqual(scores.map(score => [score.round, score.status, score.firstCorrect]), [
    [14, 'review', 0], [13, 'complete', 18], [12, 'review', 15], [11, 'in-progress', null],
    [3, 'review', null], [1, 'complete', null]
  ]);
  assert.equal(scores.find(score => score.round === 12).retryCorrect, 1);
});

test('retry score is calculated only against the original answer key', () => {
  const progress = {L012: {...complete, wrong: [0], retry: ['B'], version: 'original'}};
  const [same] = listeningScores({L012: {keys, version: 'original'}}, progress, {});
  const [newer] = listeningScores({L012: {keys, version: 'replacement'}}, progress, {});
  const [missing] = listeningScores({}, progress, {});
  assert.equal(same.firstCorrect, 17);
  assert.equal(same.retryCorrect, 0);
  assert.equal(newer.retryCorrect, null);
  assert.equal(missing.retryCorrect, null);
  assert.equal(missing.retryCount, 1);
});

test('round search and status filter apply before ten-row pagination', () => {
  const progress = Object.fromEntries(Array.from({length: 24}, (_, i) => [
    'L' + String(i + 1).padStart(3, '0'), i === 11 ? {...complete, earned: 3, wrong: [0]} : complete
  ]));
  const scores = listeningScores({}, progress, {});
  const first = listeningScorePage(scores);
  const second = listeningScorePage(scores, {page: 2});
  const last = listeningScorePage(scores, {page: 99});
  assert.deepEqual([first.count, first.pages, first.items.length, first.items[0].round], [24, 3, 10, 24]);
  assert.deepEqual([second.items.length, second.items[0].round, last.current, last.items.length], [10, 14, 3, 4]);
  for (const query of ['12', 'L012', '第 １２ 回']) {
    assert.equal(listeningScorePage(scores, {query, status: 'review', page: 3}).items[0].round, 12);
  }
  assert.equal(listeningScorePage(scores, {query: '12', status: 'complete'}).count, 0);
  assert.equal(listeningScorePage(scores, {query: 'xyz'}).count, 0);
});
