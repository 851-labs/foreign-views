import { launch } from "@foreign-views/core";
import { createElement } from "react";
import { runApp } from "@foreign-views/react";
import { Text } from "@foreign-views/swiftui/react";
launch(() => runApp({ title: "Tiny", width: 380, height: 240 }, createElement(Text, { children: "Hello" })));
