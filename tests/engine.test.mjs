import test from 'node:test';
import assert from 'node:assert/strict';
import { limits, policies, simulate } from '../public/engine.mjs';

const workload = (...rows) => rows.map(([arrival, burst, priority]) => ({ arrival, burst, priority }));
const example = workload([0, 5, 3], [1, 2, 1], [2, 1, 2]);
const expected = {
  FCFS: '00000112', SJF: '00000211', SRTF: '01120000',
  RR: '00112000', PRI: '00000112', PPRI: '01120000'
};

for (const [key, trace] of Object.entries(expected)) {
  test(`${key} follows the hand-worked schedule`, () => {
    assert.equal(simulate(example, key).ticks.map(tick => tick.id).join(''), trace);
  });
}

test('idle gaps contribute to utilization and never count as switches', () => {
  const result = simulate(workload([2, 3, 1], [8, 1, 1]), 'FCFS');
  assert.equal(result.total, 9);
  assert.equal(result.wait, 0);
  assert.equal(result.response, 0);
  assert.equal(result.turnaround, 2);
  assert.equal(result.utilization, 400 / 9);
  assert.equal(result.switches, 0);
  assert.deepEqual(result.segments.map(segment => segment.id), [null, 0, null, 1]);
});

test('round robin admits arrivals before requeuing an expired time slice', () => {
  const result = simulate(example, 'RR', 2);
  assert.deepEqual(result.ticks[2], {
    id: 1, ready: [2, 0], finished: [], arrivals: [2],
    remaining: 2, requeued: 0, preempted: null
  });
  assert.deepEqual(result.finished, [1, 2, 0]);
  assert.equal(result.switches, 3);
});

test('priority preemption appears in the tick that triggers it', () => {
  const { ticks } = simulate(example, 'PPRI');
  assert.equal(ticks[1].preempted, 0);
  assert.deepEqual(ticks[1].ready, [0]);
  assert.deepEqual(ticks[3].finished, [1]);
});

test('ties use earlier arrival, then row order', () => {
  for (const key of Object.keys(policies)) {
    const { ticks } = simulate(workload([0, 2, 1], [0, 2, 1], [1, 2, 1]), key, 2);
    assert.equal(ticks[0].id, 0);
    assert.equal(ticks[2].id, 1);
  }
});

test('invalid values and unsupported policies are rejected', () => {
  for (const burst of [0, -1, 1.5, NaN, limits.time + 1]) {
    assert.throws(() => simulate([{ ...example[0], burst }], 'RR'), /burst/);
  }
  assert.throws(() => simulate([], 'FCFS'), /processes/);
  assert.throws(() => simulate(example, 'RR', 0), /Quantum/);
  assert.throws(() => simulate(example, 'toString'), /algorithm/);
});

test('generated schedules conserve CPU work and respect arrivals', () => {
  for (let seed = 1; seed <= 48; seed++) {
    const jobs = workload(...Array.from({ length: 1 + seed % 8 }, (_, index) => [
      (index * 7 + seed) % 11, 1 + (seed * 3 + index * 5) % 13, 1 + (seed + index) % 4
    ]));
    for (const key of Object.keys(policies)) {
      const result = simulate(jobs, key, 1 + seed % 5);
      for (const job of result.rows) {
        const ticks = result.ticks.map((tick, time) => tick.id === job.id ? time : -1).filter(time => time >= 0);
        assert.equal(ticks.length, job.burst);
        assert.ok(ticks[0] >= job.arrival);
        assert.equal(ticks.at(-1) + 1, job.finish);
        assert.ok(job.wait >= job.response && job.response >= 0);
      }
      assert.equal(result.segments.reduce((sum, segment) => sum + segment.end - segment.start, 0), result.total);
      assert.equal(new Set(result.finished).size, jobs.length);
    }
  }
});

test('maximum workload terminates and accounting remains consistent', () => {
  const jobs = workload(...Array.from({ length: limits.processes }, () => [limits.time, limits.time, 1]));
  const result = simulate(jobs, 'RR', 1);
  assert.equal(result.total, 1020);
  assert.equal(result.segments.length, 961);
  assert.equal(result.finished.length, limits.processes);
  assert.equal(result.switches, 959);
});
