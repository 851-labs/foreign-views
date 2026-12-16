import { launch } from "@glasswave/core";
import { createElement } from "react";
import { runApp } from "@glasswave/react";
import Inspector, { windowOptions } from "./App";

// The viewer should never become an inspection target itself.
delete process.env.GLASSWAVE_INSPECT;
launch(() => runApp(windowOptions, createElement(Inspector)));
