import { launch } from "@glasswave/core";
import { createElement } from "react";
import { runApp } from "@glasswave/react";
import Siri, { windowOptions } from "./App";

launch(() => runApp(windowOptions, createElement(Siri)));
