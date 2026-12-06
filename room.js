import {auth, db, getMembership} from './firebase.js';
import {canEarnCorrectionBonus, curriculumReward, rewardFor, studyCompletedOn, taipeiDay} from './rewards.mjs?v=20261206-correction-rewards';
import {examDate, mondayOf, shiftDay, validDay} from './gezhi-plan.mjs?v=20261203-ticket';
import {curriculumStart, curriculumTasks, examCountdown} from './gezhi-curriculum.mjs?v=20261206-sections';
import {renderGezhi} from './gezhi-view.js?v=20261206-sections';
import {clearGezhiEditor, openBookEditor, openScheduleEditor} from './gezhi-editor.js?v=20261206-simple-check';
import {listeningScorePage, listeningScores} from './listening-scores.mjs?v=20261204-score-list';
import {onAuthStateChanged, signInWithEmailAndPassword, signOut} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {collection, doc, getDoc, getDocFromServer, getDocsFromServer, onSnapshot, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc}
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const $ = id => document.getElementById(id);
const listeningBase = new URL('../english-listening-practice/', location.href);
let today = taipeiDay(new Date());
const shortDate = ms => new Date(ms).toISOString().slice(0, 10);
const listeningCount = 150;
const records = {tasks: {}, progress: {}, payments: {}, studyProgress: {}, historicalCompletions: {}, gezhiPlan: {}};
let listens = [], role, uid, authRevision = 0;
let selectedDate = today;
let gezhiSynced = false;
let canReviewCompletion = false;
const noteDrafts = new Map();
const viewButtons = Array.from(document.querySelectorAll('[data-view]'));
const viewPanels = Array.from(document.querySelectorAll('[data-panel]'));
const message = text => { $('room-message').textContent = text; };
$('day').value = selectedDate;
$('assign').elements.date.value = today;
$('series-date').value = today;
$('historical-completion').elements.date.value = today;
$('historical-completion').elements.date.max = today;

function setView(view) {
  for (const button of viewButtons) {
    const active = button.dataset.view === view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  for (const panel of viewPanels) panel.hidden = panel.dataset.panel !== view;
  $('question-marks').hidden = view !== 'today' && view !== 'week';
}

for (const button of viewButtons) button.addEventListener('click', () => setView(button.dataset.view));

$('day').addEventListener('change', () => {
  const date = $('day').value;
  const parsed = Date.parse(date + 'T00:00:00Z');
  if (!Number.isFinite(parsed) || shortDate(parsed) !== date) {
    $('day').value = selectedDate;
    return;
  }
  selectedDate = date;
  setView('today');
  render();
});
$('todayBtn').addEventListener('click', () => {
  selectedDate = today;
  $('day').value = today;
  setView('today');
  render();
});

function el(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function disclosureArrow() {
  const arrow = el('span', '', 'disclosure-arrow');
  arrow.setAttribute('aria-hidden', 'true');
  return arrow;
}

function action(text, callback) {
  const button = el('button', text);
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    message('');
    try { await callback(); } catch (error) { message(error.message); }
    finally { button.disabled = false; }
  });
  return button;
}

function taskComplete(task) {
  if (task.kind === 'curriculum') return Boolean(task.log?.completedAt);
  if (task.kind === 'study') return Boolean(records.studyProgress[task.id]?.completedAt);
  return earnedFor(task.id) === 5;
}

function earnedFor(volume) {
  return Math.max(records.progress[volume]?.earned || 0, records.historicalCompletions[volume]?.earned || 0);
}

function rewardStatus(volume) {
  return rewardFor(records.tasks[volume], records.progress[volume], records.historicalCompletions[volume], today);
}

