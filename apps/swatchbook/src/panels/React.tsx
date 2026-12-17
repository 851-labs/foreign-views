import { button, label as textField } from "@foreign-views/appkit";
import { nativeComponent } from "@foreign-views/react";
import { HStack, Slider, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui/react";
import { embed } from "@foreign-views/react/embedded";
import { change, channels, hex, label, maximum, requirements, rotate, value, type Input, type Message } from "./model";

const Rotate = nativeComponent(button);
const Code = nativeComponent(textField);

embed<Input, Message>(({ input, send }) => (
  <VStack spacing={12} fill accessibilityGroup accessible={input.title + " color"}>
    <HStack spacing={9} bottom={6}>
      <Symbol icon="circle.fill" color={input.rgb} symbolSize={21} accessibilityHidden/>
      <Text size={16} weight="semibold">{input.title}</Text>
      <Code text={hex(input)} size={13} secondary mono selectable layout={{ width: 66 }}/>
      <Spacer/>
      <Rotate {...rotate(input)} onPress={() => send({ channel: "rotate" })}/>
    </HStack>
    {channels.map(channel => (
      <HStack key={channel} spacing={10}>
        <HStack spacing={0} width={74}><Text accessibilityHidden>{label(channel)}</Text><Spacer/></HStack>
        <Slider label={input.title + " " + channel} max={maximum(channel)} value={input[channel]}
                tint={input.rgb} onChange={n => send(change(channel, n))}/>
        <HStack spacing={0} width={38}><Spacer/><Text digits accessibilityHidden>{value(input, channel)}</Text></HStack>
      </HStack>
    ))}
  </VStack>
), requirements);
