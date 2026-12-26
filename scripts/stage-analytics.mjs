import { copyFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const directory = process.argv[2];
const id = process.env.PEELLIB_GA4_ID;
if (!id) {
  console.log("Peellib Pages: PEELLIB_GA4_ID is unset. Analytics is off.");
  process.exit(0);
}
if (!/^G-[A-Z0-9]{10,14}$/.test(id)) throw new Error("Invalid PEELLIB_GA4_ID");

// Flashcards also ship on npm. Instrument only the copies in the Pages artifact.
const demos = readdirSync(join(directory, "docs")).filter(name => name.endsWith(".html"));
if (!demos.length) throw new Error("No Pages demos to instrument");
for (const name of ["index.html", ...demos.map(file => join("docs", file))]) {
  const file = join(directory, name);
  const html = readFileSync(file, "utf8");
  const redirect = name === "index.html";
  const marker = redirect ? "  <script>" : "</head>";
  if (html.split(marker).length !== 2 || /data-ga4-id=|googletagmanager\.com/.test(html)) {
    throw new Error("Unexpected Pages template or duplicate analytics in " + name);
  }
  // The language redirect replaces the original referrer before a deferred script can run.
  const loader = redirect ? 'src="analytics.js"' : 'defer src="../analytics.js"';
  const script = `  <script ${loader} data-ga4-id="${id}"></script>\n`;
  writeFileSync(file, html.replace(marker, script + marker));
}
copyFileSync(new URL("../site/analytics.js", import.meta.url), join(directory, "analytics.js"));
console.log(`Peellib Pages: consent controls enabled on ${demos.length} demos.`);
