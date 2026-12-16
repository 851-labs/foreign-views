import "../windows/observe";
import { runApp } from "@foreign-views/appkit";
import { Text } from "@foreign-views/swiftui";
import { label, options } from "./options";

runApp({...options,host:"swiftui"},() => new Text(label,{size:32,color:0}));
