export interface State { title: string }
export interface Message extends State { count: number }

export function ready(send: (message: Message) => void) {
  let alive = true;
  const stop = setTimeout(() => { throw Error("Cancelled timer fired"); }, 1);
  clearTimeout(stop);
  queueMicrotask(() => {
    if (!alive) return;
    const next = setInterval(() => {
      clearInterval(next);
      send({ title: "ready", count: 0 });
    }, 5);
  });
  return () => { alive = false; };
}
