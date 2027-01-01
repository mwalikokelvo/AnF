import assert from "node:assert";
import { searchCaptions } from "../src/workspace/caption-search.ts";

const items = [
  { id: "a", title: "Talk", captions: [
    { startSeconds: 12, text: "Hello world" },
    { startSeconds: 40, text: "Another line" },
  ]},
  { id: "b", title: "No captions" },
  { id: "c", title: "Empty", captions: [] },
];

let r = searchCaptions(items, "hello");
assert.strictEqual(r.hits.length, 1);
assert.strictEqual(r.hits[0].startSeconds, 12);
assert.deepStrictEqual(r.missingCaptions, ["b", "c"]);

r = searchCaptions(items, "  ");
assert.strictEqual(r.hits.length, 0);
assert.deepStrictEqual(r.missingCaptions, ["b", "c"]);

r = searchCaptions(items, "absent");
assert.strictEqual(r.hits.length, 0);

console.log("caption-search: all tests pass");
