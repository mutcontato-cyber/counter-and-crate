/** Translates known English service messages to Brazilian Portuguese. */
const RULES: [RegExp, string][] = [
  [/known to be weak|pwned|leaked|easy to guess/i, "Essa senha é muito comum e aparece em vazamentos de dados. Escolha outra senha."],
  [/password should be at least (\d+)/i, "A senha precisa ter pelo menos $1 caracteres."],
  [/password should contain/i, "A senha não atende aos requisitos mínimos."],
  [/same.*password|different from the old password/i, "A nova senha precisa ser diferente da atual."],
  [/current password required|current_password/i, "Informe a senha atual."],
  [/(current|old) password.*(incorrect|invalid)|invalid.*current password/i, "Senha atual incorreta."],
  [/invalid login credentials/i, "Login ou senha incorretos."],
  [/email not confirmed/i, "E-mail ainda não confirmado. Verifique sua caixa de entrada."],
  [/already (been )?registered|already exists|user already/i, "Este cadastro já existe."],
  [/unable to validate email|invalid email|email address .* invalid/i, "E-mail inválido."],
  [/rate limit|too many requests|over_.*_limit/i, "Muitas tentativas. Aguarde alguns minutos e tente novamente."],
  [/for security purposes, you can only request this after (\d+) seconds/i, "Por segurança, aguarde $1 segundos para tentar novamente."],
  [/(token|link).*(expired|invalid)|expired.*(token|link)/i, "O link expirou ou é inválido. Solicite um novo."],
  [/auth session missing|jwt expired|not authenticated|unauthorized/i, "Sua sessão expirou. Entre novamente."],
  [/permission denied|row-level security|violates row-level/i, "Você não tem permissão para esta ação."],
  [/duplicate key|unique constraint/i, "Já existe um registro com esses dados."],
  [/violates foreign key/i, "Este registro está vinculado a outros dados."],
  [/violates check constraint|invalid input/i, "Dados inválidos. Revise os campos."],
  [/failed to fetch|network ?error|load failed/i, "Falha de conexão. Verifique a internet e tente novamente."],
  [/signups? not allowed|signup is disabled/i, "Novos cadastros estão desativados."],
];

export function toPtBr(message: string): string {
  for (const [re, pt] of RULES) {
    const m = message.match(re);
    if (m) return pt.replace(/\$(\d)/g, (_, i) => m[Number(i)] ?? "");
  }
  return message;
}
