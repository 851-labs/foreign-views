export const targets = {
  logbook: "Logbook",
  scope: "Scope",
  tidepool: "Tidepool",
  folio: "Folio",
  swatchbook: "Swatchbook",
  pulse: "Pulse React",
  "pulse-solid": "Pulse Solid",
  lumen: "Lumen",
  relay: "Relay",
  waveform: "Waveform",
  inspector: "Foreign Views Inspector",
  mail: "Mail Demo",
  siri: "Siri Demo",
};

// These demos use only the portable runtime and their native modules.
// Logbook and Inspector use Node APIs, Relay uses Bun's gzip decoder, and
// Swatchbook is already a Swift app containing two embedded panels.
export const windowTargets: (keyof typeof targets)[] = [
  "scope", "tidepool", "folio", "pulse", "pulse-solid", "lumen", "waveform", "mail", "siri",
];

export function demoHelp(command: "build" | "dev", listOnly: boolean, checkout: boolean) {
  if (!checkout) return command === "build"
    ? "bun run build [--jsc] [--all-native] [--open]\n\nBuild the current app in dist/ or use --jsc for dist/jsc/."
    : "bun run dev [--inspect | --inspect-sources]\n\nWatch this project's entry file for edits.";
  const list = Object.entries(targets).map(([key, title]) =>
    key.padEnd(14) + title + (command === "dev" && key === "swatchbook" ? " (use bun run start swatchbook)" : "")
  ).join("\n");
  if (listOnly) return list;
  const usage = command === "build"
    ? `bun run start [demo]                         Build and open a demo
bun run build [demo ... | --all] [--open]    Build signed apps
bun run build --project DIR [--dist] [--solid]

Add --jsc for JavaScriptCore or --all-native to include every native feature.`
    : `bun run dev [demo | App.ts[x]] [--solid] [--inspect | --inspect-sources]

Watch a demo or entry file for edits. Use --solid for Pulse Solid by default.`;
  return usage + "\n\nThe default demo is pulse. Use --list for demo names or --help (-h) for usage.\n\n" + list;
}
