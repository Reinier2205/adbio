/**
 * Run `primary`. If it fails, or has not answered after `afterMs`, start `backup` too.
 * With `afterMs: 0` both start together.
 * The first answer wins. If both fail, the primary's error is thrown.
 */
export function withBackup(primary, backup, { afterMs }) {
  return new Promise((resolve, reject) => {
    let started = false;
    let failures = 0;
    let primaryError;

    const fail = () => {
      failures += 1;
      if (failures === 2) reject(primaryError);
    };
    const startBackup = (reason) => {
      if (started) return;
      started = true;
      clearTimeout(timer);
      console.log(JSON.stringify({ event: 'backup_started', reason }));
      backup().then((output) => resolve({ output, by: 'backup' }), (err) => {
        console.error(JSON.stringify({ event: 'backup_error', message: String(err?.message || err) }));
        fail();
      });
    };

    const timer = setTimeout(() => startBackup(`no answer after ${afterMs} ms`), afterMs);
    primary().then((output) => {
      clearTimeout(timer);
      resolve({ output, by: 'primary' });
    }, (err) => {
      primaryError = err;
      startBackup(String(err?.message || err));
      fail();
    });
  });
}
