import type { ComponentName } from "../../../packages/core/src/describe";
import { nativePackage, nativeSources } from "../../../packages/core/src/native-paths";
import type { Link } from "../../src/reference/model";
import { exampleLink, guideLink } from "./related";

type Note = {
  summary: string;
  details: string[];
  terms: string[];
  related: ComponentName[];
  native: [file: string, marker: string];
  links: Link[];
  window?: boolean;
};

const sample = (title: string, source: string) => ({ title, source });
const mail = sample("Mail window", "apps/mail/src/App.tsx");
const commands = sample("Mail toolbar", "apps/mail/src/controls.tsx");
const mailboxes = sample("Mail’s sidebar", "apps/mail/src/Mailboxes.tsx");
const waveform = sample("Waveform controls", "apps/waveform/src/App.tsx");
const lumen = sample("Lumen controls", "apps/lumen/src/App.tsx");
const relay = sample("Relay catalog", "apps/relay/src/Catalog.tsx");
const siri = sample("Siri conversation", "apps/siri/src/Transcript.tsx");
const navigation = sample("Compare the three renderers", "packages/core/tests/navigation.test.tsx");
const nativeNavigation = sample("Native window tests", nativePackage + "/Tests/ForeignViewsNativeTests/WindowNavigationTests.swift");
const accessibility = sample("Accessibility tests", "packages/core/tests/accessibility.test.tsx");
const controlValidation = sample("Control validation tests", "packages/core/tests/controls.test.ts");

