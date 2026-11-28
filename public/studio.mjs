import { limits, policies, simulate } from './engine.mjs';

const $ = id => document.getElementById(id);
const form = $('workload');
const jobRows = $('job-rows');
const preset = $('preset');
const policy = $('policy');
const quantum = $('quantum');
const chart = $('timeline-scroll');
const plot = $('plot');
const scrub = $('scrub');
const speed = $('speed');
const comparisonMetric = $('compare-metric');

const presets = {
  mixed: [[0, 7, 3], [1, 4, 1], [3, 5, 4], [5, 3, 2]],
  preemption: [[0, 8, 3], [1, 4, 2], [2, 1, 1], [4, 2, 2]],
  idle: [[2, 3, 2], [10, 4, 1], [18, 2, 3]],
  priority: [[0, 6, 4], [1, 5, 3], [2, 3, 1], [4, 2, 2]]
};

const palette = [
  '#bef17e', '#8fe5ce', '#fcd78c', '#c4b5f4',
  '#a9d7fb', '#f5aec8', '#d2e983', '#ffba94',
  '#9bddbb', '#c8cdff', '#ffeda6', '#a8eced',
  '#edb8e2', '#c5dcae', '#b5bdf9', '#f0c0a7'
];

const fields = [['arrival', 'Arrival', 0], ['burst', 'Burst', 1], ['priority', 'Priority', 1]];
const columns = ['Process', 'Arrival', 'Burst', 'Priority', 'Start', 'Completion', 'Turnaround', 'Waiting', 'Response'];
const measures = {
  wait: { name: 'Average waiting', icon: 'clock', unit: 'ticks' },
  turnaround: { name: 'Average turnaround', icon: 'cycle', unit: 'ticks' },
  response: { name: 'Average response', icon: 'bolt', unit: 'ticks' },
  utilization: { name: 'CPU utilization', icon: 'activity', unit: '%' },
  switches: { name: 'Context switches', unit: '' }
};

const state = { draft: [], runs: {}, active: null, time: 0, timer: null, toast: null };
const decimal = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const jobName = id => id === null ? 'Idle' : `P${id + 1}`;
const color = id => id === null ? '#7b8b80' : palette[id];
const dot = id => `<i class="process-dot" style="--process:${color(id)}" aria-hidden="true"></i>`;
const chip = id => `<span class="queue-chip">${dot(id)}${jobName(id)}</span>`;
const empty = text => `<span class="queue-empty">${text}</span>`;
const title = key => policies[key].name;
const pack = ({ jobs, key, slice }) => JSON.stringify([key, slice, jobs.map(job => [job.arrival, job.burst, job.priority])]);
const unpack = rows => rows.map(([arrival, burst, priority]) => ({ arrival, burst, priority }));
const run = () => state.runs[state.active.key];

function initialWorkload() {
  const shared = new URL(location.href).searchParams.get('workload');
  if (shared) {
    try {
      const [key, slice, rows] = JSON.parse(shared);
      const jobs = unpack(rows);
      simulate(jobs, 'RR', slice);
      if (!Number.isInteger(slice) || !Object.hasOwn(policies, key)) throw new Error('Invalid shared settings');
      return { jobs, key, slice, preset: 'custom' };
    } catch {
      showToast('The shared workload could not be loaded. The example is open.');
    }
  }
  return { jobs: unpack(presets.mixed), key: 'RR', slice: 2, preset: 'mixed' };
}

function renderInputs() {
  jobRows.innerHTML = state.draft.map((job, i) => {
    const inputs = fields.map(([field, label, min]) => `<td><input type="number" min="${min}" max="${limits.time}" inputmode="numeric" aria-label="${jobName(i)} ${label.toLowerCase()}" data-field="${field}" value="${Number.isFinite(job[field]) ? job[field] : ''}"></td>`).join('');
    return `<tr><td><span class="job-name">${dot(i)}${jobName(i)}</span></td>${inputs}<td><button class="remove-job" type="button" data-remove="${i}" aria-label="Remove ${jobName(i)}" title="Remove ${jobName(i)}" ${state.draft.length === 1 ? 'disabled' : ''}>${icon('x')}</button></td></tr>`;
  }).join('');
  $('process-count').textContent = `${state.draft.length} ${state.draft.length === 1 ? 'process' : 'processes'}`;
  $('add-job').disabled = state.draft.length === limits.processes;
}

