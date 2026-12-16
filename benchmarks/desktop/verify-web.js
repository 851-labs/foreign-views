(() => {
  function check(ok, what) {
    if (!ok) throw new Error("Pulse check failed: " + what);
  }
  function control(name) {
    const matches = document.querySelectorAll('[aria-label="' + name + '"]');
    check(matches.length === 1, name);
    return matches[0];
  }
  function selected(name) {
    const state = control(name).getAttribute("aria-pressed");
    check(state === "true" || state === "false", name + " selection");
    return state === "true";
  }
  function count(text) {
    check(document.querySelector("#count").textContent === text, text);
  }
  function initial() {
    const scores = {
      Coral: "x...x...x...x...",
      Gold:  "..x...xx..x...x.",
      Mint:  "x.x.x.x.x.x.x.x.",
      Iris:  ".x..xx...x.xx..x",
    };
    for (const [name, score] of Object.entries(scores)) {
      control("Mute " + name);
      for (let i = 0; i < 16; i++) {
        const label = name + " step " + (i + 1);
        check(selected(label) === (score[i] === "x"), label);
      }
    }
    for (let i = 1; i <= 16; i++) check(selected("Jump to step " + i) === (i === 1), "cursor " + i);
    check(document.querySelectorAll(".pad").length === 64, "64 pads");
    check(control("Tempo").value === "108", "initial tempo");
    control("Play");
    count("24 active pads");
  }

  initial();
  const style = getComputedStyle(control("Coral step 1"));
  check(style.height === "46px" && style.backgroundColor === "rgb(255, 131, 111)", "pad style");
  control("Coral step 1").click();
  check(!selected("Coral step 1"), "toggle");
  count("23 active pads");
  control("Mute Mint").click();
  check(selected("Mint step 1"), "mute keeps pattern");
  count("15 active pads");
  control("Unmute Mint").click();
  count("23 active pads");
  control("Jump to step 5").click();
  check(selected("Jump to step 5") && !selected("Jump to step 1"), "jump");
  control("Clear").click();
  count("0 active pads");
  control("Iris step 16").click();
  count("1 active pad");
  control("Shift").click();
  check(selected("Iris step 1") && !selected("Iris step 16"), "shift wraps");
  count("1 active pad");

  function setTempo(value) {
    const slider = control("Tempo");
    slider.value = value;
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    check(document.querySelector("#bpm output").textContent === value, "tempo change");
  }

  // Drive the real interval callbacks without depending on background timer scheduling.
  const { setInterval, clearInterval } = window;
  const timers = new Map();
  let id = 0;
  function tick(ms) {
    const [timer] = timers.values();
    check(timers.size === 1 && timer.ms === ms, "interval " + ms);
    timer.run();
  }
  try {
    window.setInterval = (run, ms) => { timers.set(++id, { run, ms }); return id; };
    window.clearInterval = token => timers.delete(token);
    setTempo("120");
    control("Jump to step 16").click();
    control("Play").click();
    tick(125);
    check(selected("Jump to step 1"), "clock wraps");
    setTempo("60");
    tick(250);
    check(selected("Jump to step 2"), "live tempo");
    control("Pause").click();
    check(timers.size === 0, "pause");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    control("Pause");
    control("Mute Coral").click();
    control("Reset").click();
    check(timers.size === 0, "reset");
  } finally {
    window.setInterval = setInterval;
    window.clearInterval = clearInterval;
  }
  initial();
  control("Clear").click();
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "R", metaKey: true, shiftKey: true }));
  initial();
  return "pulse-ok";
})()
