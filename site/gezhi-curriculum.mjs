import {daysUntil, examDate, planEnd, shiftDay, taskId, weekStart} from './gezhi-plan.mjs?v=20261203-ticket';

export const curriculumStart = '2026-12-06';
export const lastBookDay = '2027-02-28';

export const subjects = {
  english: '英語', math: '數學', chinese: '國語', aptitude: '智力性向測驗'
};

export const formatPages = ranges => ranges.map(([first, last]) =>
  'p.' + first + (last === first ? '' : '–' + last)).join('、');

export function examCountdown(today, exam = examDate) {
  const days = daysUntil(today, exam);
  return {days, weeks: Math.floor(Math.max(days, 0) / 7), extraDays: Math.max(days, 0) % 7};
}

const guidance = {
  english: '先讀本段重點或獨立作答，再核對答案並重做錯題。',
  math: '讀例題、獨立列式，完成這段練習。訂正時找出第一個出錯的步驟。',
  chinese: '閱讀題先讀完題組，圈出原文依據，再訂正猜題和錯題。',
  aptitude: '先獨立做題，再核對答案。說出規律或判斷依據後重做錯題。'
};

// [unit name, first page, first page of 精熟篇]. Each session completes the named sections.
const mathUnits = [
  ['整數四則', 8, 11], ['因數與倍數', 15, 19],
  ['四邊形', 23, 27], ['三角形與多邊形', 31, 34],
  ['百分率', 38, 41], ['長度、重量、容量與時間', 45, 48],
  ['最大公因數與最小公倍數', 52, 56], ['分數', 60, 63],
  ['小數與概數', 67, 70], ['數列', 74, 77],
  ['圓與扇形', 81, 84], ['立體圖形的特性', 88, 92],
  ['體積與容積', 96, 99], ['比和比值', 103, 107],
  ['速率（一）', 111, 114], ['速率（二）', 118, 121],
  ['應用問題（一）', 125, 128], ['應用問題（二）', 132, 136],
  ['統計圖表、平均數與眾數', 140, 144], ['排列組合與機率', 148, 152],
  ['代數', 156, 159]
];
const mathMockStart = 163;

// [first page, 文法句型, 會考暖身操, last page, shared heading pages].
const englishUnits = [
  [13, 17, 21, 26, ['grammar', 'practice']],
  [27, 32, 38, 42],
  [43, 47, 53, 59, ['practice']],
  [62, 66, 71, 77, ['grammar', 'practice']],
  [78, 82, 88, 93],
  [94, 98, 104, 110, ['grammar', 'practice']],
  [113, 118, 123, 128],
  [129, 134, 139, 143],
  [144, 148, 153, 158],
  [161, 165, 169, 174, ['practice']],
  [175, 178, 183, 188, ['grammar', 'practice']]
];

