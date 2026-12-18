import assert from "node:assert/strict";
import { prepareShare } from "../src/ui/share.js";

const filename = "touge-rush-iroha.png";
const title = "TOUGE RUSH 伊呂波坂";
const png = new Blob(["race 1"], { type: "image/png" });
let encodes = 0;
const canvas = {
  toBlob(done, type) {
    assert.equal(type, png.type);
    encodes++;
    queueMicrotask(() => done(png));
  },
};
const prepare = browser => prepareShare(canvas, filename, title, browser);

// File capability must be checked independently of text sharing. A cancellation
// leaves the original file available for a second, immediate button press.
{
  const cancel = new DOMException("Cancelled", "AbortError");
  const calls = [];
  let checked;
  const browser = {
    File,
    navigator: {
      canShare(data) {
        checked = data;
        return data.files.length === 1;
      },
      async share(data) {
        calls.push(data);
        if (calls.length === 1) throw cancel;
      },
    },
  };
  const result = await prepare(browser);
  assert.equal(result.png, png);
  assert.equal(result.canShare, true);
  assert.equal(calls.length, 0);
  const first = result.share();
  assert.equal(calls.length, 1);
  await assert.rejects(first, e => e === cancel);
  await result.share();
  assert.equal(calls[0].title, title);
  const file = calls[0].files[0];
  assert.equal(file, checked.files[0]);
  assert.equal(file, calls[1].files[0]);
  assert.equal(file.name, filename);
  assert.equal(file.type, "image/png");
  assert.equal(await file.text(), "race 1");
  assert.equal(encodes, 1);
}

// Clipboard permissions are requested by write() only after the copy action.
{
  const denied = new DOMException("Denied", "NotAllowedError");
  const writes = [];
  class ClipboardItem {
    constructor(data) { this.data = data; }
  }
  const browser = {
    ClipboardItem,
    navigator: {
      clipboard: {
        async write(items) {
          writes.push(items);
          if (writes.length === 1) throw denied;
        },
      },
    },
  };
  const result = await prepare(browser);
  assert.equal(result.canCopy, true);
  assert.equal(writes.length, 0);
  const first = result.copy();
  assert.equal(writes.length, 1);
  await assert.rejects(first, e => e === denied);
  await result.copy();
  assert.equal(writes[1].length, 1);
  assert.equal(writes[1][0].data["image/png"], png);
  ClipboardItem.supports = () => false;
  const unsupported = await prepare(browser);
  assert.equal(unsupported.canCopy, false);
  await assert.rejects(unsupported.copy(), { name: "NotSupportedError" });
  assert.equal(writes.length, 2);
}

// Offline desktop: create a temporary URL only on an explicit download.
{
  const events = [];
  let release;
  const link = {
    click() { events.push([this.href, this.download]); },
    remove() { events.push("remove"); },
  };
  const browser = {
    File,
    document: {
      createElement(name) { assert.equal(name, "a"); return link; },
      body: { append(el) { assert.equal(el, link); events.push("append"); } },
    },
    URL: {
      createObjectURL(blob) { assert.equal(blob, png); return "blob:race"; },
      revokeObjectURL(url) { events.push(url); },
    },
    setTimeout(fn, ms) { assert.ok(ms > 0); release = fn; },
  };
  const result = await prepare(browser);
  assert.equal(result.canShare, false);
  assert.equal(result.canCopy, false);
  await assert.rejects(result.share(), { name: "NotSupportedError" });
  assert.deepEqual(events, []);
  result.download();
  assert.deepEqual(events, ["append", ["blob:race", filename], "remove"]);
  release();
  assert.equal(events[3], "blob:race");
  for (const canShare of [undefined, () => false, () => { throw new Error("Denied"); }]) {
    browser.navigator = { share: assert.fail, canShare };
    assert.equal((await prepare(browser)).canShare, false);
  }
}
await assert.rejects(prepareShare({ toBlob: done => done(null) }, filename, title), /PNG/);
console.log("Result PNG, file sharing, cancellation, clipboard and offline download OK");