function updatePolicy() {
  $('quantum-setting').hidden = policy.value !== 'RR';
  $('policy-description').textContent = policies[policy.value].rule;
}

function note(message, error = false) {
  const element = $('form-note');
  element.hidden = !message;
  element.textContent = message;
  element.classList.toggle('error', error);
}

function readDraft() {
  const input = { jobs: state.draft, key: policy.value, slice: quantum.valueAsNumber };
  if (input.key !== 'RR' && !validNumber(input.slice, 1)) input.slice = state.active?.slice ?? 2;
  return input;
}

function validNumber(value, min) {
  return Number.isInteger(value) && value >= min && value <= limits.time;
}

function validate(input) {
  form.querySelectorAll('[aria-invalid]').forEach(field => field.removeAttribute('aria-invalid'));
  for (const [index, job] of input.jobs.entries()) {
    for (const [field, label, min] of fields) {
      if (!validNumber(job[field], min)) {
        const target = jobRows.rows[index].querySelector(`[data-field="${field}"]`);
        target.setAttribute('aria-invalid', 'true');
        target.focus();
        note(`${jobName(index)} ${label.toLowerCase()} must be a whole number from ${min} to ${limits.time}.`, true);
        return false;
      }
    }
  }
  if (input.key === 'RR' && !validNumber(input.slice, 1)) {
    quantum.setAttribute('aria-invalid', 'true');
    quantum.focus();
    note(`Quantum must be a whole number from 1 to ${limits.time}.`, true);
    return false;
  }
  return true;
}

function changed() {
  form.querySelectorAll('[aria-invalid]').forEach(field => field.removeAttribute('aria-invalid'));
  note(pack(readDraft()) === pack(state.active) ? '' : 'Run the simulation to apply your changes.');
}

function applyWorkload(input) {
  pause();
  state.active = { ...input, jobs: input.jobs.map(job => ({ ...job })) };
  state.runs = Object.fromEntries(Object.keys(policies).map(key => [key, simulate(input.jobs, key, input.slice)]));
  renderTimeline();
  renderResults();
  renderComparison();
  setTime(0);
  chart.scrollLeft = 0;
  note('');
}

function renderTimeline() {
  const { rows, segments, total } = run();
  $('active-policy').textContent = title(state.active.key);
  $('makespan').textContent = `${total} ${total === 1 ? 'tick' : 'ticks'} total`;
  const minimumWidth = Math.min(16000, total * 18);
  plot.style.width = `${minimumWidth}px`;
  $('segments').innerHTML = segments.map(({ id, start, end }, index) => {
    const tooltip = `${jobName(id)} · t=${start} to ${end}`;
    return `<button class="segment ${id === null ? 'idle' : ''}" type="button" data-time="${start}" tabindex="${index === 0 ? 0 : -1}" aria-label="${tooltip}" title="${tooltip}" style="flex:0 0 ${(end - start) / total * 100}%;--process:${color(id)}">${jobName(id)}</button>`;
  }).join('');

  const step = Math.max(1, Math.ceil(total / 14));
  const tickLabels = Array.from({ length: Math.floor((total - 1) / step) + 1 }, (_, index) => index * step);
  if (total - tickLabels.at(-1) < step * 0.6 && tickLabels.length > 1) tickLabels.pop();
  tickLabels.push(total);
  $('ticks').innerHTML = tickLabels.map(value => `<span class="tick-label" style="left:${value / total * 100}%">${value}</span>`).join('');

  const legend = rows.map(({ id }) => `<span>${dot(id)}${jobName(id)}</span>`);
  if (segments.some(segment => segment.id === null)) legend.push(`<span>${dot(null)}Idle</span>`);
  $('legend').innerHTML = legend.join('');
  scrub.max = String(total);
}