// Weeks start on Monday. Entries are [weekday, minutes, first, last, title, startAt?, endBefore?].
// When two sections share a page, both sessions show the heading where the work changes hands.
const chineseWeeks = [
  [[3, 45, 2, 8, '學前檢測卷'], [4, 20, 11, 13, '第 1 單元字形｜重點整理'], [5, 30, 14, 19, '第 1 單元字形｜練習及暖身題']],
  [[3, 40, 20, 27, '第 2 單元｜字音傳聲筒'], [5, 40, 28, 35, '第 3 單元｜字義即時通']],
  [[3, 25, 36, 39, '第 4 單元｜形音義總匯'], [4, 25, 40, 43, '第 5 單元語詞｜重點整理', '', '小試身手基礎題'],
    [5, 30, 43, 48, '第 5 單元語詞｜基礎題與精熟題', '小試身手基礎題'], [6, 20, 49, 52, '第 5 單元語詞｜資優題與暖身題']],
  [[1, 30, 53, 58, '第 6 單元成語｜重點整理'], [3, 30, 59, 63, '第 6 單元成語｜基礎題第 1～8 題型'],
    [5, 35, 64, 68, '第 6 單元成語｜基礎題第 9～13 題型與精熟題', '', '高手過招資優題'],
    [6, 20, 68, 72, '第 6 單元成語｜資優題與暖身題', '高手過招資優題']],
  [[1, 35, 73, 80, '第 7 單元語詞與成語｜重點整理', '', '小試身手基礎題'],
    [3, 30, 80, 84, '第 7 單元語詞與成語｜基礎題', '小試身手基礎題', '步步高升精熟題'],
    [5, 35, 84, 89, '第 7 單元語詞與成語｜精熟題與資優題', '步步高升精熟題'], [6, 20, 90, 92, '第 7 單元語詞與成語｜暖身題']],
  [[1, 25, 93, 96, '第 8 單元語文常識｜工具書與標點'], [3, 35, 97, 102, '第 8 單元語文常識｜六書、字體與基礎題'],
    [5, 30, 103, 107, '第 8 單元語文常識｜精熟、資優與特有題'], [6, 20, 108, 111, '第 8 單元語文常識｜暖身題']],
  [[1, 25, 112, 116, '第 9 單元語文常識｜干支、詞性與句型', '', '肆、書信、柬帖、便條、啟事簡介'],
    [3, 30, 116, 121, '第 9 單元語文常識｜應用文', '肆、書信、柬帖、便條、啟事簡介'],
    [5, 25, 122, 125, '第 9 單元語文常識｜常用修辭法'], [6, 20, 126, 128, '第 9 單元語文常識｜基礎題', '', '步步高升精熟題']],
  [[3, 35, 128, 133, '第 9 單元語文常識｜精熟題', '步步高升精熟題', '高手過招資優題'],
    [5, 30, 133, 137, '第 9 單元語文常識｜資優題與特有題', '高手過招資優題'], [6, 25, 138, 143, '第 9 單元語文常識｜暖身題及百聞不如一試']],
  [[1, 25, 144, 148, '第 10 單元詩文與國學｜重點整理']],
  [[3, 30, 149, 152, '第 10 單元詩文與國學｜基礎題與精熟題', '', '高手過招資優題'],
    [5, 35, 152, 157, '第 10 單元詩文與國學｜資優題', '高手過招資優題'],
    [6, 25, 158, 161, '第 10 單元詩文與國學｜特有題與暖身題']],
  [[0, 25, 162, 165, '第 11 單元閱讀｜重點、基礎題與精熟題'], [3, 25, 166, 169, '第 11 單元閱讀｜資優題組與特有題'],
    [5, 35, 170, 175, '第 11 單元閱讀｜暖身題及百聞不如一試'], [6, 25, 176, 179, '模擬試題第 1 回']],
  [[0, 30, 180, 184, '模擬試題第 2 回'], [2, 30, 185, 189, '模擬試題第 3 回'],
    [3, 40, 190, 196, '模擬試題第 4 回'], [4, 35, 197, 204, '模擬試題第 5 回｜題型一（選擇題）', '', '題型二（題組）']]
];

const aptitudeWeeks = [
  [[4, 25, 13, 15, '第 7～8 回｜歸納、類比', '第 7 回 歸納測驗'], [6, 20, 16, 17, '第 9 回｜數學能力']],
  [[4, 25, 18, 22, '第 10～11 回｜圖形比對、移轉辨認', '', '第 12 回 圖形刪異測驗'],
    [6, 15, 22, 24, '第 12 回｜圖形刪異', '第 12 回 圖形刪異測驗', '第 13 回 紙板摺合測驗']],
  [[4, 25, 24, 27, '第 13～14 回｜紙板摺合、積木', '第 13 回 紙板摺合測驗']],
  [[4, 30, 3, 8, '第 1～3 回｜字形、字音、字詞義', '', '第 4 回 選字詞測驗']],
  [[4, 30, 8, 13, '第 4～6 回｜選字詞、語文常識、閱讀', '第 4 回 選字詞測驗', '第 7 回 歸納測驗']],
  [[2, 25, 42, 45, '數學科標準能力第 1 回', '', '第 2 回'], [4, 25, 28, 31, '國語科標準能力第 1 回', '', '第 2 回']],
  [[0, 25, 45, 47, '數學科標準能力第 2 回', '第 2 回', '第 3 回'], [4, 30, 31, 34, '國語科標準能力第 2 回', '第 2 回']],
  [[2, 25, 47, 50, '數學科標準能力第 3 回', '第 3 回', '第 4 回'], [4, 30, 35, 38, '國語科標準能力第 3 回', '', '第 4 回']],
  [],
  [[4, 30, 38, 41, '國語科標準能力第 4 回', '第 4 回']],
  [[1, 30, 50, 53, '數學科標準能力第 4 回', '第 4 回'], [4, 45, 54, 57, '綜合模擬測驗 I']],
  []
];

