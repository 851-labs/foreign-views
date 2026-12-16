import { expect, test } from "bun:test";
import {
  HostTree, Instance, defineNativeView, requireNativeViews, supportsNativeView, type NativeCapability,
} from "@foreign-views/core";

test("startup and wire checks carry the generated contract version", () => {
  const contract = "a".repeat(32);
  const card = defineNativeView({ name: "test.card@1", props: { title: "string" }, events: {}, contract, children: true });
  const item: NativeCapability = { name: card.name, contract, kind: "swiftui", children: true };
  expect(supportsNativeView(card, [item])).toBe(true);
  for (const invalid of [[], [{ ...item, contract: undefined }], [{ ...item, children: false }],
    [{ ...item, contract: "b".repeat(32) }], [{ ...item, name: "test.card@2" }]]) {
    expect(supportsNativeView(card, invalid)).toBe(false);
    expect(() => requireNativeViews([card], invalid)).toThrow("test.card@1");
  }
  const tree = new HostTree(() => {}, error => { throw error; });
  const node = new Instance(tree, "native", { definition: card, title: "Synthetic" });
  expect(JSON.parse(String(node.props.nativeConfig))).toEqual({ $contract: contract, title: "Synthetic" });
});

test("raw AppKit requirements explain how to include an omitted control", () => {
  const raw = defineNativeView({ name: "appkit.button@1", props: {}, events: {} });
  expect(() => requireNativeViews([raw], [])).toThrow("--all-native");
});
