export const INDIAN_PHONE_REGEX = /^((\+91)|0)?[6-9][0-9]{9}$/;

export const isIndianPhoneNumber = (phone) =>
  typeof phone === "string" && INDIAN_PHONE_REGEX.test(phone);
