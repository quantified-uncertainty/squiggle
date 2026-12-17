import { format } from './helpers.js';

describe("expressions", () => {
  test("basic", async () => {
    expect(await format("2+2")).toBe("2 + 2");
  });

  test("nested", async () => {
    expect(await format("2+3*4")).toBe("2 + 3 * 4");
    expect(await format("(2+3)*4")).toBe("(2 + 3) * 4");
    expect(await format("2/3/4")).toBe("2 / 3 / 4");
    expect(await format("2/(3/4)")).toBe("2 / (3 / 4)");
  });

  test("right-associative power operators", async () => {
    expect(await format("(2 ^ 3) ^ 2")).toBe("(2 ^ 3) ^ 2");
    expect(await format("2 ^ (3 ^ 2)")).toBe("2 ^ 3 ^ 2");
    expect(await format("2 ^ 3 ^ 2")).toBe("2 ^ 3 ^ 2");
    expect(await format("(2 .^ 3) .^ 2")).toBe("(2 .^ 3) .^ 2");
    expect(await format("2 .^ (3 .^ 2)")).toBe("2 .^ 3 .^ 2");
    // Idempotency
    const formatted = await format("(2 ^ 3) ^ 2");
    expect(await format(formatted)).toBe(formatted);
    const formattedRight = await format("2 ^ 3 ^ 2");
    expect(await format(formattedRight)).toBe(formattedRight);
  });

  test("non-associative equality and relational operators", async () => {
    expect(await format("(1 == 1) == true")).toBe("(1 == 1) == true");
    expect(await format("true == (1 == 1)")).toBe("true == (1 == 1)");
    expect(await format("(1 == 2) != true")).toBe("(1 == 2) != true");
    expect(await format("(1 < 2) < 3")).toBe("(1 < 2) < 3");
    expect(await format("1 < (2 < 3)")).toBe("1 < (2 < 3)");
    expect(await format("(1 <= 2) >= 0")).toBe("(1 <= 2) >= 0");
    expect(await format("(1 > 2) <= 3")).toBe("(1 > 2) <= 3");
  });

  test("complicated", async () => {
    expect(
      await format(`
    4 > (3 > 2 ? 3 : 5) && 2 == -(-1 + -3 -> {|x|x / 3}) ? "ok" : "not ok"
`)
    ).toBe(
      '4 > (3 > 2 ? 3 : 5) && 2 == -(-1 + -3 -> {|x| x / 3}) ? "ok" : "not ok"'
    );
  });

  test("line breaks", async () => {
    expect(
      await format(`
    x = aweruihaweiruhaweilurhawuelirhawelriwaherilaw + auweryalweuirayiewurhawielrahwerilawherwearawer
`)
    ).toBe(
      `x = aweruihaweiruhaweilurhawuelirhawelriwaherilaw +
  auweryalweuirayiewurhawielrahwerilawherwearawer
`
    );
  });
});