function setTime(time, follow = false) {
  const result = run();
  state.time = Math.max(0, Math.min(time, result.total));
  scrub.value = String(state.time);
  scrub.setAttribute('aria-valuetext', `Tick ${state.time} of ${result.total}`);
  $('clock-readout').textContent = `t=${state.time} / ${result.total}`;
  $('cursor').style.left = `calc(${state.time / result.total * 100}% - ${state.time / result.total}px)`;
  $('back').disabled = state.time === 0;
  $('forward').disabled = state.time === result.total;
  $('rewind').disabled = state.time === 0;
  const tick = result.ticks[state.time];
  $('running').innerHTML = tick?.id != null ? chip(tick.id) : empty(tick ? 'Idle' : 'Done');
  $('ready').innerHTML = tick?.ready.length ? tick.ready.map(chip).join('') : empty('Empty');
  const finished = tick ? tick.finished : result.finished;
  $('completed').innerHTML = finished.length ? finished.map(chip).join('') : empty('None');
  $('tick-note').textContent = tick ? describeTick(tick) : `All ${finished.length} ${finished.length === 1 ? 'process is' : 'processes are'} complete at t=${result.total}.`;
  if (follow && chart.scrollWidth > chart.clientWidth) {
    const position = plot.clientWidth * state.time / result.total;
    if (position < chart.scrollLeft || position > chart.scrollLeft + chart.clientWidth - 28) {
      chart.scrollLeft = Math.max(0, position - 20);
    }
  }
}

function describeTick(tick) {
  const { id, remaining, arrivals, requeued, preempted } = tick;
  const messages = [];
  if (arrivals.length) {
    messages.push(`${arrivals.map(jobName).join(', ')} ${arrivals.length === 1 ? 'arrives' : 'arrive'}.`);
  }
  if (preempted !== null) messages.push(`${jobName(id)} preempts ${jobName(preempted)}.`);
  if (requeued !== null) messages.push(`${jobName(requeued)} uses its quantum and rejoins the queue.`);
  messages.push(id === null ? 'The CPU is idle.' : `${jobName(id)} runs with ${remaining} ${remaining === 1 ? 'tick' : 'ticks'} left in its burst.`);
  return messages.join(' ');
}

function valueText(key, value) {
  if (key === 'switches') return String(value);
  return decimal.format(value);
}

