import "../windows/observe";
import { column, row, NSTextField, runApp } from "@foreign-views/appkit";
import { label, options } from "./options";

runApp(options,() => column([
  row([new NSTextField({text:label,size:32,color:0})],{align:"center"}),
],{align:"center"}));
