import { launch } from "@glasswave/core";
import { createElement } from "react";
import { runApp } from "@glasswave/react";
import Relay, { windowOptions } from "./App";

launch(() => runApp(windowOptions, createElement(Relay)));
