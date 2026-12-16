import { connect, type Factory } from "./connect";
import { host, report } from "./environment";
import type { WindowOptions } from "../components";

export { bridgeStats, nativeCapabilities } from "./runtime";

// The Swift executable already evaluates the entry on a private serial
// queue. Unlike the Bun executable it never evaluates the entry twice.
export function launch(main: () => unknown) { return main(); }

export function openRuntime<View>(
  { requires, ...window }: WindowOptions,
  create: Factory<View>,
  _renderer: string,
) {
  const render = connect(create, requires);
  const reason = host.open!(JSON.stringify(window));
  if (reason) throw Error(reason);
  function close() { host.close!(); }
  return { render, close, report };
}
