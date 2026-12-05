import {materials, reviewDates, shiftDay, validDay} from './gezhi-plan.mjs?v=20261203-ticket';

const dialog = document.getElementById('gezhi-dialog');
const form = dialog.querySelector('form');
const title = dialog.querySelector('h2');
const body = document.getElementById('gezhi-dialog-fields');
const notice = document.getElementById('gezhi-dialog-status');
const submit = form.querySelector('button[type="submit"]');
let editing;
let generation = 0;

dialog.querySelector('button[type="button"]').addEventListener('click', () => dialog.close());

export function clearGezhiEditor() {
  generation++;
  editing = null;
  if (dialog.open) dialog.close();
  body.replaceChildren();
}

function show(heading, fields, values, save) {
  generation++;
  title.textContent = heading;
  body.innerHTML = fields;
  notice.textContent = '';
  submit.disabled = false;
  for (const field of body.querySelectorAll('[name]')) {
    if (field.type === 'checkbox') field.checked = Boolean(values[field.name]);
    else if (values[field.name] !== undefined) field.value = values[field.name];
  }
  editing = save;
  dialog.showModal();
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const original = generation;
  submit.disabled = true;
  notice.textContent = '正在儲存。';
  try {
    await editing(Object.fromEntries(new FormData(form)));
    if (original === generation) dialog.close();
  } catch (error) {
    if (original === generation) notice.textContent = error.message;
  } finally {
    if (original === generation) submit.disabled = false;
  }
});

const text = (name, label, max = 400) => '<label>' + label + '<textarea rows="2" name="' + name + '" maxlength="' + max + '"></textarea></label>';
const number = (name, label, min, max) => '<label>' + label + '<input name="' + name + '" type="number" min="' + min + '" max="' + max + '"></label>';
const checkbox = (name, label) => '<label class="gezhi-check"><input type="checkbox" name="' + name + '"> ' + label + '</label>';
const ratingLabels = {content: '內容', usage: '文法與用字', coherence: '連貫', interaction: '互動', clarity: '可理解度'};

export function openTaskEditor(task, save, {parent, exam, today}) {
  const log = task.log || {};
  const talk = task.key === 'talk' || task.key === 'tutor';
  const inClass = task.classOption || log.inClass;
  const lockedScore = log.firstTotal != null;
  const showRetests = !talk && !['review', 'mock', 'recap'].includes(task.key);
  const controls = '<fieldset><legend>家長調整排程</legend>'
    + '<label>延期日期<input name="scheduledDate" type="date"></label>'
    + (task.kind === 'curriculum' ? '' : checkbox('cancelled', '取消此任務'))
    + text('adjustReason', '調整原因', 200) + '</fieldset>';
  const first = lockedScore
    ? '<p>首次成績已保留。訂正結果請填在重測紀錄。</p>'
    : '<div class="inputs">' + number('firstCorrect', '首次答對題數', 0, 500) + number('firstTotal', '首次總題數', 1, 500) + '</div>';
  const speaking = '<fieldset><legend>口說紀錄</legend>'
    + text('original', '原句') + text('correction', '修正句')
    + text('goal1', '下次重測目標 1', 160) + text('goal2', '下次重測目標 2', 160)
    + '<label>換題重測日<input name="speakingDate" type="date"></label>'
    + '<div class="inputs">' + Object.entries(ratingLabels).map(([key, label]) => number(key, label + '（0～2）', 0, 2)).join('') + '</div>'
    + '<p class="muted">只有文字時，連貫、互動與可理解度留空。</p></fieldset>';
  const retests = showRetests ? '<fieldset><legend>錯題重測</legend>'
    + '<label>起算日<input type="date" name="reviewDate"></label><p class="muted">按起算日加 1、3、7 天安排重測。</p>'
    + [1, 3, 7].map((days, index) => text('retry' + index, '第 ' + days + ' 天結果', 200)).join('') + '</fieldset>' : '';
  const cause = '<label>失分原因<select name="cause"><option value="">未紀錄</option>'
    + ['概念', '讀題／建模', '執行失誤', '配速', '其他'].map(value => '<option>' + value + '</option>').join('') + '</select></label>';
  const allowed = task.canEdit !== false && (!task.excluded || log.cancelled && parent);
  const editable = (task.kind === 'curriculum' || task.date <= today) && allowed && !log.cancelled;
  const mayAdjust = parent && allowed && !log.completedAt;
  const records = checkbox('completed', '標記完成') + (inClass ? checkbox('inClass', '已在週日原英文課完成口說') : '')
    + number('actualMinutes', '實際用時（分鐘）', 0, 600) + (talk ? '' : first + cause)
    + text('notes', '訂正紀錄、不懂的地方或待請教題目') + (talk ? speaking : retests);
  show(task.title, (editable ? records : '') + (mayAdjust ? controls : ''), {
    ...log, completed: Boolean(log.completedAt)
  }, async values => {
    const patch = {};
    if (editable) {
      const paired = values.firstCorrect !== undefined &&
        (values.firstCorrect !== '' || values.firstTotal !== '');
      if (paired && (!values.firstCorrect || !values.firstTotal || Number(values.firstCorrect) > Number(values.firstTotal))) {
        throw new Error('請同時填寫首次答對題數與總題數，並確認答對題數未超過總題數。');
      }
      for (const key of ['actualMinutes', 'firstCorrect', 'firstTotal', ...Object.keys(ratingLabels)]) {
        if (values[key] !== undefined) patch[key] = values[key] === '' ? null : Number(values[key]);
      }
      for (const key of ['cause', 'notes', 'original', 'correction', 'goal1', 'goal2', 'speakingDate', 'reviewDate', 'retry0', 'retry1', 'retry2']) {
        if (values[key] !== undefined) patch[key] = values[key].trim() || null;
      }
      if ((patch.reviewDate && !validDay(patch.reviewDate)) || (patch.speakingDate && !validDay(patch.speakingDate))) {
        throw new Error('請核對重測日期。');
      }
      if (inClass) patch.inClass = Boolean(values.inClass);
    }
    if (mayAdjust) {
      const adjusted = values.scheduledDate || '';
      const cancelled = Boolean(values.cancelled);
      const reason = values.adjustReason.trim();
      if (adjusted && adjusted !== log.scheduledDate && (!validDay(adjusted) || adjusted < today || adjusted >= exam || adjusted <= task.originalDate)) {
        throw new Error('延期日期須晚於原訂日，且在考試日前。');
      }
      if ((adjusted || cancelled) && !reason) throw new Error('請填寫更改或取消原因。');
      Object.assign(patch, {scheduledDate: adjusted || null, cancelled, adjustReason: reason || null});
    }
    await save(task, patch, editable && (Boolean(values.completed) || patch.inClass));
  });
  if (mayAdjust) {
    const date = form.elements.scheduledDate;
    date.max = shiftDay(exam, -1);
  }
  if (editable && log.completedAt) form.elements.completed.disabled = true;
  if (editable && showRetests && log.reviewDate) {
    const dates = reviewDates(log.reviewDate);
    dates.forEach((date, index) => form.elements['retry' + index].parentNode.prepend(date + ' · '));
  }
}

export function openBookEditor(key, records, save) {
  const [, name, , status] = materials.find(row => row[0] === key);
  const fields = '<label>教材狀態<input name="status" maxlength="60" required></label>'
    + '<label>題本／單元<input name="unit" maxlength="120"></label><label>頁碼<input name="pages" maxlength="60"></label>';
  show(name, fields, records['book-' + key] || {status},
    values => save('book-' + key, Object.fromEntries(Object.entries(values).map(([field, value]) => [field, value.trim()]))));
}
