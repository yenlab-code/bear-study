export const version = 'gz116-v1';
export const planStart = '2026-12-04';
export const weekStart = '2026-12-07';
export const examDate = '2027-03-06';
export const planEnd = '2027-03-05';
export const listeningMinutes = 20;
export const mockDates = ['2027-01-30', '2027-02-13', '2027-02-27'];
export const source = 'https://www.gjsh.ntpc.edu.tw/ischool/publish_page/114/?cid=3327';
export const poster = 'https://www.gjsh.ntpc.edu.tw/ischool/wr/file/1/3327/6b861c52ff3f10ae00d8a92e6f57fb3b.jpg';
export const examSchedule = [
  ['08:00–08:50', '數學'],
  ['09:00–09:50', '數學邏輯性向測驗'],
  ['10:00–10:50', '英語筆試、英語聽力測驗、國語性向競賽（合計 50 分鐘）'],
  ['11:00–12:30', '英語口說（有填雙語實驗班志願者加考，地點為圖書館）']
];

const dayMs = 86400000;
const timeOf = date => Date.parse(date + 'T00:00:00Z');
export const shiftDay = (date, offset) => new Date(timeOf(date) + offset * dayMs).toISOString().slice(0, 10);
export const validDay = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
  && Number.isFinite(timeOf(date)) && shiftDay(date, 0) === date;
export const dayOfWeek = date => (new Date(timeOf(date)).getUTCDay() + 6) % 7;
export const mondayOf = date => shiftDay(date, -dayOfWeek(date));
export const daysUntil = (from, to) => Math.round((timeOf(to) - timeOf(from)) / dayMs);
export const weekNumber = date => date < weekStart || date > planEnd ? 0 : Math.floor(daysUntil(weekStart, date) / 7) + 1;

export const weeks = [
  ['小數、分數四則，單位與估算', '日常與學校生活', '現在式、回答後加理由', '國語主旨與原文證據'],
  ['因數、倍數、約分與通分', '人物與興趣', '代名詞、常用搭配', '國語細節'],
  ['比、比值與百分率', '我的學校', '問句、完整句', '英語短文'],
  ['周長、面積、體積與換算（含圓）', '過去的事', '過去式、事件順序', '國語推論、階段檢核'],
  ['時間、平均、多步驟問題', '我的計畫', '未來式、具體時間', '聽力時間與數量、分科限時'],
  ['應用題列式與圖解', '看圖說話', '進行式、位置', '圖文閱讀'],
  ['數列、規律與分類推理', '比較與選擇', '比較句、說明選擇理由', '國語觀點'],
  ['表格、條件整理與混合題', '喜好與選擇', '加理由、加例子', '第一次完整模擬'],
  ['補強錯誤最多的兩類', '追問與換句話說', '請求澄清、換簡單詞', '聽力轉折、重測'],
  ['基礎與邏輯交錯、配速', '角色任務與解決問題', '提出做法、說明理由', '第二次完整模擬'],
  ['未做題與到期錯題', '陌生主題', '同一能力換題、舉例', '陌生閱讀與重測'],
  ['最後完整模擬及檢討', '陌生問句', '停頓後組織回答、修正兩個問題', '聽力配速、減少新題'],
  ['高頻錯誤、基本題與估算', '短口說與作息', '舊句換情境、簡短回答', '考前短複習與聽力']
];

export function phaseFor(date, target = examDate) {
  if (date < planStart || date >= target || date > planEnd) return '';
  if (date < weekStart) return '起點檢測';
  if (daysUntil(date, target) <= 5) return '考前收尾';
  const week = weekNumber(date);
  return (week <= 4 ? '補基礎' : week <= 8 ? '限時與整合' : week <= 11 ? '陌生題與補強' : '減量複習') + ' · 第 ' + week + ' 週';
}

export const fixedClasses = [
  '安親班 20:00 下課', '安親班 20:30 下課', '安親班約 19:30～20:00 下課',
  '安親班 20:30 下課', '三重數學班約 20:30 下課',
  '數學課 10:00～12:00', '原有英文課與口說'
];

