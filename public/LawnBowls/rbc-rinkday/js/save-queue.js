// Sends quick changes one after the other, so typing never has to wait for the signal.
// If the signal drops, everything typed stays in the queue until "Try again" gets through.
import { el } from './dom.js';
import { problem } from './ui/states.js';

const waiting = [];
let running = false;
let failure = null;
let listeners = [];
const banner = el('div', { class: 'save-banner', hidden: true });
document.body.append(banner);

// task.send() does the saving. task.refused(error) runs if the database says no, task.changed() when
// sending stops because the signal is lost, and when it starts again.
export function queueSave(task) {
  waiting.push(task);
  if (!failure) run();
  else showFailure();
}

export const hasStopped = () => failure !== null;

// Resolves when nothing is being sent: all saved, or stopped by a lost signal.
export function settled() {
  return running ? new Promise((resolve) => { listeners.push(resolve); }) : Promise.resolve();
}

export function forgetUnsaved() {
  waiting.length = 0;
  failure = null;
  banner.hidden = true;
}

async function run() {
  if (running) return;
  running = true;
  failure = null;
  waiting[0]?.changed();
  banner.hidden = true;
  while (waiting.length && !failure) {
    const [task] = waiting;
    try {
      await task.send();
      if (waiting[0] === task) waiting.shift();
    } catch (error) {
      if (error.refused) {
        waiting.shift();
        task.refused(error);
      } else {
        failure = error;
      }
    }
  }
  running = false;
  if (failure) {
    showFailure();
    waiting[0].changed();
  }
  listeners.forEach((done) => done());
  listeners = [];
}

function showFailure() {
  const count = waiting.length;
  banner.replaceChildren(problem({
    message: `${count} ${count === 1 ? 'change is' : 'changes are'} not saved yet. ${failure.message}`,
  }, run));
  banner.hidden = false;
}

addEventListener('beforeunload', (event) => { if (waiting.length) event.preventDefault(); });