function renderResults() {
  const result = run();
  $('metrics').innerHTML = Object.entries(measures).filter(([, measure]) => measure.icon).map(([key, measure]) => {
    return `<article class="metric"><p class="metric-label">${icon(measure.icon)} ${measure.name}</p><strong class="metric-value">${valueText(key, result[key])}<small>${measure.unit}</small></strong></article>`;
  }).join('');
  $('result-table').innerHTML = `<caption class="sr-only">Per-process simulation metrics in ticks</caption>
    <thead><tr>${columns.map(column => `<th scope="col">${column}</th>`).join('')}</tr></thead>
    <tbody>${result.rows.map(job => `<tr><th scope="row"><span class="job-name">${dot(job.id)}${jobName(job.id)}</span></th>${[job.arrival, job.burst, job.priority, job.start, job.finish, job.turnaround, job.wait, job.response].map(value => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row" colspan="6">Mean (ticks)</th><td>${decimal.format(result.turnaround)}</td><td>${decimal.format(result.wait)}</td><td>${decimal.format(result.response)}</td></tr></tfoot>`;
}

function renderComparison() {
  const entries = Object.entries(state.runs);
  const metric = comparisonMetric.value;
  const values = entries.map(([, result]) => result[metric]);
  const max = Math.max(...values);
  const best = metric === 'utilization' ? max : Math.min(...values);
  const equal = (a, b) => Math.abs(a - b) < 1e-9;
  const leaders = entries.filter(([, result]) => equal(result[metric], best)).map(([key]) => key);
  const suffix = metric === 'utilization' ? '%' : metric === 'switches' ? '' : ' ticks';
  $('compare-subtitle').textContent = `${state.active.jobs.length} ${state.active.jobs.length === 1 ? 'process' : 'processes'} · RR quantum ${state.active.slice}`;
  $('bars').innerHTML = entries.map(([key, result]) => {
    const value = result[metric];
    const width = max ? 100 * value / max : 0;
    return `<div class="bar-row"><span>${key}</span><div class="bar-track" aria-hidden="true"><div class="bar-fill ${equal(value, best) ? 'best' : ''}" style="--width:${width}%"></div></div><span class="bar-value">${valueText(metric, value)}${metric === 'utilization' ? '%' : ''}</span></div>`;
  }).join('');
  const displayed = `${valueText(metric, best)}${suffix}`;
  $('compare-insight').textContent = leaders.length === entries.length
    ? `All six policies tie at ${displayed}.`
    : `${new Intl.ListFormat('en').format(leaders)} ${leaders.length === 1 ? 'leads' : 'tie'} at ${displayed}.`;

  $('compare-table').innerHTML = `<caption class="sr-only">Algorithm comparison for the current workload</caption><thead><tr>
    <th scope="col">Policy</th><th scope="col">Avg. wait</th><th scope="col">Avg. turn.</th><th scope="col">Avg. resp.</th><th scope="col">CPU use</th><th scope="col">Switches</th></tr></thead>
    <tbody>${entries.map(([key, result]) => `<tr ${key === state.active.key ? 'class="selected"' : ''}><th scope="row"><button class="policy-jump" data-policy="${key}" type="button" title="Select ${title(key)}" aria-label="Select ${title(key)}">${key}</button></th><td>${decimal.format(result.wait)}</td><td>${decimal.format(result.turnaround)}</td><td>${decimal.format(result.response)}</td><td>${decimal.format(result.utilization)}%</td><td>${result.switches}</td></tr>`).join('')}</tbody>`;
}

function updatePlayer(playing) {
  const button = $('playback');
  const action = playing ? 'Pause timeline' : 'Play timeline';
  button.innerHTML = icon(playing ? 'pause' : 'play');
  button.title = action;
  button.setAttribute('aria-label', action);
}

function pause() {
  clearInterval(state.timer);
  state.timer = null;
  updatePlayer(false);
}

function play() {
  if (state.time === run().total) setTime(0, true);
  updatePlayer(true);
  state.timer = setInterval(() => {
    setTime(state.time + 1, true);
    if (state.time === run().total) pause();
  }, 560 / Number(speed.value));
}

function seek(time) {
  pause();
  setTime(time, true);
}

function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(state.toast);
  state.toast = setTimeout(() => { toast.hidden = true; }, 4200);
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const input = readDraft();
  if (!validate(input)) return;
  applyWorkload(input);
  showToast(`${title(input.key)} schedule ready.`);
});

jobRows.addEventListener('input', event => {
  const input = event.target;
  const index = input.closest('tr').sectionRowIndex;
  state.draft[index][input.dataset.field] = input.valueAsNumber;
  preset.value = 'custom';
  changed();
});

jobRows.addEventListener('click', event => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  const index = Number(button.dataset.remove);
  state.draft.splice(index, 1);
  preset.value = 'custom';
  renderInputs();
  const next = jobRows.rows[Math.min(index, state.draft.length - 1)].querySelector('[data-remove]');
  (next.disabled ? $('add-job') : next).focus();
  changed();
});

$('add-job').addEventListener('click', () => {
  state.draft.push({ arrival: 0, burst: 1, priority: 1 });
  preset.value = 'custom';
  renderInputs();
  jobRows.lastElementChild.querySelector('input').focus();
  changed();
});

