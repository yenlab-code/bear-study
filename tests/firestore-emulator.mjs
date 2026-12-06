import assert from 'node:assert/strict';
import {applyProgress} from '../site/progress.mjs';
import {curriculumTasks} from '../site/gezhi-curriculum.mjs';

const project = 'demo-bear-study';
const base = 'http://127.0.0.1:8187/v1/projects/' + project + '/databases/(default)';
const prefix = 'projects/' + project + '/databases/(default)/documents/';
const student = 'test-student', parent = 'test-parent', stranger = 'test-stranger';
const fake = uid => {
  const json = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return json({alg: 'none', typ: 'JWT'}) + '.' + json({
    iss: 'https://securetoken.google.com/' + project, aud: project,
    iat: 0, exp: 4102444800, auth_time: 0, sub: uid, user_id: uid,
    firebase: {sign_in_provider: 'custom', identities: {}}
  }) + '.';
};
const headers = user => ({'Content-Type': 'application/json',
  ...(user ? {Authorization: 'Bearer ' + (user === 'owner' ? user : fake(user))} : {})});
function field(value) {
  if (value?.timestampValue) return value;
  if (value === null) return {nullValue: null};
  if (typeof value === 'boolean') return {booleanValue: value};
  if (typeof value === 'string') return {stringValue: value};
  if (Number.isInteger(value)) return {integerValue: String(value)};
  if (Array.isArray(value)) return {arrayValue: {values: value.map(field)}};
  if (value && typeof value === 'object') {
    return {mapValue: {fields: Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, field(nested)]))}};
  }
  throw new TypeError('Unexpected fixture field');
}
async function save(path, data, user, expected, stamp) {
  const write = {update: {name: prefix + path,
    fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, field(v)]))}};
  if (stamp) write.updateTransforms = [stamp].flat().map(fieldPath => ({fieldPath, setToServerValue: 'REQUEST_TIME'}));
  const response = await fetch(base + '/documents:commit', {
    method: 'POST', headers: headers(user), body: JSON.stringify({writes: [write]})
  });
  const detail = await response.text();
  assert.equal(response.status, expected, path + ' ' + detail);
  return JSON.parse(detail);
}
async function read(path, user, expected) {
  const response = await fetch(base + '/documents/' + path, {headers: headers(user)});
  assert.equal(response.status, expected);
}

const task = {title: 'Test', date: '2026-11-29', notes: '', kind: 'listening',
  version: '1'.repeat(64), keys: Array(18).fill('A')};
const scope = 'students/' + student;
const progress = scope + '/progress/L001';
const payment = scope + '/payments/L001';
await save('members/' + student, {role: 'student'}, 'owner', 200);
await save('members/' + parent, {role: 'parent', studentUid: student}, 'owner', 200);
await save(scope + '/tasks/L001', task, student, 403);
await save(scope + '/tasks/L001', task, parent, 200);
await read(scope + '/tasks/L001', null, 403);
await read(scope + '/tasks/L001', stranger, 403);
await read(scope + '/tasks/L001', student, 200);
await read(scope + '/tasks/L001', parent, 200);
const attempt = 'c18fae7a-eab5-40d8-ab36-ce020fbc8ebe';
let state = applyProgress(null, {kind: 'start', attempt, mode: 'ear',
  previous: null, position: 0, version: task.version}, task);
await save(progress, {...state, earned: 5}, student, 403, 'updatedAt');
await save(progress, state, parent, 403, 'updatedAt');
await save(progress, state, student, 200, 'updatedAt');
for (let i = 0; i < 18; i++) {
  state = applyProgress(state, {kind: 'first', attempt, position: i, version: task.version,
    letter: i === 11 ? 'C' : 'A'}, task);
  if (i === 17) {
    await save(progress, state, student, 403, 'updatedAt');
    const result = await save(progress, state, student, 200, ['updatedAt', 'firstCompletedAt']);
    state.firstCompletedAt = result.writeResults[0].transformResults[1];
  } else await save(progress, state, student, 200, 'updatedAt');
}
assert.equal(state.earned, 3);
await save(payment, {amount: 3}, student, 403, 'paidAt');
await save(payment, {amount: 5}, parent, 403, 'paidAt');
await save(payment, {amount: 3}, parent, 200, 'paidAt');
await save(payment, {amount: 3}, parent, 403, 'paidAt');
state = applyProgress(state, {kind: 'retry', attempt, position: 0, version: task.version,
  letter: 'A'}, task);
