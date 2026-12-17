/** @jsxImportSource @foreign-views/solid */
import { createEffect, createSelector, For, onCleanup } from "solid-js";
import { createStore } from "solid-js/store";
import { systemClock } from "@foreign-views/core";
import { createHotSignal, createHotState } from "@foreign-views/solid";
import { Action, HStack, Slider, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui/solid";
import {
  accent, advance, beats, countPads, editPattern, initialPattern, initialTempo, ink,
  muted, pad, type PadProps, type PulseProps, stepDuration, stepNumber, tracks, windowSize,
} from "../../pulse/src/model";

export const windowOptions = { title: "Pulse · Solid", ...windowSize };

function Pad(props: PadProps) {
  const { name, color } = tracks[props.row];
  return <Action label={`${name} step ${props.column + 1}`} selected={props.on} onPress={() => props.toggle(props.row, props.column)}
    fill height={46} radius={9} background={props.on ? color : pad} border={props.current ? ink : undefined}
    animation="snappy" duration={0.1} scaleEffect={props.playing && props.current ? 0.88 : 1}>
    <Symbol icon="circle.fill" symbolSize={5} color={windowSize.background} opacity={props.on ? 0.6 : 0} />
  </Action>;
}

export default function Pulse(props: PulseProps = {}) {
  const [rows, setRows] = createHotState("pulse/pattern", initialPattern(), value => createStore(value),
    ([store]) => store.map(row => ({ muted: row.muted, pads: [...row.pads] })));
  const [tempo, setTempo] = createHotSignal("pulse/tempo", initialTempo);
  const [playing, setPlaying] = createHotSignal("pulse/playing", false);
  const [step, setStep] = createHotSignal("pulse/step", 0);
  const current = createSelector(step);

  createEffect(() => {
    if (!playing()) return;
    onCleanup((props.clock ?? systemClock).every(stepDuration(tempo()), () => setStep(advance)));
  });

  function togglePad(row: number, column: number) {
    setRows(row, "pads", column, on => !on);
  }

  function reset() {
    setPlaying(false);
    setStep(0);
    setTempo(initialTempo);
    setRows(initialPattern());
  }

  return <VStack spacing={22} maxWidth={1040} top={40} bottom={24} insetX={27} color={ink}>
    <HStack height={48} spacing={15}>
      <HStack spacing={4} width={43}>
        <For each={tracks}>{({ color }, i) =>
          <HStack width={7} radius={4} background={color} animation="snappy" duration={0.13}
            height={rows[i()].muted ? 5 : rows[i()].pads[step()] ? 36 : 15} />}</For>
      </HStack>
      <VStack align="leading" spacing={1}>
        <Text size={25} weight="bold" rounded>Pulse</Text>
        <Text size={12} color={muted}>Light sequencer</Text>
      </VStack>
      <Spacer />
      <Slider label="Tempo" min={60} max={180} value={tempo()} width={135} tint={accent}
        onChange={value => setTempo(Math.round(value))} />
      <HStack spacing={5} trailing={9}>
        <Text digits size={18} weight="semibold" width={36}>{tempo()}</Text>
        <Text size={11} weight="medium" color={muted}>BPM</Text>
      </HStack>
      <Action label={playing() ? "Pause" : "Play"} shortcut="space" onPress={() => setPlaying(p => !p)}
        width={105} height={40} radius={20} background={accent} color={windowSize.background} spacing={8}>
        <Symbol icon={playing() ? "pause.fill" : "play.fill"} symbolSize={14} />
        <Text weight="bold" size={14}>{playing() ? "Pause" : "Play"}</Text>
      </Action>
    </HStack>
    <VStack spacing={8}>
      <HStack spacing={14}>
        <HStack width={94} align="leading">
          <Text size={10} mono tracking={1.3} color={muted}>TRACK</Text>
        </HStack>
        <For each={beats}>{beat => <HStack spacing={6} fill>
          <For each={beat}>{j =>
            <Action label={`Jump to step ${j + 1}`} selected={current(j)} onPress={() => setStep(j)}
              fill height={24} radius={8} background={current(j) ? ink : windowSize.background}>
              <Text size={11} mono weight="semibold" color={current(j) ? windowSize.background : muted}>{stepNumber(j)}</Text>
            </Action>}</For>
        </HStack>}</For>
      </HStack>
      <For each={tracks}>{({ name, color }, i) =>
        <HStack spacing={14}>
          <Action label={`${rows[i()].muted ? "Unmute" : "Mute"} ${name}`} width={94} height={46} spacing={9}
            onPress={() => setRows(i(), "muted", m => !m)}>
            <Symbol icon={rows[i()].muted ? "eye.slash" : "eye"} width={19} color={rows[i()].muted ? muted : color} />
            <Text size={14} weight="medium" color={rows[i()].muted ? muted : ink}>{name}</Text>
            <Spacer />
          </Action>
          <For each={beats}>{beat => <HStack spacing={6} fill opacity={rows[i()].muted ? 0.32 : 1} fade={0.15}>
            <For each={beat}>{j =>
              <Pad row={i()} column={j} on={rows[i()].pads[j]} current={current(j)}
                playing={playing()} toggle={togglePad} />}</For>
          </HStack>}</For>
        </HStack>}</For>
    </VStack>
    <HStack spacing={18} height={36}>
      <Text size={13} color={muted} digits>{countPads(rows)}</Text>
      <Spacer />
      <Action label="Shift" help="Move all pads one step right" height={32} spacing={6}
        onPress={() => setRows(prev => editPattern(prev, "Shift"))}>
        <Symbol icon="arrow.right.to.line" /><Text>Shift</Text>
      </Action>
      <Action label="Clear" help="Turn all pads off" height={32} spacing={6}
        onPress={() => setRows(prev => editPattern(prev, "Clear"))}>
        <Symbol icon="eraser" /><Text>Clear</Text>
      </Action>
      <Action label="Reset" shortcut="cmd+shift+r" onPress={reset} height={34} insetX={15} radius={17} background={pad} spacing={6}>
        <Symbol icon="arrow.counterclockwise" /><Text weight="medium">Reset</Text>
      </Action>
    </HStack>
  </VStack>;
}
