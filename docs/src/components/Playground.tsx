import { memo, useEffect, useId, useRef, useState, type PointerEvent } from "react";

const rest = 477.5;
const turns = 10;
const source = "https://github.com/851-labs/foreign-views/blob/main/docs/playground/Spring.tsx";

function clamp(x: number, low: number, high: number) {
  return Math.max(low, Math.min(x, high));
}

// Unit mass, stiffness 260 and damping 11, shared with the SwiftUI example.
// Solve from elapsed time so dropped frames and background tabs don't add energy.
function displacement(x: number, v: number, seconds: number) {
  const decay = 11 / 2;
  const w = Math.sqrt(260 - decay * decay);
  return Math.exp(-decay * seconds) * (x * Math.cos(w * seconds) + (v + decay * x) / w * Math.sin(w * seconds));
}

type Drag = { id: number; offset: number; x: number; time: number; velocity: number };

export function Playground() {
  const id = useId();
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const frame = useRef(0);
  const [x, setX] = useState(rest);

  function reset() {
    drag.current = null;
    cancelAnimationFrame(frame.current);
    setX(rest);
  }

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function bounds() {
    const rail = track.current!;
    const scale = 678 / rail.getBoundingClientRect().width;
    // On phones the edges of the track extend outside the frame.
    const right = 339 + rail.parentElement!.getBoundingClientRect().width * scale / 2;
    return { scale, max: Math.min(620, right - 44) };
  }

  function release(from: number, velocity = 0, pull = false) {
    cancelAnimationFrame(frame.current);
    drag.current = null;
    const { max } = bounds();
    const target = clamp(from, 320, max);
    const start = performance.now();
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (!pull && (motion.matches || (target === rest && !velocity))) return setX(rest);

    function tick(now: number) {
      const t = Math.max(0, now - start) / 1000;
      const hold = pull ? 0.16 : 0;
      if (t < hold) {
        const progress = motion.matches ? 1 : (1 - Math.cos(Math.PI * t / hold)) / 2;
        setX(x + (target - x) * progress);
      } else if (motion.matches || t - hold > 1.45) {
        return setX(rest);
      } else {
        setX(clamp(rest + displacement(target - rest, velocity, t - hold), 320, max));
      }
      frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }

  function position(event: PointerEvent<HTMLButtonElement>, data: Drag) {
    const { scale, max } = bounds();
    const next = clamp(event.clientX * scale - data.offset, 320, max);
    const elapsed = event.timeStamp - data.time;
    if (elapsed > 0 && next !== data.x) {
      data.velocity = clamp((next - data.x) * 1000 / elapsed, -1650, 1650);
      data.time = event.timeStamp;
    }
    data.x = next;
    return next;
  }

  function replay() {
    release(rest + 105, 0, true);
  }

  return <div className="playground" role="group" aria-label="Spring web preview">
    <div className="playground-stage">
      <div className="playground-track" ref={track}>
        <svg className="playground-model" aria-hidden="true" viewBox="0 0 678 208">
          <Materials id={id} />
          <Spring id={id} x={x} />
          <use href={`#${id}plate`} />
          <use href={`#${id}knob`} x={x} y={104} />
        </svg>
        <button type="button" className="playground-puck" style={{ left: x / 678 * 100 + "%" }}
          aria-label="Spring puck. Drag horizontally or use the arrow keys. Press Space to replay or Escape to reset."
          title="Drag or use the arrow keys. Double-click to reset."
          onPointerDown={event => {
            if (event.button !== 0 || !event.isPrimary || drag.current) return;
            cancelAnimationFrame(frame.current);
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = {
              id: event.pointerId, time: event.timeStamp, x, velocity: 0,
              offset: event.clientX * bounds().scale - x,
            };
          }}
          onPointerMove={event => {
            const data = drag.current;
            if (data?.id === event.pointerId) setX(position(event, data));
          }}
          onPointerUp={event => {
            const data = drag.current;
            if (data?.id !== event.pointerId) return;
            const end = position(event, data);
            release(end, event.timeStamp - data.time < 80 ? data.velocity : 0);
          }}
          onLostPointerCapture={event => { if (drag.current?.id === event.pointerId) release(drag.current.x); }}
          onPointerCancel={event => { if (drag.current?.id === event.pointerId) reset(); }}
          onDoubleClick={reset}
          onClick={event => { if (event.detail === 0) replay(); }}
          onKeyDown={event => {
            if (event.key === "ArrowLeft") release(x - 72, 0, true);
            else if (event.key === "ArrowRight") release(x + 72, 0, true);
            else if (event.key === "Home" || event.key === "Escape") reset();
            else return;
            event.preventDefault();
          }}
        />
      </div>
      <div className="playground-actions">
        <span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6.5 13V5a1.7 1.7 0 0 1 3.4 0v6-8a1.7 1.7 0 0 1 3.4 0v8-6a1.7 1.7 0 0 1 3.4 0v7-4a1.7 1.7 0 0 1 3.4 0v7a7 7 0 0 1-7 7h-1.5a7 7 0 0 1-5.8-3L2 13.4c-1.1-1.8.9-3.5 2.4-2.3Z" />
          </svg>
          Drag and release
        </span>
        <button type="button" onClick={replay}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 1 1 1.4 7" /></svg>
          Replay
        </button>
      </div>
    </div>
    <div className="playground-source">
      <span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m12 2 9 5v10l-9 5-9-5V7Zm0 20V12L3 7m9 5 9-5m-4.5 2.5-9-5" />
        </svg>
        @foreign-views/react
      </span>
      <a href={source}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 7-5 5 5 5m12-10 5 5-5 5M14 4l-4 16" /></svg>
        View code
      </a>
    </div>
  </div>;
}

// Project two halves of a helical turn onto an ellipse. Changing its pitch
// changes the curve, keeping the wire gauge and reflections constant.
function Spring({ id, x }: { id: string; x: number }) {
  const length = x - 211.5;
  const pitch = length / turns;
  const u = pitch / 4;
  const depth = Math.min(13.5, pitch * 0.58);
  const k = 0.552285;
  const ends = `M-10 103H-5C6 103 -13 69 0 69 M${length} 69c15 0 -4 34 10 34`;
  const arc = `M0 69 C${k * depth} 69 ${depth + (1 - k) * u} 84.44 ${depth + u} 103.5
    S${k * depth + 2 * u} 138 ${2 * u} 138`;
  const winding = (back: boolean) => Array.from({ length: turns }, (_, i) =>
    <use key={i} href={`#${id}${back ? "back" : "front"}`} x={i * pitch} />);
  return <g transform="translate(170.5 0)" strokeLinecap="round">
    <defs>
      <g id={id + "back"} transform={`translate(${pitch} 0) scale(-1 1)`}>
        <path d={arc} stroke="#535152" strokeWidth="9.25" />
        <path d={arc} stroke={`url(#${id}rear)`} strokeWidth="8.3" />
        <path d={arc} stroke="#fff" opacity=".23" strokeWidth="1.5" transform="translate(2 -1)" />
      </g>
      <g id={id + "front"}>
        <path d={arc} stroke="#666464" strokeWidth="9.25" />
        <path d={arc} stroke={`url(#${id}steel)`} strokeWidth="8.3" />
        <path d={arc} stroke={`url(#${id}shine)`} strokeWidth="1.85" transform="translate(-1.85 -.6)" />
      </g>
    </defs>
    <ellipse cx={length / 2} cy="151" rx={length * .59} ry="11" fill={`url(#${id}ground)`} />
    <path d={ends} stroke="#646364" strokeWidth="9.3" />
    <path d={ends} stroke={`url(#${id}steel)`} strokeWidth="8.3" />
    {winding(true)}
    {winding(false)}
  </g>;
}

const Materials = memo(function Materials({ id }: { id: string }) {
  function finish(name: string, stops: [number, string][], wire = false) {
    return <linearGradient id={id + name} gradientUnits={wire ? "userSpaceOnUse" : "objectBoundingBox"}
      x1={0} x2={0} y1={wire ? 64.5 : 0} y2={wire ? 142.5 : 1}>
      {stops.map(([at, color]) => <stop key={at} offset={at / 100} stopColor={color} />)}
    </linearGradient>;
  }
  const paint = (name: string) => "url(#" + id + name + ")";
  return <defs>
    {finish("steel", [
      [0, "#555454"], [4, "#bcbaba"], [9, "#e1dfe0"], [12, "#aaa9a9"], [17, "#969595"],
      [36, "#efeeee"], [48, "#acabab"], [65, "#575656"], [66, "#484747"], [72, "#777575"],
      [87, "#eae9e9"], [93, "#fefefe"], [100, "#8b8a8a"],
    ], true)}
    {finish("shine", [
      [0, "#808080"], [4, "#fefefe"], [19, "#ddd"], [40, "#fff"], [66, "#878585"], [86, "#fff"], [100, "#c6c6c6"],
    ], true)}
    {finish("rear", [
      [0, "#9d9c9d"], [6, "#bcbabb"], [21, "#515051"], [37, "#868586"], [52, "#706f70"],
      [74, "#3a3939"], [86, "#252525"], [91, "#717171"], [100, "#aaa"],
    ], true)}
    {finish("side", [[0, "#bbb"], [28, "#818080"], [78, "#515051"], [100, "#aaa"]])}
    {finish("alloy", [[0, "#fff"], [9, "#f8f8f8"], [61, "#dedede"], [100, "#bebebe"]])}
    {finish("bolt", [[0, "#707070"], [30, "#b5b5b5"], [100, "#f4f4f4"]])}
    {finish("lip", [[0, "#ffd0b6"], [17, "#f35c1f"], [67, "#cf3606"], [100, "#b72c00"]])}
    {finish("bevel", [
      [0, "#ffc4a2"], [3, "#ff9860"], [7, "#ff813e"], [45, "#ff6324"],
      [83, "#ff6b2c"], [96, "#d63c07"], [100, "#a92c00"],
    ])}
    {finish("rim", [[0, "#ffe5cf"], [35, "#ff824a"], [83, "#ef5218"], [100, "#ff9961"]])}
    {finish("notch", [[0, "#9e3005"], [25, "#be3a09"], [87, "#d1470d"], [100, "#bc3609"]])}
    <radialGradient id={id + "face"} cx=".23" cy=".15" r=".85">
      <stop stopColor="#ff7e34" /><stop offset=".5" stopColor="#ff6221" /><stop offset="1" stopColor="#ff5014" />
    </radialGradient>
    <radialGradient id={id + "ground"}>
      <stop stopColor="#352a24" stopOpacity=".16" /><stop offset="1" stopColor="#352a24" stopOpacity="0" />
    </radialGradient>
    <radialGradient id={id + "shadow"}>
      <stop offset=".54" stopColor="#913605" stopOpacity=".32" />
      <stop offset=".76" stopColor="#b64711" stopOpacity=".11" />
      <stop offset="1" stopColor="#b64711" stopOpacity="0" />
    </radialGradient>
    <g id={id + "plate"}>
      <ellipse cx="155.5" cy="106" rx="14" ry="61" fill={paint("ground")} />
      <ellipse cx="155.5" cy="149" rx="12" ry="6" fill={paint("ground")} />
      <rect x="147.5" y="55.5" width="16.5" height="94" rx="7" fill={paint("side")} />
      <rect x="148" y="55.5" width="12.75" height="94" rx="6.3" fill={paint("alloy")} stroke="#b1b1b1" strokeWidth=".45" />
      {[64.5, 141].map(y => <g key={y} transform={`translate(154.5 ${y})`}>
        <circle r="3.6" fill="#777" />
        <circle r="2.95" fill={paint("bolt")} />
        <path d="M-2.1 2.1 2.1-2.1" stroke="#666" strokeWidth="1.2" />
      </g>)}
    </g>
    <g id={id + "knob"}>
      <circle cy="9" r="51" fill={paint("shadow")} />
      <circle cy="3" r="40" fill={paint("shadow")} />
      <circle cy="0.75" r="35.4" fill={paint("lip")} />
      <circle cy="-1.15" r="34.25" fill={paint("bevel")} stroke={paint("rim")} strokeWidth=".46" />
      <circle cy="-1.15" r="30.4" fill={paint("face")} />
      <path d="M-30.4 -1.15a30.4 30.4 0 0 0 60.8 0" stroke="#ff955e" strokeWidth=".65" opacity=".56" />
      <path d="M-30.4 -1.15a30.4 30.4 0 0 1 60.8 0" stroke="#d74609" strokeWidth="2.8" opacity=".16" />
      {[-7.5, 0, 7.5].map(dx => <g key={dx} transform={`translate(${dx - 1.98} ${-1.15 - (dx ? 9 : 12)})`}>
        <rect y=".88" width="3.96" height={dx ? 18 : 24} rx="1.98" fill="#ff9f63" />
        <rect width="3.96" height={dx ? 18 : 24} rx="1.98" fill={paint("notch")} />
        <rect y=".32" x=".6" width="2.76" height={dx ? 17.4 : 23.4} rx="1.38" fill="#982c06" opacity=".2" />
      </g>)}
    </g>
  </defs>;
});