assert.equal(state.earned, 5);
await save(progress, {...state, firstCompletedAt: {timestampValue: '2026-01-01T00:00:00Z'}}, student, 403, ['updatedAt', 'completedAt']);
const completed = await save(progress, state, student, 200, ['updatedAt', 'completedAt']);
state.completedAt = completed.writeResults[0].transformResults[1];
await save(payment, {amount: 5}, parent, 200, 'paidAt');
await save(progress, {...state, earned: 8}, student, 403, 'updatedAt');
await read(progress, parent, 200);
await read(payment, stranger, 403);
console.log('Firestore rules verified: family isolation, verified progression, $5 cap and payout deduplication.');
await save(scope + '/tasks/L002', task, parent, 200);
const historyPath = scope + '/historicalCompletions/L002';
const history = {completedOn: '2026-11-29', earned: 5, reason: 'Confirmed before launch', confirmedBy: parent};
await save(historyPath, history, student, 403, 'recordedAt');
await save(historyPath, {...history, confirmedBy: student}, parent, 403, 'recordedAt');
await save(historyPath, {...history, earned: 10}, parent, 403, 'recordedAt');
await save(historyPath, history, parent, 200, 'recordedAt');
await save(historyPath, history, parent, 403, 'recordedAt');
await read(historyPath, student, 200);
await read(historyPath, stranger, 403);
await save(scope + '/payments/L002', {amount: 5}, parent, 200, 'paidAt');
await save(scope + '/payments/L002', {amount: 5}, parent, 403, 'paidAt');
console.log('Historical completion verified without invented answers, with a capped and deduplicated payout.');

const gezhi = scope + '/gezhiPlan/';
const math = gezhi + 'task-gz116-v1-2026-12-07-math';
const instance = {originalDate: '2026-12-07', plannedMinutes: 30,
  taskTitle: 'Synthetic test task', taskSubject: 'Math', taskDescription: 'Test description'};
const first = {...instance, actualMinutes: 0, firstTotal: 6, firstCorrect: 0, reviewDate: '2026-12-07'};
const config = {exam: '2027-03-01', priorExam: '2027-03-06', changedOn: '2026-12-03'};
await save(gezhi + 'config', config, student, 403, 'updatedAt');
await save(gezhi + 'config', config, parent, 200, 'updatedAt');
await save(gezhi + 'day-2026-12-07', {mode: 'short', late: false}, student, 200, 'updatedAt');
await save(gezhi + 'book-math', {status: 'Synthetic verified'}, parent, 200, 'updatedAt');
await save(math, {...instance, scheduledDate: '2026-12-08', adjustReason: 'Synthetic fixture'}, student, 403, 'updatedAt');
await save(math, {...first, firstCorrect: 7}, student, 403, 'updatedAt');
await save(math, first, stranger, 403, 'updatedAt');
const score = await save(math, first, student, 200, ['completedAt', 'updatedAt']);
const completedLog = {...first, completedAt: score.writeResults[0].transformResults[0]};
await save(math, {...completedLog, firstCorrect: 1}, parent, 403, 'updatedAt');
await save(math, {...completedLog, cancelled: true, adjustReason: 'Changed'}, parent, 403, 'updatedAt');
await save(math, {...completedLog, retry0: 'Correct after revision'}, parent, 200, 'updatedAt');
await read(math, student, 200);
await read(math, stranger, 403);
await read(math, null, 403);
const talk = gezhi + 'task-gz116-v1-2026-12-13-talk';
const speaking = {...instance, originalDate: '2026-12-13', plannedMinutes: 20, inClass: true, content: 0, clarity: null};
await save(talk, speaking, student, 200, ['completedAt', 'updatedAt']);
const postponed = gezhi + 'task-gz116-v1-2026-12-07-chinese';
await save(postponed, {...instance, scheduledDate: '2026-12-10', adjustReason: 'Synthetic family change'}, parent, 200, 'updatedAt');
console.log('Gezhi plan verified: family isolation, permissions, immutable first scores, and separate practice records.');

for (const task of [curriculumTasks()[0], curriculumTasks().find(item => item.key === 'tutor')]) {
  const path = gezhi + task.id;
  const recorded = {originalDate: task.originalDate, plannedMinutes: task.minutes, taskTitle: task.title,
    taskSubject: task.subject, taskDescription: task.description, actualMinutes: task.key === 'tutor' ? 240 : 50};
  await save(path, recorded, stranger, 403, ['completedAt', 'updatedAt']);
  const result = await save(path, recorded, student, 200, ['completedAt', 'updatedAt']);
  await save(path, recorded, student, 403, ['completedAt', 'updatedAt']);
  await save(path, {...recorded, completedAt: result.writeResults[0].transformResults[0], notes: '補充訂正'}, parent, 200, 'updatedAt');
  await read(path, parent, 200);
}
console.log('Published curriculum task IDs, lesson records and immutable completion times verified.');

