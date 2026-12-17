export function validateRecoveryPassword(password: string, confirmation: string): string | null {
  if (password.length < 8) return "A senha deve ter pelo menos 8 caracteres.";
  if (password !== confirmation) return "As senhas não coincidem.";
  return null;
}

/**
 * Troca o endereço de verificação do serviço de contas por um link no nosso
 * próprio site. O código de uso único segue no link e só é validado quando a
 * pessoa abre a página de nova senha. Sem código legível, devolve o original.
 */
export function recoveryLink(verifyUrl: string, siteUrl: string): string {
  try {
    const token = new URL(verifyUrl).searchParams.get("token");
    if (!token || !/^[\w-]{16,}$/.test(token)) return verifyUrl;
    return `${siteUrl.replace(/\/+$/, "")}/reset-password?token_hash=${encodeURIComponent(token)}&type=recovery`;
  } catch {
    return verifyUrl;
  }
}
