import { launch } from "@foreign-views/core";
import { createElement } from "react";
import { runApp } from "@foreign-views/react";
import Siri, { windowOptions } from "./App";

launch(() => runApp(windowOptions, createElement(Siri)));
