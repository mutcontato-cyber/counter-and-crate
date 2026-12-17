import { createServerFn } from "@tanstack/react-start";
import { recoveryEmailInput } from "./recovery-mail.inputs";

export const requestPasswordRecovery = createServerFn({ method: "POST" })
  .inputValidator(recoveryEmailInput)
  .handler(async ({ data }) => {
    const { requestRecoveryOperation } = await import("./recovery-mail.server");
    return requestRecoveryOperation(data);
  });
