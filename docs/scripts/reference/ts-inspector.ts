const api = {
  bytes: "Number of bytes in the submitted packet, including the version and command count.",
  commands: "Number of native operations in this packet.",
  properties: "Count of property writes and clears encoded in the update.",
  encodeMs: "Milliseconds spent preparing the native packet on the script side.",
  nativeMs: "Milliseconds spent in the synchronous native submission.",
  nodes: "Mounted nodes after the commit, excluding the synthetic root.",
};

const totals = {
  commits: "Total accepted updates in this window.",
  bytes: "Total packet bytes submitted since the window opened.",
  commands: "Total native operations across accepted updates.",
  properties: "Total property writes and clears across accepted updates.",
  encodeMs: "Accumulated encoding time in milliseconds across accepted updates.",
  nativeMs: "Accumulated native submission time in milliseconds across accepted updates.",
  nodes: "Mounted nodes at the most recent commit, excluding the synthetic root.",
};

const point = {
  x: "Horizontal position in points from the window’s left edge.",
  y: "Vertical position in points from the window’s top edge.",
};

const batch = "Identifier shared by inputs delivered in the same dispatch.";
const atMs = "Elapsed milliseconds since the Inspector began observing the window.";
const id = "Mounted node ID in this window. IDs belong to a single rendering root.";

export const inspector: Record<string, Record<string, string>> = {
  CommitStats: api,
  bridgeStats: totals,
  Info: {
    pid: "Process identifier used by the Inspector’s `--pid` option.",
    renderer: "Adapter registered by the running window.",
    title: "Shortened window title, available when label sharing is enabled.",
    uptimeMs: "Elapsed milliseconds in this Inspector session.",
    nodes: "Current number of mounted elements, excluding the synthetic root.",
    commits: "Count of observed commits, including those outside the bounded history.",
    actions: "Whether the app accepts Inspector actions. Without opt-in the session is read-only.",
    labels: "Whether the app shares visible labels with the Inspector.",
    errors: "Number of errors observed during this Inspector session.",
    sources: "Whether the app has enabled source location reporting.",
  },
  Change: {
    id, op: "Operation decoded from the native packet, such as a property patch or child splice.",
    keys: "Names of affected fields. The Inspector omits their raw values here.",
  },
  Commit: {
    ...api, atMs, seq: "One-based commit sequence number within the session.",
    batch: "Present when the commit ran synchronously inside an input dispatch.",
    changes: "Changes decoded from this packet in command order.",
    lifetime: "Mount, removal and replacement counts recorded when lifetime tracing is enabled.",
  },
  Lifetime: {
    mounts: "Number of newly mounted instances during this commit.",
    unmounts: "Number of instances removed from the mounted set.",
    replaced: "Pairs an old and a new ID with the parent where the replacement occurred.",
  },
  Bridge: { ...totals, recent: "Bounded commit history in chronological order, limited by the query." },
  Sample: {
    pumps: "Total event pump iterations observed since the Inspector started.",
    pumpMs: "Mean iteration duration in milliseconds over the retained samples.",
    p95Ms: "95th percentile of retained pump durations in milliseconds.",
    maxMs: "Longest retained pump duration in milliseconds.",
    fps: "Latest frame rate reported by a mounted Metal surface within the past three seconds.",
    metalId: "ID of the Metal surface supplying the current frame rate.",
    recent: "Recent event pump durations in milliseconds, oldest first.",
  },
  InputEvent: {
    id, atMs, batch,
    event: "Host event name resolved through `EventID`.",
    source: "Distinguishes a native control event from a simulated Inspector action.",
    batchMs: "Elapsed dispatch time for the whole input batch. Each input repeats the same value.",
    batchSize: "Number of inputs dispatched together, including any that have since expired from history.",
    bytes: "Total packet bytes produced synchronously by this batch. Count once per batch.",
    firstCommit: "Sequence number of the first synchronous commit, if the batch triggered one.",
    lastCommit: "Sequence number of the last synchronous commit attributed to this batch.",
  },
  Explanation: {
    batch, events: "Retained inputs from the selected batch.",
    commits: "Synchronous commits linked to this batch. Later timer and promise work is excluded.",
    bytes: "Packet bytes attributed to this dispatch.",
    truncated: "True if the retained events or commits no longer cover the original batch.",
  },
  EventLog: {
    count: "Total individual inputs observed, including expired entries.",
    dispatchMs: "Total time spent dispatching all recorded input batches, in milliseconds.",
    recent: "Retained input events in chronological order, limited by the query.",
  },
  Dashboard: {
    info: "Running process identity, supported actions and current counts.",
    bridge: "Packet totals and recent commits.",
    frames: "Event pump durations and the latest available Metal frame rate.",
    events: "Input and dispatch history for the same window.",
  },
  Row: {
    id, kind: "Native tag such as `field` or `vstack`. Filter the tree with this string.",
    depth: "Indentation in the committed tree. Top-level views start at zero.",
    parent: "Parent’s ID, or null if there is no parent.",
    children: "Number of direct children at the last accepted update.",
    label: "Short control label available when the app shares labels.",
    actions: "Supported synthetic input operations for this node. The session must also allow actions.",
    hidden: "Includes inherited invisibility and zero opacity.",
    disabled: "True when this node or an ancestor disables interaction.",
  },
  Bounds: { ...point, width: "Measured width in points.", height: "Measured height in points." },
  Detail: {
    props: "Committed values suitable for inspection. Buffers and sensitive strings use placeholders.",
    bounds: "Native measurement when the host can locate this view.",
    source: "Opt-in file, line and column of the JSX opening element.",
  },
  Page: {
    nodes: "Matching nodes in committed display order after applying offset and limit.",
    total: "Number of matches before pagination.",
  },
  Query: {
    ...point, id,
    cmd: "Selects the request variant and determines which fields are valid.",
    limit: "History or tree page length from 1 to 250. Defaults to 100 for a tree and 25 for history.",
    offset: "Number of matching nodes to skip in a tree request. Defaults to zero.",
    kind: "Restrict the tree to this native tag.",
    search: "Match a component, node ID or enabled label. Use `@x,y` to hit-test a point.",
    batch: "Positive batch ID to explain. Omit it for the most recent input.",
    value: "Payload of a text, slider or toggle action. Button presses and submit actions need no payload.",
  },
};