function studyControls(task) {
  const planned = task.kind === 'curriculum';
  const log = planned ? task.log : records.studyProgress[task.id];
  const completedOn = studyCompletedOn(log);
  const correctionEligible = canEarnCorrectionBonus(task);
  const corrected = Boolean(completedOn && log?.correctedAt);
  const controls = el('div', '', 'study-controls');
  const completion = el('div', '', 'study-completion');
  const check = document.createElement('input');
  check.type = 'checkbox';
  check.checked = Boolean(completedOn);
  check.disabled = Boolean(completedOn) || role !== 'student';
  const label = el('label', '', 'study-check');
  const completionLabel = correctionEligible ? '已完成作答（＋3 元）'
    : task.key === 'tutor' ? '已完成今天的英文課' : '已完成任務';
  label.append(check, document.createTextNode(completionLabel));
  check.addEventListener('change', async () => {
    check.disabled = true;
    message('');
    try { await saveStudyTask(task, {}, {complete: true}); }
    catch (error) { check.checked = false; check.disabled = false; message(error.message); }
  });
  const dateLabel = el('label', '完成日期', 'study-date');
  const date = document.createElement('input');
  date.type = 'date';
  date.value = completedOn;
  date.max = today;
  date.readOnly = !canReviewCompletion || !completedOn;
  date.addEventListener('change', async () => {
    const value = date.value;
    if (value === completedOn) return;
    date.readOnly = true;
    message('');
    try { await saveStudyTask(task, {}, {review: 'correct', date: value}); }
    catch (error) { date.value = completedOn; date.readOnly = false; message(error.message); }
  });
  dateLabel.append(date);
  completion.append(label, dateLabel);
  controls.append(completion);
  if (correctionEligible) {
    const correctionCheck = document.createElement('input');
    correctionCheck.type = 'checkbox';
    correctionCheck.checked = corrected;
    correctionCheck.disabled = !completedOn || corrected || role !== 'student';
    const correctionLabel = el('label', '', 'study-check');
    correctionLabel.append(correctionCheck, document.createTextNode('已用 ChatGPT 訂正錯題或弄懂觀念（＋2 元）'));
    correctionCheck.addEventListener('change', async () => {
      correctionCheck.disabled = true;
      message('');
      try { await saveStudyTask(task, {}, {correction: 'complete'}); }
      catch (error) { correctionCheck.checked = false; correctionCheck.disabled = false; message(error.message); }
    });
    controls.append(correctionLabel);
    if (canReviewCompletion && corrected) {
      controls.append(action('取消加分勾選', async () => {
        await saveStudyTask(task, {}, {correction: 'clear'});
      }));
    }
  }
  if (role === 'student' && completedOn) {
    controls.append(el('small', '誤勾或日期有誤，請家長更正。', 'muted'));
  }
  if (canReviewCompletion && completedOn) {
    controls.append(action('清除勾選', async () => {
      const prompt = corrected ? '清除作答勾選也會清除加分勾選。要繼續嗎？' : '清除此任務的勾選與完成日期？';
      if (window.confirm(prompt + '備註會保留，零用金會重新計算。')) {
        await saveStudyTask(task, {}, {review: 'clear'});
      }
    }));
  }
  const noteLabel = el('label', '備註（選填）', 'study-note');
  const note = document.createElement('textarea');
  note.rows = 2;
  note.maxLength = 400;
  note.placeholder = '例如：記下要請教的題號。';
  const draft = noteDrafts.get(task.id);
  if (draft?.saved && draft.value.trim() === (log?.notes || '')) noteDrafts.delete(task.id);
  note.value = noteDrafts.get(task.id)?.value ?? log?.notes ?? '';
  note.readOnly = role !== 'student';
  note.dataset.studyNote = task.id;
  note.addEventListener('input', () => queueStudyNote(task, note.value));
  noteLabel.append(note);
  controls.append(noteLabel);
  if (planned && role === 'parent' && !completedOn) {
    controls.append(action('調整到期日', () => openScheduleEditor(task, saveStudyTask, {exam: configuredExam(), today})));
  }
  return controls;
}

function taskLine(task) {
  const state = records.progress[task.id];
  const historical = records.historicalCompletions[task.id];
  const complete = taskComplete(task);
  const planned = task.kind === 'curriculum';
  const overdue = (task.kind === 'listening' || planned) && task.date < today && !complete;
  const entry = el('li', '', complete ? 'card done' : 'card');
  const top = el('div', '', 'card-top');
  top.append(el('h3', task.title));
  const duration = task.duration || (task.minutes ? task.minutes + ' 分鐘' : '');
  if (planned && duration) top.append(el('span', duration, 'duration'));
  else if (!overdue) top.append(el('span', task.date.slice(5).replace('-', '/'), 'duration'));
  entry.append(top);
  if (overdue) entry.append(el('p', (planned ? '到期 ' : '原訂日期：') + task.date.replaceAll('-', '/'), 'task-section'));
  if (planned && task.originalDate !== task.date) {
    entry.append(el('p', '原排 ' + task.originalDate.replaceAll('-', '/') + '，改至 ' + task.date.replaceAll('-', '/'), 'task-section'));
  }
  let status = complete ? '已完成' : task.kind === 'listening' ? '尚未作答' : '待完成';
  if (task.kind === 'listening' && state) {
    status = state.earned === 5 ? '整回已完成' : state.earned === 3 ? '首次作答已完成，待錯題重練'
      : state.answers.length ? '作答中，已答 ' + state.answers.length + '／18 題' : '尚未作答';
  }
  if (historical) status = (complete ? '已完成' : '首次作答已完成，待錯題重練') + ' · ' + historical.completedOn;
  if (task.kind === 'listening') {
    const reward = rewardStatus(task.id);
    status += ' · 準時獎勵 ' + reward.earned + ' 元';
    if (reward.deducted) status += ' · 逾期扣款 ' + reward.deducted + ' 元';
    if (reward.unknown) status += ' · 部分完成時間未記錄';
  }
  if (planned) {
    const reward = curriculumReward(task, today);
    if (overdue) status = '待補做';
    if (reward.correctionBonus) status += ' · 作答 ＋3 元 · 訂正或問答 ＋2 元';
    else if (reward.earned) status += ' · 獎勵 ' + reward.earned + ' 元';
    if (reward.deducted) status += ' · 逾期扣 1 元';
  }
  if (task.description || task.notes) entry.append(el('p', task.description || task.notes, 'task-section'));
  const completion = el('div', '', 'completion-row');
  completion.append(el('span', status, 'status'));
  if (role === 'student' && task.kind === 'listening') {
    const you = el('a', historical && complete ? '再次練習' : earnedFor(task.id) === 3 ? '繼續訂正' : complete ? '看練習結果' : state ? '繼續練習' : '開始英聽', 'action primary');
    const url = new URL(task.id + '.html', listeningBase);
    url.searchParams.set('bearStudy', '1');
    you.href = url.href;
    completion.append(you);
  }
  if (task.kind !== 'listening') entry.append(studyControls(task));
  entry.append(completion);
  return entry;
}

