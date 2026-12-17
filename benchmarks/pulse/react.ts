import { launch } from "@foreign-views/core";
import { createElement } from "react";
import { createRoot } from "@foreign-views/react";
import Pulse, { windowOptions } from "../../apps/pulse/src/App";
import { record } from "./record";

launch(()=>record(windowOptions,createRoot,"react",createElement(Pulse)));
