import { appkitPages } from "./appkit";
import { catalog } from "./catalog";
import { commandPages } from "./commands";
import { componentPages } from "./components";
import { configPages } from "./config";
import { swiftPages } from "./swift";
import { checkTypeScriptCoverage, typescriptReference } from "./typescript";

export async function reference(guideIds: Set<string>) {
  const sources = await Promise.all([componentPages(), appkitPages(), swiftPages(), commandPages(), configPages()]);
  const { pages, records } = typescriptReference();
  checkTypeScriptCoverage(records);
  return catalog([...sources.flat(), ...pages], records, guideIds);
}
