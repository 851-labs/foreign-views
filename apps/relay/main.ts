import { createElement } from "react";
import { runApp } from "glasswave";
import Relay, { windowOptions } from "./App";

runApp(windowOptions, createElement(Relay));