const dateParent = 'test-date-parent';
await save('members/' + dateParent, {role: 'parent', studentUid: student, reviewStudyCompletion: true}, 'owner', 200);
const manualId = 'plan-00000000-0000-0000-0000-000000000001';
await save(scope + '/tasks/' + manualId, {kind: 'study', date: '2026-12-06', title: 'Manual test', notes: ''}, parent, 200);
const reviewedTask = curriculumTasks()[1];
for (const [path, metadata] of [[gezhi + reviewedTask.id, {originalDate: reviewedTask.originalDate, plannedMinutes: reviewedTask.minutes,
  taskTitle: reviewedTask.title, taskSubject: reviewedTask.subject, taskDescription: reviewedTask.description}],
  [scope + '/studyProgress/' + manualId, {}]]) {
  const original = {...metadata, notes: 'Keep this note'};
  await save(path, original, student, 200, 'updatedAt');
  await save(path, original, dateParent, 403, ['completedAt', 'updatedAt']);
  const checked = await save(path, original, student, 200, ['completedAt', 'updatedAt']);
  const completedAt = checked.writeResults[0].transformResults[0];
  const dateOverride = {timestampValue: '2025-12-05T16:00:00Z'};
  const correction = {...original, completedAt, dateOverride,
    completionReview: {action: 'correct', previousDate: completedAt, reviewedBy: dateParent}};
  const stamps = ['completionReview.reviewedAt', 'updatedAt'];
  await save(path, correction, student, 403, stamps);
  await save(path, {...correction, completionReview: {...correction.completionReview, reviewedBy: parent}}, parent, 403, stamps);
  await save(path, {...correction, dateOverride: {timestampValue: '2099-12-05T16:00:00Z'}}, dateParent, 403, stamps);
  await save(path, {...correction, dateOverride: {timestampValue: '2025-12-05T17:00:00Z'}}, dateParent, 403, stamps);
  await save(path, correction, dateParent, 200, stamps);
  const clear = {...original, completedAt: null, dateOverride: null,
    completionReview: {action: 'clear', previousDate: dateOverride, reviewedBy: dateParent}};
  await save(path, {...clear, notes: 'Replacing the note is forbidden'}, dateParent, 403, stamps);
  const cleared = await save(path, clear, dateParent, 200, stamps);
  const reviewTime = cleared.writeResults[0].transformResults[0];
  await save(path, {...clear, completionReview: {...clear.completionReview, reviewedAt: reviewTime}}, student, 200,
    ['completedAt', 'updatedAt']);
}
console.log('Study checkmarks, optional notes, authorized date changes and note-preserving resets verified.');

const bonusTasks = curriculumTasks();
for (const key of ['bookmath', 'bookchinese', 'bookenglish', 'combined', 'bookaptitude', 'recap']) {
  const task = bonusTasks.find(item => item.key === key);
  const path = gezhi + task.id;
  const original = {originalDate: task.originalDate, plannedMinutes: task.minutes, taskTitle: task.title,
    taskSubject: task.subject, taskDescription: task.description, notes: 'Keep this note'};
  const correctNow = ['correctedAt', 'updatedAt'];
  // Use a second math/English task when the first was already used by the completion tests.
  const testTask = ['bookmath', 'bookenglish'].includes(key) ? bonusTasks.filter(item => item.key === key)[2] : task;
  const testPath = testTask === task ? path : gezhi + testTask.id;
  Object.assign(original, {originalDate: testTask.originalDate, plannedMinutes: testTask.minutes,
    taskTitle: testTask.title, taskSubject: testTask.subject, taskDescription: testTask.description});
  await save(testPath, original, student, 403, ['completedAt', ...correctNow]);
  const completion = await save(testPath, original, student, 200, ['completedAt', 'updatedAt']);
  const completedAt = completion.writeResults[0].transformResults[0];
  const done = {...original, completedAt};
  const eligible = ['bookmath', 'bookchinese', 'bookenglish', 'combined'].includes(key);
  await save(testPath, done, stranger, 403, correctNow);
  await save(testPath, done, dateParent, 403, correctNow);
  await save(testPath, {...done, correctedAt: {timestampValue: '2025-12-05T16:00:00Z'}}, student, 403, 'updatedAt');
  const result = await save(testPath, done, student, eligible ? 200 : 403, correctNow);
  if (!eligible) continue;
  const correctedAt = result.writeResults[0].transformResults[0];
  const corrected = {...done, correctedAt};
  await save(testPath, done, student, 403, correctNow);
  await save(testPath, {...done, correctedAt: null}, student, 403, 'updatedAt');
  await save(testPath, {...done, correctedAt: null}, parent, 403, 'updatedAt');
  await save(testPath, {...corrected, notes: 'Updated note'}, student, 200, 'updatedAt');
  await save(testPath, {...corrected, notes: 'Updated note', correctedAt: null}, dateParent, 200, 'updatedAt');
  assert.equal((await save(testPath, {...done, notes: 'Updated note'}, student, 200, correctNow)).writeResults.length, 1);
  const clear = {...done, completedAt: null, dateOverride: null, notes: 'Updated note',
    completionReview: {action: 'clear', previousDate: completedAt, reviewedBy: dateParent}};
  const reviewStamps = ['completionReview.reviewedAt', 'updatedAt'];
  await save(testPath, {...clear, correctedAt}, dateParent, 403, reviewStamps);
  await save(testPath, {...clear, correctedAt: null}, dateParent, 200, reviewStamps);
}
console.log('Correction checkmarks verified: eligible completed tasks, server timestamps, deduplication and authorized resets.');
