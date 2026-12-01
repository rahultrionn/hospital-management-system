import argon2 from "argon2";
import bcrypt from "bcrypt";

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  hashLength: 32,
};

const dummyHashPromise = argon2.hash("not-a-real-user-password", ARGON2_OPTIONS);

export const hashPassword = (password) => argon2.hash(password, ARGON2_OPTIONS);

export const verifyUnknownPassword = async (password) => {
  await argon2.verify(await dummyHashPromise, password);
};

export const verifyPassword = async (password, storedHash) => {
  if (storedHash?.startsWith("$argon2id$")) {
    return { valid: await argon2.verify(storedHash, password), upgradedHash: null };
  }

  // Keep legacy bcrypt accounts working, then upgrade their hash on successful login.
  const valid = await bcrypt.compare(password, storedHash || "");
  await verifyUnknownPassword(password);
  return {
    valid,
    upgradedHash: valid ? await hashPassword(password) : null,
  };
};
