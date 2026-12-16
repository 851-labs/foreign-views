import { launch } from "@foreign-views/core";
import { createElement } from "react";
import { runApp, Text } from "@foreign-views/react";
launch(() => runApp({ title: "Tiny", width: 380, height: 240 }, createElement(Text, { children: "Hello" })));
