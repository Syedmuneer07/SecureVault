/// <reference types="node" />
import { renderToStaticMarkup as html } from "react-dom/server";
import { expect, it } from "vitest";
import { Dialog, Empty, PasswordInput, SearchInput, Skeleton, StorageIndicator } from "./UI";
import { readFileSync } from "node:fs";
const tokens = readFileSync(new URL("../index.css", import.meta.url), "utf8");

it("distinguishes loading, empty, and unavailable storage from zero usage", () => {
  expect(html(<Skeleton/>)).toContain('role="status"');
  expect(html(<Empty>No matches</Empty>)).toContain("No matches");
  expect(html(<StorageIndicator/>)).toContain("Checking storage");
  expect(html(<StorageIndicator usage={null}/>)).toContain("Storage unavailable");
  expect(html(<StorageIndicator usage={{ used:0, reserved:1024, quota:1048576 }}/>)).toContain("1 KiB reserved");
});
it("labels controls and masks account passwords by default", () => {
  const input = html(<PasswordInput label="Password" value="" change={() => {}}/>);
  expect(input).toContain('type="password"');
  expect(input).toContain('aria-label="Show password"');
  expect(html(<SearchInput label="Find files" value="" change={() => {}}/>)).toContain('aria-label="Find files"');
});
it("associates the dialog with its heading and disables close during saves", () => {
  const markup = html(<Dialog title="Edit link" busy close={() => {}}>Saving</Dialog>);
  const heading = markup.match(/aria-labelledby="([^"]+)"/)?.[1];
  expect(markup).toContain('<h2 id="' + heading + '">Edit link</h2>');
  expect(markup).toContain('disabled=""');
});

function luminance(hex: string) {
  const values = hex.match(/../g)!.map(channel => {
    const c = parseInt(channel,16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return values[0]*0.2126 + values[1]*0.7152 + values[2]*0.0722;
}
it.each([0,1])("maintains text contrast for theme %i", index => {
  const block = tokens.split("}")[index];
  const colors = Object.fromEntries(Array.from(block.matchAll(/--([a-z]+):#([a-f0-9]{6})/gi),
    match => [match[1], luminance(match[2])]));
  function contrast(a: number,b: number) { return (Math.max(a,b)+.05)/(Math.min(a,b)+.05); }
  for (const foreground of ["ink","muted","accent","bad","ok","gold","purple"]) {
    for (const background of ["surface","bg","raised"])
      expect(contrast(colors[foreground],colors[background]), foreground + " on " + background).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrast(colors.action,colors.accent)).toBeGreaterThanOrEqual(4.5);
});
