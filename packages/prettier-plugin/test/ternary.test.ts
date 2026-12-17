import { format } from "./helpers.js";

describe("ternary", () => {
  test("C-style", async () => {
    expect(await format("x = 3 > 4 ? 5 : 6")).toBe("x = 3 > 4 ? 5 : 6\n");
  });

  test("if-then-else", async () => {
    expect(await format("x = if 3 > 4 then 5 else 6")).toBe(
      "x = if 3 > 4 then 5 else 6\n"
    );
  });

  test("nested ternaries preserve required parentheses", async () => {
    expect(await format("(true ? false : true) ? 1 : 2")).toBe(
      "(true ? false : true) ? 1 : 2"
    );
    expect(await format("true ? (false ? 1 : 2) : 3")).toBe(
      "true ? (false ? 1 : 2) : 3"
    );
    expect(await format("true ? 1 : false ? 2 : 3")).toBe(
      "true ? 1 : false ? 2 : 3"
    );
    expect(await format("true ? 1 : (if false then 2 else 3)")).toBe(
      "true ? 1 : (if false then 2 else 3)"
    );
    expect(await format("(if true then false else true) ? 1 : 2")).toBe(
      "(if true then false else true) ? 1 : 2"
    );
    expect(await format("true ? (if false then 1 else 2) : 3")).toBe(
      "true ? (if false then 1 else 2) : 3"
    );
    expect(await format("if (true ? false : true) then 1 else 2")).toBe(
      "if (true ? false : true) then 1 else 2"
    );
    expect(await format("if (if true then false else true) then 1 else 2")).toBe(
      "if (if true then false else true) then 1 else 2"
    );
    expect(await format("if true then 1 else if false then 2 else 3")).toBe(
      "if true then 1 else if false then 2 else 3"
    );
  });
});
