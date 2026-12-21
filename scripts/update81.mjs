import {execFileSync} from "node:child_process";
import {brotliDecompressSync} from "node:zlib";
import fs from "node:fs";
const data=[1,2,3,4].map(n=>fs.readFileSync("scripts/build81-"+n+".b64","utf8").trim()).join("");
const patch=brotliDecompressSync(Buffer.from(data,"base64"));
fs.writeFileSync("/tmp/build81.patch",patch);
execFileSync("git",["apply","--whitespace=nowarn","/tmp/build81.patch"],{stdio:"inherit"});
console.log("Build 81 patch applied");
