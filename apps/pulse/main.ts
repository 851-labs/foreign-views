import { launch } from "@glasswave/core";
import { createElement } from "react";
import { runApp } from "@glasswave/react";
import Pulse, { windowOptions } from "./App";

launch(() => runApp(windowOptions, createElement(Pulse)));