function fillList(container, items, placeholder) {
  container.replaceChildren(...(items.length ? items.map(taskLine) : [el('li', placeholder, 'empty')]));
}

function configuredExam() {
  return records.gezhiPlan.config?.exam || examDate;
}

function gezhiRef(id) {
  if (!role || !uid || !gezhiSynced) throw new Error('請等家庭資料同步後再儲存。');
  return doc(db, 'students', uid, 'gezhiPlan', id);
}

async function saveGezhi(id, data) {
  await setDoc(gezhiRef(id), {...data, updatedAt: serverTimestamp()}, {merge: true});
}

function queueStudyNote(task, value) {
  clearTimeout(noteDrafts.get(task.id)?.timer);
  const draft = {value};
  const revision = authRevision;
  draft.timer = setTimeout(async () => {
    try {
      await saveStudyTask(task, {notes: value.trim() || null});
      draft.saved = true;
    } catch (error) {
      if (revision === authRevision && noteDrafts.get(task.id) === draft) message('備註未儲存。' + error.message);
    }
  }, 600);
  noteDrafts.set(task.id, draft);
}

async function saveStudyTask(task, fields, {complete = false, correction, review, date} = {}) {
  const planned = task.kind === 'curriculum';
  if (!role || !uid) throw new Error('請重新登入後再儲存。');
  if (review && !canReviewCompletion) throw new Error('只有指定家長可以更正完成日期或清除勾選。');
  if (correction && (!canEarnCorrectionBonus(task) || (correction === 'clear' ? !canReviewCompletion : role !== 'student'))) {
    throw new Error('目前無法變更這項任務的加分勾選。');
  }
  if (review === 'correct' && (!validDay(date) || date < '2020-01-01' || date > taipeiDay(new Date()))) {
    throw new Error('請填寫有效的完成日期，日期須在今天或以前。');
  }
  const ref = planned ? gezhiRef(task.id) : doc(db, 'students', uid, 'studyProgress', task.id);
  const reviewer = auth.currentUser?.uid;
  const expected = planned ? task.log : records.studyProgress[task.id];
  await runTransaction(db, async tx => {
    const stored = (await tx.get(ref)).data();
    if (planned && (stored?.cancelled || (stored?.scheduledDate || task.originalDate) !== task.date)) {
      throw new Error('任務日期或狀態已更新，請重新開啟任務。');
    }
    const patch = {...fields, updatedAt: serverTimestamp()};
    if (review) {
      if (!expected?.completedAt || !stored?.completedAt?.isEqual(expected.completedAt)
          || studyCompletedOn(stored) !== studyCompletedOn(expected)) {
        throw new Error('完成紀錄已更新，請重新確認。');
      }
      patch.completionReview = {action: review, previousDate: stored.dateOverride || stored.completedAt,
        reviewedAt: serverTimestamp(), reviewedBy: reviewer};
      patch.dateOverride = review === 'correct' ? Timestamp.fromDate(new Date(date + 'T00:00:00+08:00')) : null;
      if (review === 'clear') {
        patch.completedAt = null;
        if (stored.correctedAt) patch.correctedAt = null;
      }
    } else if (correction) {
      if (!expected?.completedAt || !stored?.completedAt?.isEqual(expected.completedAt)) {
        throw new Error('作答完成紀錄已更新，請重新確認。');
      }
      if (correction === 'clear') {
        if (!stored.correctedAt) return;
        if (!expected.correctedAt || !stored.correctedAt.isEqual(expected.correctedAt)) {
          throw new Error('加分紀錄已更新，請重新確認。');
        }
        patch.correctedAt = null;
      } else {
        if (stored.correctedAt) return;
        patch.correctedAt = serverTimestamp();
      }
    } else {
      if (complete && stored?.completedAt) return;
      if (complete) patch.completedAt = serverTimestamp();
      if ('scheduledDate' in patch && stored?.completedAt) throw new Error('任務已完成。');
    }
    if (planned && !stored) Object.assign(patch, {originalDate: task.originalDate, plannedMinutes: task.minutes,
      taskTitle: task.title, taskSubject: task.subject, taskDescription: task.description});
    tx.set(ref, patch, {merge: true});
  });
}

