import { useState } from "react";
import { Button, Text, VStack } from "@foreign-views/react";

export const windowOptions = {
  title: "Counter", width: 340, height: 240,
};

export default function Counter() {
  const [count, setCount] = useState(0);
  return (
    <VStack spacing={18}>
      <Text size={48} weight="bold" digits numeric>{count}</Text>
      <Button prominent onPress={() => setCount(n => n + 1)}>
        Add one
      </Button>
    </VStack>
  );
}
