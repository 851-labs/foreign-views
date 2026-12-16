import { launch } from "@foreign-views/core";
import { createElement } from "react";
import { runApp } from "@foreign-views/react";
import Pulse, { windowOptions } from "../../apps/pulse/App";

launch(() => runApp({ ...windowOptions, title: "Window Benchmark" }, createElement(Pulse)));
