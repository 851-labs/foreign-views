// Verification must opt in to a visible desktop. Passing an environment to
// each child also covers Bun workers, standalone executables and Swift hosts.
export function visibleTests(env: NodeJS.ProcessEnv = process.env) {
  return env.FOREIGN_VIEWS_VISIBLE_TESTS === "1" && env.FOREIGN_VIEWS_OFFSCREEN !== "1";
}

export function requireDisplay(task: string, env: NodeJS.ProcessEnv = process.env) {
  if (!visibleTests(env)) {
    throw Error(task + " needs visible windows and can take focus. Run it in a dedicated macOS session with FOREIGN_VIEWS_VISIBLE_TESTS=1.");
  }
}

export function testWindowEnv(overrides: NodeJS.ProcessEnv = {}, env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  if (overrides.FOREIGN_VIEWS_SNAPSHOT) requireDisplay("Window capture", env);
  return {
    ...env,
    FOREIGN_VIEWS_TRACE: "1",
    FOREIGN_VIEWS_SNAPSHOT: "",
    ...overrides,
    FOREIGN_VIEWS_OFFSCREEN: visibleTests(env) ? "0" : "1",
  };
}
