import { kindsByName, type ComponentProps } from "@foreign-views/core";
import type { ComponentType, ReactNode } from "react";
export type { Style, Wave, MetalProps, WebProps, WindowOptions } from "@foreign-views/core";

// Host tags are string values at runtime. This avoids one wrapper fiber per
// native element while keeping JSX children and callbacks fully typed.
type Native = ComponentProps<ReactNode>;
export const {
  VStack, HStack, ZStack, FixedRows, ScrollView, Action, Spacer, Divider,
  Text, Symbol, Image, Button, Menu, TextField, Toggle, Slider, MeshGradient,
  LinearGradient, MetalView, WebView,
} = kindsByName as unknown as { [K in keyof Native]: ComponentType<Native[K]> };
