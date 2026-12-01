import assert from "node:assert/strict";
import test from "node:test";
import { authSchemas } from "../validations/auth.js";
import { userSchemas } from "../validations/user.js";
import { adminSchemas } from "../validations/admin.js";
import { isIndianPhoneNumber } from "../utils/indianPhone.js";

test("accepts Indian mobile formats and rejects non-Indian country codes", () => {
  for (const phone of ["9876543210", "+919876543210", "09876543210"]) {
    assert.equal(isIndianPhoneNumber(phone), true, `${phone} should be accepted`);
  }
  for (const phone of ["+923070888643", "03000000000", "+14155552671"]) {
    assert.equal(isIndianPhoneNumber(phone), false, `${phone} should be rejected`);
  }
});

test("signup validation only allows Indian mobile numbers", () => {
  const signup = {
    name: "Test User",
    email: "test@example.com",
    password: "a-strong-password",
    confirmPassword: "a-strong-password",
    role: "patient",
    phone: "+919876543210",
  };

  assert.equal(authSchemas.signup.body.safeParse(signup).success, true);
  assert.equal(
    authSchemas.signup.body.safeParse({ ...signup, phone: "+923070888643" }).success,
    false
  );
});

test("profile and admin edit validation only allow Indian mobile numbers", () => {
  assert.equal(
    userSchemas.update.body.safeParse({ phone: "9876543210" }).success,
    true
  );
  assert.equal(
    userSchemas.update.body.safeParse({ phone: "+923070888643" }).success,
    false
  );
  assert.equal(
    adminSchemas.editProfile.body.safeParse({ phone: "+919876543210" }).success,
    true
  );
  assert.equal(
    adminSchemas.editProfile.body.safeParse({ phone: "+923070888643" }).success,
    false
  );
});
