/** Employees may sign in with a phone number; it maps to an internal login address. */
export const PHONE_LOGIN_DOMAIN = "tel.mutpdv.app";

export function toLoginEmail(input: string): string {
  const v = input.trim().toLowerCase();
  if (v.includes("@")) return v;
  const digits = v.replace(/\D/g, "");
  return digits ? `${digits}@${PHONE_LOGIN_DOMAIN}` : v;
}

export function displayLogin(email: string): string {
  return email.endsWith(`@${PHONE_LOGIN_DOMAIN}`) ? email.split("@")[0] ?? email : email;
}
