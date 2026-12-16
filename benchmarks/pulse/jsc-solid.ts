import { launch } from "@foreign-views/core";
import { runApp } from "@foreign-views/solid";
import Pulse, { windowOptions } from "../../apps/pulse-solid/App";

launch(() => runApp({ ...windowOptions, title: "Window Benchmark" }, Pulse));
