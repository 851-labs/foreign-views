import { button, label as textField } from "@foreign-views/appkit";

export const requirements = { requires: [button, textField] };
export const channels = ["hue", "saturation", "brightness"] as const;
export type Channel = typeof channels[number];
export type Input = Record<Channel, number> & { title: string; rgb: number };
export type Message = { channel: Channel; value: number } | { channel: "rotate" };

export const maximum = (channel: Channel) => channel === "hue" ? 359 : 100;
export const label = (channel: Channel) => channel[0].toUpperCase() + channel.slice(1);
export const value = (input: Input, channel: Channel) => input[channel] + (channel === "hue" ? "°" : "%");
export const hex = ({ rgb }: Input) => "#" + rgb.toString(16).padStart(6, "0").toUpperCase();
export const change = (channel: Channel, n: number): Message =>
  ({ channel, value: Math.max(0, Math.min(maximum(channel), Math.round(n))) });

export function rotate(input: Input) {
  return {
    title: "Rotate 30°", symbol: "arrow.clockwise", borderless: true,
    layout: { width: 99, height: 24, accessible: "Rotate " + input.title + " hue 30°, " + hex(input) },
  };
}
