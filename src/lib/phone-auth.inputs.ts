import { z } from "zod";
import { phoneDigits } from "./login-id";

export const signInWithPhoneInput = (d: unknown) => z.object({ phone: z.string().trim().min(10).max(30), password: z.string().min(1).max(72) }).parse(d);
export const setMyLoginPhoneInput = (d: unknown) => z.object({ phone: z.string().trim().transform(phoneDigits).pipe(z.string().min(10).max(13)) }).parse(d);
