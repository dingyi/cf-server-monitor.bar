import test from "node:test";
import assert from "node:assert/strict";
import { manifest, renderBar } from "../manifest.js";

test("renderBar emits the plugin metadata, permissions, inputs, and script", () => {
  const output = renderBar(manifest, "export default {};");

  assert.match(output, /^<bar protocol-version="0"/);
  assert.match(output, /id="cf-server-monitor"/);
  assert.match(output, /<network origin="\{\{ inputs\.server \}\}" from-url="true" allow-http="true" \/>/);
  assert.match(output, /<input name="appPassword" type="secret"/);
  assert.match(output, /<script apis="[^"]*localStorage[^"]*"><!\[CDATA\[export default \{\};\]\]><\/script>/);
  assert.match(output, /<\/bar>\s*$/);
});

test("renderBar escapes attributes and splits CDATA terminators", () => {
  const output = renderBar(
    {
      ...manifest,
      title: 'A "quoted" <title>',
      docs: "before ]]> after",
    },
    "const value = 1 < 2;",
  );

  assert.match(output, /title="A &quot;quoted&quot; &lt;title&gt;"/);
  assert.match(output, /before \]\]\]\]><!\[CDATA\[> after/);
  assert.match(output, /const value = 1 < 2;/);
});