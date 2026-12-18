// Tyre squeal level from speed and slip.
import assert from "node:assert/strict";
import { skidStrength } from "../src/audio/skid.js";

assert.equal(skidStrength(0, 0.5), 0);
assert.equal(skidStrength(35, 0.09), 0);
assert.equal(skidStrength(25, -0.24), skidStrength(25, 0.24));
assert.ok(skidStrength(12, 0.24) < skidStrength(25, 0.24));
assert.ok(skidStrength(25, 0.12) < skidStrength(25, 0.24));
assert.equal(skidStrength(40, 0.7), 1);
console.log("Tyre sound speed, slip and maximum level OK");