preset.addEventListener('change', () => {
  if (preset.value === 'custom') return;
  state.draft = unpack(presets[preset.value]);
  renderInputs();
  changed();
});

policy.addEventListener('change', () => { updatePolicy(); changed(); });
quantum.addEventListener('input', changed);
comparisonMetric.addEventListener('change', renderComparison);

$('compare-table').addEventListener('click', event => {
  const button = event.target.closest('[data-policy]');
  if (!button) return;
  const clean = pack(readDraft()) === pack(state.active);
  policy.value = button.dataset.policy;
  updatePolicy();
  const input = readDraft();
  if (clean && validate(input)) applyWorkload(input);
  else if (!clean) changed();
  policy.focus({ preventScroll: true });
  $('studio').scrollIntoView({ block: 'start' });
});

$('segments').addEventListener('click', event => {
  const segment = event.target.closest('[data-time]');
  if (segment) seek(Number(segment.dataset.time));
});
$('segments').addEventListener('focusin', event => {
  const segment = event.target.closest('[data-time]');
  if (!segment) return;
  $('segments').querySelector('[tabindex="0"]').tabIndex = -1;
  segment.tabIndex = 0;
});
$('segments').addEventListener('keydown', event => {
  const segment = event.target.closest('[data-time]');
  if (!segment) return;
  let destination;
  if (event.key === 'ArrowLeft') destination = segment.previousElementSibling;
  if (event.key === 'ArrowRight') destination = segment.nextElementSibling;
  if (!destination) return;
  event.preventDefault();
  destination.focus();
  seek(Number(destination.dataset.time));
});
$('playback').addEventListener('click', () => state.timer === null ? play() : pause());
$('back').addEventListener('click', () => seek(state.time - 1));
$('forward').addEventListener('click', () => seek(state.time + 1));
$('rewind').addEventListener('click', () => seek(0));
scrub.addEventListener('input', () => seek(scrub.valueAsNumber));
speed.addEventListener('change', () => {
  if (state.timer !== null) {
    pause();
    play();
  }
});

$('export').addEventListener('click', () => {
  const rows = run().rows.map(job => [jobName(job.id), job.arrival, job.burst, job.priority, job.start, job.finish, job.turnaround, job.wait, job.response]);
  const csv = [columns, ...rows].map(row => row.join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `cpu-schedule-${state.active.key.toLowerCase()}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('share').addEventListener('click', async () => {
  const input = readDraft();
  if (!validate(input)) return;
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('workload', pack(input));
  url.hash = 'studio';
  try {
    await navigator.clipboard.writeText(url.href);
    showToast('Workload link copied.');
  } catch {
    const dialog = $('share-dialog');
    const field = $('share-url');
    field.value = url.href;
    dialog.showModal();
    field.select();
  }
});

const navLinks = [...document.querySelectorAll('.topbar nav a')];
function highlightNav() {
  const hash = location.hash || '#studio';
  navLinks.forEach(link => link.classList.toggle('nav-current', link.hash === hash));
}
window.addEventListener('hashchange', highlightNav);
highlightNav();

policy.innerHTML = Object.entries(policies).map(([key, value]) => `<option value="${key}">${value.name} (${key})</option>`).join('');
$('guide-list').innerHTML = Object.entries(policies).map(([key, value]) => `<details class="panel guide-card"><summary><span class="guide-code">${key}</span><span><strong>${value.name}</strong><small>${value.preemptive ? 'Preemptive' : 'Non-preemptive'}</small></span></summary><div class="guide-content"><p>${value.rule}</p><p>${value.tradeoff}</p></div></details>`).join('');

const initial = initialWorkload();
state.draft = initial.jobs.map(job => ({ ...job }));
policy.value = initial.key;
quantum.value = String(initial.slice);
preset.value = initial.preset;
renderInputs();
updatePolicy();
applyWorkload(initial);
