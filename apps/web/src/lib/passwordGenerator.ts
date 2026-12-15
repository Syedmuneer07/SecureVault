const classes = {
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{}:,.?/",
};

export const defaults = { length: 24, upper: true, lower: true, digits: true, symbols: true, exclude: true };
export type GeneratorOptions = typeof defaults;

function index(bound: number) {
  // Reject the incomplete final interval before reducing to the requested range.
  const limit = 256 - (256 % bound);
  const byte = new Uint8Array(1);
  do { crypto.getRandomValues(byte); } while (byte[0] >= limit);
  return byte[0] % bound;
}

export function generatePassword(options: GeneratorOptions) {
  const { length, exclude } = options;
  if (!Number.isInteger(length) || length < 12 || length > 128) throw new Error("Choose a length from 12 to 128.");
  const groups = (Object.keys(classes) as (keyof typeof classes)[])
    .filter(name => options[name])
    .map(name => exclude ? classes[name].replace(/[0O1Ilio]/g, "") : classes[name]);
  if (!groups.length) throw new Error("Select at least one character type.");
  const pick = (chars: string) => chars[index(chars.length)];
  const pool = groups.join("");
  const result = groups.map(pick);
  while (result.length < length) result.push(pick(pool));
  for (let i = result.length - 1; i > 0; i--) {
    const j = index(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result.join("");
}
