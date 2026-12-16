import type { ComponentType, ReactNode } from "react";
import type { Kind } from "./schema";

export interface Style {
  width?: number; height?: number; minWidth?: number; minHeight?: number;
  maxWidth?: number; maxHeight?: number; fill?: boolean; grow?: boolean;
  insetX?: number; top?: number; bottom?: number; leading?: number; trailing?: number;
  glass?: "capsule" | number; secondary?: boolean; color?: number; tint?: number;
  background?: number; radius?: number; border?: number;
  opacity?: number; fade?: number; transition?: boolean; disabled?: boolean;
  help?: string; accessible?: string;
}
type Stack = Style & {
  children?: ReactNode; spacing?: number;
  align?: "leading" | "center" | "trailing";
  alignY?: "top" | "center" | "bottom";
};
type Label = string | number | readonly (string | number)[];
type ButtonProps = Style & {
  children?: Label; label?: string; onPress: () => void;
  icon?: string; symbolSize?: number; prominent?: boolean; large?: boolean; bounce?: number;
  variant?: "plain" | "glass" | "borderless";
};
export type Wave = number | { base: number; amplitude: number; frequency: number; phase?: number };
export interface MetalProps extends Style {
  /** MSL fragment function using GWVertex, GWFrame and optional device buffer 1. */
  shader: string;
  /** First 16 floats are also available in GWFrame.params. */
  uniforms?: readonly number[] | Float32Array;
  /** Optional read-only R8Unorm texture at fragment texture(0). */
  texture?: { width: number; height: number; pixels: Uint8Array };
  /** One float4 per point in the optional gwPointVertex / gwPointFragment pass. */
  particles?: Float32Array;
  paused?: boolean; speed?: number; fps?: number;
  /** Increment a token to reset the animation clock or open the PNG save sheet. */
  reset?: number; capture?: number;
  onDrag?: (point: { x: number; y: number; dx: number; dy: number }) => void;
  onStats?: (fps: number, elapsedSeconds: number) => void;
  onCapture?: (filename: string) => void;
  onError?: (message: string) => void;
}
export interface WebProps extends Style {
  /** Trusted inline markup. Interactive pages explicitly opt in to scripts. */
  html: string; interactive?: boolean; payload?: string;
  onMessage?: (value: string) => void;
}
export interface WindowOptions {
  title: string; width: number; height: number; appearance?: "light" | "dark";
  minWidth?: number; minHeight?: number; background?: number;
}

// React host elements are string tags at runtime. Exporting them under typed
// names keeps TSX ergonomic and avoids an extra wrapper fiber for every label.
function host<P>(kind: Kind) { return kind as unknown as ComponentType<P>; }
export const VStack = host<Stack>("vstack");
export const HStack = host<Stack>("hstack");
export const ZStack = host<Stack>("zstack");
/** @internal Low-level host used by List. */
export const FixedRows = host<Stack & {
  itemCount: number; rowHeight: number; first?: number; indicator?: boolean;
  onRange: (range: {first: number; count: number}) => void;
}>("list");
export const ScrollView = host<Stack & { lazy?: boolean; indicator?: boolean }>("scroll");
export const Action = host<Stack & { label: string; selected?: boolean; onPress: () => void }>("action");
export const Spacer = host<Style>("spacer");
export const Divider = host<Style & { vertical?: boolean }>("divider");
export const Text = host<Style & {
  children: Label; weight?: "medium" | "semibold" | "bold" | "heavy" | "light";
  size?: number; rounded?: boolean; mono?: boolean; italic?: boolean; digits?: boolean;
  singleLine?: boolean; numeric?: boolean; tracking?: number; lineLimit?: number;
  scale?: number; selectable?: boolean;
}>("text");
export const Symbol = host<Style & { icon: string; symbolSize?: number }>("symbol");
export const Button = host<ButtonProps>("button");
export const TextField = host<Style & {
  label: string; value: string; onChange: (value: string) => void; onSubmit?: () => void;
  variant?: "plain" | "rounded";
}>("field");
export const Toggle = host<Style & {
  label: string; value: boolean; onChange: (on: boolean) => void;
}>("toggle");
export const Slider = host<Style & {
  value: number; label: string; onChange: (value: number) => void; min?: number; max?: number;
}>("slider");
export const MeshGradient = host<Style & {
  columns: number; points: [Wave, Wave][]; colors: number[];
}>("mesh");
export const LinearGradient = host<Style & { colors: readonly number[]; vertical?: boolean }>("gradient");
export const MetalView = host<MetalProps>("metal");
export const WebView = host<WebProps>("web");