function ledgerLine([task, reward]) {
  const row = el('tr');
  const listening = task.kind === 'listening';
  let status = reward.completedOn ? (listening ? '整回完成 ' : '完成 ') + reward.completedOn
    : listening && earnedFor(task.id) === 3 ? '待錯題重練' : '尚未完成';
  if (reward.unknown) status += ' · 部分完成時間未記錄';
  const amount = reward.earned + ' 元' + (reward.correctionBonus ? '（作答 3 元＋訂正或問答 2 元）' : '');
  row.append(el('td', task.title), el('td', task.date),
    el('td', amount), el('td', reward.deducted ? '−' + reward.deducted + ' 元' : '0 元'), el('td', status));
  return row;
}

const scoreTime = new Intl.DateTimeFormat('zh-TW', {timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'short'});
const scoreSources = ['tasks', 'progress', 'historicalCompletions'];
let scorePage = 1;

function scoreLine(score, expanded) {
  const {volume, title, status, total, answered, firstCorrect, wrong, retryCount, retryCorrect,
    mode, updatedAt, historical} = score;
  const row = el('li', '', 'score-row');
  const details = el('details', '', 'score-entry');
  details.dataset.volume = volume;
  details.setAttribute('name', 'listening-score');
  details.open = expanded;
  const summary = el('summary', '', 'score-summary');
  const first = firstCorrect === null ? (historical ? '首次未提供' : '首次 —')
    : '首次 ' + firstCorrect + '／' + total + '（' + Math.round(firstCorrect / total * 100) + '%）';
  const retryProgress = '已重練 ' + retryCount + '／' + wrong.length + ' 題';
  const state = status === 'complete' ? (firstCorrect === total ? '首次全對' : '已完成')
    : status === 'review' ? '待訂正' + (firstCorrect === null ? '' : '・重練 ' + retryCount + '／' + wrong.length)
    : '作答中・已答 ' + answered + '／' + total;
  summary.append(el('strong', title, 'score-round'), el('span', first, 'score-first'),
    el('span', state, 'score-state score-state-' + status), disclosureArrow());
  details.append(summary);

  const body = el('dl', '', 'score-details');
  if (mode) body.append(el('dt', '練習模式'), el('dd', mode === 'exam' ? '會考模式' : '磨耳朵模式'));
  if (wrong.length) body.append(el('dt', firstCorrect === null ? '目前錯題' : '首次錯題'),
    el('dd', wrong.map(index => 'Q' + (index + 1)).join('、')));
  if (firstCorrect !== null) {
    body.append(el('dt', '錯題重練'), el('dd', wrong.length
      ? retryProgress + (retryCorrect === null ? '' : '，答對 ' + retryCorrect + '／' + retryCount + ' 題')
      : '首次全對'));
  } else if (historical) {
    body.append(el('dt', '首次成績'), el('dd', '網站外補登，首次答對題數未提供。'
      + (answered ? ' 網站作答已答 ' + answered + '／' + total + ' 題。' : '')));
  } else {
    body.append(el('dt', '首次作答'), el('dd', '完成 ' + total + ' 題後顯示首次成績。'));
  }
  if (historical?.completedOn) body.append(el('dt', historical.earned === 5 ? '網站外完成日期' : '網站外首次作答日期'),
    el('dd', historical.completedOn));
  if (updatedAt?.toDate) body.append(el('dt', '最近同步'), el('dd', scoreTime.format(updatedAt.toDate())));
  details.append(body);
  row.append(details);
  return row;
}

function renderScores(keepOpen = true) {
  const list = $('scores');
  const expanded = keepOpen ? list.querySelector('details[open]')?.dataset.volume : null;
  const focused = document.activeElement?.closest('#scores details[data-volume]')?.dataset.volume;
  const scores = listeningScores(records.tasks, records.progress, records.historicalCompletions);
  const {items, count, current, pages} = listeningScorePage(scores, {
    status: $('score-status').value,
    query: $('score-search').value,
    page: scorePage
  });
  scorePage = current;
  $('score-page-status').textContent = count ? '共 ' + count + ' 回・第 ' + current + '／' + pages + ' 頁'
    : scores.length ? '共 0 回' : '';
  $('score-pages').hidden = pages === 1;
  $('score-previous').disabled = current === 1;
  $('score-next').disabled = current === pages;
  list.replaceChildren(...(items.length ? items.map(score => scoreLine(score, expanded === score.volume))
    : [el('li', scores.length ? '找不到符合的回次，請調整搜尋或篩選。' : '開始練習後，這裡會顯示作答紀錄。', 'empty')]));
  if (focused) list.querySelector('[data-volume="' + focused + '"] summary')?.focus({preventScroll: true});
}

for (const [id, event] of [['score-status', 'change'], ['score-search', 'input']]) {
  $(id).addEventListener(event, () => {
    scorePage = 1;
    renderScores(false);
  });
}

for (const [id, offset] of [['score-previous', -1], ['score-next', 1]]) {
  $(id).addEventListener('click', () => {
    scorePage += offset;
    renderScores(false);
    $('scores').querySelector('summary')?.focus();
  });
}

for (const list of [$('scores'), $('weekly')]) {
  list.addEventListener('toggle', event => {
    if (event.target.tagName !== 'DETAILS' || !event.target.open) return;
    for (const entry of list.querySelectorAll('details[open]')) {
      if (entry !== event.target) entry.open = false;
    }
  }, true);
}

