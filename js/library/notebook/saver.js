// 자동 저장 — 바뀌면 잠깐 뒤에 저장하고, 저장은 한 번에 하나씩(앞 저장이 끝나기 전에 또 바뀌면 이어서 한 번 더).
// save(): 지금 내용을 저장하는 Promise. 던진 에러에 fatal이 있으면 스스로 다시 시도하지 않음.
// onStatus('dirty' | 'saving' | 'saved' | 'error', err)
export function createSaver({ save, onStatus = () => {}, delay = 1000, retryDelay = 5000 }) {
  let dirty = false;
  let failed = false;
  let running = null;
  let timer = 0;

  async function run() {
    while (dirty) {
      dirty = false;
      onStatus('saving');
      try {
        await save();
        failed = false;
      } catch (err) {
        dirty = true;
        failed = true;
        onStatus('error', err);
        if (!err || !err.fatal) later(retryDelay);
        return false;
      }
    }
    onStatus('saved');
    return true;
  }
  // 지금 바로 저장 — 다 저장됐으면 true.
  function flush() {
    clearTimeout(timer);
    if (running) return running;
    if (!dirty) return Promise.resolve(true);
    running = run().finally(() => { running = null; });
    return running;
  }
  function later(ms) {
    clearTimeout(timer);
    timer = setTimeout(flush, ms);
  }
  return {
    flush,
    touch() {
      dirty = true;
      if (running) return; // 끝나면 이어서 저장됨
      if (!failed) onStatus('dirty');
      later(failed ? retryDelay : delay);
    },
    reset() { clearTimeout(timer); dirty = false; failed = false; },
    pending: () => dirty || !!running,
    saving: () => !!running,
    failed: () => failed,
  };
}
