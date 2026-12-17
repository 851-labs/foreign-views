import { expect, test } from "bun:test";
import { join, resolve } from "node:path";

test("all workspaces share one root dependency catalog", async () => {
  const root = resolve(import.meta.dir, "../..");
  const manifest = await Bun.file(join(root, "package.json")).json();
  const packages = [manifest];
  for (const pattern of manifest.workspaces) {
    const files = new Bun.Glob(pattern + "/package.json").scanSync({ cwd: root });
    for (const file of files) packages.push(await Bun.file(join(root, file)).json());
  }

  const local = new Set(packages.map(pkg => pkg.name));
  const external = new Set<string>();
  for (const pkg of packages) {
    expect(pkg.catalogs, pkg.name).toBeUndefined();
    if (pkg !== manifest) expect(pkg.catalog, pkg.name).toBeUndefined();
    for (const group of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      for (const [name, spec] of Object.entries(pkg[group] ?? {})) {
        const field = `${pkg.name} ${group}.${name}`;
        if (local.has(name)) {
          expect(spec, field).toBe("workspace:*");
        } else if (group === "peerDependencies" && typeof spec === "string" && spec !== "catalog:") {
          // Bun.semver accepts protocol strings as wildcards, including named catalogs.
          expect(spec, field).toMatch(/^[~^<>= ]*\d[^:]*$/);
          expect(spec, field).not.toBe(manifest.catalog[name]);
          expect(Bun.semver.satisfies(manifest.catalog[name], spec), field).toBe(true);
        } else {
          expect(spec, field).toBe("catalog:");
          external.add(name);
        }
      }
    }
  }
  expect(Object.keys(manifest.catalog).sort()).toEqual([...external].sort());
});
