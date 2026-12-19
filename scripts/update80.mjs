import {execFileSync} from "node:child_process";
import {brotliDecompressSync} from "node:zlib";
import fs from "node:fs";
const data=fs.readFileSync("scripts/build80.b64","utf8").trim();
const patch=brotliDecompressSync(Buffer.from(data,"base64"));
fs.writeFileSync("/tmp/build80.patch",patch);
execFileSync("git",["apply","--whitespace=nowarn","/tmp/build80.patch"],{stdio:"inherit"});
console.log("Build 80 patch applied");
