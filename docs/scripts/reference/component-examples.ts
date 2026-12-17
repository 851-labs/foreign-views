import { componentNames, describeComponent, toolkitFor, type ComponentName } from "../../../packages/core/src/describe";
import type { Example } from "../../src/reference/model";

export const renderers = ["React", "Solid"] as const;
type Renderer = typeof renderers[number];
type PageName = ComponentName | "Style";

export function componentPackage(name: ComponentName, renderer: Renderer) {
  return toolkitFor(name) + "/" + renderer.toLowerCase();
}

// A single JSX tree can use several toolkits. Derive imports from every tag,
// including the SwiftUI controls inside an AppKit toolbar or sidebar.
function exampleImports(view: string, renderer: Renderer) {
  const tags = new Set(Array.from(view.matchAll(/<([A-Z]\w*)\b/g), match => match[1]));
  const groups = new Map<string, ComponentName[]>();
  for (const tag of componentNames) {
    if (!tags.delete(tag)) continue;
    const path = componentPackage(tag, renderer);
    const group = groups.get(path);
    if (group) group.push(tag);
    else groups.set(path, [tag]);
  }
  if (tags.size) throw Error("Unknown example components " + [...tags].join(", "));
  return [...groups].map(([path, names]) =>
    `import { ${names.sort().join(", ")} } from "@foreign-views/${path}";`);
}

