// A court sends one private session id followed by authoritative game snapshots.
// Only input travels in the other direction. Leaving cancels the entire session.
export function connectOnline({ onState, onError, profile = {} }, request = fetch) {
  const session = new AbortController();
  let id, sequence = 0;
  let intent = 0, pendingDash = 0, pendingPower = false;
  let lastInput = 0, lastFrame = performance.now();
  let queuedInput;
  const heartbeat = setInterval(checkConnection, 300);

  function close() {
    clearInterval(heartbeat);
    clearTimeout(queuedInput);
    session.abort();
  }

  function disconnect(error) {
    if (session.signal.aborted) return;
    close();
    onError(error);
  }

  async function post(route, data) {
    const response = await request('/api/online/' + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      signal: session.signal, body: JSON.stringify(data)
    });
    if (!response.ok) {
      const reason = await response.json().catch(() => null);
      if (reason?.error) throw new Error(reason.error);
      if (response.status === 503) throw new Error('Courts are full. Try again shortly.');
      throw new Error('Online play is unavailable. Try joining again.');
    }
    return response;
  }

  async function listen() {
    const response = await post('join', profile);
    if (!response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
      throw new Error('This host does not have an online court.');
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let partial = '';
    let current = {};
    while (!session.signal.aborted) {
      const { done, value } = await reader.read();
      if (done) throw new Error('The court closed. Join again to play.');
      const frames = (partial + decoder.decode(value, { stream: true })).split('\n');
      partial = frames.pop();
      for (const frame of frames) {
        if (session.signal.aborted) break;
        const update = JSON.parse(frame);
        lastFrame = performance.now();
        if (update.id) {
          id = update.id;
          queueInput();
        } else {
          current = applyChanges(current, update);
          onState(current);
        }
      }
    }
  }

  function checkConnection() {
    const now = performance.now();
    if (now - lastFrame > 8000) {
      disconnect(new Error('The court stopped responding. Try joining again.'));
      return;
    }
    if (now - lastInput >= (intent ? 300 : 3000)) queueInput();
  }

  function queueInput() {
    if (!id || session.signal.aborted || queuedInput !== undefined) return;
    const delay = Math.max(0, 30 - (performance.now() - lastInput));
    queuedInput = setTimeout(() => {
      queuedInput = undefined;
      lastInput = performance.now();
      post('input', { id, sequence: ++sequence, intent, dash: pendingDash, ability: pendingPower }).catch(disconnect);
      pendingPower = false;
      pendingDash = 0;
    }, delay);
  }

  function send(direction) {
    const next = Math.sign(direction);
    if (next === intent) return;
    intent = next;
    queueInput();
  }

  function dash(direction) {
    pendingDash = Math.sign(direction);
    queueInput();
  }

  function ability() {
    pendingPower = true;
    queueInput();
  }

  listen().catch(disconnect);
  return { send, dash, ability, close };
}

function applyChanges(previous, patch) {
  const next = { ...previous };
  for (const [key, value] of Object.entries(patch)) {
    next[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? applyChanges(previous?.[key], value)
      : value;
  }
  return next;
}
