import { expect, test } from "@jest/globals";
import { isFirstConfig } from "./messages";

const message = (data: any, source: any) => new MessageEvent("message", { data, source });
const config = { configuration: { language: "en-US" }, activity: { settings: {} } };

test("accepts the parent's first settings message only", () => {
  expect(isFirstConfig(message(config, window.parent), false)).toBe(true);
  expect(isFirstConfig(message(config, window.parent), true)).toBe(false);
});

test("ignores other windows and other messages", () => {
  expect(isFirstConfig(message(config, null), false)).toBe(false);
  expect(isFirstConfig(message({ activity: {} }, window.parent), false)).toBe(false);
  expect(isFirstConfig(message("text", window.parent), false)).toBe(false);
});
