import {execFileSync} from "node:child_process";
import {brotliDecompressSync} from "node:zlib";
import fs from "node:fs";
const data=[1,2,3,4,5].map(n=>fs.readFileSync("scripts/build82-"+n+".b64","utf8").trim()).join("");
const patch=brotliDecompressSync(Buffer.from(data,"base64"));
fs.writeFileSync("/tmp/build82.patch",patch);
execFileSync("git",["apply","--whitespace=nowarn","/tmp/build82.patch"],{stdio:"inherit"});
console.log("Build 82 patch applied");
