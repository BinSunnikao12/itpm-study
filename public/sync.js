'use strict';

const Progress = (() => {
  const keyName = 'itpm.study.code';
  function newCode() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  }
  let code = localStorage.getItem(keyName) || newCode();
  localStorage.setItem(keyName, code);
  const path = () => 'itpm.v1.' + code;
  const empty = () => ({ rev: 0, entries: {}, dirty: {} });
  const read = () => JSON.parse(localStorage.getItem(path()) || 'null') || empty();
  let store = read();
  let timer;
  let active;
  let status = 'connecting';
  let lastTime = 0;
  const validKey = /^(attempt|mark|note|wrong|record|day|last|learn|focus):[a-zA-Z0-9_-]{1,80}$/;

  function setStatus(next) {
    status = next;
    window.dispatchEvent(new Event('study-sync'));
  }
  function persist() {
    try {
      localStorage.setItem(path(), JSON.stringify(store));
    } catch {
      setStatus('full');
    }
  }
  function merge(remote, localTab = false) {
    let changed = false;
    for (const [key, entry] of Object.entries(remote.entries)) {
      if (!validKey.test(key) || !entry || !Number.isSafeInteger(entry.time)) continue;
      const current = store.entries[key];
      if (!current || entry.time > current.time) {
        store.entries[key] = entry;
        if (localTab && remote.dirty[key]) store.dirty[key] = entry.time;
        else delete store.dirty[key];
        changed = true;
      }
    }
    if (!localTab) store.rev = remote.rev;
    return changed;
  }
  function set(key, value) {
    if (!validKey.test(key)) throw new Error('Invalid study key');
    const time = Math.max(Date.now(), lastTime + 1, (store.entries[key]?.time || 0) + 1);
    lastTime = time;
    store.entries[key] = {time, value};
    store.dirty[key] = time;
    persist();
    setStatus('saving');
    clearTimeout(timer);
    timer = setTimeout(() => sync(), 650);
  }
  function get(key, fallback = null) {
    return store.entries[key]?.value ?? fallback;
  }
  function list(prefix) {
    return Object.entries(store.entries)
      .filter(([key, entry]) => key.startsWith(prefix + ':') && entry.value !== null)
      .sort((a,b) => b[1].time - a[1].time)
      .map(([key, entry]) => ({id:key.split(':')[1], ...entry}));
  }
  async function request(auth, body) {
    const headers = { 'X-Study-Code': auth };
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch('/api/progress', {
      method: body ? 'POST' : 'GET', headers, body,
      // Keep small progress updates alive when navigating to a community page.
      keepalive: !!body && new Blob([body]).size < 65536,
      signal: AbortSignal.timeout(9000), cache: 'no-store'
    });
    if (!response.ok && response.status !== 409) throw new Error('无法连接到学习存档');
    return { conflict: response.status === 409, data: await response.json() };
  }
  async function exchange(pull) {
    try {
      if (pull) {
        const {data} = await request(code);
        const changed = merge(data);
        persist();
        if (changed) window.dispatchEvent(new Event('study-change'));
      }
      for (let i = 0; i < 4; i++) {
        const pending = Object.keys(store.dirty);
        if (!pending.length) break;
        const changes = Object.fromEntries(pending.map(key => [key,store.entries[key]]));
        const {conflict,data} = await request(code, JSON.stringify({rev:store.rev,changes}));
        if (conflict) {
          const changed = merge(data);
          if (changed) window.dispatchEvent(new Event('study-change'));
        } else {
          store.rev = data.rev;
          for (const key of pending) {
            if (store.dirty[key] === changes[key].time) delete store.dirty[key];
          }
        }
        persist();
      }
      setStatus(Object.keys(store.dirty).length ? 'saving' : 'saved');
    } catch {
      setStatus('offline');
    }
  }
  function sync(pull = false) {
    if (!active) active = exchange(pull).finally(() => {
      active = null;
      if (Object.keys(store.dirty).length) {
        clearTimeout(timer);
        timer = setTimeout(() => sync(), status === 'offline' ? 15000 : 1000);
      }
    });
    return active;
  }
  async function connect(input) {
    const other = input.toLowerCase().replace(/[\s-]/g,'');
    if (!/^[0-9a-f]{32}$/.test(other)) throw new Error('请填写完整的 32 位同步码');
    if (other === code) return sync(true);
    const {data} = await request(other);
    if (!data.rev) throw new Error('没有找到该存档，请检查同步码并在原设备先做一道题');
    await sync();
    if (Object.keys(store.dirty).length) throw new Error('本机还有待同步记录，请稍后重试');
    const local = store;
    code = other;
    store = read();
    merge(data);
    for (const [key, entry] of Object.entries(local.entries)) {
      // Opening a paper on a new device must not replace an existing draft.
      if (key.startsWith('attempt:') && store.entries[key]?.value && !entry.value?.finished) {
        const answers = Object.values(entry.value?.answers || {});
        const hasWork = answers.some(a => Array.isArray(a) ? a.some(t=>t?.trim()) : !!a);
        if (!hasWork) continue;
      }
      if (!store.entries[key] || entry.time > store.entries[key].time) {
        store.entries[key] = entry;
        store.dirty[key] = entry.time;
      }
    }
    persist();
    localStorage.setItem(keyName, code);
    await sync();
  }
  window.addEventListener('storage', event => {
    if (event.key === keyName && event.newValue && event.newValue !== code) {
      location.reload();
    } else if (event.key === path() && event.newValue && merge(JSON.parse(event.newValue), true)) {
      window.dispatchEvent(new Event('study-change'));
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sync(true);
    else if (Object.keys(store.dirty).length) sync();
  });
  window.addEventListener('online', () => sync(true));
  return { get, set, list, sync, connect, code: () => code, status: () => status };
})();
