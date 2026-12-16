import { launch } from "@glasswave/core";
import { runApp } from "@glasswave/solid";
import Pulse, { windowOptions } from "./App";

launch(() => runApp(windowOptions, Pulse));
