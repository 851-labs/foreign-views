// The same score as apps/pulse/src/model.ts, with no bundler or runtime dependencies.
const tracks = [
  ["Coral", "#ff836f", "x...x...x...x..."],
  ["Gold",  "#fec96d", "..x...xx..x...x."],
  ["Mint",  "#63debb", "x.x.x.x.x.x.x.x."],
  ["Iris",  "#af9bfd", ".x..xx...x.xx..x"],
];

const score = document.querySelector("#score");
const tempo = document.querySelector("#tempo");
const bpm = document.querySelector("#bpm output");
const play = document.querySelector("#play");
const count = document.querySelector("#count");
let step = 0;
let playing = false;
let timer;

// Keep controls mounted while editing or moving the playhead.
function buttons(row, label, press) {
  return Array.from({ length: 16 }, (_, j) => {
    if (j % 4 === 0) {
      const beat = document.createElement("div");
      beat.className = "beat";
      row.append(beat);
    }
    const button = document.createElement("button");
    button.setAttribute("aria-label", label + (j + 1));
    button.addEventListener("click", () => press(j));
    row.lastElementChild.append(button);
    return button;
  });
}

const steps = buttons(document.querySelector("#steps"), "Jump to step ", jump);
steps.forEach((button, j) => {
  button.textContent = String(j + 1).padStart(2, "0");
  button.setAttribute("aria-pressed", false);
});

const rows = tracks.map(([name, color, initial]) => {
  const bar = document.createElement("i");
  bar.style.backgroundColor = color;
  document.querySelector("#meter").append(bar);
  const row = document.querySelector("#track").content.firstElementChild.cloneNode(true);
  row.style.setProperty("--track", color);
  const mute = row.querySelector("button");
  mute.append(name);
  mute.addEventListener("click", () => {
    setMuted(!row.classList.contains("muted"));
    update();
  });
  function setMuted(value) {
    row.classList.toggle("muted", value);
    mute.setAttribute("aria-label", (value ? "Unmute " : "Mute ") + name);
  }
  const pads = buttons(row, name + " step ", j => {
    pads[j].setAttribute("aria-pressed", !on(pads[j]));
    update();
  });
  pads.forEach(pad => pad.className = "pad");
  score.append(row);
  return { initial, row, bar, pads, setMuted };
});

function on(pad) {
  return pad.getAttribute("aria-pressed") === "true";
}

function meter() {
  for (const { bar, row, pads } of rows) {
    bar.style.height = row.classList.contains("muted") ? "5px" : on(pads[step]) ? "36px" : "15px";
  }
}

function update() {
  const n = rows.reduce((sum, { row, pads }) => sum + (row.classList.contains("muted") ? 0 : pads.filter(on).length), 0);
  count.textContent = n === 1 ? "1 active pad" : n + " active pads";
  meter();
}

function jump(next) {
  steps[step].setAttribute("aria-pressed", false);
  steps[next].setAttribute("aria-pressed", true);
  for (const { pads } of rows) {
    pads[step].classList.remove("current");
    pads[next].classList.add("current");
  }
  step = next;
  meter();
}

function clock() {
  clearInterval(timer);
  if (playing) timer = setInterval(() => jump((step + 1) % 16), 15_000 / tempo.valueAsNumber);
  const fraction = (tempo.valueAsNumber - tempo.min) / (tempo.max - tempo.min);
  tempo.style.setProperty("--position", (fraction * 100) + "%");
  bpm.textContent = tempo.value;
}

function setPlaying(value) {
  playing = value;
  score.classList.toggle("playing", playing);
  const label = playing ? "Pause" : "Play";
  play.setAttribute("aria-label", label);
  play.querySelector("span").textContent = label;
  clock();
}

function reset() {
  tempo.value = tempo.defaultValue;
  setPlaying(false);
  for (const { initial, pads, setMuted } of rows) {
    setMuted(false);
    pads.forEach((pad, j) => pad.setAttribute("aria-pressed", initial[j] === "x"));
  }
  jump(0);
  update();
}

tempo.addEventListener("input", clock);
play.addEventListener("click", () => setPlaying(!playing));
document.querySelector("#shift").addEventListener("click", () => {
  for (const { pads } of rows) {
    const previous = pads.map(on);
    pads.forEach((pad, j) => pad.setAttribute("aria-pressed", previous[(j + 15) % 16]));
  }
  update();
});
document.querySelector("#clear").addEventListener("click", () => {
  for (const { pads } of rows) pads.forEach(pad => pad.setAttribute("aria-pressed", false));
  update();
});
document.querySelector("#reset").addEventListener("click", reset);
document.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey) return;
  if (event.key === " " && !event.metaKey && !event.shiftKey) {
    event.preventDefault();
    if (!event.repeat) setPlaying(!playing);
  } else if (event.metaKey && event.shiftKey && event.key.toLowerCase() === "r") {
    event.preventDefault();
    if (!event.repeat) reset();
  }
});
reset();
