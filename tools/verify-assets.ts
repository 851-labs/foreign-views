import { strict as assert } from "node:assert";
import { rename } from "node:fs/promises";
import { dirname } from "node:path";

// Continue in the same disposable native window after testing state updates.
export async function verifyAssets(
  entry: string, renderer: "react" | "solid", stdout: () => string,
  until: (match: () => boolean, label: string) => Promise<void>,
) {
  const dir = dirname(entry);
  const data = dir + "/data.json";
  await Bun.write(data, '{"name":"Alpha"}');
  await Bun.write(entry, `
    import { Text } from "@foreign-views/${renderer}";
    import data from "./data.json";
    export const windowOptions = { title: "Asset Test", width: 310, height: 150 };
    export default function AssetReadout() {
      console.log("data:", data.name);
      return <Text>{data.name}</Text>;
    }
  `);
  await until(() => stdout().includes("data: Alpha"), "JSON fixture");
  await Bun.write(data + ".new", '{"name":"Beta"}');
  await rename(data + ".new", data);
  await until(() => stdout().includes("data: Beta"), "atomically replaced JSON");
  await Bun.sleep(150);
  const before = stdout().match(/refresh\]/g)?.length;
  await Bun.write(dir + "/unrelated.tsx", "export default 123;");
  await Bun.sleep(400);
  assert.equal(stdout().match(/refresh\]/g)?.length, before, "An unrelated edit caused a refresh");
  await Bun.write(data, '{"name":"Gamma"}');
  await until(() => stdout().includes("data: Gamma"), "JSON edit after unrelated change");
  console.log(renderer, "· refreshed imported JSON after atomic and ordinary saves, ignored an unrelated sibling");
}