function renderWeek(from, grouped) {
  const weekly = $('weekly');
  const expanded = role ? weekly.querySelector('details[open]')?.dataset.date : null;
  const focused = document.activeElement?.closest('#weekly details[data-date]')?.dataset.date;
  const rows = [];
  for (let i = 0; i < 7; i++) {
    const date = shiftDay(from, i);
    const {listening = [], study = []} = grouped.get(date) || {};
    const tasks = [...listening, ...study];
    const completed = tasks.filter(taskComplete).length;
    const categories = [listening.length === 1 ? listening[0].title : listening.length ? '英聽 ' + listening.length + ' 回' : '',
      study.length ? '其他讀書 ' + study.length + ' 項' : ''].filter(Boolean);

    const row = el('li', '', 'week-row');
    const details = el('details', '', 'week-entry');
    details.setAttribute('name', 'weekly-tasks');
    details.dataset.date = date;
    details.open = expanded === date;
    const summary = el('summary', '', 'week-summary');
    const dateLabel = el('span', '', 'week-date');
    dateLabel.append(el('strong', date.slice(5).replace('-', '/') + '（' + '一二三四五六日'[i] + '）'));
    if (date === today) dateLabel.append(el('span', '今天', 'week-today'));
    summary.append(dateLabel, el('span', categories.join('・') || '沒有安排任務', 'week-overview'),
      el('span', tasks.length ? '完成 ' + completed + '／' + tasks.length : '', 'week-count'), disclosureArrow());

    const body = el('div', '', 'week-details');
    const controls = el('div', '', 'week-detail-actions');
    controls.append(action('查看當日', () => {
      selectedDate = date;
      $('day').value = date;
      setView('today');
      render();
      $('day').focus();
    }));
    body.append(controls);
    for (const [name, tasks] of [['英聽', listening], ['其他讀書任務', study]]) {
      if (!tasks.length) continue;
      const list = el('ul', '', 'task-list');
      fillList(list, tasks);
      body.append(el('p', name, 'week-task-label'), list);
    }
    details.append(summary, body);
    row.append(details);
    rows.push(row);
  }
  weekly.replaceChildren(...rows);
  if (focused && !$('week-view').hidden) weekly.querySelector('[data-date="' + focused + '"] summary')?.focus({preventScroll: true});
}

