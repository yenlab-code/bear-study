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
const message = text => { $('room-message').textContent = text; };
$('date').textContent = today.replaceAll('-', '/');
$('week').textContent = from.slice(5).replace('-', '/') + '–' + shortDate(weekStart + 6 * 86400000).slice(5).replace('-', '/');
$('assign').elements.date.value = today;

function el(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function action(text, callback) {
  const button = el('button', text, 'quiet');
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    message('');
    try { await callback(); } catch (error) { message(error.message); }
    finally { button.disabled = false; }
  });
  return button;
}

function taskLine(task) {
  const state = records.progress[task.id];
  const entry = el('li');
  const text = el('div');
  text.append(el('strong', task.title));
  const complete = task.kind === 'study' ? !!records.studyProgress[task.id] : state?.earned > 0;
  let status = complete ? '已完成' : '待完成';
  if (task.kind === 'listening' && state) {
    status = state.earned ? '已完成 · ' + state.earned + ' 元'
      : '已答 ' + state.answers.length + '／18 題';
  }
  text.append(el('p', task.date.slice(5).replace('-', '/') + ' · ' + status, 'meta'));
  if (task.notes) text.append(el('p', task.notes));
  entry.append(text);
  if (role === 'student' && task.kind === 'listening') {
    const you = el('a', state?.earned === 3 ? '繼續訂正' : state?.earned === 5 ? '看練習結果' : state ? '繼續練習' : '開始英聽', 'action');
    const url = new URL(task.id + '.html', listeningBase);
    url.searchParams.set('bearStudy', '1');
    you.href = url.href;
    entry.append(you);
  } else if (role === 'student' && !complete) {
    entry.append(action('標記完成', () => setDoc(doc(db, 'students', uid, 'studyProgress', task.id),
      {completedAt: serverTimestamp()})));
  }
  return entry;
}

function list(id, items, placeholder, renderItem = taskLine) {
  $(id).replaceChildren(...(items.length ? items.map(renderItem) : [el('li', placeholder, 'meta')]));
}

function ledgerLine([volume, progress]) {
  const paid = records.payments[volume]?.amount || 0;
  const pending = progress.earned - paid;
  const row = el('li');
  const title = el('div');
  title.append(el('strong', records.tasks[volume]?.title || volume));
  title.append(el('p', '累計 ' + progress.earned + ' 元 · 已領 ' + paid + ' 元', 'meta'));
  row.append(title);
  if (pending > 0 && role === 'parent') {
    row.append(action('標記 ' + pending + ' 元已發放', async () => {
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
  }
  return row;
}

function render() {
  const tasks = Object.entries(records.tasks).map(([id, value]) => ({id, ...value}))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const inWeek = t => t.date >= from && t.date < until;
  const other = tasks.filter(t => !inWeek(t));
  list('today', tasks.filter(t => t.date === today), '今天沒有安排任務。');
  list('weekly', tasks.filter(t => inWeek(t) && t.date !== today), '本週其他日期尚無任務。');
  list('other', other, '');
  $('other-section').hidden = !other.length;
  const ledger = Object.entries(records.progress).filter(([, value]) => value.earned > 0);
  const earned = ledger.reduce((sum, [, value]) => sum + value.earned, 0);
  const paid = Object.values(records.payments).reduce((sum, value) => sum + value.amount, 0);
  $('paid').textContent = paid;
  $('unpaid').textContent = Math.max(0, earned - paid);
  list('ledger', ledger, '完成第一回英聽後，這裡會顯示獎勵紀錄。', ledgerLine);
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
    $('room').hidden = true;
    $('gate').hidden = false;
    $('logout').hidden = !user;
    $('login-message').textContent = '';
    message('');
    if (!user) return;
    try {
      const member = await getMembership(user.uid);
      if (revision !== authRevision) return;
      role = member?.role;
      uid = role === 'student' ? user.uid : role === 'parent' ? member.studentUid : null;
      if (!uid) throw new Error('這個帳號尚未加入讀書室，請通知家長。');
      $('parent-tools').hidden = role !== 'parent';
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
