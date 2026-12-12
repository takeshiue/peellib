const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");

const base = process.argv[2] || path.resolve(__dirname, "../site/pdfjs");
const files = ["build/pdf.min.mjs", "build/pdf.worker.min.mjs"];
for (const dir of ["cmaps", "standard_fonts"]) {
  for (const name of readdirSync(path.join(base, dir))) {
    if (/\.(bcmap|ttf|pfb)$/.test(name)) files.push(dir + "/" + name);
  }
}
const expected = files.sort().map(file => {
  const hash = createHash("sha384").update(readFileSync(path.join(base, file))).digest("base64");
  return `    "${file}": "sha384-${hash}",`;
});
const source = readFileSync(path.resolve(__dirname, "../src/peellib-pdf.js"), "utf8").replaceAll("\r\n", "\n");
assert.equal(source.split("const integrityByPath = {\n")[1]?.split("\n  };")[0], expected.join("\n"));
console.log("PASS PDF.js integrity", files.length, "files");
