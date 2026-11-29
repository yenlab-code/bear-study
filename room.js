import {auth, db, getMembership} from './firebase.js';
import {onAuthStateChanged, signInWithEmailAndPassword, signOut} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {collection, doc, getDoc, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc}
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const $ = id => document.getElementById(id);
const listeningBase = new URL('../english-listening-practice/', location.href);
const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Taipei'}).format(new Date());
const dateAt = new Date(today + 'T00:00:00Z');
const dayNumber = (dateAt.getUTCDay() + 6) % 7;
const weekStart = dateAt.getTime() - dayNumber * 86400000;
const shortDate = ms => new Date(ms).toISOString().slice(0, 10);
const from = shortDate(weekStart);
const until = shortDate(weekStart + 7 * 86400000);
const records = {tasks: {}, progress: {}, payments: {}, studyProgress: {}};
let listens = [], role, uid, authRevision = 0;
const viewButtons = Array.from(document.querySelectorAll('[data-view]'));
const viewPanels = Array.from(document.querySelectorAll('[data-panel]'));
const message = text => { $('room-message').textContent = text; };
$('date').textContent = today.replaceAll('-', '/');
$('week').textContent = from.slice(5).replace('-', '/') + '–' + shortDate(weekStart + 6 * 86400000).slice(5).replace('-', '/');
$('assign').elements.date.value = today;

function setView(view) {
  for (const button of viewButtons) {
    const active = button.dataset.view === view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  for (const panel of viewPanels) panel.hidden = panel.dataset.panel !== view;
}

for (const button of viewButtons) button.addEventListener('click', () => setView(button.dataset.view));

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
  return task.kind === 'study' ? Boolean(records.studyProgress[task.id]) : records.progress[task.id]?.earned > 0;
}