export const notes: Record<ComponentName | "Style", Note> = {
  Style: {
    summary: "Shared props for sizing a view, styling it and describing it to assistive technology.",
    details: [
      "Pass these props directly to a component. Style is a TypeScript interface. It does not create a view. Content views apply padding before the frame, paint the background and border, then transform the result.",
      "Sizes and offsets use points. Colors use RGB integers in the range `0x000000` to `0xffffff`. Use opacity for transparency.",
      "Window declarations such as `SidebarItem` and `ToolbarGroup` configure AppKit controls. They consume only the settings documented for each control. AppKit determines their layout and appearance.",
    ],
    terms: ["shared props", "layout", "modifiers", "padding", "color", "motion", "a11y", "VoiceOver", "Liquid Glass"],
    related: ["VStack", "Text", "Action", "Button"], native: ["Renderer", "struct Style:"],
    links: [guideLink("layout"), { id: "modifiers", title: "Choose which view stretches" },
      { id: "text-symbols", title: "Style text and symbols" }, sample("Motion and materials", nativeSources + "/ForeignViewsNative/Effects.swift"),
      sample("Direct binding tests", "packages/core/tests/property-bindings.test.tsx"), accessibility],
  },
  SplitView: {
    summary: "Divide a standalone window into resizable columns with a native sidebar and unified toolbar.",
    details: [
      "Use one `SplitView` as the only window root. AppKit creates an `NSSplitViewController` for either window host. A Swift-owned panel leaves the window to its enclosing app.",
      "Set initial widths on nonfinal columns and leave room for the last pane. Keep column identities stable so dragging a divider survives a content update. Apply visual styles to views inside the panes.",
    ],
    terms: ["NSSplitViewController", "NSSplitView", "navigation", "split screen", "columns", "master detail", "window root"],
    related: ["Sidebar", "SplitPane", "Toolbar"],
    native: ["WindowNavigation", "let split = NSSplitViewController()"], window: true,
    links: [guideLink("windows"), exampleLink("mail"), mail, navigation, nativeNavigation],
  },
  SplitPane: {
    summary: "Host one content view in a resizable column of a SplitView.",
    details: [
      "Set `width` on a nonfinal column for its initial size. The last pane takes the remaining width. Drag limits come from `minWidth` and `maxWidth`. The default minimum is 80 points or a smaller supplied maximum.",
      "The content starts below the window’s top safe area. Apply backgrounds, insets and accessibility grouping to the child. Give separate panes separate identities.",
    ],
    terms: ["NSSplitViewItem", "column", "detail", "divider", "resizing"],
    related: ["SplitView", "Sidebar", "Toolbar"],
    native: ["WindowNavigation", "class WindowPane:"], window: true,
    links: [guideLink("windows"), exampleLink("mail"), mail, navigation],
  },
  Toolbar: {
    summary: "Install native window commands, search and tracking separators in a SplitView.",
    details: [
      "AppKit renders an `NSToolbar`, chooses Liquid Glass backgrounds and moves commands into overflow as space shrinks. Use labels for icon commands so they make sense in overflow and to VoiceOver.",
      "Each `Divider` tracks the next split boundary in order. A `Spacer` flexes unless it has a width, which requests a standard fixed space.",
      "One `TextField` becomes an `NSSearchToolbarItem`. Its preferred width defaults to 180 points and has a 30-point minimum. Press Command-F to focus search and Return to submit. Keep the field mounted while changing its value.",
    ],
    terms: ["NSToolbar", "NSSearchToolbarItem", "NSTrackingSeparatorToolbarItem", "Liquid Glass", "titlebar", "search", "overflow", "Command-F"],
    related: ["SplitView", "ToolbarGroup", "TextField", "Divider", "Spacer"],
    native: ["WindowToolbar", "class WindowToolbar:"], window: true,
    links: [guideLink("windows"), exampleLink("mail"), commands, navigation, nativeNavigation],
  },
  ToolbarGroup: {
    summary: "Keep related toolbar commands in one native group as the window resizes.",
    details: [
      "Place a `ToolbarGroup` directly inside `Toolbar`. AppKit presents an expanded `NSToolbarItemGroup` with momentary actions. Each command keeps its own handler.",
      "Supply `accessible` to name the group or let the toolbar join its command labels. Give each icon a distinct action name.",
    ],
    terms: ["NSToolbarItemGroup", "segment", "commands", "button group", "Liquid Glass"],
    related: ["Toolbar", "Button", "Menu"],
    native: ["WindowToolbar", "case .toolbarGroup:"], window: true,
    links: [guideLink("windows"), exampleLink("mail"), commands, navigation],
  },
  Sidebar: {
    summary: "Place a native source list at the leading edge of a SplitView.",
    details: [
      "AppKit provides an `NSOutlineView` with keyboard navigation, disclosure and selection. Set `width` for initial placement and `minWidth` or `maxWidth` to constrain resizing. The minimum defaults to 140 points or a smaller supplied maximum.",
      "Keep the column mounted while hiding it. Use `collapsed` for the whole sidebar, `expanded` for open branches and `selected` for the current item. Each represents a separate decision.",
    ],
    terms: ["NSOutlineView", "source list", "outline", "tree", "collapse", "navigation", "mailboxes"],
    related: ["SplitView", "SidebarItem", "SidebarSection", "SidebarFooter"],
    native: ["WindowSidebar", "class WindowSidebar:"], window: true,
    links: [guideLink("mail-guide"), exampleLink("mail"), mailboxes, navigation, nativeNavigation],
  },
  SidebarSection: {
    summary: "Group sidebar rows under a heading the user can expand or collapse.",
    details: [
      "Place sections directly in `Sidebar`. A heading groups its child rows. Put selectable destinations in `SidebarItem` children.",
      "Set `defaultExpanded` once to choose the initial state. To preserve a user’s choice when filtering removes the section, store disclosure outside the filtered tree and supply `expanded`.",
    ],
    terms: ["NSOutlineView", "source list", "heading", "section header", "disclosure", "collapsed"],
    related: ["Sidebar", "SidebarItem"],
    native: ["WindowSidebar", "heading = node.kind == .sidebarSection"], window: true,
    links: [guideLink("mail-guide"), exampleLink("mail"), mailboxes, navigation],
  },
  SidebarItem: {
    summary: "Add a selectable source-list row with an optional symbol, count, disclosure triangle and context menu.",
    details: [
      "Nest rows under `SplitView` → `Sidebar` → `SidebarSection`, directly inside a sidebar, or under another item. AppKit supplies native keyboard selection and disclosure. Give each row a stable identity. Selecting the same row again does not fire another selection change.",
      "Store the active row ID in `onPress` and derive each row’s `selected` value from that ID. Opening a folder is independent of selecting a row. AppKit reveals a selected child by opening its ancestors unless you control disclosure. In that case, open them in your state.",
      "Nest a `Menu` with `variant=\"context\"` under the item. Right-click targets the clicked row, even when another row is selected. Shift-F10 and the accessibility Show Menu action target the selected row. Capture the row ID in each command.",
    ],
    terms: ["NSOutlineView", "source list", "folder", "mailbox", "row", "selection", "disclosure", "right click", "Show Menu", "Shift-F10"],
    related: ["Sidebar", "SidebarSection", "Menu", "SplitPane", "Toolbar"],
    native: ["WindowSidebar", "child.kind == .sidebarItem"], window: true,
    links: [guideLink("mail-guide", "mail-target"), exampleLink("mail"), { id: "keep-folders-open", title: "Keep a folder open during search" },
      mailboxes, navigation, nativeNavigation],
  },
  SidebarFooter: {
    summary: "Keep a status line or control visible below the scrolling sidebar rows.",
    details: [
      "Add one footer inside `Sidebar`. The default height is 48 points. Set `height` on the footer and style the enclosed view to fit that space.",
      "Set `hidden` on the footer to give the space back to the outline. Use readable text alongside a status symbol so its meaning survives without color.",
    ],
    terms: ["pinned", "status", "bottom", "progress", "NSOutlineView"],
    related: ["Sidebar", "SidebarItem", "HStack"],
    native: ["WindowSidebar", "$0.kind == .sidebarFooter"], window: true,
    links: [guideLink("mail-guide"), exampleLink("mail"), mailboxes, nativeNavigation],
  },
  VStack: {
    summary: "Stack views vertically in SwiftUI with a shared horizontal alignment.",
    details: [
      "Use `align=\"leading\"` for a column of labels. A stack lays out all its children. For a long feed, put the rows directly in a `ScrollView`.",
      "A named accessibility group lets people navigate related controls together while retaining their individual actions.",
    ],
    terms: ["vertical stack", "column", "gap", "layout"], related: ["HStack", "ZStack", "ScrollView", "Spacer"],
    native: ["Renderer", "VStack(alignment: horizontal"], links: [guideLink("layout"), waveform, accessibility],
  },
  HStack: {
    summary: "Arrange labels and controls in one horizontal row.",
    details: [
      "Use `alignY` to align views of different heights. Add a `Spacer` before trailing controls and use `fill` when the row should occupy the available width.",
      "Use an `Action` when the whole row represents a single command. Keep independently actionable children in an ordinary stack.",
    ],
    terms: ["horizontal stack", "row", "gap", "layout"], related: ["VStack", "Spacer", "Action"],
    native: ["Renderer", "HStack(alignment: vertical"], links: [guideLink("layout"), waveform, accessibility],
  },
  ZStack: {
    summary: "Layer views on top of one another with a common alignment.",
    details: [
      "Use `align` and `alignY` to place a badge over a corner or center a control over a background. Apply offsets to individual children for finer positioning.",
      "Mark purely decorative layers with `accessibilityHidden` and keep essential controls visible and reachable.",
    ],
    terms: ["overlay", "layers", "background", "stacking", "z order"], related: ["HStack", "VStack", "LinearGradient"],
    native: ["Renderer", "ZStack(alignment:"], links: [guideLink("layout"), exampleLink("lumen"), lumen],
  },
  FixedRows: {
    summary: "Render a fixed-height list while the native scroll view reports which records to supply.",
    details: [
      "For an array of data, start with `List` from the same SwiftUI entry point as `FixedRows`. Use `FixedRows` when you own the slice or load pages yourself. Keep durable selection and edit state outside rows that can unmount.",
      "To window the data, seed `first` with 0 and provide up to 64 rows. The native view requests at least 64 rows at a time and moves the start in blocks of 16 to include nearby rows. Clamp the requested slice to the data, especially after filtering.",
      "Omit `first` to keep all TypeScript rows mounted. SwiftUI still draws a window of rows. The callback is required by the type even in that mode.",
    ],
    terms: ["virtual list", "windowing", "range", "pagination", "overscan", "row height", "List"],
    related: ["ScrollView", "Action"], native: ["FixedRows", "struct FixedRows:"], links: [
      guideLink("lists"), exampleLink("relay"),
      { id: "api-packages-swiftui-react--List", title: "React List" }, { id: "api-packages-swiftui-solid--List", title: "Solid List" },
      sample("React List implementation", "packages/swiftui/src/react-list.tsx"), sample("Solid List implementation", "packages/swiftui/src/solid-list.ts"), relay],
  },
  ScrollView: {
    summary: "Scroll a column of variable-height content with native vertical scrolling.",
    details: [
      "The default lazy stack defers SwiftUI layout for distant children. TypeScript still creates the declared children. For large data sets with equal row heights, import `List` or `FixedRows` from the same SwiftUI entry point.",
      "For a transcript, provide a `scrollToEnd` token. Change it when a new message should bring the reader back to the bottom.",
    ],
    terms: ["LazyVStack", "vertical scroll", "chat", "scroll to bottom", "transcript"], related: ["VStack", "FixedRows"],
    native: ["Controls", "struct NativeScroll:"], links: [guideLink("lists"), exampleLink("siri"), siri],
  },
  Action: {
    summary: "Turn a custom row of views into one accessible, keyboard-activatable button.",
    details: [
      "The native target is a plain SwiftUI button. Its horizontal stack includes padding in the rectangular hit area. Use `fill` to make empty space in a row clickable.",
      "Supply an explicit label and optionally attach a context menu. For a conventional glass button with a title or symbol, use `Button`.",
    ],
    terms: ["clickable row", "tap", "onClick", "hit target", "context menu", "custom button"],
    related: ["Button", "HStack", "Menu"],
    native: ["Controls", "struct NativeAction:"],
    links: [guideLink("controls"), exampleLink("pulse"), relay, accessibility],
  },
  Spacer: {
    summary: "Use available space to push siblings apart in a stack or toolbar.",
    details: [
      "In a stack the spacer can shrink to zero points. Use the shared `width` or `height` to request a fixed gap. For equal gaps throughout a row, set `spacing` on its parent.",
      "Inside `Toolbar`, omit the width for flexible space. Supplying a width requests the standard AppKit fixed space. The toolbar chooses the actual distance.",
    ],
    terms: ["flex", "spring", "flexible space", "gap", "alignment"], related: ["HStack", "VStack", "Toolbar"],
    native: ["Renderer", "Spacer(minLength:"], links: [guideLink("layout"), commands, waveform],
  },
  Divider: {
    summary: "Separate neighboring views, menu commands or toolbar columns with a native rule.",
    details: [
      "Content uses a SwiftUI divider by default. Use `vertical` in a horizontal row. In menus, a divider creates a command separator.",
      "Each toolbar divider tracks the next split boundary. Keep the number of toolbar dividers within the number of boundaries in the window.",
    ],
    terms: ["separator", "hairline", "NSTrackingSeparatorToolbarItem", "rule"], related: ["Toolbar", "HStack", "Menu"],
    native: ["Renderer", "case .divider:"], links: [guideLink("layout"), commands, navigation],
  },
  Text: {
    summary: "Display a label or paragraph as native text with system typography.",
    details: [
      "Use text children for ordinary content. For frequent updates, a direct `bind` subscription changes the label without a component render. Supplying both sources throws an error.",
      "A bound record can own text, RGB color and opacity. Avoid setting those same color or opacity fields through other props. Enable `selectable` for values readers may want to copy.",
    ],
    terms: ["label", "font", "paragraph", "text wrapping", "typography", "binding", "BoundText", "copy"],
    related: ["TextField", "Symbol"],
    native: ["Renderer", "struct StyledText:"],
    links: [guideLink("layout"), waveform, sample("Text binding tests", "packages/core/tests/bindings.test.tsx")],
  },
  Symbol: {
    summary: "Display a system SF Symbol with a chosen size, stroke weight and foreground color.",
    details: [
      "Use `icon` for the system name and `accessible` for its human meaning. Mark a redundant icon beside a text label with `accessibilityHidden`.",
      "Use a button’s own `icon` for a standard command. Use `Symbol` inside `Action` when the target needs both an icon and custom content.",
    ],
    terms: ["SF Symbols", "systemName", "glyph", "icon", "pictogram"], related: ["Image", "Action", "Button"],
    native: ["Renderer", "case .symbol:"], links: [guideLink("layout"), relay, accessibility],
  },
  Image: {
    summary: "Display embedded image bytes inside a native view.",
    details: [
      "Encode image bytes as Base64 before rendering. Give the image a frame in points. The decoder reads the first frame and limits its longest side to 4,096 pixels. A photo glyph indicates a decoding failure.",
      "Images are decorative by default. Set `accessible` to describe meaningful content. Use `Symbol` to reference a system image by name.",
    ],
    terms: ["Base64", "data URL", "PNG", "JPEG", "thumbnail", "ImageIO", "alt text"], related: ["Symbol", "ZStack"],
    native: ["EmbeddedImage", "struct EmbeddedImage:"], links: [guideLink("layout"), exampleLink("siri"), siri],
  },
  Button: {
    summary: "Trigger a command with a native text or symbol button.",
    details: [
      "A standalone button uses SwiftUI glass by default. Inside a toolbar, AppKit supplies the item and its overflow presentation. Inside a menu the same declaration becomes a command.",
      "Keep the label specific even for an icon. Use `help` for a longer explanation or `accessible` to customize the spoken name. Give separate commands separate shortcuts.",
    ],
    terms: ["command", "click", "onClick", "press", "keyboard shortcut", "Liquid Glass", "NSToolbarItem"],
    related: ["Action", "Menu", "ToolbarGroup"],
    native: ["Controls", "struct NativeButton:"],
    links: [guideLink("controls"), exampleLink("waveform"), waveform, commands],
  },
  Menu: {
    summary: "Offer commands in a native pop-up, submenu or contextual menu.",
    details: [
      "A regular menu owns its trigger. For a right-click menu, place `Menu variant=\"context\"` directly under the target row. Keep commands tied to that row’s identity.",
      "Use short action labels. Give a checkable menu button a boolean `selected` and update it on activation. Use a divider between command groups.",
    ],
    terms: ["NSMenu", "submenu", "right click", "context menu", "dropdown", "checkmark"],
    related: ["Button", "Action", "SidebarItem", "Divider"],
    native: ["Controls", "struct NativeMenu:"],
    links: [guideLink("mail-guide"), { id: "mail-target", title: "Act on the clicked mailbox" }, exampleLink("mail"), mail, mailboxes],
  },
  TextField: {
    summary: "Edit a controlled string in a single-line field, multiline editor or native toolbar search field.",
    details: [
      "Write the full string from `onChange` back to `value`. To delay an expensive search, debounce the search work while keeping the field value current.",
      "Return submits and clears focus in a single-line content field. A multiline editor inserts a line break. In a toolbar, Command-F focuses the search field.",
    ],
    terms: ["input", "TextEditor", "NSSearchToolbarItem", "search", "placeholder", "multiline", "Return", "focus"],
    related: ["Toolbar", "Text"],
    native: ["Controls", "struct NativeField:"],
    links: [guideLink("controls"), exampleLink("mail"), mail, commands],
  },
  Toggle: {
    summary: "Expose a boolean setting as a labeled native switch.",
    details: [
      "Pair `value` with `onChange`. Supply the new boolean on the next render to accept a change. Use `disabled` to make an unavailable setting clear.",
      "The switch uses a fixed native size. Place it in a flexible row with a spacer if the surrounding layout needs to stretch.",
    ],
    terms: ["boolean", "switch", "on off", "checkbox", "controlled"], related: ["Slider", "HStack"],
    native: ["Renderer", "case .toggle:"], links: [guideLink("controls"), exampleLink("waveform"), waveform],
  },
  Slider: {
    summary: "Adjust a controlled number continuously within an inclusive range.",
    details: [
      "Write each `onChange` value back to state. An invalid range or value outside the bounds raises a `RangeError` in TypeScript. Clamp the value when changing the limits.",
      "The control keeps its label for assistive technology. Use `Text` with `digits` for a visible readout that stays steady as the thumb moves.",
    ],
    terms: ["range", "thumb", "volume", "numeric", "continuous", "controlled"], related: ["Text", "Toggle"],
    native: ["Renderer", "case .slider:"], links: [guideLink("controls"), exampleLink("lumen"), lumen, controlValidation],
  },
  MeshGradient: {
    summary: "Blend a grid of colors in SwiftUI and optionally move its control points over time.",
    details: [
      "Start with a rectangle covering coordinates 0 to 1 on each axis. Match the number of points and colors and complete every row. Invalid dimensions fail before the update crosses the native bridge.",
      "A wave samples `base + amplitude × sin(time × frequency + phase)` on the native timeline. Time is in seconds, frequency in radians per second and phase in radians, default zero. Mark decorative backgrounds with `accessibilityHidden`.",
    ],
    terms: ["Wave", "mesh", "gradient", "TimelineView", "animated background", "coordinates"],
    related: ["LinearGradient", "MetalView", "ZStack"],
    native: ["Renderer", "struct AnimatedMesh:"],
    links: [guideLink("layout"), controlValidation],
  },
  LinearGradient: {
    summary: "Paint a horizontal or vertical strip of evenly spaced colors.",
    details: [
      "Give the gradient an explicit frame or let it fill a layer in a `ZStack`. Place labels and controls after it in source order.",
      "Check that text remains readable across the full gradient. Hide decorative backgrounds from assistive technology and include a label for any data encoded by color.",
    ],
    terms: ["gradient", "background", "color stops", "RGB"], related: ["MeshGradient", "ZStack"],
    native: ["Renderer", "LinearGradient(colors:"], links: [guideLink("layout"), exampleLink("lumen"), lumen],
  },
  MetalView: {
    summary: "Run a fragment shader and optional point pass in a native MetalKit surface.",
    details: [
      "Metal owns the draw loop. View dimensions use points. The shader sees drawable pixels in `FVFrame.size` and seconds in `time` and `delta`. Use `uniforms` for values that change often. Replacing the shader requires compilation.",
      "For drag-to-rotate controls, supply `orbitOffset` and seed yaw and pitch in neighboring uniforms. The native surface constrains pitch to ±π/2 and responds without TypeScript processing every frame. Pair a gesture with accessible controls for the same operation.",
      "Use `onError` to surface shader errors. Invalid texture dimensions, point buffer lengths or orbit offsets can fail earlier during property validation.",
    ],
    terms: ["MetalKit", "MTKView", "GPU", "MSL", "fvFragment", "FVFrame", "FVVertex", "shader", "PNG", "orbit"],
    related: ["Slider", "ZStack", "MeshGradient"], native: ["MetalSurface", "struct MetalSurface:"],
    links: [guideLink("metalview"), { id: "bindings", title: "Pass data to the shader" },
      exampleLink("lumen"), exampleLink("scope"), { id: "api-packages-metal", title: "@foreign-views/metal" },
      lumen, sample("Shader interface", nativeSources + "/ForeignViewsNative/MetalProgram.swift"), sample("Metal tests", "packages/core/tests/metal.test.ts")],
  },
  WebView: {
    summary: "Embed trusted HTML in a SwiftUI wrapper around WebKit’s `WKWebView`.",
    details: [
      "Each web view uses a nonpersistent data store. The built-in content policy allows inline styles and data images. The native host blocks navigation away from the inline document. Scripts are off by default. Use `interactive` to enable inline scripts and the string message bridge for trusted content.",
      "Keep `html` stable to preserve page state. Listen with `window.addEventListener(\"foreignViews\", handler)` and send updates through `payload`. The page can reply with `window.webkit.messageHandlers.foreignViews.postMessage(\"ready\")`.",
      "Use semantic HTML and label interactive elements inside the document. Never insert untrusted messages as markup or treat them as executable code.",
    ],
    terms: ["WebKit", "WKWebView", "HTML", "JavaScript", "postMessage", "inline scripts", "foreignViews", "CSP"],
    related: ["Text", "Image", "MetalView"], native: ["LocalWebView", "struct LocalWebView:"],
    links: [guideLink("webview"), { id: "web-messages", title: "Send a message from HTML" }, exampleLink("lumen"),
      waveform, sample("Relay message bridge", "apps/relay/src/Telemetry.tsx")],
  },
};
