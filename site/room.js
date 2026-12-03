import {auth, db, getMembership} from './firebase.js';
import {rewardFor, taipeiDay} from './rewards.mjs?v=20261129-rewards';
import {dayMinutes, dayOfWeek, examDate, fixedClasses, mondayOf, phaseFor, planEnd, planStart,
  resolvePlan, shiftDay, validDay} from './gezhi-plan.mjs?v=20261203-ticket';
import {renderGezhi, retestsOn, taskRecordText} from './gezhi-view.js?v=20261203-ticket';
import {clearGezhiEditor, openBookEditor, openTaskEditor} from './gezhi-editor.js?v=20261203-ticket';
import {onAuthStateChanged, signInWithEmailAndPassword, signOut} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {collection, doc, getDoc, getDocFromServer, getDocsFromServer, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc}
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
const viewButtons = Array.from(document.querySelectorAll('[data-view]'));
const viewPanels = Array.from(document.querySelectorAll('[data-panel]'));
const message = text => { $('room-message').textContent = text; };
$('date').textContent = today.replaceAll('-', '/');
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
  if (task.kind === 'gezhi') return Boolean(task.log?.completedAt);
  return task.kind === 'study' ? Boolean(records.studyProgress[task.id]) : earnedFor(task.id) === 5;
}

function earnedFor(volume) {
  return Math.max(records.progress[volume]?.earned || 0, records.historicalCompletions[volume]?.earned || 0);
}

function rewardStatus(volume) {
  return rewardFor(records.tasks[volume], records.progress[volume], records.historicalCompletions[volume], today);
}

function taskLine(task) {
  if (task.kind === 'gezhi') return gezhiLine(task);
  const state = records.progress[task.id];
  const historical = records.historicalCompletions[task.id];
  const complete = taskComplete(task);
  const overdue = task.kind === 'listening' && task.date < today && !complete;
  const entry = el('li', '', complete ? 'card done' : 'card');
  const top = el('div', '', 'card-top');
  const text = el('div');
  text.append(el('span', task.kind === 'listening' ? '英聽練習' : '讀書任務', 'tag'));
  text.append(el('h3', task.title));
  top.append(text, el('span', task.date.slice(5).replace('-', '/'), 'duration'));
  entry.append(top);
  if (overdue) entry.append(el('p', '原訂日期：' + task.date.replaceAll('-', '/'), 'task-section'));
  let status = complete ? '已完成' : '待完成';
  if (task.kind === 'listening' && state) {
    status = state.earned === 5 ? '整回已完成' : state.earned === 3 ? '首次作答已完成，待錯題重練'
      : '已答 ' + state.answers.length + '／18 題';
  }
  if (historical) status = (complete ? '已完成' : '首次作答已完成，待錯題重練') + ' · ' + historical.completedOn;
  if (task.kind === 'listening') {
    const reward = rewardStatus(task.id);
    status += ' · 準時獎勵 ' + reward.earned + ' 元';
    if (reward.deducted) status += ' · 逾期扣款 ' + reward.deducted + ' 元';
    if (reward.unknown) status += ' · 部分完成時間未記錄';
  }
  if (task.notes) entry.append(el('p', task.notes, 'task-section'));
  const completion = el('div', '', 'completion-row');
  completion.append(el('span', status, 'status'));
  if (role === 'student' && task.kind === 'listening') {
    const you = el('a', historical && complete ? '再次練習' : earnedFor(task.id) === 3 ? '繼續訂正' : complete ? '看練習結果' : state ? '繼續練習' : '開始英聽', 'action primary');
    const url = new URL(task.id + '.html', listeningBase);
    url.searchParams.set('bearStudy', '1');
    you.href = url.href;
    completion.append(you);
  } else if (role === 'student' && !complete) {
    completion.append(action('標記完成', () => setDoc(doc(db, 'students', uid, 'studyProgress', task.id),
      {completedAt: serverTimestamp()})));
  }
  entry.append(completion);
  return entry;
}

