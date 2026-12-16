import { launch } from "@foreign-views/core";
import { createElement } from "react";
import { runApp } from "@foreign-views/react";
import Waveform, { windowOptions } from "./App";

launch(() => runApp(windowOptions, createElement(Waveform)));
