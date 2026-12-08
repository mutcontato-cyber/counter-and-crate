import { z } from "zod";
import { phoneDigits } from "./login-id";

/** Signs an employee in by phone without revealing which email belongs to it. */


/** Any signed-in staff member sets the phone they use to sign in. */


export const signInWithPhoneInput = (d: unknown) => z.object({ phone: z.string().trim().min(10).max(30), password: z.string().min(1).max(72) }).parse(d);
export const setMyLoginPhoneInput = (d: unknown) => z.object({ phone: z.string().trim().transform(phoneDigits).pipe(z.string().min(10).max(13)) }).parse(d);
