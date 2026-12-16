import { createElement } from "react";
import { runApp } from "glasswave";
import Glasswave, { windowOptions } from "./apps/glasswave/App";

runApp(windowOptions, createElement(Glasswave));
