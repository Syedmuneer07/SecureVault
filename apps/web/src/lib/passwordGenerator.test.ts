import { expect, it, vi } from "vitest";
import { defaults, generatePassword } from "./passwordGenerator";

it.each([12, 24, 128])("generates %i characters including each selected class", length => {
  const result = generatePassword({ ...defaults, length });
  expect(result.length).toBe(length);
  for (const pattern of [/[A-Z]/, /[a-z]/, /[0-9]/, /[^a-z0-9]/i]) expect(result).toMatch(pattern);
  expect(result).not.toMatch(/[0O1Ilio]/);
});
it.each([11, 129, 20.5, NaN])("rejects invalid length %s", length => {
  expect(() => generatePassword({ ...defaults, length })).toThrow();
});
it("honours disabled classes and rejects an empty pool", () => {
  const onlyDigits = { ...defaults, upper: false, lower: false, symbols: false };
  expect(generatePassword(onlyDigits)).toMatch(/^[2-9]+$/);
  expect(() => generatePassword({ ...onlyDigits, digits: false })).toThrow();
});
it("rejects out-of-range random samples before reducing and shuffles securely", () => {
  let draws = 0;
  const random = vi.spyOn(crypto, "getRandomValues").mockImplementation(buffer => {
    (buffer as Uint8Array)[0] = draws++ === 0 ? 255 : 0;
    return buffer;
  });
  try {
    const value = generatePassword({ ...defaults, length: 12, exclude: false, upper: false, lower: false, symbols: false });
    expect(value).toBe("000000000000");
    expect(draws).toBe(24);
  } finally { random.mockRestore(); }
});
