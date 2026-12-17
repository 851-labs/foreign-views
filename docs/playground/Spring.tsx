import { useState } from "react";
import { Action, HStack, Spacer, Symbol, Text, nativeComponent } from "@foreign-views/react";
import { SpringStage, requiredViews } from "./foreign-views.generated";

const Spring = nativeComponent(SpringStage);

export const windowOptions = {
  title: "Spring playground", width: 678, height: 228, minWidth: 380, minHeight: 170,
  appearance: "light", background: 0xfafaf9, requires: requiredViews,
} as const;

export default function App() {
  const [replay, setReplay] = useState(0);
  return (
    <Spring replay={replay}>
      <HStack spacing={7}>
        <Symbol icon="hand.raised" symbolSize={14} color={0x595956} accessibilityHidden />
        <Text size={12} color={0x595956}>Drag and release</Text>
        <Spacer />
        <Action label="Replay" shortcut="space" spacing={6} insetX={10} height={30}
          background={0xffffff} border={0xdfdfdc} radius={7}
          onPress={() => setReplay(n => n + 1)}>
          <Symbol icon="arrow.counterclockwise" symbolSize={12} weight="medium" />
          <Text size={12} weight="medium">Replay</Text>
        </Action>
      </HStack>
    </Spring>
  );
}
