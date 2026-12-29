const fs = require("node:fs");
const path = require("node:path");

// react-scripts copies all public assets, including untracked files from old checkouts.
for (const file of fs.readdirSync(path.join(__dirname, "../public"), { recursive: true })) {
  if (/^bin([\\/]|$)|\.(sys|dll|exe)$/i.test(file)) {
    throw new Error(`Unexpected binary or legacy RyzenAdj asset in public: ${file}`);
  }
}
