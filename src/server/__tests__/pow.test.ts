import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { buildHashFn } from "../aryavidya-player";

const H = (a: string, s: string) => createHash(a).update(s, "utf8").digest("hex");
const rev = (n: number) => String(n).split("").reverse().join("");
const src = (mut: string, input: string, algo: string) =>
  `(function(fullSeed, nonce) {\n    var mutatedNonce = nonce.toString()${mut};\n    var hashInput = ${input};\n    return CryptoJS.${algo}(hashInput).toString(CryptoJS.enc.Hex);\n})`;

describe("aryavidya puzzle hash without eval", () => {
  it("seed + reversed nonce + seed with SHA512", () => {
    const f = buildHashFn(src(".split('').reverse().join('')", "fullSeed + mutatedNonce + fullSeed", "SHA512"))!;
    expect(f("abc_env_1_ok", 1234)).toBe(H("sha512", "abc_env_1_ok" + rev(1234) + "abc_env_1_ok"));
  });
  it("nonce + seed with SHA1", () => {
    const f = buildHashFn(src("", "mutatedNonce + fullSeed", "SHA1"))!;
    expect(f("s", 42)).toBe(H("sha1", "42s"));
  });
  it("seed + nonce with MD5", () => {
    const f = buildHashFn(src("", "fullSeed + mutatedNonce", "MD5"))!;
    expect(f("s", 7)).toBe(H("md5", "s7"));
  });
  it("rejects unknown formats", () => {
    expect(buildHashFn(src(".padStart(9,'0')", "fullSeed + mutatedNonce", "SHA256"))).toBeNull();
  });
});
