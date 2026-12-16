import { createElement } from "react";
import { runApp } from "glasswave";
import Lumen, { windowOptions } from "./App";

runApp(windowOptions, createElement(Lumen));