function fillList(container, items, placeholder) {
  container.replaceChildren(...(items.length ? items.map(taskLine) : [el('li', placeholder, 'empty')]));
}

function gezhiLine(task) {
  const entry = el('li', '', 'card' + (taskComplete(task) ? ' done' : ''));
  const header = el('div', '', 'card-top');
  const title = el('div');
  title.append(el('span', task.subject, 'tag'), el('h3', task.title));
  header.append(title, el('span', task.minutes + ' 分鐘', 'duration'));
  const completion = el('div', '', 'completion-row');
  const label = task.status || (task.log?.inClass ? '原英文課已完成' : taskComplete(task) ? '已完成' : '待完成');
  completion.append(el('span', label, 'status'));
  if (task.canEdit !== false && (role === 'parent' && (!task.excluded || task.log?.cancelled)
      || role === 'student' && !task.excluded && task.date <= today)) {
    completion.append(action(task.date <= today ? '學習紀錄' : '調整任務', () => editGezhiTask(task)));
  }
  entry.append(header, el('p', task.description, 'task-section'));
  if (task.date !== task.originalDate) entry.append(el('p', '原訂 ' + task.originalDate, 'muted'));
  if (task.log?.adjustReason) entry.append(el('p', task.log.adjustReason, 'muted'));
  entry.append(el('p', taskRecordText(task.log), 'muted'), completion);
  return entry;
}

