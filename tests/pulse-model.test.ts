import { expect, test } from "bun:test";
import { advance, beats, countPads, editPattern, initialPattern, stepDuration } from "../apps/pulse/model";

test("Pulse wraps after four beats of four sixteenth notes", () => {
  let step = 0;
  for (const column of beats.flat()) {
    expect(column).toBe(step);
    step = advance(step);
  }
  expect(step).toBe(0);
  expect(stepDuration(120) * beats.flat().length).toBe(2000);
});

test("Pulse shifts every track, including muted tracks, without changing the original", () => {
  const score = initialPattern();
  expect(score.every(track => track.pads.length === 16)).toBeTrue();
  expect(countPads(score)).toBe("24 active pads");
  score[2].muted = true;
  expect(countPads(score)).toBe("16 active pads");
  let shifted = editPattern(score, "Shift");
  for (const [i, row] of score.entries()) {
    expect(shifted[i].pads[0]).toBe(row.pads.at(-1)!);
    expect(shifted[i].pads.slice(1)).toEqual(row.pads.slice(0, -1));
    expect(shifted[i].muted).toBe(row.muted);
  }
  for (let i = 1; i < 16; i++) shifted = editPattern(shifted, "Shift");
  expect(shifted).toEqual(score);
  score[2].muted = false;
  expect(score).toEqual(initialPattern());
});

test("Clearing Pulse preserves mute choices and leaves a fresh score available for reset", () => {
  const score = initialPattern();
  score[1].muted = true;
  const cleared = editPattern(score, "Clear");
  expect(cleared[1].muted).toBeTrue();
  expect(cleared.every(row => row.pads.every(note => !note))).toBeTrue();
  expect(countPads(cleared)).toBe("0 active pads");
  cleared[0].pads[0] = true;
  expect(countPads(cleared)).toBe("1 active pad");
  expect(countPads(initialPattern())).toBe("24 active pads");
});
