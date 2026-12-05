import {daysUntil, examDate, planEnd, shiftDay, taskId, weekStart} from './gezhi-plan.mjs?v=20261203-ticket';

export const curriculumStart = '2026-12-06';
export const lastBookDay = '2027-02-28';

export const subjects = {
  english: '英語', math: '數學', chinese: '國語', aptitude: '智力性向測驗'
};

// PDF page ranges for the four books, in the order shown in the weekly table.
export const curriculum = [
  [[[4, 9], [13, 26]], [[8, 22]], [[2, 8], [11, 19]], [[13, 17]]],
  [[[27, 42]], [[23, 37]], [[20, 39]], [[18, 23]]],
  [[[43, 61]], [[38, 51]], [[40, 52], [162, 165]], [[24, 30]]],
  [[[62, 77]], [[52, 66]], [[53, 72]], [[3, 7]]],
  [[[78, 93]], [[67, 80]], [[73, 92]], [[8, 12]]],
  [[[94, 112]], [[81, 95]], [[93, 111]], [[31, 34], [42, 44]]],
  [[[113, 128]], [[96, 110]], [[112, 130], [166, 169]], [[35, 37], [45, 46]]],
  [[[129, 151]], [[111, 124]], [[131, 143], [170, 175]], [[38, 41], [47, 49]]],
  [[[152, 160]], [[125, 131]], [[144, 151]], []],
  [[[161, 174]], [[132, 139]], [[152, 161], [176, 179]], [[50, 53]]],
  [[[175, 196], [205, 206]], [[140, 155]], [[180, 189]], [[54, 57]]],
  [[[197, 204], [207, 208]], [[156, 168]], [[190, 206]], [[58, 61]]]
];

export const formatPages = ranges => ranges.map(([first, last]) =>
  'p.' + first + (last === first ? '' : '–' + last)).join('、');

export function examCountdown(today, exam = examDate) {
  const days = daysUntil(today, exam);
  return {days, weeks: Math.floor(Math.max(days, 0) / 7), extraDays: Math.max(days, 0) % 7};
}

const guidance = {
  english: '讀本段重點，做完練習，再核對答案並重做錯題。',
  math: '讀例題、獨立列式，完成這段練習。訂正時找出第一個出錯的步驟。',
  chinese: '讀重點並完成習題。閱讀題圈出原文依據，訂正猜題和錯題。',
  aptitude: '先獨立做題，再核對答案。能說出規律或判斷依據後重做錯題。'
};

// Each slot is [weekday from Monday, minutes]. Sunday English is outside the four-hour lesson.
const slots = {
  english: [[1, 30], [5, 40], [6, 40]],
  math: [[0, 40], [2, 40], [5, 45], [6, 25]],
  chinese: [[3, 30], [5, 20], [6, 25]],
  aptitude: [[4, 25], [5, 10], [6, 10]]
};

function splitPages(ranges, meetings) {
  const pages = ranges.flatMap(([first, last]) => Array.from({length: last - first + 1}, (_, i) => first + i));
  const minutes = meetings.reduce((total, [, duration]) => total + duration, 0);
  let allotted = 0;
  let start = 0;
  return meetings.map(([day, duration]) => {
    allotted += duration;
    const end = Math.round(pages.length * allotted / minutes);
    const chunk = [];
    for (const page of pages.slice(start, end)) {
      const last = chunk.at(-1);
      if (last && last[1] + 1 === page) last[1] = page;
      else chunk.push([page, page]);
    }
    start = end;
    return [day, duration, chunk];
  });
}

const makeTask = (date, key, subject, title, minutes, description, extra = {}) => ({
  id: taskId(date, key), kind: 'curriculum', key, originalDate: date, date, subject, title, minutes, description, ...extra
});

function bookTask(date, key, ranges, minutes, title, instructions, duration) {
  const subject = subjects[key];
  const audio = key === 'english' && ranges.some(([, last]) => last >= 205)
    ? ' 書末聽力用該頁 QR 音檔，作答並訂正。網站每日英聽另有原排回次。' : '';
  return makeTask(date, 'book' + key, subject, title || subject + '參考書', minutes,
    'PDF ' + formatPages(ranges) + '。' + (instructions || guidance[key]) + audio,
    {bookPages: {[key]: ranges}, duration});
}

