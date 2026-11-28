<p align="center">
  <a href="https://cpu-scheduling-studio.vercel.app/">
    <img src="docs/hero.webp" width="1180" alt="CPU Scheduling Studio, with a processor illuminated by green circuit traces">
  </a>
</p>

<h1 align="center">CPU Scheduling Studio</h1>

<p align="center"><strong>See what runs, what waits, and why.</strong><br>
An interactive, single-CPU scheduling simulator for operating systems students.</p>

<p align="center">
  <a href="https://cpu-scheduling-studio.vercel.app/"><img alt="Open the live studio" src="https://img.shields.io/badge/Open_live_studio-CAFA69?style=for-the-badge&amp;labelColor=13241C&amp;color=CAFA69"></a>
  <a href="https://github.com/Tech-Adii/cpu-scheduling-studio/issues"><img alt="Report an issue on GitHub" src="https://img.shields.io/badge/Report_an_issue-204C38?style=for-the-badge&amp;logo=github&amp;logoColor=white"></a>
</p>

**[Launch the live simulator](https://cpu-scheduling-studio.vercel.app/)** · [Quick start](#quick-start) · [Algorithms](#algorithms) · [Worked example](#worked-example) · [Run locally](#run-locally)

## Inside the studio

CPU Scheduling Studio shows what a scheduler actually does. Give it a set of processes and a policy, then pause a schedule at the exact tick that an arrival, preemption, or quantum expiry changes the queue. Compare all six policies against that same workload to see which trade-offs matter for it.

[![Workload editor and Round Robin execution timeline, paused at the first queue rotation](docs/workbench.webp)](https://cpu-scheduling-studio.vercel.app/#studio)

| Tool | What you can inspect |
| :--- | :--- |
| Workload editor | Build a workload of 1–16 processes or start from one of four presets. Set arrival, CPU burst, priority, and the Round Robin quantum. |
| Interactive Gantt chart | Read color-coded CPU intervals and striped idle gaps. Click an interval, drag the time slider, or step forward and back. |
| Tick inspector | See the process on the CPU, the ready queue in dispatch order, completed processes, and events that changed the schedule. |
| Process metrics | Inspect first start, completion, turnaround, waiting, and response time. Export the current result to CSV. |
| Algorithm comparison | Chart one metric at a time or read the full comparison table. Select a policy from the table to inspect its schedule in the workbench. |
| Shareable workloads | Copy a link with the process inputs, active selection, and quantum. Opening it recreates the schedule in the recipient’s browser. |

## Quick start

1. [Open the studio](https://cpu-scheduling-studio.vercel.app/#studio). The mixed workload starts in Round Robin with a quantum of **2**.
2. Try a preset or edit a process. Select a policy and choose **Run simulation** to apply your changes.
3. Press **Play**, step tick by tick, or select an interval in the timeline. Watch the queue and read the event below it.
4. Open **Compare** to look at waiting, turnaround, response, CPU utilization, and context switches for the same inputs.
5. Use **Share workload** to copy your current inputs or **Export CSV** to download the last run’s process metrics.

Each interval is half-open. An interval shown as `t=2 to 4` uses ticks 2 and 3. At `t=4` the next decision is already in effect. The final time on the slider displays the completed state.

### Input ranges

| Input | Meaning | Accepted values |
| :--- | :--- | :--- |
| Arrival | First tick the process is eligible to run | Integer 0–60 |
| Burst | Total CPU work it needs | Integer 1–60 |
| Priority | Scheduling rank used by the two priority policies | Integer 1–60, with 1 highest |
| Quantum | Maximum length of one Round Robin turn | Integer 1–60 |
| Processes | Number of rows in the workload | 1–16 |

## Algorithms

| Policy | Full name | Preemptive | Dispatch rule |
| :--- | :--- | :---: | :--- |
| **FCFS** | First Come, First Served | No | Run the earliest arrival to completion. |
| **SJF** | Shortest Job First | No | When the CPU becomes free, select the ready process with the shortest full burst. |
| **SRTF** | Shortest Remaining Time First | Yes | Select the ready process with the least work remaining at each tick. |
| **RR** | Round Robin | Yes | Run the front of the ready queue for up to one quantum, then requeue it if it needs more time. |
| **PRI** | Non-preemptive Priority | No | When the CPU becomes free, select the ready process with the lowest priority number. |
| **PPRI** | Preemptive Priority | Yes | At each tick, select the ready process with the lowest priority number. |

Ranked policies break ties by earlier arrival and then row order. For Round Robin, processes arriving on a quantum boundary join the queue before the expired process rejoins. Simultaneous arrivals enter in row order.

## Worked example

The **Mixed workload** preset gives four processes a total of 19 busy ticks.

| Process | Arrival | Burst | Priority |
| :--- | ---: | ---: | ---: |
| P1 | 0 | 7 | 3 |
| P2 | 1 | 4 | 1 |
| P3 | 3 | 5 | 4 |
| P4 | 5 | 3 | 2 |

With **Round Robin** and a quantum of **2**:

- At **t=0**, P1 starts. P2 arrives at **t=1** and waits.
- At **t=2**, P1’s first turn expires. P1 rejoins the queue and P2 starts its first turn.
- At **t=10**, P2 finishes. P4 starts its first turn, yielding a response time of **10 − 5 = 5** ticks.
- P2 arrived at 1, first ran at 2, and finished at 10. Its turnaround is **9**, waiting time is **5**, and response time is **1**.

<details>
<summary><strong>Full Round Robin results</strong></summary>

| Process | First start | Completion | Turnaround | Waiting | Response |
| :--- | ---: | ---: | ---: | ---: | ---: |
| P1 | 0 | 18 | 18 | 11 | 0 |
| P2 | 2 | 10 | 9 | 5 | 1 |
| P3 | 6 | 19 | 16 | 11 | 3 |
| P4 | 10 | 17 | 12 | 9 | 5 |
| **Mean** | | | **13.75** | **9.00** | **2.25** |

</details>

### Compare the same input

[![Performance bars and results table comparing all six scheduling algorithms](docs/comparison.webp)](https://cpu-scheduling-studio.vercel.app/#compare)

On this input, **SRTF** yields the lowest average waiting time at **4.25 ticks** and the lowest average response time at **1.25 ticks**. Round Robin spreads execution across the queue and produces **10** process-to-process switches, compared with **4** for SRTF. All six policies reach **100% CPU utilization** because there is ready work at every tick.

### Experiments to try

- **Catch a preemption.** Choose **Preemption demo**, run SRTF, and step to tick 1. A shorter job arrives and interrupts P1. Switch to SJF and inspect the same tick to see P1 continue.
- **Make the CPU wait.** Choose **Idle gaps**. Look at the striped intervals and compare the **45% utilization** with the mixed workload.
- **Change the quantum.** Compare Round Robin at **1** and **8** on the mixed preset. Track the first response time and context switches separately.
- **Watch urgent work arrive.** Use **Priority arrivals** with PRI and PPRI. At tick 2, P3 has the highest priority. See when it first runs under each policy.

## Metrics

| Metric | Calculation |
| :--- | :--- |
| First start | First clock tick the process runs |
| Completion | Clock boundary after the last tick the process runs |
| Turnaround | Completion − arrival |
| Waiting | Turnaround − burst |
| Response | First start − arrival |
| CPU utilization | Busy ticks ÷ elapsed ticks from time zero × 100 |
| Context switches | Count adjacent busy ticks assigned to different processes |

The simulator uses one CPU, integer ticks, and one CPU burst per process. Context switches have zero time cost. The switch count excludes transitions between running and idle and Round Robin boundaries that continue running the same process. On a fixed workload, all six policies are work-conserving, so utilization can tie even when per-process times differ.

## Under the hood

```mermaid
flowchart LR
    W["Workload + policy"] --> S["Deterministic scheduler"]
    S --> T["Tick snapshots"]
    S --> I["Execution intervals"]
    S --> M["Per-process metrics"]
    T --> P["Playback and ready queue"]
    I --> G["Gantt chart"]
    M --> R["Results and CSV"]
    M --> C["Six-policy comparison"]
```

The same scheduler powers the workbench and comparison. Each run records arrivals, the active process, the ordered ready queue, completed jobs, and any preemption or quantum expiry. The browser drives playback by moving through those snapshots. This keeps the result identical whether you play, step, or jump to a position.

**Stack:** HTML, CSS, JavaScript modules, Node’s built-in test runner, and Vercel static hosting. Scheduling runs in the browser. The fonts are bundled and the app needs no API keys or database.

## Run locally

Requires **Node.js 20+** and Git. There are no packages to install.

```sh
git clone https://github.com/Tech-Adii/cpu-scheduling-studio.git
cd cpu-scheduling-studio
npm run dev
```

Open **http://localhost:4173**. Run the scheduler checks with:

```sh
npm test
```

The suite checks a hand-worked trace per policy, preemption, ties, idle gaps, invalid inputs, quantum-boundary ordering, and the largest supported workload. Its generated cases cover **288 workload-policy combinations** and check that CPU work is conserved, arrivals are respected, and completion times are consistent.

| Path | Contents |
| :--- | :--- |
| [`public/engine.mjs`](public/engine.mjs) | Deterministic simulation and policy definitions |
| [`public/studio.mjs`](public/studio.mjs) | Workload editor, playback, comparison, share links, and CSV |
| [`public/index.html`](public/index.html) / [`public/studio.css`](public/studio.css) | Interface and responsive styling |
| [`tests/engine.test.mjs`](tests/engine.test.mjs) | Scheduler checks |
| [`scripts/serve.mjs`](scripts/serve.mjs) | Dependency-free local server |
| [`vercel.json`](vercel.json) | Static deployment configuration |

## Deployment

The production site is hosted at **[cpu-scheduling-studio.vercel.app](https://cpu-scheduling-studio.vercel.app/)**. Vercel serves the `public/` directory with the **Other** framework preset. To deploy a copy, import the repository into Vercel or deploy from a linked local checkout. [Vercel deployment documentation](https://vercel.com/docs/deployments)

## Credits

Built by [Tech-Adii](https://github.com/Tech-Adii). CPU Scheduling Studio grew out of [Dispatch Lab](https://github.com/Tech-Adii/Tech-Adii/tree/main/dispatch-lab). Manrope and Inter are distributed under their [Manrope](docs/Manrope-OFL.txt) and [Inter](docs/Inter-OFL.txt) SIL Open Font Licenses.

<details>
<summary><strong>Artwork notes</strong></summary>

The [processor artwork](public/assets/processor.webp) was generated with the built-in image generation tool. The workbench and comparison images are screenshots of the working simulator.

> Create a cinematic website hero background, horizontal ultra-wide 3:1 intended crop, no text, no letters or numbers. Near-black forest green printed circuit board, with a single realistic polished black microprocessor package seen at a dynamic three-quarter angle on the RIGHT one-third, sharp silver chamfered edge, lime green edge lighting and fine glowing acid lime etched circuit traces traveling outward to the right. Chip is centered vertically and occupies one third of frame width. High-end editorial product photography meets precision engineering, tungsten black and subtle emerald, electric chartreuse in small doses, grain-free, premium, no purple. The LEFT HALF is nearly uniform matte black-green darkness #0d1512 with only barely visible subdued PCB lines, quiet negative space for an HTML headline. The circuit board is the only prop. No oversaturated neon fog, no visual clutter, no gradients into white, no interface elements, no text. Keep the top and bottom edges dark to blend into a CSS container.

</details>

<p align="center"><a href="https://cpu-scheduling-studio.vercel.app/#studio"><strong>Open CPU Scheduling Studio</strong></a></p>
