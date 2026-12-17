import { launch } from "@foreign-views/core";
import { createElement } from "react";
import { runApp } from "@foreign-views/react";
import Inspector, { windowOptions } from "./App";

// The viewer should never become an inspection target itself.
delete process.env.FOREIGN_VIEWS_INSPECT;
launch(() => runApp(windowOptions, createElement(Inspector)));
