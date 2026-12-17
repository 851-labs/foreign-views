import { Action, HStack, Text, ZStack } from "@foreign-views/swiftui/react";
import { paper, raised, soft } from "./theme";

type Props<T> = {
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  title?: (option: T) => string;
  label?: (option: T) => string;
  compact?: boolean;
};

// Only the highlight moves. Each action keeps its hit target and accessibility
// label while SwiftUI interpolates the position between selections.
export function Segments<T extends string | number>({
  options, value, onChange, title = String, label = title, compact = false,
}: Props<T>) {
  const width = compact ? 56 : 42, height = compact ? 22 : 26;
  const radius = compact ? 5 : 7, gap = 2;
  return <ZStack align="leading" background={raised} height={height+4} radius={radius+2} insetX={2}>
    <HStack width={width} height={height} radius={radius} background={compact ? 0x36465b : 0x395064}
      offsetX={options.indexOf(value)*(width+gap)} animation="snappy" duration={0.22} />
    <HStack spacing={gap}>
      {options.map(option => <Action key={option} label={label(option)} selected={value===option}
        width={width} height={height} onPress={() => onChange(option)}>
        <Text size={compact ? 11 : 12} weight={compact ? "medium" : "semibold"}
          color={value===option ? paper : soft}>{title(option)}</Text>
      </Action>)}
    </HStack>
  </ZStack>;
}