// Both renderers show the same screen. Keep Solid signal reads inside JSX,
// where the universal compiler can track them.
function screen(name: PageName, renderer: Renderer) {
  const state: string[] = [];
  const solid = renderer === "Solid";
  function local(key: string, initial: string) {
    const setter = "set" + key[0].toUpperCase() + key.slice(1);
    state.push("const [" + key + ", " + setter + "] = " + (solid ? "createSignal" : "useState") + "(" + initial + ");");
    return solid ? key + "()" : key;
  }

  function expression() {
    switch (name) {
      case "Style":
        return `<Text insetX={16} top={8} bottom={8} color={0xffffff}
      background={0x285df5} radius={12} weight="medium">
      Synced
    </Text>`;
      case "SplitView":
      case "SplitPane":
        return `<SplitView>
      <SplitPane width={240} minWidth={160} maxWidth={360}>
        <Text>Collections</Text>
      </SplitPane>
      <SplitPane minWidth={280}><Text>Book details</Text></SplitPane>
    </SplitView>`;
      case "Toolbar":
      case "ToolbarGroup": {
        const section = local("section", '"Books"');
        const query = local("query", '""');
        return `<SplitView>
      <Toolbar title={${section}} subtitle="Library">
        <Spacer/>
        <ToolbarGroup accessible="Collections">
          <Button label="Books" icon="books.vertical" onPress={() => setSection("Books")}/>
          <Button label="Audio" icon="headphones" onPress={() => setSection("Audio")}/>
        </ToolbarGroup>
        <TextField label="Search" value={${query}} onChange={setQuery}/>
      </Toolbar>
      <SplitPane><Text>{${query} || ${section}}</Text></SplitPane>
    </SplitView>`;
      }
      case "SidebarItem": {
        const open = local("open", "true");
        const current = local("current", '"Books"');
        return `<SplitView>
      <Sidebar width={220}>
        <SidebarSection label="Library">
          <SidebarItem label="Books" icon="books.vertical" badge="3"
            expanded={${open}} onExpandedChange={setOpen}
            selected={${current} === "Books"} onPress={() => setCurrent("Books")}>
            <SidebarItem label="Fiction" selected={${current} === "Fiction"}
              onPress={() => setCurrent("Fiction")}/>
            <Menu label="Book actions" variant="context">
              <Button label="Open Books" onPress={() => setCurrent("Books")}/>
            </Menu>
          </SidebarItem>
        </SidebarSection>
      </Sidebar>
      <SplitPane><Text>{${current}}</Text></SplitPane>
    </SplitView>`;
      }
      case "Sidebar":
      case "SidebarSection":
      case "SidebarFooter": {
        const current = local("current", '"Books"');
        return `<SplitView>
      <Sidebar width={220}>
        <SidebarSection label="Library">
          <SidebarItem label="Books" selected={${current} === "Books"}
            onPress={() => setCurrent("Books")}/>
          <SidebarItem label="Audio" selected={${current} === "Audio"}
            onPress={() => setCurrent("Audio")}/>
        </SidebarSection>
        <SidebarFooter height={40}><Text secondary>Synced</Text></SidebarFooter>
      </Sidebar>
      <SplitPane><Text>{${current}}</Text></SplitPane>
    </SplitView>`;
      }
      case "FixedRows": {
        const page = local("page", "{ first: 0, count: 64 }");
        return `<FixedRows itemCount={1000} rowHeight={32}
      first={${page}.first} onRange={setPage}>
      {Array.from({ length: Math.min(${page}.count, 1000 - ${page}.first) }, (_, i) =>
        <Text${solid ? "" : " key={page.first + i}"}>{${page}.first + i + 1}</Text>
      )}
    </FixedRows>`;
      }
      case "Action": {
        const pinned = local("pinned", "false");
        return `<Action label="Pin book" selected={${pinned}} onPress={() => setPinned(!${pinned})}
      spacing={8} insetX={12} top={8} bottom={8}>
      <Symbol icon={${pinned} ? "pin.fill" : "pin"} accessibilityHidden/>
      <Text>The Left Hand of Darkness</Text>
    </Action>`;
      }
      case "Button": {
        const count = local("count", "0");
        return `<HStack spacing={12}>
      <Text digits>{${count}}</Text>
      <Button label="Add one" icon="plus" prominent onPress={() => setCount(${count} + 1)}/>
    </HStack>`;
      }
      case "Menu": {
        const read = local("read", "false");
        return `<Menu label="Reading status">
      <Button label="Finished" selected={${read}} onPress={() => setRead(!${read})}/>
    </Menu>`;
      }
      case "Toggle":
        return `<Toggle label="Show previews" value={${local("show", "true")}} onChange={setShow}/>`;
      case "TextField":
        return `<TextField label="Name" variant="rounded" width={240}
      value={${local("name", '""')}} onChange={setName}/>`;
      case "Slider": {
        const volume = local("volume", "0.5");
        return `<HStack spacing={12}>
      <Slider label="Volume" width={220} value={${volume}} onChange={setVolume}/>
      <Text digits>{Math.round(${volume} * 100)}%</Text>
    </HStack>`;
      }
      case "MeshGradient":
        return `<MeshGradient width={320} height={180} columns={2} accessibilityHidden
      points={[[0, 0], [1, 0], [0, 1], [1, 1]]}
      colors={[0xf54963, 0x437dff, 0x8f77ff, 0xffb64c]}/>`;
      case "MetalView":
        return `<MetalView width={300} height={160} accessible="UV coordinates"
      shader={\`fragment float4 fvFragment(FVVertex v [[stage_in]],
          constant FVFrame &f [[buffer(0)]]) {
        return float4(v.uv, 0.8, 1.0);
      }\`}/>`;
      case "WebView": {
        const message = local("message", '"Waiting"');
        return `<VStack>
      <WebView height={80} interactive onMessage={setMessage}
        html={\`<button onclick="window.webkit.messageHandlers.foreignViews.postMessage('Ready')">
          Connect
        </button>\`}/>
      <Text>{${message}}</Text>
    </VStack>`;
      }
      default:
        return describeComponent(name).example;
    }
  }
  const view = expression();
  return { state, view };
}

export function componentExamples(name: PageName): Example[] {
  return renderers.map(renderer => {
    const { state, view } = screen(name, renderer);
    const solid = renderer === "Solid";
    const lines = [
      ...(solid ? ["/** @jsxImportSource @foreign-views/solid */"] : []),
      ...(state.length ? [solid ? 'import { createSignal } from "solid-js";' : 'import { useState } from "react";'] : []),
      ...exampleImports(view, renderer),
      "",
      `export const windowOptions = { title: "${name}", width: 760, height: 460 };`,
      "",
      "export default function App() {",
      ...state.map(line => "  " + line),
      "  return (",
      "    " + view,
      "  );",
      "}",
    ];
    return {
      title: renderer, language: "tsx", code: lines.join("\n"),
      note: "Save as `App.tsx` in a sample directory and run `bun run dev path/to/App.tsx` from the SDK checkout.",
    };
  });
}
