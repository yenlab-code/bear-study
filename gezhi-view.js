import {examSchedule, materials, poster, reviewDates, shiftDay, source, speakingPrompt, validDay,
  weekNumber, weeks, weekStart} from './gezhi-plan.mjs?v=20261203-ticket';
import {curriculum, curriculumStart, formatPages, subjects} from './gezhi-curriculum.mjs?v=20261206-curriculum';
import {studyCompletedOn} from './rewards.mjs?v=20261206-simple-check';

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(title, url) {
  const node = el('a', title);
  node.href = url;
  return node;
}

function table(headers, rows) {
  const wrap = el('div', '', 'tablewrap');
  const content = el('table');
  const head = content.createTHead().insertRow();
  for (const label of headers) {
    const cell = el('th', label);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = content.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const cell of row) {
      const td = tr.insertCell();
      td.append(cell);
    }
  }
  wrap.append(content);
  return wrap;
}

function details(title, ...children) {
  const box = el('details', '', 'panel gezhi-details');
  box.append(el('summary', title), ...children);
  return box;
}

function button(text, callback) {
  const control = el('button', text);
  control.type = 'button';
  control.addEventListener('click', callback);
  return control;
}

const rubric = [
  ['內容', '未回應', '相關但缺細節', '切題，有理由／例子'],
  ['文法與用字', '常妨礙理解', '聽得懂，仍有重複錯誤', '當週目標多數正確'],
  ['連貫', '以單字或片段為主', '可連幾句，需提示', '能連說並自我修正'],
  ['互動', '追問難回應', '需要重述或關鍵詞', '能互動並請求澄清'],
  ['可理解度', '常聽不清楚', '多數可懂', '清楚，速度合適']
];
function savedTask(log) {
  const row = el('li', '', 'card');
  const completedOn = studyCompletedOn(log);
  const status = log.cancelled ? '已取消' : completedOn ? '已完成 ' + completedOn : '已填寫紀錄';
  row.append(el('h3', log.taskTitle), el('p', '原訂 ' + log.originalDate + '｜' + status, 'muted'));
  const fields = [
    ['調整日期', log.scheduledDate], ['調整原因', log.adjustReason],
    ['實際分鐘', log.actualMinutes], ['首次答對', log.firstTotal == null ? null : log.firstCorrect + '／' + log.firstTotal],
    ['失分原因', log.cause], ['待請教或訂正', log.notes], ['口說原句', log.original], ['口說修正句', log.correction],
    ['重測目標 1', log.goal1], ['重測目標 2', log.goal2], ['口說重測日', log.speakingDate],
    ...rubric.map(([label], index) => [label + '評量', log[['content', 'usage', 'coherence', 'interaction', 'clarity'][index]]])
  ];
  if (log.reviewDate) fields.push(['重測起算日', log.reviewDate]);
  const dates = validDay(log.reviewDate) ? reviewDates(log.reviewDate) : [];
  for (let i = 0; i < 3; i++) {
    const label = '第 ' + [1, 3, 7][i] + ' 天重測';
    const result = log['retry' + i];
    if (dates[i] || result) fields.push([label, [dates[i], result].filter(Boolean).join('｜')]);
  }
  for (const [label, value] of fields) {
    if (value !== undefined && value !== null && value !== '') row.append(el('p', label + '｜' + value, 'study-record-value'));
  }
  return row;
}

function studyHistory(records) {
  const entries = Object.entries(records);
  const logs = entries.filter(([id, log]) => id.startsWith('task-') && log.taskTitle && log.originalDate)
    .map(([, log]) => log).sort((a, b) => b.originalDate.localeCompare(a.originalDate) || a.taskTitle.localeCompare(b.taskTitle));
  const late = entries.filter(([id, log]) => id.startsWith('day-') && log.late).map(([id]) => id.slice(4)).sort().reverse();
  if (!logs.length && !late.length) return details('已儲存的備考紀錄', el('p', '目前沒有已儲存的備考紀錄。'));
  const section = details('已儲存的備考紀錄');
  if (logs.length) {
    const list = el('ul', '', 'task-list study-history');
    list.append(...logs.map(savedTask));
    section.append(list);
  }
  if (late.length) section.append(el('p', '讀書超過 22:00 的日期｜' + late.join('、')));
  return section;
}