const makeTask = (date, key, subject, title, minutes, description, extra = {}) => ({
  id: taskId(date, key), kind: 'curriculum', key, originalDate: date, date, subject, title, minutes, description, ...extra
});

function bookTask(date, key, ranges, minutes, title, {startAt, endBefore, instructions, duration} = {}) {
  const subject = subjects[key];
  const audio = key === 'english' && ranges.some(([, last]) => last >= 205)
    ? ' 使用書末該回 QR 音檔，做完後訂正。' : '';
  const boundary = [
    startAt && '從 p.' + ranges[0][0] + '「' + startAt + '」開始。',
    endBefore && '做到 p.' + ranges.at(-1)[1] + '「' + endBefore + '」前。'
  ].filter(Boolean).join('');
  return makeTask(date, 'book' + key, subject, title, minutes,
    'PDF ' + formatPages(ranges) + '。' + boundary + (instructions || guidance[key]) + audio,
    {bookPages: {[key]: ranges}, bookBoundaries: {[key]: {startAt, endBefore}}, duration});
}

function mathWeek(monday, index) {
  const firstUnit = index < 8 ? index * 2 : [16, 17, 18, 20][index - 8];
  const unitCount = index < 8 || index === 10 ? 2 : 1;
  const meetings = index === 9 ? [[5, 45], [6, 35]] : [[0, 40], [2, 45], [5, 45], [6, 35]];
  return mathUnits.slice(firstUnit, firstUnit + unitCount).flatMap(([unit, first, advanced], offset) => {
    const number = firstUnit + offset;
    const last = (mathUnits[number + 1]?.[1] ?? mathMockStart) - 1;
    const title = '數學第 ' + (number + 1) + ' 單元｜' + unit;
    const [intro, practice] = meetings.slice(offset * 2, offset * 2 + 2);
    return [
      bookTask(shiftDay(monday, intro[0]), 'math', [[first, advanced - 1]], intro[1], title + '（重點與基礎篇）'),
      bookTask(shiftDay(monday, practice[0]), 'math', [[advanced, last]], practice[1], title + '（精熟篇與資優素養篇）',
        {instructions: '先完成精熟篇並訂正，再做資優素養篇。需要休息時停在兩篇交界。'})
    ];
  });
}

function englishWeek(monday, index) {
  const [first, grammar, practice, last, shared = []] = englishUnits[index];
  const title = '英語第 ' + (index + 1) + ' 單元｜';
  const shareGrammar = shared.includes('grammar');
  const sharePractice = shared.includes('practice');
  const reading = {2: [60, 61], 5: [111, 112]}[index];
  const review = reading ? [[practice, last], reading] : [[practice, last]];
  const vocabDay = index === 9 ? 3 : 1;
  const lessons = [
    bookTask(shiftDay(monday, vocabDay), 'english', [[first, shareGrammar ? grammar : grammar - 1]], 30, title + '單字與片語',
      {endBefore: shareGrammar ? '文法句型' : undefined}),
    bookTask(shiftDay(monday, 5), 'english', [[grammar, sharePractice ? practice : practice - 1]], 40, title + '文法句型與練習',
      {startAt: shareGrammar ? '文法句型' : undefined, endBefore: sharePractice ? '會考暖身操' : undefined}),
    bookTask(shiftDay(monday, 6), 'english', review, 40, title + '暖身操與單元評量' + (reading ? '，接閱讀解題攻略' : ''),
      {startAt: sharePractice ? '會考暖身操' : undefined, duration: '35～45 分鐘'})
  ];
  if (index === 9) {
    lessons.unshift(bookTask(shiftDay(monday, 1), 'english', [[159, 160]], 15, '英語閱讀解題攻略 3｜畫線字詞的涵義'));
  }
  return lessons;
}

function bookWeek(monday, key, entries) {
  return entries.map(([day, minutes, first, last, title, startAt, endBefore]) =>
    bookTask(shiftDay(monday, day), key, [[first, last]], minutes, subjects[key] + '｜' + title,
      {startAt: startAt || undefined, endBefore}));
}

