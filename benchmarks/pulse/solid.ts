import { launch } from "@foreign-views/core";
import { createRoot } from "@foreign-views/solid";
import Pulse, { windowOptions } from "../../apps/pulse-solid/App";
import { record } from "./record";

launch(()=>record(windowOptions,createRoot,"solid",Pulse));