function editGezhiTask(task) {
  openTaskEditor(task, saveGezhiTask, {parent: role === 'parent', exam: configuredExam(), today});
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

async function saveGezhiTask(task, patch, complete) {
  const ref = gezhiRef(task.id);
  await runTransaction(db, async tx => {
    const old = (await tx.get(ref)).data();
    if (old?.firstTotal != null && ('firstTotal' in patch)
        && (old.firstTotal !== patch.firstTotal || old.firstCorrect !== patch.firstCorrect)) {
      throw new Error('另一台裝置已留下首次成績，請關閉後重新開啟紀錄。');
    }
    if (old?.cancelled && role !== 'parent') throw new Error('家長已取消這項任務。');
    const data = {...patch, originalDate: task.originalDate, plannedMinutes: old?.plannedMinutes ?? task.minutes,
      taskTitle: old?.taskTitle ?? task.title, taskSubject: old?.taskSubject ?? task.subject,
      taskDescription: old?.taskDescription ?? task.description,
      updatedAt: serverTimestamp()};
    if (complete && !old?.completedAt && !patch.cancelled) data.completedAt = serverTimestamp();
    if (data.completedAt && 'scheduledDate' in data && data.scheduledDate !== (old?.scheduledDate ?? null)) {
      throw new Error('請分開儲存改期與完成紀錄。');
    }
    tx.set(ref, data, {merge: true});
  });
}

function ledgerLine([volume, reward]) {
  const row = el('tr');
  let status = reward.completedOn ? '整回完成 ' + reward.completedOn
    : earnedFor(volume) === 3 ? '待錯題重練' : '尚未完成';
  if (reward.unknown) status += ' · 部分完成時間未記錄';
  row.append(el('td', records.tasks[volume]?.title || volume), el('td', records.tasks[volume]?.date || '—'),
    el('td', reward.earned + ' 元'), el('td', reward.deducted ? '−' + reward.deducted + ' 元' : '0 元'), el('td', status));
  return row;
}

function scoreLine(volume) {
  const task = records.tasks[volume];
  const state = records.progress[volume];
  const historical = records.historicalCompletions[volume];
  const answers = state?.answers || [];
  const wrong = state?.wrong || [];
  const retry = state?.retry || [];
  const total = task?.keys?.length || 18;
  const finished = answers.length === total;
  const row = el('li', '', finished || historical ? 'card done' : 'card');
  const header = el('div', '', 'card-top');
  const title = el('div');
  title.append(el('span', state?.mode === 'exam' ? '會考模式' : state?.mode === 'ear' ? '磨耳朵模式' : '英聽練習', 'tag'));
  title.append(el('h3', task?.title || volume));
  header.append(title, el('span', finished || historical ? '已完成' : '練習中', 'duration'));
  row.append(header);
  const stats = el('div', '', 'score-grid');
  const first = el('div');
  first.append(el('span', '首次答對'), el('strong', finished ? (total - wrong.length) + '／' + total + ' 題' : '—'));
  const accuracy = el('div');
  accuracy.append(el('span', '首次正確率'), el('strong', finished ? Math.round((total - wrong.length) / total * 100) + '%' : '—'));
  const correction = el('div');
  correction.append(el('span', '錯題重練'));
  if (finished && wrong.length === 0) correction.append(el('strong', '首次全對'));
  else if (finished) {
    correction.append(el('strong', '已練 ' + retry.length + '／' + wrong.length + ' 題'));
    if (retry.length && state.version === task?.version) {
      const corrected = retry.filter((letter, i) => letter === task.keys[wrong[i]]).length;
      correction.append(el('p', '重練答對 ' + corrected + '／' + retry.length + ' 題', 'muted'));
    }
  } else correction.append(el('strong', historical?.earned === 5 ? '已完成' : historical ? '尚無重練結果' : '首次作答中'));
  stats.append(first, accuracy, correction);
  row.append(stats);
  if (!finished) row.append(el('p', historical
    ? '網站外已完成，首次答對題數未提供。' + (answers.length ? ' 網站作答已答 ' + answers.length + '／' + total + ' 題。' : '')
    : '已答 ' + answers.length + '／' + total + ' 題，完成後顯示首次成績。', 'muted'));
  if (wrong.length) row.append(el('p', '首次錯題：' + wrong.map(index => 'Q' + (index + 1)).join('、'), 'task-section'));
  if (historical) row.append(el('p', '網站外完成日期 ' + historical.completedOn, 'muted'));
  if (state?.updatedAt?.toDate) {
    const synced = new Intl.DateTimeFormat('zh-TW', {timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'short'}).format(state.updatedAt.toDate());
    row.append(el('p', '最近同步 ' + synced, 'muted'));
  }
  return row;
}

function dayOverview(date, datedTasks, exam) {
  const eligible = datedTasks.filter(task => !task.excluded);
  const listening = eligible.filter(task => task.kind === 'listening').length;
  const revised = eligible.filter(task => task.kind === 'gezhi');
  return phaseFor(date, exam) + '｜' + fixedClasses[dayOfWeek(date)] + '｜課外約 '
    + dayMinutes(revised, listening) + ' 分鐘｜完成 ' + eligible.filter(taskComplete).length + '／' + eligible.length + ' 項';
}

function renderDaySettings(gezhi, dayTasks, exam) {
  const controls = $('gezhi-day');
  const date = selectedDate;
  const phase = phaseFor(date, exam);
  controls.hidden = !role || !phase || !gezhiSynced;
  controls.replaceChildren();
  const retests = retestsOn(records.gezhiPlan, gezhi, date);
  $('gezhi-retests').hidden = !retests.length;
  if (retests.length) $('gezhi-retests').replaceChildren(el('h3', '當日重測'), ...retests.map(({task, index}) => {
    const result = index === null ? [task.log.goal1, task.log.goal2].filter(Boolean).join('、') : task.log['retry' + index];
    const row = el('p', task.title + '（原訂 ' + task.originalDate + '） · ' + (result || '未紀錄') + ' ');
    if (date <= today) row.append(action('開啟紀錄', () => editGezhiTask({...task, canEdit: true, excluded: false})));
    return row;
  }));
  if (controls.hidden) return;
  const prefs = records.gezhiPlan['day-' + date] || {};
  const short = prefs.mode === 'short';
  controls.append(el('p', dayOverview(date, dayTasks, exam)),
    el('p', '下課後先留 20～30 分鐘休息；22:00 停止讀書。原排整回英聽按原訂日期繼續。', 'muted'));
  const buttons = el('div', '', 'completion-row');
  if (date >= '2026-12-07' && date < shiftDay(exam, -5) && !dayTasks.some(task => task.key === 'mock')) {
    buttons.append(action(short ? '切回標準版' : '改用晚到家短版（20 分）', () =>
      saveGezhi('day-' + date, {mode: short ? 'standard' : 'short'})));
    if (short) controls.append(el('p', '短版：口說 8、到期錯題 10、紀錄 2 分鐘。原排英聽可分段接續。', 'muted'));
  }
  if (date <= today) buttons.append(action(prefs.late ? '清除超時記錄' : '記錄讀超過 22:00', () =>
    saveGezhi('day-' + date, {late: !prefs.late})));
  controls.append(buttons);
}

function renderWeek(from, grouped, exam, hasPlan) {
  const rows = [];
  const all = [];
  for (let i = 0; i < 7; i++) {
    const date = shiftDay(from, i);
    const tasks = grouped.get(date) || [];
    all.push(...tasks);
    const section = el('section', '', 'week-day');
    const header = el('div', '', 'section-title');
    header.append(el('h3', date.slice(5).replace('-', '/') + '（' + '一二三四五六日'[i] + '）'),
      action('查看當日', () => {
        selectedDate = date;
        $('day').value = date;
        setView('today');
        render();
      }));
    section.append(header);
    if (hasPlan) section.append(el('p', phaseFor(date, exam) ? dayOverview(date, tasks, exam) : fixedClasses[i], 'muted'));
    const list = el('ul', '', 'task-list');
    fillList(list, tasks, '當天沒有安排任務。');
    section.append(list);
    rows.push(section);
  }
  $('weekly').replaceChildren(...rows);
  const review = $('gezhi-review');
  const assigned = all.filter(task => task.kind === 'gezhi' && !task.excluded && task.date <= today);
  review.hidden = !hasPlan || !assigned.length;
  review.replaceChildren();
  if (review.hidden) return;
  const rate = Math.round(assigned.filter(taskComplete).length * 100 / assigned.length);
  const snapshots = assigned.filter(task => task.log?.firstTotal != null || task.log?.actualMinutes != null || task.log?.goal1 || task.log?.goal2);
  const late = rows.filter((_, i) => records.gezhiPlan['day-' + shiftDay(from, i)]?.late).length;
  review.append(el('h3', '本週檢討'), el('p', '截至今天備考任務完成率 ' + rate + '% · 超過 22:00 的晚間 ' + late + ' 次。'));
  if (rate < 80 || late >= 2) review.append(el('p', '下週可減量 20%，先減新題，保留到期重測與短口說。'));
  for (const task of snapshots) {
    const goals = [task.log.goal1, task.log.goal2].filter(Boolean).join('、');
    review.append(el('p', task.date + ' ' + task.title + '｜' + taskRecordText(task.log) + (goals ? '｜重測目標 ' + goals : '')));
  }
  review.append(el('p', '整回英聽的首次答對題數與錯題重練，見「英聽成績」。同類、難度相近的題目再比較。', 'muted'));
}

function render() {
  const currentDay = taipeiDay(new Date());
  if (currentDay !== today) {
    if (selectedDate === today) selectedDate = currentDay;
    today = currentDay;
    $('day').value = selectedDate;
  }
  const tasks = Object.entries(records.tasks).map(([id, value]) => ({id, ...value}))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const from = mondayOf(selectedDate);
  const until = shiftDay(from, 7);
  $('week').textContent = from.slice(5).replace('-', '/') + '–' + shiftDay(from, 6).slice(5).replace('-', '/');
  const inWeek = t => t.date >= from && t.date < until;
  const exam = configuredExam();
  const listeningDates = new Set(tasks.filter(task => task.kind === 'listening').map(task => task.date));
  const gezhi = role && gezhiSynced ? resolvePlan(records.gezhiPlan, listeningDates, exam) : new Map();
  const grouped = new Map(gezhi);
  for (const task of tasks) grouped.set(task.date, [...(grouped.get(task.date) || []), task]);
  const todayTasks = grouped.get(selectedDate) || [];
  const activeToday = todayTasks.filter(task => !task.excluded);
  const overdueTasks = tasks.filter(t => t.kind === 'listening' && t.date < today && !taskComplete(t));
  const weekTasks = [...grouped.values()].flat().filter(t => inWeek(t) && !t.excluded);
  const completed = weekTasks.filter(taskComplete).length;
  $('today-title').textContent = selectedDate === today ? '今天的練習' : '選定日的練習';
  $('date').textContent = selectedDate.replaceAll('-', '/');
  $('today-summary').textContent = role ? '已完成 ' + activeToday.filter(taskComplete).length + '／' + activeToday.length + ' 項' : '';
  $('week-completed').textContent = completed;
  $('week-pending').textContent = weekTasks.length - completed;
  $('week-progress').max = Math.max(1, weekTasks.length);
  $('week-progress').value = completed;
  $('overdue-section').hidden = overdueTasks.length === 0;
  $('overdue-title').textContent = '待補練習（' + overdueTasks.length + ' 回）';
  $('overdue').replaceChildren(...overdueTasks.map(taskLine));
  fillList($('today'), todayTasks, selectedDate === today ? '今天沒有安排任務。' : '這一天沒有安排任務。');
  $('gezhi-retests').hidden = true;
  $('gezhi-retests').replaceChildren();
  renderDaySettings(gezhi, todayTasks, exam);
  renderWeek(from, grouped, exam, Boolean(role && gezhiSynced));
  const volumes = new Set([...Object.keys(records.progress), ...Object.keys(records.historicalCompletions)]);
  const scores = Array.from(volumes).filter(volume => records.historicalCompletions[volume] || records.progress[volume]?.answers?.length)
    .sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
  $('scores').replaceChildren(...(scores.length ? scores.map(scoreLine)
    : [el('li', '開始第一回練習後，這裡會自動顯示作答紀錄。', 'empty')]));
  const ledger = tasks.filter(task => task.kind === 'listening')
    .map(task => [task.id, rewardStatus(task.id)])
    .filter(([volume, reward]) => reward.earned || reward.deducted || reward.unknown || earnedFor(volume));
  const earned = ledger.reduce((sum, [, value]) => sum + value.earned, 0);
  const deducted = ledger.reduce((sum, [, value]) => sum + value.deducted, 0);
  const paid = Object.values(records.payments).reduce((sum, value) => sum + value.amount, 0);
  $('paid').textContent = paid;
  $('earned').textContent = earned;
  $('deducted').textContent = deducted ? '−' + deducted : '0';
  $('unpaid').textContent = Math.max(0, earned - deducted - paid);
  if (role && gezhiSynced) {
    renderGezhi($('gezhi-view'), {date: selectedDate, today, exam, records: records.gezhiPlan,
      editBook: role === 'parent' ? key => openBookEditor(key, records.gezhiPlan, saveGezhi) : null});
    const date = $('assign-gezhi').elements.examDate;
    if (document.activeElement !== date) date.value = exam;
  } else {
    $('gezhi-view').replaceChildren();
  }
  if (ledger.length) $('ledger').replaceChildren(...ledger.map(ledgerLine));
  else {
    const row = el('tr');
    const cell = el('td', '完成或逾期的英聽回次會自動顯示在這裡。', 'muted');
    cell.colSpan = 5;
    row.append(cell);
    $('ledger').replaceChildren(row);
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
    if (!validDay(revised) || revised < today || revised <= planStart || revised > '2027-06-30') {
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
    gezhiSynced = false;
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
    setView('today');
    render();
    message('');
    if (!user) return;
    try {
      const member = await getMembership(user.uid);
      if (revision !== authRevision) return;
      role = member?.role;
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
