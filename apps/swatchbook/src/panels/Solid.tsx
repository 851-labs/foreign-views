/** @jsxImportSource @foreign-views/solid */
import { button, label as textField } from "@foreign-views/appkit";
import { nativeComponent } from "@foreign-views/solid";
import { HStack, Slider, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui/solid";
import { embed } from "@foreign-views/solid/embedded";
import { change, channels, hex, label, maximum, requirements, rotate, value, type Input, type Message } from "./model";

const Rotate = nativeComponent(button);
const Code = nativeComponent(textField);

embed<Input, Message>(props => (
  <VStack spacing={12} fill accessibilityGroup accessible={props.input.title + " color"}>
    <HStack spacing={9} bottom={6}>
      <Symbol icon="circle.fill" color={props.input.rgb} symbolSize={21} accessibilityHidden/>
      <Text size={16} weight="semibold">{props.input.title}</Text>
      <Code text={hex(props.input)} size={13} secondary mono selectable layout={{ width: 66 }}/>
      <Spacer/>
      <Rotate {...rotate(props.input)} onPress={() => props.send({ channel: "rotate" })}/>
    </HStack>
    {channels.map(channel => (
      <HStack spacing={10}>
        <HStack spacing={0} width={74}><Text accessibilityHidden>{label(channel)}</Text><Spacer/></HStack>
        <Slider label={props.input.title + " " + channel} max={maximum(channel)} value={props.input[channel]}
                tint={props.input.rgb} onChange={n => props.send(change(channel, n))}/>
        <HStack spacing={0} width={38}><Spacer/><Text digits accessibilityHidden>{value(props.input, channel)}</Text></HStack>
      </HStack>
    ))}
  </VStack>
), requirements);