const descriptions = {
  math: ['數學', '數學練習', '基礎 6～10 題或推理 2～4 題。先暖身，再做題，訂正 1～2 題並寫出第一個出錯的步驟。應用題先找已知、要找的量及單位。'],
  reviewMath: ['數學', '數學錯題重測', '選 2 題到期錯題，遮住解答重做。區分概念、讀題／建模、執行失誤與配速。'],
  chinese: ['國語', '國語閱讀', '完成 1 篇題組，找出原文證據。訂正寫下自己選的理由、證據及下次注意。'],
  english: ['英語', '英語閱讀與文法', '完成 1 篇短文或 8～12 題，圈出文中依據。選一個文法重點，換新句使用。'],
  mix: ['國英', '國英綜合', '各做一組未做過的國語與英語題，分段計時，再圈出答案依據。英聽使用同一天原有回次。'],
  talk: ['口說', '英語口說', '回答 2 題並接受追問。先用三個英語關鍵詞組織回答、理由、小例子。挑兩個問題修正，關稿重說一題。'],
  review: ['檢討', '檢討與紀錄', '保留首次作答結果，挑待請教題，排 1、3、7 天重測；記下用時與口說兩個目標。'],
  mock: ['模擬', '完整模擬筆試', '建議 14:00 開始：基礎數學 50 分、休息 10 分、數學邏輯 50 分、休息 10 分、國英綜合 50 分。第三節用原排英聽，並留時間做紙筆與國語。共 170 分鐘含休息。']
};

const standard = [
  [['math', 30], ['talk', 15], ['chinese', 15]],
  [['listen', 15], ['talk', 15], ['reviewMath', 15]],
  [['math', 35], ['english', 20], ['talk', 15]],
  [['chinese', 20], ['listen', 10], ['talk', 15]],
  [['reviewMath', 15], ['talk', 10], ['review', 5]],
  [['math', 50], ['mix', 50], ['review', 35], ['talk', 15]],
  [['math', 50], ['chinese', 30], ['english', 25], ['talk', 20], ['review', 25]]
];
export const baseMinutes = standard.map(list => list.reduce((sum, [, minutes]) => sum + minutes, 0));

const diagnostics = {
  '2026-12-04': [
    ['talk', 10, '起點檢測｜英文口說', '熟悉題 2 題，各說 30～60 秒。保留原始錄音或摘要，留下兩個之後可重測的回答。'],
    ['listen', 10]
  ],
  '2026-12-05': [
    ['math', 30, '起點檢測｜基礎數學', '五年級至六上，做 15～20 題。記首次對題數及用時。'],
    ['logic', 30, '起點檢測｜數學邏輯', '做 6～8 題，標記不懂的地方。記首次對題數及用時。'],
    ['chinese', 20, '起點檢測｜國語閱讀', '做 2 篇。記首次對題數與原文證據。'],
    ['english', 20, '起點檢測｜英語短文與文法', '做短文和文法題，保留首次對題數與錯題。']
  ],
  '2026-12-06': [
    ['review', 50, '起點檢測｜核對與重做', '核對起點題，不看解答重做，選兩個口說目標及待請教題目。'],
    ['talk', 10, '起點檢測｜口說換題', '關稿換題短講，留下可重用的句子。']
  ]
};
const firstWeek = {
  '2026-12-07': {math: '分數、小數四則基礎 6～10 題。', talk: '回答兩題日常題。', chinese: '做 1 篇國語閱讀。'},
  '2026-12-08': {reviewMath: '重做週末數學錯題 2 題。', talk: '重說昨天兩句，再換一題。'},
  '2026-12-09': {math: '分數／小數 6～10 題。', english: '做 1 篇英語短文。', talk: '說一說學校生活。'},
  '2026-12-10': {chinese: '做 1 篇國語閱讀，畫出原文證據。', talk: '答完後接受一個追問。'},
  '2026-12-11': {reviewMath: '做 2 題到期數學錯題。', talk: '用舊句說一個新情境。', review: '填寫本日紀錄。'},
  '2026-12-13': {talk: '用原英文課選章並檢查錄音。已在原課完成 20 分鐘口說時，可直接登記。'}
};
const short = [['talk', 8], ['reviewMath', 10], ['review', 2]];
const final = [
  ['reviewMath', 20, '考前數學複習', '挑到期錯題及基本題，做完用估算或代回檢查。'],
  ['talk', 10, '考前短口說', '舊句換情境，回答一題。']
];
const eve = [['review', 0, '考前整理', '備妥准考證、2B 鉛筆、橡皮擦、原子筆及修正帶，依准考證安排交通，提前 10 分鐘到指定教室就位。整回英聽使用原有回次及進度。']];
const labels = {logic: ['數學', '數學邏輯', ''], ...descriptions};