function mockWeek(monday) {
  const task = (day, ...args) => bookTask(shiftDay(monday, day), ...args);
  return [
    task(1, 'english', [[189, 196]], 45, '英語模擬試題第 1 回', {instructions: '同一回一次作答，記下耗時和首次成績。'}),
    task(3, 'english', [[197, 198]], 20, '英語模擬試題第 2 回｜詞彙與文法'),
    task(4, 'english', [[205, 206]], 15, '英語書末聽力練習第 1 回', {instructions: '完成整回。'}),
    task(5, 'math', [[mathMockStart, 168]], 50, '模擬第一節｜數學', {instructions: '整回限時 50 分鐘，保留首次成績，做完核對。'}),
    task(5, 'aptitude', [[58, 61]], 50, '模擬第二節｜數學邏輯性向', {instructions: '第一節後休息 10 分鐘，再限時 50 分鐘做完綜合模擬測驗 II。'}),
    makeTask(shiftDay(monday, 6), 'combined', '英語／國語', '模擬第三節｜英語、英聽與國語合卷', 50,
      '英語用模擬第 2 回的克漏字與閱讀（PDF p.199–204），英聽用書末第 2 回 QR 音檔（p.207–208）。國語從模擬第 5 回 p.204「題型二（題組）」起做到 p.206。限時 50 分鐘時以整個題組為作答單位，今天完成餘題並訂正。',
      {bookPages: {english: [[199, 204], [207, 208]], chinese: [[204, 206]]},
        bookBoundaries: {chinese: {startAt: '題型二（題組）'}}, duration: '限時 50 分鐘，餘題另做'})
  ];
}

function buildSchedule() {
  const schedule = [
    bookTask(curriculumStart, 'math', [[4, 7]], 50, '起點檢測｜數學學前卷',
      {instructions: '先獨立作答，再核對，圈出不會的題目。時間到時記下做完的題號。', duration: '45～55 分鐘'}),
    bookTask(curriculumStart, 'english', [[2, 9]], 50, '起點檢測｜英語學前卷',
      {instructions: '完成全卷後核對答案，記下用時和拿不準的題目。', duration: '45～55 分鐘'})
  ];
  for (const [index, chinese] of chineseWeeks.entries()) {
    const monday = shiftDay(weekStart, index * 7);
    schedule.push(
      ...mathWeek(monday, index),
      ...bookWeek(monday, 'chinese', chinese),
      ...bookWeek(monday, 'aptitude', aptitudeWeeks[index]),
      ...(index < englishUnits.length ? englishWeek(monday, index) : mockWeek(monday)),
      makeTask(shiftDay(monday, 6), 'tutor', '英語', '週日英文課', 0,
        '和家長上 4 小時英文課，使用家長另外準備的口說教材和文法書。', {duration: '4 小時'})
    );
  }
  for (let date = shiftDay(lastBookDay, 1); date <= planEnd; date = shiftDay(date, 1)) {
    const eve = date === planEnd;
    schedule.push(makeTask(date, 'recap', '考前複習', eve ? '考前整理' : '考前錯題與口說複習', eve ? 15 : 25,
      eve ? '整理准考證和文具，確認交通及 07:50 前到教室。晚上 22:30 前就寢。'
        : '補齊尚未完成的頁碼，遮住答案重做典型錯題，再用一個熟悉主題做短口說。'));
  }
  return schedule.sort((a, b) => a.date.localeCompare(b.date));
}

const schedule = buildSchedule();

function weekPages(firstDay, lastDay, key) {
  const ranges = schedule.filter(task => task.date >= firstDay && task.date <= lastDay)
    .flatMap(task => task.bookPages?.[key] || []).sort(([a], [b]) => a - b);
  const merged = [];
  for (const [first, last] of ranges) {
    const previous = merged.at(-1);
    if (previous && first <= previous[1] + 1) previous[1] = Math.max(previous[1], last);
    else merged.push([first, last]);
  }
  return merged;
}

export const curriculum = [curriculumStart, ...chineseWeeks.map((_, i) => shiftDay(weekStart, i * 7))]
  .map(first => {
    const last = first === curriculumStart ? first : shiftDay(first, 6);
    return {first, last, pages: Object.keys(subjects).map(key => weekPages(first, last, key))};
  });

export function curriculumTasks(records = {}, exam = examDate) {
  return schedule.flatMap(task => {
    const log = records[task.id];
    const date = log?.scheduledDate || task.date;
    if (log?.cancelled || (date >= exam && !log?.completedAt)) return [];
    return [{...task, date, log}];
  });
}
