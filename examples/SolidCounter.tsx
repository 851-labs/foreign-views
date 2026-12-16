/** @jsxImportSource @foreign-views/solid */
import { createSignal } from "solid-js";
import { Button, Text, VStack } from "@foreign-views/solid";

export const windowOptions = {
  title: "Counter · Solid", width: 340, height: 240,
};

export default function Counter() {
  const [count, setCount] = createSignal(0);
  return (
    <VStack spacing={18}>
      <Text size={48} weight="bold" digits numeric>{count()}</Text>
      <Button prominent onPress={() => setCount(n => n + 1)}>
        Add one
      </Button>
    </VStack>
  );
}
