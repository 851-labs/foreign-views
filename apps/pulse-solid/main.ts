import { launch } from "@foreign-views/core";
import { runApp } from "@foreign-views/solid";
import Pulse, { windowOptions } from "./App";

launch(() => runApp(windowOptions, Pulse));
