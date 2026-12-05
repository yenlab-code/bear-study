import {materials, shiftDay, validDay} from './gezhi-plan.mjs?v=20261203-ticket';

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

export function openScheduleEditor(task, save, {exam, today}) {
  const fields = '<label>延期日期<input name="scheduledDate" type="date"></label>'
    + '<label>調整原因<textarea name="adjustReason" rows="2" maxlength="200"></textarea></label>';
  show('調整到期日｜' + task.title, fields, task.log || {}, async values => {
    const date = values.scheduledDate;
    const reason = values.adjustReason.trim();
    if (date && date !== task.log?.scheduledDate
        && (!validDay(date) || date < today || date >= exam || date <= task.originalDate)) {
      throw new Error('延期日期須晚於原訂日，且在考試日前。');
    }
    if (date && !reason) throw new Error('請填寫調整原因。');
    await save(task, {scheduledDate: date || null, adjustReason: reason || null});
  });
  form.elements.scheduledDate.max = shiftDay(exam, -1);
}

export function openBookEditor(key, records, save) {
  const [, name, , status] = materials.find(row => row[0] === key);
  const fields = '<label>教材狀態<input name="status" maxlength="60" required></label>'
    + '<label>題本／單元<input name="unit" maxlength="120"></label><label>頁碼<input name="pages" maxlength="60"></label>';
  show(name, fields, records['book-' + key] || {status},
    values => save('book-' + key, Object.fromEntries(Object.entries(values).map(([field, value]) => [field, value.trim()]))));
}
