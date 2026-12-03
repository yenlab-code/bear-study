import {baseMinutes, daysUntil, examDate, examSchedule, materials, phaseFor, planEnd, planStart, poster,
  reviewDates, shiftDay, source, speakingPrompt, weekNumber, weeks, weekStart} from './gezhi-plan.mjs?v=20261203-ticket';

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
const course = [
  ['0～10 分', '聽兩段平日錄音，選下週兩類問題'],
  ['10～25 分', '看一張文法表格，做 6～10 題'],
  ['25～40 分', '主題問答、看圖或作選擇，說明理由'],
  ['40～50 分', '換題、人物或時間，關稿重說'],
  ['50～60 分', '記評量，選兩個句型及 3～5 個常用搭配']
];

export function renderGezhi(container, {date, today, exam, records, editBook}) {
  const openTitles = new Set([...container.querySelectorAll('details[open]')].map(box => box.firstElementChild.textContent));
  const remaining = daysUntil(today, exam);
  const hero = el('section', '', 'panel gezhi-hero');
  const countdown = el('div', remaining > 0 ? '還有 ' + remaining + ' 天' : remaining === 0 ? '今天考試' : '考試日期已過', 'gezhi-count');
  const intro = el('div');
  intro.append(el('h2', '格致 116 雙語實驗班備考'),
    el('p', '目標場次 ' + exam + '｜五年級至六年級上學期'),
    el('p', phaseFor(date, exam) || ('備考起點 ' + planStart), 'muted'));
  hero.append(countdown, intro);

  const examInfo = details('考試時間與校方資訊',
    el('p', '以下為准考證確認的 2027/03/06（六）場次。首節 08:00 開始，請於 07:50 前到指定教室就位。'),
    table(['時間', '試程'], examSchedule),
    el('p', '攜帶准考證、2B 鉛筆、橡皮擦、原子筆和修正帶。教室與座號請看准考證。'),
    el('p', '11:00～12:30 為口說整體時段。個人口試時間、題型、形式、配分及錄取門檻仍待校方確認。'),
    el('p', '2026/12/28 晚間 7 點家長說明會。洽詢 02-2985-5892～4。'),
    link('校方招生頁', source), document.createTextNode(' · '), link('招生海報（試程以准考證為準）', poster));

  const roadmap = details('起點檢測與 13 週主題',
    el('p', '12/04～12/06 起點檢測。用五年級至六上資料記首次成績與時間。12/05 檢測 100 分鐘，另留休息 20 分鐘。未備齊教材可先用學校或補習班資料。'),
    el('p', '第 1～4 週補基礎，第 5～8 週限時與整合，第 9～11 週陌生題與補強，第 12～13 週減量。'),
    table(['週次', '數學', '口說與文法', '國語／英語'], weeks.map(([math, talk, grammar, read], i) => {
      const from = shiftDay(weekStart, i * 7);
      const through = i === 12 ? planEnd : shiftDay(from, 6);
      return [(i + 1) + ' · ' + from.slice(5) + '～' + through.slice(5), math, talk + '、' + grammar, read];
    })));
  const rhythm = details('每週時間與調整規則',
    el('p', '原標準週一至週日為 ' + baseMinutes.join('、') + ' 分鐘，共 550 分鐘。'),
    el('p', '計入每天原排整回英聽後，一般週為 80、50、90、55、50、160、170 分鐘，共 655 分鐘。週六檢討少 10 分鐘，另留兩次 10 分鐘休息；週日原課做過 20 分鐘口說可直接登記，課外自習減至 150 分鐘。'),
    el('p', '英聽預留約 20 分鐘，實際時間依模式及錯題量而定。短版另列 20 分鐘，可分段接續原排英聽；原訂期限及零用金照舊。'),
    el('p', '回家先留 20～30 分鐘休息、玩具及生活整理。21:50 檢查餘量，22:00 停止讀書，22:30 前就寢。21:30 後才有空可用短版。週日留 30 分鐘機動，超出就刪新題。'),
    el('p', '完成率低於 80% 或一週有兩晚讀超過 22:00，下週減量 20%。同類基礎題兩次低於 70%，改做 20 分鐘觀念；兩次達 85% 且能解釋，移 15～20 分鐘給邏輯或限時混合題。'),
    el('p', '英語短文超過約 5 個關鍵詞要查就先降低難度。相同口說錯誤一週後仍常出現，新搭配減半。每週回想 15～20 個實際用到的字，每天回想 5 個。'));

  const books = details('教材與頁碼',
    table(['教材', '用法及進度', ''], materials.map(([key, name, use, status, url]) => {
      const saved = records['book-' + key];
      const progress = [saved?.status || status, saved?.unit, saved?.pages || '頁碼待設定'].filter(Boolean).join('｜');
      return [url ? link(name, url) : name, use + '。' + progress, editBook ? button('編輯', () => editBook(key)) : ''];
    })), el('p', '依錯題選章，先試做再添購。教材屬備考建議。'));

  const topic = weeks[weekNumber(date) - 1] || weeks[0];
  const prompt = speakingPrompt(date);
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
    el('p', '本週主題 ' + topic[1] + '｜目標 ' + topic[2]),
    el('p', '15 分鐘流程：暖身 2、回答 4、修正 4、關稿重說 3、紀錄 2。熟悉題先說 30～45 秒，再練到 45～60 秒。'),
    el('p', '先回答再聽提示和訂正。第 4 週熟悉題能給理由，第 8 週說 45～60 秒並接受兩次追問，第 12 週換陌生題仍能組織回答。每兩週由成人陪練 8～10 分鐘。'),
    promptNode, copyRow,
    el('h3', '個人練習規準'),
    table(['項目', '0 分', '1 分', '2 分'], rubric),
    el('p', '五項皆評才有滿分 10 的總分。只有文字時評內容、文法與用字，聲音相關項目留空。可在當日口說卡填寫原句、修正句與重測目標。'));
  const sunday = details('週日原英文課',
    el('p', '這是替換原課的 60 分鐘模組。課時較短時保留口說與關稿重說，把文法移到原定課外英語時段。'),
    table(['時間', '活動'], course));
  const sections = [hero, examInfo, roadmap, talk, books, sunday, rhythm];
  for (const section of sections.slice(1)) section.open = openTitles.has(section.firstElementChild.textContent)
    || !container.childElementCount && section === talk;
  container.replaceChildren(...sections);
}

export function taskRecordText(log) {
  const minutes = log?.actualMinutes ?? '未紀錄';
  const first = log?.firstTotal == null ? '未紀錄' : log.firstCorrect + '／' + log.firstTotal;
  return '實際分鐘 ' + minutes + '｜首次答對 ' + first;
}

export function retestsOn(records, tasks, date) {
  const taskMap = new Map([...tasks.values()].flat().map(task => [task.id, task]));
  return Object.entries(records).flatMap(([id, log]) => {
    const task = taskMap.get(id);
    if (!task || log.cancelled) return [];
    if (log.speakingDate === date) return [{task, date, index: null}];
    if (!log.reviewDate) return [];
    const index = reviewDates(log.reviewDate).indexOf(date);
    return index < 0 ? [] : [{task, date, index}];
  });
}
