export function taipeiDay(value) {
  const date = value?.toDate ? value.toDate() : value;
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Taipei'}).format(date);
}

function validDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value + 'T00:00:00Z'))
    && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
}

export function rewardFor(task, progress = {}, historical = {}, now = taipeiDay(new Date())) {
  if (task?.kind !== 'listening' || !validDay(task.date) || !validDay(now)) {
    return {earned: 0, deducted: 0, completedOn: '', firstOn: '', unknown: false};
  }
  const due = task.date;
  const dates = values => values.filter(value => validDay(value) && value <= now).sort()[0] || '';
  const completedOn = dates([
    progress.earned === 5 ? taipeiDay(progress.completedAt) || taipeiDay(progress.updatedAt) : '',
    historical.earned === 5 ? historical.completedOn : ''
  ]);
  const firstOn = dates([
    taipeiDay(progress.firstCompletedAt),
    historical.earned >= 3 ? historical.completedOn : '',
    completedOn,
    // A legacy snapshot received before the deadline proves the first stage was on time.
    progress.earned >= 3 && taipeiDay(progress.updatedAt) <= due ? taipeiDay(progress.updatedAt) : ''
  ]);
  const earned = (firstOn && firstOn <= due ? 3 : 0) + (completedOn && completedOn <= due ? 2 : 0);
  const endedOn = completedOn || now;
  const hasUndatedCompletion = progress.earned === 5 && !completedOn;
  const deducted = !hasUndatedCompletion && endedOn > due ? 1 : 0;
  return {earned, deducted, completedOn, firstOn,
    unknown: hasUndatedCompletion || progress.earned >= 3 && !firstOn};
}

export function studyCompletedOn(log) {
  return log?.completedAt ? taipeiDay(log.dateOverride || log.completedAt) : '';
}

export function canEarnCorrectionBonus(task) {
  return task.kind === 'curriculum' && ['bookchinese', 'bookenglish', 'bookmath', 'combined'].includes(task.key);
}

export function curriculumReward(task, now = taipeiDay(new Date())) {
  const completedOn = studyCompletedOn(task.log);
  const correctionBonus = completedOn && canEarnCorrectionBonus(task) && taipeiDay(task.log.correctedAt) ? 2 : 0;
  return {completedOn, correctionBonus, earned: completedOn ? 3 + correctionBonus : 0,
    deducted: (completedOn || now) > task.date ? 1 : 0};
}
