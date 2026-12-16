import { bridgeStats } from "@foreign-views/core";
import { PanelProbeView } from "./foreign-views.generated";
export { requiredViews } from "./foreign-views.generated";

// The identical component and application logic run in both hosts. The
// observer only drives the real control and reads its native response.
export function counter(done: (result: string) => void) {
  let count = 0;
  const view = new PanelProbeView({
    count,
    layout: { width: 320, height: 180 },
    onPress() { view.set({ count: ++count }); },
    onResult(result) {
      done(JSON.stringify({ count, bridge: bridgeStats(), ...JSON.parse(result) }));
    },
  });
  return view;
}