function regularWeek(monday, week, index) {
  return Object.keys(subjects).flatMap((key, column) => {
    const meetings = key === 'math' && index === 8 ? slots.math.slice(0, 2) : slots[key];
    return splitPages(week[column], meetings).filter(([, , ranges]) => ranges.length)
      .map(([day, minutes, ranges]) => bookTask(shiftDay(monday, day), key, ranges, minutes,
        undefined, undefined, key === 'english' && day === 6 ? '35～45 分鐘' : undefined));
  });
}

function mockWeek(monday) {
  const task = (day, ...args) => bookTask(shiftDay(monday, day), ...args);
  return [
    task(0, 'math', [[156, 158]], 40),
    task(1, 'english', [[197, 200]], 30, '英語模擬卷第 2 回前段'),
    task(2, 'math', [[159, 162]], 40),
    task(3, 'chinese', [[190, 195]], 30, '國語模擬卷第 4 回'),
    task(4, 'aptitude', [[58, 59]], 20, '性向綜合模擬 II 前段'),
    task(5, 'math', [[163, 168]], 50, '模擬第一節｜數學', '限時 50 分鐘作答，保留首次成績，做完核對。'),
    task(5, 'aptitude', [[60, 61]], 50, '模擬第二節｜數學邏輯性向', '第一節後休息 10 分鐘，再限時 50 分鐘練邏輯與圖形。'),
    task(5, 'chinese', [[196, 200]], 20, '國語模擬卷練習'),
    makeTask(shiftDay(monday, 6), 'combined', '英語／國語', '模擬第三節｜英語、英聽與國語合卷', 50,
      '用英語 PDF p.201–204、207–208 和國語 PDF p.201–206 的題組做 50 分鐘合卷。書末英聽使用 QR 音檔。未排進合卷的題目接著完成並訂正。',
      {bookPages: {english: [[201, 204], [207, 208]], chinese: [[201, 206]]}, duration: '限時 50 分鐘，餘題另做'})
  ];
}

function buildSchedule() {
  const schedule = [
    bookTask(curriculumStart, 'math', [[4, 7]], 50, '起點檢測｜數學學前卷', '先獨立作答，再核對，圈出不會的題目。時間到時記下做完的題號。', '45～55 分鐘'),
    bookTask(curriculumStart, 'english', [[2, 3]], 25, '起點檢測｜英語學前卷前段', '記下實際用時及拿不準的題目。時間到時記下做完的題號。', '20～25 分鐘')
  ];
  for (const [i, week] of curriculum.entries()) {
    const monday = shiftDay(weekStart, i * 7);
    schedule.push(...(i === curriculum.length - 1 ? mockWeek(monday) : regularWeek(monday, week, i)));
    schedule.push(makeTask(shiftDay(monday, 6), 'tutor', '英語', '週日英文課', 0,
      '和家長上 4 小時英文課，使用家長另外準備的口說教材和文法書。', {duration: '4 小時'}));
  }
  for (let date = shiftDay(lastBookDay, 1); date <= planEnd; date = shiftDay(date, 1)) {
    const eve = date === planEnd;
    schedule.push(makeTask(date, 'recap', '考前複習', eve ? '考前整理' : '考前錯題與口說複習', eve ? 15 : 25,
      eve ? '整理准考證和文具，確認交通及 07:50 前到教室。晚上 22:30 前就寢。'
        : '補齊尚未完成的頁碼，遮住答案重做典型錯題，再用一個熟悉主題做短口說。'));
  }
  return schedule;
}

const schedule = buildSchedule();

export function curriculumTasks(records = {}, exam = examDate) {
  return schedule.flatMap(task => {
    const log = records[task.id];
    const date = log?.scheduledDate || task.date;
    if (log?.cancelled || (date >= exam && !log?.completedAt)) return [];
    return [{...task, date, log}];
  });
}
