const sharp = require("sharp");
const path = require("path");
const fs = require("fs");
const source = path.join(__dirname, "..", "assets", "captain-icon.svg");
const output = path.join(__dirname, "..", "assets", "icon.png");
if (!fs.existsSync(source)) throw new Error("Captain icon SVG is missing");
sharp(source).resize(1024, 1024).png({ compressionLevel: 9 }).toFile(output)
  .then(() => console.log("Generated captain app icon: " + output))
  .catch((error) => { console.error(error); process.exit(1); });
