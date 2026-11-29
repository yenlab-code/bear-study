import {auth, db, getMembership} from './firebase.js';
import {doc, getDocFromServer, runTransaction, serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {applyProgress} from './progress.mjs';

const waitFor = (promise, ms) => {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Read timeout')), ms);
  })]).finally(() => clearTimeout(timer));
};

export async function connectPlayer(bank, onStatus) {
  if (!auth) throw new Error('讀書室尚未完成雲端設定。');
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) throw new Error('請先登入讀書室，再從任務開啟本回。');
  const uid = user.uid;
  const prefix = 'bear-study:' + uid + ':' + bank.volume + ':';
  const storage = window.localStorage;
  const read = key => JSON.parse(storage.getItem(prefix + key) || 'null');
  const write = (key, value) => storage.setItem(prefix + key, JSON.stringify(value));
  const taskRef = doc(db, 'students', uid, 'tasks', bank.volume);
  const progressRef = doc(db, 'students', uid, 'progress', bank.volume);
  let base, task;
  try {
    const [membership, assignment, progress] = await waitFor(
      Promise.all([getMembership(uid), getDocFromServer(taskRef), getDocFromServer(progressRef)]), 4500);
    if (membership?.role !== 'student' || !assignment.exists()) {
      throw new Error('此回尚未指派給這個學生帳號。');
    }
    if (assignment.data().version !== bank.sourceSha256) {
      throw new Error('指派的題目版本與網站不同，請讓家長核對。');
    }
    task = assignment.data();
    base = progress.data() || null;
    write('checkpoint', {task, base});
  } catch (error) {
    const cached = read('checkpoint');
    if (!['unavailable', 'deadline-exceeded'].includes(error.code)
        && error.message !== 'Read timeout' && navigator.onLine) throw error;
    if (cached?.task.version !== bank.sourceSha256) throw new Error('請先連線開啟本回，才能離線繼續。');
    ({task, base} = cached);
  }
  let active = null;
  let retryTimer;
  let conflicted = false;
  const queue = () => Object.keys(storage).filter(key => key.startsWith(prefix + 'pending:'))
    .map(key => ({key, event: JSON.parse(storage.getItem(key) || 'null')}))
    .filter(item => item.event)
    .sort((a, b) => a.event.sequence - b.event.sequence);
  const recover = () => queue().reduce((state, item) => applyProgress(state, item.event, task) || state, base);

  function flush() {
    if (auth.currentUser?.uid !== uid || conflicted) return Promise.resolve();
    if (active) return active;
    active = (async () => {
      let item;
      while ((item = queue()[0])) {
        onStatus({kind: 'pending', state: recover()});
        let accepted;
        try {
          accepted = await runTransaction(db, async tx => {
            const snapshot = await tx.get(progressRef);
            if (auth.currentUser?.uid !== uid) return {signedOut: true};
            const current = snapshot.data() || null;
            const next = applyProgress(current, item.event, task);
            if (!next) return {state: current, conflict: true};
            if (next !== current) {
              const saved = {...next, updatedAt: serverTimestamp()};
              if ((current?.earned || 0) === 0 && next.earned >= 3) saved.firstCompletedAt = serverTimestamp();
              if ((current?.earned || 0) < 5 && next.earned === 5) saved.completedAt = serverTimestamp();
              tx.set(progressRef, saved);
            }
            return {state: next, conflict: false};
          });
        } catch (error) {
          if (error.code === 'permission-denied') {
            onStatus({kind: 'denied', state: base});
            return;
          }
          onStatus({kind: 'offline', state: recover()});
          clearTimeout(retryTimer);
          if (navigator.onLine) retryTimer = setTimeout(() => void flush(), 5000);
          return;
        }
        if (accepted.signedOut) return;
        base = accepted.state;
        write('checkpoint', {task, base});
        if (accepted.conflict) {
          for (const pending of queue()) {
            if (pending.event.attempt === item.event.attempt) {
              write('conflict:' + pending.key.slice((prefix + 'pending:').length), pending.event);
              storage.removeItem(pending.key);
            }
          }
          conflicted = true;
          onStatus({kind: 'conflict', state: base});
          return;
        }
        storage.removeItem(item.key);
      }
      onStatus({kind: 'synced', state: base});
    })().finally(() => {
      active = null;
    });
    return active;
  }

  function enqueue(event) {
    if (conflicted || auth.currentUser?.uid !== uid) throw new Error('請重新開啟本回以載入目前進度。');
    const current = recover();
    const sequence = Math.max(Date.now() * 1000, (queue().at(-1)?.event.sequence || 0) + 1);
    const next = applyProgress(current, event, task);
    if (!next) throw new Error('進度已變更，請重新開啟本回。');
    write('pending:' + crypto.randomUUID(), {...event, sequence});
    onStatus({kind: 'pending', state: next});
    void flush();
    return next;
  }

  window.addEventListener('online', () => void flush());
  window.addEventListener('pageshow', () => void flush());
  if (queue().length) void flush();
  else onStatus({kind: 'synced', state: base});
  return {
    state: recover,
    start(mode) {
      const prior = recover();
      return enqueue({
        kind: 'start', version: task.version, mode, attempt: crypto.randomUUID(),
        previous: prior?.attempt ?? null, position: prior?.answers.length ?? 0
      });
    },
    answer(kind, attempt, position, letter) {
      return enqueue({kind, attempt, position, letter, version: task.version});
    }
  };
}