function taskLine(task) {
  const state = records.progress[task.id];
  const complete = taskComplete(task);
  const entry = el('li', '', complete ? 'card done' : 'card');
  const top = el('div', '', 'card-top');
  const text = el('div');
  text.append(el('span', task.kind === 'listening' ? '英聽練習' : '讀書任務', 'tag'));
  text.append(el('h3', task.title));
  top.append(text, el('span', task.date.slice(5).replace('-', '/'), 'duration'));
  entry.append(top);
  let status = complete ? '已完成' : '待完成';
  if (task.kind === 'listening' && state) {
    status = state.earned ? '已完成 · ' + state.earned + ' 元'
      : '已答 ' + state.answers.length + '／18 題';
  }
  if (task.notes) entry.append(el('p', task.notes, 'task-section'));
  const completion = el('div', '', 'completion-row');
  completion.append(el('span', status, 'status'));
  if (role === 'student' && task.kind === 'listening') {
    const you = el('a', state?.earned === 3 ? '繼續訂正' : state?.earned === 5 ? '看練習結果' : state ? '繼續練習' : '開始英聽', 'action primary');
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

function list(id, items, placeholder) {
  $(id).replaceChildren(...(items.length ? items.map(taskLine) : [el('li', placeholder, 'empty')]));
}

function ledgerLine([volume, progress]) {
  const paid = records.payments[volume]?.amount || 0;
  const pending = progress.earned - paid;
  const row = el('tr');
  row.append(el('td', records.tasks[volume]?.title || volume), el('td', progress.earned + ' 元'), el('td', paid + ' 元'));
  if (role === 'parent') {
    const payout = el('td');
    if (pending > 0) payout.append(action('標記 ' + pending + ' 元已發放', async () => {
      const payment = doc(db, 'students', uid, 'payments', volume);
      const state = doc(db, 'students', uid, 'progress', volume);
      await runTransaction(db, async tx => {
        const [currentPayment, currentProgress] = await Promise.all([tx.get(payment), tx.get(state)]);
        const latest = currentProgress.data()?.earned;
        if ((currentPayment.data()?.amount || 0) === progress.earned) return;
        if ((currentPayment.data()?.amount || 0) !== paid || latest !== progress.earned) {
          throw new Error('明細已更新，請確認金額後再操作。');
        }
        tx.set(payment, {amount: latest, paidAt: serverTimestamp()});
      });
    }));
    else payout.textContent = '已發放';
    row.append(payout);
  }
  return row;
}

function render() {
  const tasks = Object.entries(records.tasks).map(([id, value]) => ({id, ...value}))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const inWeek = t => t.date >= from && t.date < until;
  const todayTasks = tasks.filter(t => t.date === today);
  const weekTasks = tasks.filter(inWeek);
  const completed = weekTasks.filter(taskComplete).length;
  $('today-summary').textContent = role ? '已完成 ' + todayTasks.filter(taskComplete).length + '／' + todayTasks.length + ' 項' : '';
  $('week-completed').textContent = completed;
  $('week-pending').textContent = weekTasks.length - completed;
  $('week-progress').max = Math.max(1, weekTasks.length);
  $('week-progress').value = completed;
  list('today', todayTasks, '今天沒有安排任務。');
  list('weekly', weekTasks.filter(t => t.date !== today), '本週其他日期尚無任務。');
  list('other', tasks.filter(t => !inWeek(t)), '其他日期尚無任務。');
  const ledger = Object.entries(records.progress).filter(([, value]) => value.earned > 0);
  const earned = ledger.reduce((sum, [, value]) => sum + value.earned, 0);
  const paid = Object.values(records.payments).reduce((sum, value) => sum + value.amount, 0);
  $('paid').textContent = paid;
  $('earned').textContent = earned;
  $('unpaid').textContent = Math.max(0, earned - paid);
  $('payout-column').hidden = role !== 'parent';
  if (ledger.length) $('ledger').replaceChildren(...ledger.map(ledgerLine));
  else {
    const row = el('tr');
    const cell = el('td', '完成第一回英聽後，這裡會顯示獎勵紀錄。', 'muted');
    cell.colSpan = role === 'parent' ? 4 : 3;
    row.append(cell);
    $('ledger').replaceChildren(row);
  }
}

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
      const id = 'L' + String(number).padStart(3, '0');
      data.title = '英聽第 ' + number + ' 回';
      const ref = doc(db, 'students', uid, 'tasks', id);
      if ((await getDoc(ref)).exists()) {
        await updateDoc(ref, {date, notes: data.notes});
      } else {
        const response = await fetch(new URL(id + '.html', listeningBase));
        if (!response.ok) throw new Error('這一回尚未發布，請核對回次。');
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        const source = page.querySelector('script#bank-data');
        const bank = source && JSON.parse(source.textContent);
        if (bank?.volume !== id || !/^[a-f0-9]{64}$/.test(bank.sourceSha256)
            || bank.questions?.length !== 18) throw new Error('這一回的題庫格式需要核對。');
        await setDoc(ref, {...data, version: bank.sourceSha256, keys: bank.questions.map(q => q.answer)});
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
    role = uid = null;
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
      $('account-state').textContent = role === 'parent' ? '家長帳號' : '學生帳號';
      $('gate').hidden = true;
      $('room').hidden = false;
      render();
      let loaded = 0;
      message('正在載入任務和獎勵。');
      for (const field of Object.keys(records)) {
        let first = true;
        listens.push(onSnapshot(collection(db, 'students', uid, field), snapshot => {
          if (revision !== authRevision) return;
          records[field] = Object.fromEntries(snapshot.docs.map(d => [d.id, d.data()]));
          if (first && ++loaded === Object.keys(records).length) message('');
          first = false;
          render();
        }, () => {
          if (revision === authRevision) message('暫時無法載入完整資料，請確認連線及家庭帳號權限。');
        }));
      }
    } catch (error) {
      if (revision === authRevision) $('login-message').textContent = error.message;
    }
  });
}
