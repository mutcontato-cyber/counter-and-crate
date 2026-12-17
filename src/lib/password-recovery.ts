export type PasswordStrength = {
  /** Pontuação de 0 a 6. */
  score: number;
  /** Nível exibido para a pessoa: "Muito fraca" até "Excelente". */
  label: string;
  /** Se a senha atinge o nível mínimo aceito ("Média"). */
  acceptable: boolean;
  criteria: {
    minLength: boolean;
    longLength: boolean;
    mixedCase: boolean;
    digit: boolean;
    symbol: boolean;
  };
};

/** Nível mínimo aceito para a nova senha: "Média" (3 de 6 pontos). */
export const MIN_PASSWORD_SCORE = 3;
export const MIN_PASSWORD_LABEL = "Média";

const COMMON_PASSWORDS = [
  "123456",
  "12345678",
  "123456789",
  "senha",
  "senha123",
  "password",
  "qwerty",
  "abc123",
  "mutpdv",
  "admin",
  "111111",
  "000000",
];

const LABELS = ["Muito fraca", "Muito fraca", "Fraca", "Média", "Boa", "Forte", "Excelente"];

/**
 * Mede a força da senha enquanto a pessoa digita. Pontua comprimento
 * (8, 12 e 16 caracteres), maiúsculas com minúsculas, números e símbolos.
 * Senhas muito comuns ficam sempre no nível mais baixo.
 */
export function passwordStrength(password: string): PasswordStrength {
  const criteria = {
    minLength: password.length >= 8,
    longLength: password.length >= 12,
    mixedCase: /[a-zà-ÿ]/.test(password) && /[A-ZÀ-Þ]/.test(password),
    digit: /\d/.test(password),
    symbol: /[^A-Za-zÀ-ÿ0-9\s]/.test(password),
  };
  let score =
    Number(criteria.minLength) +
    Number(criteria.longLength) +
    Number(password.length >= 16) +
    Number(criteria.mixedCase) +
    Number(criteria.digit) +
    Number(criteria.symbol);
  const normalized = password.toLowerCase();
  if (COMMON_PASSWORDS.some((common) => normalized.includes(common))) {
    score = Math.min(score, 1);
  }
  if (/^(.)\1+$/.test(password)) score = Math.min(score, 1);
  return {
    score,
    label: LABELS[score] ?? "Muito fraca",
    acceptable: criteria.minLength && score >= MIN_PASSWORD_SCORE,
    criteria,
  };
}

/**
 * Gera uma senha forte de 16 caracteres com maiúsculas, minúsculas, números
 * e símbolos, usando o gerador aleatório seguro do navegador.
 */
export function generateStrongPassword(length = 16): string {
  const groups = [
    "abcdefghjkmnpqrstuvwxyz",
    "ABCDEFGHJKMNPQRSTUVWXYZ",
    "23456789",
    "!@#$%&*+-=?",
  ];
  const all = groups.join("");
  const pick = (chars: string) => {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return chars[(values[0] ?? 0) % chars.length] ?? "";
  };
  const chars = groups.map(pick);
  while (chars.length < length) chars.push(pick(all));
  // Embaralha para as classes garantidas não ficarem sempre no começo.
  for (let i = chars.length - 1; i > 0; i--) {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    const j = (values[0] ?? 0) % (i + 1);
    const current = chars[i] ?? "";
    chars[i] = chars[j] ?? "";
    chars[j] = current;
  }
  return chars.join("");
}

export function validateRecoveryPassword(password: string, confirmation: string): string | null {
  if (password.length < 8) return "A senha deve ter pelo menos 8 caracteres.";
  if (!passwordStrength(password).acceptable) {
    return `A senha ainda está fraca. O nível mínimo aceito é ${MIN_PASSWORD_LABEL}: combine letras maiúsculas e minúsculas, números ou símbolos — ou use o gerador de senha.`;
  }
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
