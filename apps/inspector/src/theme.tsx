import { HStack, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui/react";

export const canvas = 0x111318, pane = 0x171a20, raised = 0x232831, edge = 0x2d323d;
export const paper = 0xf4f6fa, soft = 0xb6bfcd, dim = 0x929fb4, active = 0x25405a;
export const blue = 0x86caff, mint = 0x67dcc1, violet = 0xc3abff, gold = 0xf6c176;

const icons: Record<string, string> = {
  root: "macwindow", vstack: "rectangle.split.1x2", hstack: "rectangle.split.2x1",
  zstack: "square.stack.3d.up", scroll: "scroll", list: "list.bullet",
  text: "textformat", symbol: "star", image: "photo", button: "rectangle.roundedtop",
  action: "hand.tap", field: "character.cursor.ibeam", toggle: "switch.2",
  slider: "slider.horizontal.3", metal: "cube", web: "globe", mesh: "square.grid.3x3",
  spacer: "arrow.left.and.right", divider: "minus", gradient: "circle.lefthalf.filled",
  menu: "menubar.rectangle",
};
export function Icon({ kind, size = 12 }: { kind: string; size?: number }) {
  const color = ["metal", "web", "mesh", "gradient", "image"].includes(kind) ? gold
    : ["action", "button", "toggle", "slider", "field", "menu"].includes(kind) ? mint
    : ["text", "symbol"].includes(kind) ? violet : blue;
  return <Symbol icon={icons[kind] ?? "square"} width={size + 5} color={color} symbolSize={size} />;
}
export function Rule() { return <HStack fill height={1} background={edge} />; }
export function Separator() { return <VStack width={1} grow background={edge} />; }
export function Heading({ title, meta }: { title: string; meta?: string }) {
  return <HStack fill height={42} insetX={16}>
    <Text size={14} weight="semibold" color={paper}>{title}</Text>
    <Spacer />
    {meta && <Text size={11} digits color={dim} singleLine>{meta}</Text>}
  </HStack>;
}
export function Message({ text }: { text: string }) {
  return <VStack fill grow insetX={18}>
    <Text size={12} color={soft}>{text}</Text>
  </VStack>;
}
