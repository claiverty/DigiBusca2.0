import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bundlePath = resolve(
  projectRoot,
  "node_modules/wrangler/wrangler-dist/cli.js",
);

let bundle;

try {
  bundle = await readFile(bundlePath, "utf8");
} catch (error) {
  if (error?.code === "ENOENT") process.exit(0);
  throw error;
}

const helperMarker = "\tfunction hyperlink(url, text) {";
const helperPosition = bundle.indexOf(helperMarker);

if (helperPosition === -1) {
  throw new Error(
    "A estrutura do bundle do Wrangler mudou; revise scripts/configureWrangler.mjs.",
  );
}

const prefix = bundle.slice(0, helperPosition);
const recentPrefix = prefix.slice(-512);
const commentStart = prefix.lastIndexOf("/**");
const commentEnd = prefix.lastIndexOf("*/");
const commentLineStart = prefix.lastIndexOf("\n", commentStart) + 1;
const commentIndent = prefix.slice(commentLineStart, commentStart);
const trailingText = prefix.slice(commentEnd + 2);
const creditBlock =
  commentStart >= 0 &&
  commentEnd > commentStart &&
  commentIndent.trim() === "" &&
  trailingText.trim() === ""
    ? prefix.slice(commentStart, commentEnd + 2)
    : "";

if (!creditBlock) {
  if (/\bCredit:\s*\S+/u.test(recentPrefix)) {
    throw new Error(
      "O bloco de crédito do Wrangler mudou de formato; revise scripts/configureWrangler.mjs.",
    );
  }

  process.exit(0);
}

if (!/\bCredit:\s*\S+/u.test(creditBlock)) {
  process.exit(0);
}

const updatedBundle =
  prefix.slice(0, commentLineStart) +
  trailingText +
  bundle.slice(helperPosition);

await writeFile(bundlePath, updatedBundle);
