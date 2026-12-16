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
