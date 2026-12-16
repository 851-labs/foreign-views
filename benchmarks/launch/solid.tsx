/** @jsxImportSource @foreign-views/solid */
import { launch } from "@foreign-views/core";
import { Text, runApp } from "@foreign-views/solid";
import { label, options } from "./options";

launch(() => runApp(options,() => <Text size={32} color={0}>{label}</Text>));