export const taskId = (date, key) => 'task-' + version + '-' + date + '-' + key;

export function tasksFor(date, {exam = examDate, mode = 'standard', hasListening = false} = {}) {
  if (date < planStart || date > planEnd || date >= exam) return [];
  const weekday = dayOfWeek(date);
  const remaining = daysUntil(date, exam);
  const week = weeks[weekNumber(date) - 1] || weeks[0];
  const shiftedMocks = exam === '2027-03-01' ? [mockDates[0], mockDates[1], '2027-02-20'] : mockDates;
  const mockNumber = shiftedMocks.indexOf(date) + 1;
  let template = diagnostics[date];
  if (!template) {
    if (remaining === 1) template = eve;
    else if (remaining <= 5) template = hasListening ? [['reviewMath', 15, ...final[0].slice(2)], ['talk', 8, ...final[1].slice(2)]] : final;
    else if (mockNumber) template = [['mock', 150, '完整模擬第 ' + mockNumber + ' 次'], ['talk', 10, '模擬口說']];
    else if (mode === 'short') template = short;
    else if (weekday === 5 && hasListening) template = [['math', 50], ['mix', 50], ['review', 25], ['talk', 15]];
    else template = standard[weekday];
  }
  return template.filter(([key]) => key !== 'listen').map(([key, minutes, title, custom]) => {
    const [subject, name, guidance] = labels[key];
    const topic = {math: week[0], reviewMath: week[0], talk: week[1],
      chinese: week[3].startsWith('國語') ? week[3] : '', english: week[2]}[key];
    const description = custom || [firstWeek[date]?.[key], topic, guidance].filter(Boolean).join('｜');
    return {id: taskId(date, key), kind: 'gezhi', key, originalDate: date, date, minutes, subject, title: title || name,
      description, integratedListening: key === 'mock' && hasListening, classOption: key === 'talk' && weekday === 6 && minutes === 20};
  });
}

export function dayMinutes(tasks, listeningCount) {
  const included = listeningCount > 0 && tasks.some(task => task.integratedListening && !task.excluded);
  const self = tasks.reduce((sum, task) => sum + (task.excluded || task.log?.inClass ? 0 : task.minutes), 0);
  return self + (listeningCount - (included ? 1 : 0)) * listeningMinutes;
}

