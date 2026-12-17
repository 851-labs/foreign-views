import { strict as assert } from "node:assert";
import { rename } from "node:fs/promises";
import { dirname } from "node:path";
import type { TestWindow } from "../window-check";

// Continue in the same disposable native window after testing state updates.
export async function verifyAssets(entry: string, renderer: "react" | "solid", app: TestWindow) {
  const dir = dirname(entry);
  const data = dir + "/data.json";
  // The component logs during render, before the native commit returns.
  // Wait for that reload to finish before attributing any new reload to
  // the next file write. A busy window can take longer than a fixed delay.
  function finished(name: string) {
    const output = app.stdout, offset = output.indexOf("data: " + name);
    return offset >= 0 && output.indexOf("refresh]", offset) > offset;
  }
  await Bun.write(data, '{"name":"Alpha"}');
  await Bun.write(entry, `
    import { Text } from "@foreign-views/swiftui/${renderer}";
    import data from "./data.json";
    export const windowOptions = { title: "Asset Test", width: 310, height: 150 };
    export default function AssetReadout() {
      console.log("data:", data.name);
      return <Text>{data.name}</Text>;
    }
  `);
  await app.until(() => finished("Alpha"), "JSON fixture");
  await Bun.write(data + ".new", '{"name":"Beta"}');
  await rename(data + ".new", data);
  await app.until(() => finished("Beta"), "atomically replaced JSON");
  const before = app.stdout.match(/refresh\]/g)?.length;
  await Bun.write(data, '{"name":"Beta"}');
  await Bun.write(dir + "/unrelated.tsx", "export default 123;");
  await Bun.sleep(400);
  assert.equal(app.stdout.match(/refresh\]/g)?.length, before, "A redundant or unrelated save caused a refresh");
  await Bun.write(data, '{"name":"Gamma"}');
  await app.until(() => finished("Gamma"), "JSON edit after unrelated change");
  console.log(renderer, "· refreshed imported JSON after atomic and ordinary saves, ignored an unrelated sibling");
}