export function renderGezhi(container, {today, exam, records, editBook}) {
  const firstRender = !container.childElementCount;
  const openTitles = new Set([...container.querySelectorAll('details[open]')].map(box => box.firstElementChild.textContent));
  const hero = el('section', '', 'panel');
  hero.append(el('h2', '格致 116 雙語實驗班備考'),
    el('p', '目標場次 ' + exam + '｜五年級至六年級上學期'),
    el('p', '12/6 起步，2/28 前讀完四本參考書及題目。3/1～3/5 補漏、重做錯題和練短口說。'));

  const examInfo = details('考試時間與校方資訊',
    el('p', '以下為准考證確認的 2027/03/06（六）場次。首節 08:00 開始，請於 07:50 前到指定教室就位。'),
    table(['時間', '試程'], examSchedule),
    el('p', '攜帶准考證、2B 鉛筆、橡皮擦、原子筆和修正帶。教室與座號請看准考證。'),
    el('p', '11:00～12:30 為口說整體時段。個人口試時間、題型、形式、配分及錄取門檻仍待校方確認。'),
    el('p', '2026/12/28 晚間 7 點家長說明會。洽詢 02-2985-5892～4。'),
    link('校方招生頁', source), document.createTextNode(' · '), link('招生海報（試程以准考證為準）', poster));

  const dateLabel = date => date.slice(5).split('-').map(Number).join('/');
  const roadmap = details('四科每週進度',
    el('p', '以下使用 PDF 頁碼。當日任務會列出該次頁碼及完成要求。第一週記下作答和訂正的用時，供家長調整後續時段。'),
    table(['日期', ...Object.values(subjects)], [
      [dateLabel(curriculumStart), 'p.2–3', 'p.4–7', '—', '—'],
      ...curriculum.map((week, i) => [dateLabel(shiftDay(weekStart, i * 7)) + '～' + dateLabel(shiftDay(weekStart, i * 7 + 6)),
        ...week.map(ranges => formatPages(ranges) || '機動補題與重做')])
    ]),
    el('p', '2/27 模擬數學與數學邏輯各 50 分鐘，2/28 練英語、英聽與國語合卷 50 分鐘。'),
    el('p', '3/1～3/5 複習錯題、口說和應試準備。Anki 卡片準備好後再加入每日複習。'));

  const books = details('教材與頁碼',
    table(['教材', '範圍', ''], [...materials.filter(([key]) => ['math', 'eng', 'zh'].includes(key)).map(([key, name, , , url]) => {
      const saved = records['book-' + key];
      const scope = {math: '168 頁，含學前卷及模擬卷', eng: '208 頁，含學前卷、閱讀攻略及書末聽力',
        zh: '206 頁，含學前卷及 5 回模擬卷'}[key];
      return [url ? link(name, url) : name, [scope, saved?.unit, saved?.pages].filter(Boolean).join('｜'),
        editBook ? button('編輯', () => editBook(key)) : ''];
    }), ['《升國中智力性向測驗》', '62 頁，含各題型、國數能力卷及綜合模擬', '']]),
    el('p', '每本的解答別冊隨當天練習使用。'));

  const topic = weeks[weekNumber(today) - 1] || weeks[0];
  const prompt = speakingPrompt(today);
  const promptNode = el('textarea', '', 'gezhi-prompt');
  promptNode.value = prompt;
  promptNode.readOnly = true;
  promptNode.rows = 6;
  promptNode.setAttribute('aria-label', '口說陪練指令');
  const result = el('span', '', 'status');
  result.setAttribute('role', 'status');
  const copy = button('複製口說陪練指令', async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      result.textContent = '已複製。';
    } catch {
      promptNode.focus();
      promptNode.select();
      result.textContent = '已選取指令，可手動複製。';
    }
  });
  const copyRow = el('div', '', 'completion-row');
  copyRow.append(copy, result);
  const talk = details('英語口說練習與評量',
    el('p', '練習示例 ' + topic[1] + '｜目標 ' + topic[2]),
    el('p', '15 分鐘流程：暖身 2、回答 4、修正 4、關稿重說 3、紀錄 2。熟悉題先說 30～45 秒，再練到 45～60 秒。'),
    el('p', '先回答再聽提示和訂正。從熟悉題加理由開始，再練延長回答、接受追問及換陌生題。'),
    promptNode, copyRow,
    el('h3', '個人練習規準'),
    table(['項目', '0 分', '1 分', '2 分'], rubric),
    el('p', '五項皆評才有滿分 10 的總分。只有文字時評內容、文法與用字，聲音相關項目留空。'));
  const routine = details('每週讀書時段',
    el('p', '每日網站英聽預留 30～45 分鐘，含錯題重練。平日最晚 22:00 收書，22:30 前就寢。週六課外 3 小時含英聽及休息。'),
    el('p', '週日和家長上英文課 4 小時，使用家長自備的口說教材和文法書。課外另做網站英聽、英語參考書 35～45 分鐘，並留最多 60 分鐘給數學、國語或性向。'),
    el('p', '12/6 只做原排英聽和起點檢測。春節 2/4～2/10 的新進度減量。'));
  const sections = [hero, roadmap, routine, examInfo, books, studyHistory(records), talk];
  for (const section of sections.slice(1)) section.open = openTitles.has(section.firstElementChild.textContent)
    || (firstRender && section === roadmap);
  container.replaceChildren(...sections);
}