export function resolvePlan(records, listeningDates, exam = examDate) {
  const visible = new Map();
  const loggedDays = new Map();
  for (const [id, log] of Object.entries(records)) {
    if (!id.startsWith('task-' + version + '-') || !log.originalDate || !log.taskTitle) continue;
    const tasks = loggedDays.get(log.originalDate) || [];
    tasks.push({id, kind: 'gezhi', key: id.split('-').at(-1), date: log.originalDate, originalDate: log.originalDate,
      subject: log.taskSubject, title: log.taskTitle, description: log.taskDescription,
      minutes: log.plannedMinutes});
    loggedDays.set(log.originalDate, tasks);
  }
  const add = task => {
    const day = visible.get(task.date) || [];
    day.push(task);
    visible.set(task.date, day);
  };
  for (let date = planStart; date <= planEnd; date = shiftDay(date, 1)) {
    const prefs = records['day-' + date];
    const options = {exam: date < records.config?.changedOn ? records.config.priorExam : exam, hasListening: listeningDates.has(date)};
    const primary = tasksFor(date, {...options, mode: prefs?.mode});
    const alternative = tasksFor(date, {...options, mode: prefs?.mode === 'short' ? 'standard' : 'short'});
    const active = new Set(primary.map(task => task.id));
    const available = new Map(primary.map(task => [task.id, task]));
    for (const task of alternative) if (!available.has(task.id)) available.set(task.id, task);
    for (const logged of loggedDays.get(date) || []) {
      available.set(logged.id, {...available.get(logged.id), ...logged});
    }
    for (const task of available.values()) {
      const log = records[task.id];
      const changed = !active.has(task.id);
      if (changed && !log) continue;
      const moved = Boolean(log?.scheduledDate && log.scheduledDate !== date && !log.cancelled);
      const wasDone = Boolean(log?.completedAt);
      const details = {...task, ...(log?.plannedMinutes !== undefined ? {minutes: log.plannedMinutes} : {}), log};
      const outsidePlan = moved && log.scheduledDate >= exam && !wasDone;
      if (moved) {
        add({...details, excluded: true, status: '已改期至 ' + log.scheduledDate, canEdit: false});
        add({...details, date: log.scheduledDate, excluded: outsidePlan, status: outsidePlan ? '考後已取消' : undefined});
      } else {
        add({...details, excluded: Boolean(log?.cancelled || changed && !wasDone),
          status: log?.cancelled ? '已取消' : changed ? (wasDone ? '保留已完成紀錄' : '已由其他版本替換') : undefined});
      }
    }
  }
  return visible;
}

export const reviewDates = date => [1, 3, 7].map(days => shiftDay(date, days));

export function speakingPrompt(date) {
  const week = weeks[weekNumber(date) - 1] || weeks[0];
  return '請當我的國小英語口說教練，每次練 12～15 分鐘。\n'
    + '用清楚自然的英語，一次只問一題，等我答完才追問。不要先給答案或中文翻譯；停住時先給英語關鍵詞。\n'
    + '前半段讓我完成回答，後半段只挑 2 個重要的文法或用字問題，給簡短修正。請我關稿重說，再換一題。\n'
    + '最後整理原句、修正句和明天重測的 2 句。\n這週主題：' + week[1] + '。\n文法與口說目標：' + week[2] + '。';
}

export const materials = [
  ['math', '翰林《升私中．資優班入學攻略－數學》', '基礎與推理，按起點檢測選題', '待備齊', 'https://books.hanlin.com.tw/product/6730601'],
  ['eng', '翰林《升私中．資優班入學攻略－英語》', '閱讀、文法、聽力', '待備齊', 'https://books.hanlin.com.tw/product/6720601'],
  ['zh', '翰林《升私中．資優班入學攻略－國語》', '主旨、細節、推論、指代與圖表', '待備齊', 'https://books.hanlin.com.tw/product/6710601'],
  ['mock', '翰林《升國中勝戰模擬題本》', '1 月起限時整合，各科回次分配待核對', '待備齊', 'https://books.hanlin.com.tw/product/6760621'],
  ['feg', 'Fundamentals of English Grammar，第 5 版', '週日按錯誤選一張表格、6～10 題、說 3 個新句', '已有，尚未開始', 'https://www.pearson.com/en-nz/subject-catalog/p/fundamentals-of-english-grammar-sb-w-mel-international-edition/GPROG_A103000159134_learnernz-availability'],
  ['idioms', 'Idioms and Phrasal Verbs—Intermediate', '每週最多 3～5 個常用搭配；版本待確認', '已有，尚未開始'],
  ['faf', 'Family and Friends 第 6 冊', '沿用安親班每週兩堂的進度', '課堂使用'],
  ['cambridge', 'Cambridge A2 Key for Schools 官方資源', '練習口說、聽力及閱讀，試做後調難度', '免費補充', 'https://www.cambridgeenglish.org/exams-and-tests/qualifications/key/preparation/']
];
