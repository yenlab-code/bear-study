export function emptyAttempt(attempt, version, mode) {
  return {attempt, version, mode, answers: [], wrong: [], retry: [], earned: 0};
}

export function applyProgress(state, event, task) {
  if (event.version !== task.version) return null;
  if (event.kind === 'start') {
    if (state?.attempt === event.attempt) return state;
    if ((state?.attempt ?? null) !== event.previous || (state && state.earned > 0)) return null;
    if (state && state.answers.length !== event.position) return null;
    return emptyAttempt(event.attempt, event.version, event.mode);
  }
  if (event.kind !== 'first' && event.kind !== 'retry') return null;
  if (!state || state.attempt !== event.attempt || !['A', 'B', 'C'].includes(event.letter)) return null;
  const field = event.kind === 'retry' ? 'retry' : 'answers';
  const values = state[field];
  if (event.position < values.length) return values[event.position] === event.letter ? state : null;
  if (event.position !== values.length) return null;
  if (field === 'answers' && values.length < task.keys.length) {
    const answers = [...values, event.letter];
    const wrong = event.letter === task.keys[values.length] ? state.wrong : [...state.wrong, values.length];
    const earned = answers.length < task.keys.length ? 0 : wrong.length ? 3 : 5;
    return {...state, answers, wrong, earned};
  }
  if (field === 'retry' && state.earned === 3 && values.length < state.wrong.length) {
    const retry = [...values, event.letter];
    return {...state, retry, earned: retry.length === state.wrong.length ? 5 : 3};
  }
  return null;
}
