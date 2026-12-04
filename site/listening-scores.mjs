const pageSize = 10;

export function listeningScores(tasks, progress, historicalCompletions) {
  const volumes = new Set([...Object.keys(progress), ...Object.keys(historicalCompletions)]);
  const scores = [];
  for (const volume of volumes) {
    if (!/^L\d+$/.test(volume)) continue;
    const task = tasks[volume];
    const state = progress[volume];
    const historical = historicalCompletions[volume];
    const answered = state?.answers?.length || 0;
    if (!answered && !historical) continue;

    const round = Number(volume.slice(1));
    const total = task?.keys?.length || 18;
    const wrong = state?.wrong || [];
    const retry = state?.retry || [];
    const firstCorrect = answered === total ? total - wrong.length : null;
    const stage = Math.max(state?.earned || 0, historical?.earned || 0);
    const status = stage === 5 || firstCorrect === total ? 'complete'
      : stage === 3 || firstCorrect !== null ? 'review' : 'in-progress';
    const retryCorrect = retry.length && task?.keys && typeof task.version === 'string' && state.version === task.version
      ? retry.filter((letter, i) => letter === task.keys[wrong[i]]).length : null;
    scores.push({volume, round, title: task?.title || '英聽第 ' + round + ' 回', status,
      total, answered, firstCorrect, wrong, retryCount: retry.length, retryCorrect,
      mode: state?.mode, updatedAt: state?.updatedAt, historical});
  }
  return scores.sort((a, b) => b.round - a.round);
}

export function listeningScorePage(scores, {status = 'all', query = '', page = 1} = {}) {
  const search = query.normalize('NFKC').replace(/\s+/g, '');
  const match = search.match(/^(?:L|第)?(\d+)(?:回)?$/i);
  const round = match ? Number(match[1]) : NaN;
  const filtered = scores.filter(score => (status === 'all' || status === score.status)
    && (!search || score.round === round));
  const count = filtered.length;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const current = Math.min(Math.max(page, 1), pages);
  const start = (current - 1) * pageSize;
  return {items: filtered.slice(start, start + pageSize), count, current, pages};
}
