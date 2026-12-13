import './style.css';
import {
  describeError,
  httpError,
  invalidBody,
  responseMismatch,
  validatedGet,
  validPost,
} from './main';

const scenarios = [
  ['Validated GET', validatedGet],
  ['Response mismatch', responseMismatch],
  ['HTTP 404', httpError],
  ['Invalid body', invalidBody],
  ['Valid POST', validPost],
] as const;

const container = document.querySelector<HTMLDivElement>('#scenarios');
const output = document.querySelector<HTMLPreElement>('#output');
if (!container || !output) throw new Error('Missing demo markup');

// Only the most recent click may write the output, so a slow earlier request
// cannot overwrite a newer result.
let latestRun = 0;

for (const [label, run] of scenarios) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', async () => {
    const runId = ++latestRun;
    output.textContent = `${label}: running…`;
    output.dataset.state = 'pending';
    let text: string;
    let state: 'ok' | 'error';
    try {
      const data = await run();
      state = 'ok';
      text = `${label}: resolved\n\n${JSON.stringify(data, null, 2)}`;
    } catch (error) {
      state = 'error';
      try {
        text = `${label}: threw ValifetchError\n\n${JSON.stringify(describeError(error), null, 2)}`;
      } catch {
        text = `${label}: threw an unexpected error\n\n${String(error)}`;
      }
    }
    if (runId !== latestRun) return;
    output.dataset.state = state;
    output.textContent = text;
  });
  container.append(button);
}