function render() {
  const note = document.activeElement;
  const noteTask = note?.dataset?.studyNote;
  const currentDay = taipeiDay(new Date());
  if (currentDay !== today) {
    if (selectedDate === today) selectedDate = currentDay;
    today = currentDay;
    $('day').value = selectedDate;
  }
  const exam = configuredExam();
  const remaining = examCountdown(today, exam);
  $('exam-countdown-label').textContent = remaining.days < 0 ? '格致入學考' : '距離格致入學考還有';
  $('exam-countdown').textContent = remaining.days > 0 ? remaining.days + ' 天'
    : remaining.days === 0 ? '今天考試' : '考試日期已過';
  $('exam-countdown-weeks').textContent = remaining.days > 0 ? remaining.weeks + ' 週又 ' + remaining.extraDays + ' 天' : '';
  $('exam-countdown-date').textContent = exam.split('-').map((part, index) => index ? Number(part) : part).join('/');
  $('exam-countdown-date').dateTime = exam;
  const tasks = Object.entries(records.tasks).map(([id, value]) => ({id, ...value}))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const planned = role && gezhiSynced ? curriculumTasks(records.gezhiPlan, exam) : [];
  const from = mondayOf(selectedDate);
  const until = shiftDay(from, 7);
  $('week').textContent = from.slice(5).replace('-', '/') + '–' + shiftDay(from, 6).slice(5).replace('-', '/');
  const inWeek = t => t.date >= from && t.date < until;
  const grouped = new Map();
  for (const task of [...tasks, ...planned]) {
    if (!grouped.has(task.date)) grouped.set(task.date, {listening: [], study: []});
    grouped.get(task.date)[task.kind === 'listening' ? 'listening' : 'study'].push(task);
  }
  const {listening = [], study = []} = grouped.get(selectedDate) || {};
  const assigned = [...listening, ...study];
  const overdueTasks = tasks.filter(t => t.kind === 'listening' && t.date < today && !taskComplete(t));
  const weekTasks = [...tasks, ...planned].filter(inWeek);
  const completed = weekTasks.filter(taskComplete).length;
  const summary = $('today-summary');
  const completion = role ? '已完成 ' + assigned.filter(taskComplete).length + '／' + assigned.length + ' 項' : '';
  if (summary.textContent !== completion) summary.textContent = completion;
  $('week-completed').textContent = completed;
  $('week-pending').textContent = weekTasks.length - completed;
  $('week-progress').max = Math.max(1, weekTasks.length);
  $('week-progress').value = completed;
  $('overdue-section').hidden = overdueTasks.length === 0;
  if (!overdueTasks.length) $('overdue-section').open = false;
  $('overdue-title').textContent = '英聽待補（' + overdueTasks.length + ' 回）';
  $('overdue').replaceChildren(...overdueTasks.map(taskLine));
  $('today-listening-title').textContent = selectedDate === today ? '今日英聽' : '選定日英聽';
  fillList($('today-listening'), listening, '這一天沒有安排英聽。');
  $('today-study-section').hidden = !study.length;
  $('today-study').replaceChildren(...study.map(taskLine));
  const overdueStudy = planned.filter(task => task.date < today && !taskComplete(task))
    .sort((a, b) => a.date.localeCompare(b.date));
  $('overdue-study-section').hidden = !overdueStudy.length;
  if (!overdueStudy.length) $('overdue-study-section').open = false;
  $('overdue-study-title').textContent = '讀書待補（' + overdueStudy.length + ' 項）';
  $('overdue-study').replaceChildren(...overdueStudy.map(taskLine));
  renderWeek(from, grouped);
  const ledger = tasks.filter(task => task.kind === 'listening')
    .map(task => [task, rewardStatus(task.id)])
    .filter(([task, reward]) => reward.earned || reward.deducted || reward.unknown || earnedFor(task.id));
  ledger.push(...planned.map(task => [task, curriculumReward(task, today)])
    .filter(([, reward]) => reward.earned || reward.deducted));
  ledger.sort(([a], [b]) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const earned = ledger.reduce((sum, [, value]) => sum + value.earned, 0);
  const deducted = ledger.reduce((sum, [, value]) => sum + value.deducted, 0);
  const paid = Object.values(records.payments).reduce((sum, value) => sum + value.amount, 0);
  $('paid').textContent = paid;
  $('earned').textContent = earned;
  $('deducted').textContent = deducted ? '−' + deducted : '0';
  $('unpaid').textContent = Math.max(0, earned - deducted - paid);
  if (role && gezhiSynced) {
    renderGezhi($('gezhi-view'), {today, exam, records: records.gezhiPlan,
      editBook: role === 'parent' ? key => openBookEditor(key, records.gezhiPlan, saveGezhi) : null});
    const date = $('assign-gezhi').elements.examDate;
    if (document.activeElement !== date) date.value = exam;
  } else {
    $('gezhi-view').replaceChildren();
  }
  if (ledger.length) $('ledger').replaceChildren(...ledger.map(ledgerLine));
  else {
    const row = el('tr');
    const cell = el('td', '完成或逾期的任務會自動顯示在這裡。', 'muted');
    cell.colSpan = 5;
    row.append(cell);
    $('ledger').replaceChildren(row);
  }
  if (noteTask && !note.isConnected) {
    const replacement = [...document.querySelectorAll('[data-study-note]')]
      .find(field => field.dataset.studyNote === noteTask && field.getClientRects().length);
    if (replacement) {
      replacement.focus({preventScroll: true});
      replacement.setSelectionRange(note.selectionStart, note.selectionEnd);
    }
  }
}

window.addEventListener('pageshow', render);
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
setInterval(() => { if (taipeiDay(new Date()) !== today) render(); }, 60000);

function listeningId(number) {
  return 'L' + String(number).padStart(3, '0');
}

$('historical-completion').addEventListener('submit', async event => {
  event.preventDefault();
  if (role !== 'parent') return;
  const button = event.submitter;
  const form = event.currentTarget;
  const volume = listeningId(Number(form.elements.volume.value));
  const completedOn = form.elements.date.value;
  const earned = Number(form.elements.earned.value);
  const reason = form.elements.reason.value.trim();
  button.disabled = true;
  try {
    if (!completedOn || completedOn > today || !reason || ![3, 5].includes(earned)) throw new Error('請核對完成日期、獎勵與完成依據。');
    const ref = doc(db, 'students', uid, 'historicalCompletions', volume);
    await runTransaction(db, async tx => {
      const existing = await tx.get(ref);
      if (existing.exists()) {
        const prior = existing.data();
        if (prior.completedOn === completedOn && prior.earned === earned && prior.reason === reason) return;
        throw new Error('此回已有補登紀錄，請先核對原始內容。');
      }
      tx.set(ref, {completedOn, earned, reason, confirmedBy: auth.currentUser.uid, recordedAt: serverTimestamp()});
    });
    const result = (await getDocFromServer(ref)).data();
    if (result?.completedOn !== completedOn || result?.earned !== earned) throw new Error('尚未完成雲端核對。');
    $('historical-status').textContent = volume + ' 已記錄於 ' + completedOn + ' 完成，獎勵與扣款依原訂日期自動計算。';
  } catch (error) {
    $('historical-status').textContent = '補登未完成。' + error.message;
  } finally {
    button.disabled = false;
  }
});

async function listeningTask(number, date, notes = '') {
  const id = listeningId(number);
  const response = await fetch(new URL(id + '.html', listeningBase));
  if (!response.ok) throw new Error('第 ' + number + ' 回尚未載入，請核對發布狀態後再試。');
  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const source = page.querySelector('script#bank-data');
  const bank = source && JSON.parse(source.textContent);
  if (bank?.volume !== id || !/^[a-f0-9]{64}$/.test(bank.sourceSha256) || bank.questions?.length !== 18
      || bank.questions.some(q => !['A', 'B', 'C'].includes(q.answer))) {
    throw new Error('第 ' + number + ' 回的題庫格式需要核對。');
  }
  return {kind: 'listening', title: '英聽第 ' + number + ' 回', date, notes,
    version: bank.sourceSha256, keys: bank.questions.map(q => q.answer)};
}

$('assign-series').addEventListener('submit', async event => {
  event.preventDefault();
  if (role !== 'parent') return;
  const button = event.submitter;
  const status = $('series-status');
  const target = uid;
  const start = $('series-date').value;
  const startTime = Date.parse(start + 'T00:00:00Z');
  if (!Number.isFinite(startTime) || shortDate(startTime) !== start) return;
  const plan = Array.from({length: listeningCount}, (_, i) => ({
    id: listeningId(i + 1), number: i + 1, date: shortDate(startTime + i * 86400000)
  }));
  button.disabled = true;
  try {
    status.textContent = '正在核對正式題庫與現有排程。';
    const tasks = collection(db, 'students', target, 'tasks');
    const wasAssigned = new Set((await getDocsFromServer(tasks)).docs.map(d => d.id));
    const missing = plan.filter(item => !wasAssigned.has(item.id));
    const ready = [];
    for (let offset = 0; offset < missing.length; offset += 8) {
      const slice = missing.slice(offset, offset + 8);
      ready.push(...await Promise.all(slice.map(async item => ({
        ref: doc(tasks, item.id), value: await listeningTask(item.number, item.date)
      }))));
      status.textContent = '已核對 ' + ready.length + '／' + missing.length + ' 筆待新增回次。';
    }
    let created = 0;
    for (let offset = 0; offset < ready.length; offset += 8) {
      const slice = ready.slice(offset, offset + 8);
      created += await runTransaction(db, async tx => {
        const existing = await Promise.all(slice.map(item => tx.get(item.ref)));
        let count = 0;
        for (const [i, item] of slice.entries()) {
          if (existing[i].exists()) continue;
          tx.set(item.ref, item.value);
          count++;
        }
        return count;
      });
      status.textContent = '已新增 ' + created + ' 筆回次，正在同步。';
    }
    const saved = new Map((await getDocsFromServer(tasks)).docs.map(d => [d.id, d.data()]));
    const missingFromQuery = plan.filter(item => !saved.has(item.id));
    // The shared collection listener can briefly lag a just-committed transaction.
    for (let offset = 0; offset < missingFromQuery.length; offset += 8) {
      const slice = missingFromQuery.slice(offset, offset + 8);
      const confirmed = await Promise.all(slice.map(item => getDocFromServer(doc(tasks, item.id))));
      for (const snapshot of confirmed) {
        if (snapshot.exists()) saved.set(snapshot.id, snapshot.data());
      }
    }
    const scheduled = plan.filter(item => saved.get(item.id)?.kind === 'listening');
    if (scheduled.length !== plan.length) throw new Error('雲端目前有 ' + scheduled.length + ' 回，請再次執行核對。');
    const dates = scheduled.map(item => saved.get(item.id).date).sort();
    status.textContent = '雲端已核對 ' + scheduled.length + ' 回，' + dates[0] + ' 至 ' + dates.at(-1)
      + '。新增 ' + created + ' 回，保留原有 ' + (scheduled.length - created) + ' 回。';
  } catch (error) {
    status.textContent = '批次安排尚未完成。' + error.message + ' 已寫入的回次會保留，可重新執行。';
  } finally {
    button.disabled = false;
  }
});

$('assign-gezhi').addEventListener('submit', async event => {
  event.preventDefault();
  if (role !== 'parent') return;
  const revised = event.currentTarget.elements.examDate.value;
  const status = $('gezhi-status');
  const button = event.submitter;
  const revision = authRevision;
  button.disabled = true;
  try {
    if (!validDay(revised) || revised < today || revised <= curriculumStart || revised > '2027-06-30') {
      throw new Error('請輸入有效的未來場次日期，最晚為 2027/06/30。');
    }
    const ref = gezhiRef('config');
    await runTransaction(db, async tx => {
      const current = (await tx.get(ref)).data();
      const former = current?.exam || examDate;
      if (former === revised) return;
      const priorExam = current?.changedOn === today ? current.priorExam : former;
      tx.set(ref, {exam: revised, priorExam, changedOn: today, updatedAt: serverTimestamp()});
    });
    if (revision === authRevision) status.textContent = '目標場次已儲存。';
  } catch (error) {
    if (revision === authRevision) status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

const assignment = $('assign').elements;
assignment.kind.addEventListener('change', () => {
  const hearing = assignment.kind.value === 'listening';
  $('volume-field').hidden = !hearing;
  $('title-field').hidden = hearing;
  assignment.volume.required = hearing;
  assignment.title.required = !hearing;
});
$('assign').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    const {kind, date, notes} = Object.fromEntries(new FormData(event.currentTarget));
    const data = {kind, date, notes: notes.trim()};
    if (kind === 'listening') {
      const number = Number(assignment.volume.value);
      const id = listeningId(number);
      const ref = doc(db, 'students', uid, 'tasks', id);
      if ((await getDoc(ref)).exists()) {
        await updateDoc(ref, {date, notes: data.notes});
      } else {
        await setDoc(ref, await listeningTask(number, date, data.notes));
      }
    } else {
      data.title = assignment.title.value.trim();
      if (!data.title) throw new Error('請填寫任務名稱。');
      await setDoc(doc(db, 'students', uid, 'tasks', 'plan-' + crypto.randomUUID()), data);
    }
    message('任務已儲存。');
  } catch (error) {
    message(error.message);
  } finally {
    button.disabled = false;
  }
});

$('login').addEventListener('submit', async event => {
  event.preventDefault();
  if (!auth) return;
  const form = event.currentTarget;
  $('sign-in').disabled = true;
  $('login-message').textContent = '';
  try {
    await signInWithEmailAndPassword(auth, form.elements.email.value.trim(), form.elements.password.value);
    form.reset();
  } catch {
    $('login-message').textContent = '登入失敗，請核對電子郵件、密碼或網路連線。';
  } finally {
    $('sign-in').disabled = false;
  }
});
$('logout').addEventListener('click', () => void signOut(auth));
if (!auth) {
  $('sign-in').disabled = true;
  $('login-message').textContent = '讀書室尚未完成雲端設定。';
} else {
  onAuthStateChanged(auth, async user => {
    const revision = ++authRevision;
    for (const unsubscribe of listens) unsubscribe();
    listens = [];
    for (const field of Object.keys(records)) records[field] = {};
    for (const draft of noteDrafts.values()) clearTimeout(draft.timer);
    noteDrafts.clear();
    gezhiSynced = false;
    canReviewCompletion = false;
    clearGezhiEditor();
    role = uid = null;
    selectedDate = today;
    $('day').value = today;
    $('room').hidden = true;
    $('parent-tab').hidden = true;
    $('reward-summary').hidden = true;
    $('reward-details').hidden = true;
    $('reward-details').open = false;
    $('reward-signed-out').hidden = false;
    $('room-notice').textContent = '登入讀書室後，就能接續上次的英聽進度。';
    $('gate').hidden = false;
    $('logout').hidden = !user;
    $('account-state').textContent = '';
    $('series-status').textContent = '';
    $('gezhi-status').textContent = '';
    $('historical-status').textContent = '';
    $('login-message').textContent = '';
    $('score-status').value = 'all';
    $('score-search').value = '';
    scorePage = 1;
    renderScores(false);
    setView('today');
    render();
    message('');
    if (!user) return;
    try {
      const member = await getMembership(user.uid);
      if (revision !== authRevision) return;
      role = member?.role;
      canReviewCompletion = role === 'parent' && member.reviewStudyCompletion === true;
      uid = role === 'student' ? user.uid : role === 'parent' ? member.studentUid : null;
      if (!uid) throw new Error('這個帳號尚未加入讀書室，請通知家長。');
      $('parent-tab').hidden = role !== 'parent';
      $('reward-summary').hidden = false;
      $('reward-details').hidden = false;
      $('reward-signed-out').hidden = true;
      $('room-notice').textContent = '從當日任務開啟英聽，作答會自動同步。';
      const familyStatus = (role === 'parent' ? '家長可安排任務' : '學生可練習') + '：' + (user.email || '已登入');
      $('account-state').textContent = familyStatus + '｜正在同步共用資料';
      $('gate').hidden = true;
      $('room').hidden = false;
      render();
      const synced = new Set();
      message('正在載入任務和獎勵。');
      for (const field of Object.keys(records)) {
        listens.push(onSnapshot(collection(db, 'students', uid, field), {includeMetadataChanges: true}, snapshot => {
          if (revision !== authRevision) return;
          records[field] = Object.fromEntries(snapshot.docs.map(d => [d.id, d.data()]));
          if (scoreSources.includes(field)) renderScores();
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) synced.delete(field);
          else synced.add(field);
          if (field === 'gezhiPlan' && !snapshot.metadata.fromCache) gezhiSynced = true;
          const allSynced = synced.size === Object.keys(records).length;
          $('account-state').textContent = familyStatus + '｜' + (allSynced ? '共用資料已同步' : '共用資料同步中');
          if (allSynced && $('room-message').textContent === '正在載入任務和獎勵。') message('');
          render();
        }, () => {
          if (revision === authRevision) {
            synced.delete(field);
            if (field === 'gezhiPlan') {
              gezhiSynced = false;
              clearGezhiEditor();
              render();
            }
            $('account-state').textContent = familyStatus + '｜暫時無法同步';
            message('暫時無法載入完整資料，請確認連線及家庭帳號權限。');
          }
        }));
      }
    } catch (error) {
      if (revision === authRevision) $('login-message').textContent = error.message;
    }
  });
}
