const shapes = {
  monitor: <><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-5 0h10"/></>,
  edit: <><path d="m15 5 4 4M3 21l5-1L21 7a2.8 2.8 0 0 0-4-4L4 16Z"/></>,
  document: <><path d="M5 3a1 1 0 0 1 1-1h8l5 5v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1ZM14 2v6h5M8 13h8M8 17h6"/></>,
  external: <path d="M6 18 18 6M6 6h12v12"/>,
  more: <path d="M5 12h.1m6.9 0h.1m6.9 0h.1" strokeWidth="3.5"/>,
  book: <><path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14"/></>,
  terminal: <><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m6 9 3 3-3 3m6 0h5"/></>,
  refresh: <><path d="M3 11a9 9 0 0 1 16-5l2 3m0-6v6h-6M21 13a9 9 0 0 1-16 5l-2-3m0 6v-6h6"/></>,
  apps: <><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></>,
  window: <><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2 10h20M6 7h.1M9 7h.1M12 7h.1"/></>,
  stack: <><path d="m12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5"/></>,
  controls: <><path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/></>,
  list: <><path d="M8 5h13M8 12h13M8 19h13M3 5h.6M3 12h.6M3 19h.6"/></>,
  web: <><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.6" ry="10"/><path d="M2 12h20"/></>,
  metal: <><path d="M12 2 2.5 7v10L12 22l9.5-5V7L12 2Zm0 10 9.5-5M12 12 2.5 7M12 12v10"/></>,
  bridge: <><path d="M12 8v4m-7 4v-4h14v4"/><rect x="9" y="2" rx="1.5" width="6" height="6"/><rect x="2" y="16" rx="1.5" width="6" height="6"/><rect x="16" y="16" rx="1.5" width="6" height="6"/></>,
  performance: <><path d="M1 13h5l4-10 4 18 4-10 1 2h4"/></>,
  search: <><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></>,
  menu: <><path d="M3 5h18M3 12h18M3 19h18"/></>,
  close: <><path d="M5 5l14 14M19 5 5 19"/></>,
  sun: <><circle cx="12" cy="12" r="4.5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M20 4l-1.5 1.5m-13 13L4 20"/></>,
  moon: <><path d="M11 2a10 10 0 1 0 11 11A8 8 0 0 1 11 2Z"/></>,
  copy: <><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v7a2 2 0 0 0 2 2"/></>,
  check: <><path d="m4 12 5 5L20 6"/></>,
  code: <><path d="m7 7-5 5 5 5m10 0 5-5-5-5M14 3l-4 18"/></>,
  frameworks: <><path d="m8 4-6 8 6 8m8-16 6 8-6 8M14 4l-4 16"/></>,
  inspect: <><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3"/><circle cx="11" cy="11" r="4"/><path d="m14 14 3 3"/></>,
  github: <><path fill="currentColor" stroke="none" d="M12 .8a11.5 11.5 0 0 0-3.64 22.4c.57.1.78-.25.78-.55v-2.16c-3.2.7-3.88-1.35-3.88-1.35-.52-1.33-1.28-1.69-1.28-1.69-1.04-.7.08-.69.08-.69 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.18-3.09-.12-.29-.51-1.47.11-3.06 0 0 .96-.3 3.17 1.18a11.1 11.1 0 0 1 5.76 0c2.2-1.48 3.17-1.18 3.17-1.18.63 1.59.24 2.77.12 3.06.73.8 1.18 1.83 1.18 3.09 0 4.42-2.69 5.39-5.26 5.68.42.36.79 1.06.79 2.15v3.15c0 .3.21.66.79.55A11.5 11.5 0 0 0 12 .8Z"/></>,
} as const;

export type IconName = keyof typeof shapes;

export function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{shapes[name]}</svg>;
}
