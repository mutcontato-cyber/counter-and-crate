/** Legacy phone-only accounts used an internal login address; new ones keep a real email. */
export const PHONE_LOGIN_DOMAIN = "tel.mutpdv.app";

export function phoneDigits(input: string): string {
  return input.replace(/\D/g, "");
}

/** True when the sign-in field holds a phone number rather than an email. */
export function isPhoneLogin(input: string): boolean {
  return !input.includes("@") && phoneDigits(input).length >= 10;
}

export function toLoginEmail(input: string): string {
  const v = input.trim().toLowerCase();
  if (v.includes("@")) return v;
  const digits = phoneDigits(v);
  return digits ? `${digits}@${PHONE_LOGIN_DOMAIN}` : v;
}

export function displayLogin(email: string): string {
  return email.endsWith(`@${PHONE_LOGIN_DOMAIN}`) ? email.split("@")[0] ?? email : email;
}

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
/** Random temporary password for admin resets (unambiguous characters). */
export function randomPassword(length = 10): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}
