export const policies = {
  FCFS: {
    name: 'First Come, First Served',
    preemptive: false,
    rank: job => job.arrival,
    rule: 'Run the earliest arrival to completion.',
    tradeoff: 'Simple and predictable. A long burst at the front can delay every short job behind it.'
  },
  SJF: {
    name: 'Shortest Job First',
    preemptive: false,
    rank: job => job.burst,
    rule: 'When the CPU is free, run the shortest available burst to completion.',
    tradeoff: 'Short jobs can leave the queue quickly. Long jobs can wait when short jobs keep arriving.'
  },
  SRTF: {
    name: 'Shortest Remaining Time',
    preemptive: true,
    rank: job => job.remaining,
    rule: 'Run the process with the least remaining CPU time.',
    tradeoff: 'A short arrival can finish early by interrupting a long job. The schedule can have more context switches.'
  },
  RR: {
    name: 'Round Robin',
    preemptive: true,
    rank: null,
    rule: 'Rotate the ready queue. Each process gets up to one quantum per turn.',
    tradeoff: 'A smaller quantum gives waiting processes earlier turns. A larger quantum makes the schedule resemble FCFS.'
  },
  PRI: {
    name: 'Priority',
    preemptive: false,
    rank: job => job.priority,
    rule: 'Run the ready process with the lowest priority number to completion.',
    tradeoff: 'Urgent work jumps ahead of queued work. A burst already on the CPU keeps running.'
  },
  PPRI: {
    name: 'Preemptive Priority',
    preemptive: true,
    rank: job => job.priority,
    rule: 'Run the ready process with the lowest priority number. A more urgent arrival can interrupt.',
    tradeoff: 'Urgent work can start as soon as it arrives. A stream of urgent jobs can delay lower priorities.'
  }
};

export const limits = { processes: 16, time: 60 };

function validateInteger(value, min, label) {
  if (!Number.isInteger(value) || value < min || value > limits.time) {
    throw new RangeError(`${label} must be a whole number from ${min} to ${limits.time}.`);
  }
}

export function simulate(input, key, quantum = 2) {
  if (!Object.hasOwn(policies, key)) throw new RangeError('Choose a scheduling algorithm.');
  if (!Array.isArray(input) || input.length < 1 || input.length > limits.processes) {
    throw new RangeError(`Use 1 to ${limits.processes} processes.`);
  }
  if (key === 'RR') validateInteger(quantum, 1, 'Quantum');

  const policy = policies[key];
  const jobs = input.map(({ arrival, burst, priority }, id) => {
    validateInteger(arrival, 0, `P${id + 1} arrival`);
    validateInteger(burst, 1, `P${id + 1} burst`);
    validateInteger(priority, 1, `P${id + 1} priority`);
    return { id, arrival, burst, priority, remaining: burst, start: null, finish: null };
  });
  const ticks = [];
  const segments = [];
  const ready = [];
  const finished = [];
  let active = null;
  let expired = null;
  let used = 0;
  let switches = 0;

  while (finished.length < jobs.length) {
    const time = ticks.length;
    const arrivals = jobs.filter(job => job.arrival === time);
    ready.push(...arrivals);
    const requeued = expired?.id ?? null;
    if (expired) {
      ready.push(expired);
      expired = null;
    }
    const previous = active;
    if (policy.preemptive && policy.rank && active) {
      ready.push(active);
      active = null;
    }
    if (policy.rank) {
      const rank = policy.rank;
      ready.sort((a, b) => rank(a) - rank(b) || a.arrival - b.arrival || a.id - b.id);
    }

    const dispatch = !active;
    if (dispatch) active = ready.shift() ?? null;
    const id = active?.id ?? null;
    const preempted = previous && previous !== active ? previous.id : null;
    const last = segments.at(-1);
    if (last && last.id !== null && id !== null && last.id !== id) switches++;
    if (!last || last.id !== id || (key === 'RR' && dispatch && active)) {
      segments.push({ id, start: time, end: time + 1 });
    } else {
      last.end++;
    }

    ticks.push({
      id,
      ready: ready.map(job => job.id),
      finished: [...finished],
      arrivals: arrivals.map(job => job.id),
      remaining: active?.remaining ?? null,
      requeued,
      preempted
    });

    if (!active) continue;
    if (active.start === null) active.start = time;
    active.remaining--;
    used++;
    if (active.remaining === 0) {
      active.finish = time + 1;
      finished.push(active.id);
      active = null;
      used = 0;
    } else if (key === 'RR' && used === quantum) {
      expired = active;
      active = null;
      used = 0;
    }
  }

  const rows = jobs.map(({ remaining, ...job }) => ({
    ...job,
    turnaround: job.finish - job.arrival,
    wait: job.finish - job.arrival - job.burst,
    response: job.start - job.arrival
  }));
  const average = metric => rows.reduce((sum, job) => sum + job[metric], 0) / rows.length;
  return {
    rows,
    ticks,
    segments,
    finished,
    switches,
    total: ticks.length,
    wait: average('wait'),
    response: average('response'),
    turnaround: average('turnaround'),
    utilization: 100 * rows.reduce((sum, job) => sum + job.burst, 0) / ticks.length
  };
}
