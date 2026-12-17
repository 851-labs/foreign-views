import { launch } from "@foreign-views/core";
import { runApp } from "@foreign-views/react";
import { Text } from "@foreign-views/swiftui/react";
import { label, options } from "./options";

launch(() => runApp(options,<Text size={32} color={0}>{label}</Text>));
