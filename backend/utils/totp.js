import crypto from "node:crypto";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const encryptionKey = () => crypto.createHash("sha256")
  .update(process.env.TOTP_ENCRYPTION_KEY || process.env.JWT_SECRET || "local-only-totp-key")
  .digest();

export const encryptTotpSecret = (secret) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return `enc:v1:${iv.toString("base64url")}:${cipher.getAuthTag().toString("base64url")}:${encrypted.toString("base64url")}`;
};

export const decryptTotpSecret = (value) => {
  if (!value?.startsWith("enc:v1:")) return value;
  const [, , ivText, tagText, encryptedText] = value.split(":");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, "base64url")),
    decipher.final(),
  ]).toString("utf8");
};

export const generateTotpSecret = (bytes = 20) => {
  const data = crypto.randomBytes(bytes);
  let bits = "";
  for (const byte of data) bits += byte.toString(2).padStart(8, "0");
  let encoded = "";
  for (let index = 0; index < bits.length; index += 5) {
    encoded += BASE32[parseInt(bits.slice(index, index + 5).padEnd(5, "0"), 2)];
  }
  return encoded;
};

const decodeBase32 = (value) => {
  const normalized = value.toUpperCase().replace(/=+$/g, "");
  let bits = "";
  for (const character of normalized) {
    const index = BASE32.indexOf(character);
    if (index < 0) throw new Error("Invalid TOTP secret");
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    bytes.push(parseInt(bits.slice(index, index + 8), 2));
  }
  return Buffer.from(bytes);
};

export const generateTotp = (secret, timestamp = Date.now(), step = 30) => {
  const counter = Math.floor(timestamp / 1000 / step);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac("sha1", decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, "0");
};

export const verifyTotp = (secret, token, timestamp = Date.now()) => {
  if (!/^\d{6}$/.test(String(token || ""))) return false;
  const supplied = Buffer.from(String(token));
  for (const windowOffset of [-1, 0, 1]) {
    const expected = Buffer.from(generateTotp(secret, timestamp + windowOffset * 30_000));
    if (supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected)) return true;
  }
  return false;
};
