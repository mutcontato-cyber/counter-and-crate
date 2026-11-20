export const digitsOnly = (value: string, limit = 14) => value.replace(/\D/g, "").slice(0, limit);

function mask(value: string, pattern: string) {
  const digits = digitsOnly(value, (pattern.match(/#/g) ?? []).length);
  let result = "";
  let index = 0;
  for (const character of pattern) {
    if (index >= digits.length) break;
    result += character === "#" ? digits[index++] : character;
  }
  return result;
}
export const maskCnpj = (value: string) => mask(value, "##.###.###/####-##");
export const maskCpf = (value: string) => mask(value, "###.###.###-##");
export const maskDocument = (value: string) => digitsOnly(value).length > 11 ? maskCnpj(value) : maskCpf(value);
export const maskPhone = (value: string) => mask(value, digitsOnly(value, 11).length > 10 ? "(##) #####-####" : "(##) ####-####");
