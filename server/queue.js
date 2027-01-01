'use strict';
// Writes for one world run one after another. A write asked for while one is running replaces any that is still waiting,
// so the newest save always lands last and a slow store never builds a backlog.
module.exports = function queue(write) {
  const busy = new Map();
  return (code, text) => {
    const b = busy.get(code);
    if (b) { b.next = text; return b.done; }
    const job = { next: null, done: null };
    job.done = (async () => {
      let t = text;
      try { for (;;) { await write(code, t); if (job.next === null) break; t = job.next; job.next = null; } }
      finally { busy.delete(code); }
    })();
    busy.set(code, job); return job.done;
  };
};
