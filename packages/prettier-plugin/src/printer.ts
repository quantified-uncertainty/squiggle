import { type AstPath, type Doc, type Printer } from "prettier";
import * as doc from "prettier/doc";

import { PatchedASTNode, PrettierUtil, type SquiggleNode } from "./types.js";

const { group, indent, softline, line, hardline, join, ifBreak } = doc.builders;

type Associativity = "left" | "right" | "none";

function unwrapNode(node: SquiggleNode): SquiggleNode {
  let current = node;
  while (
    current.kind === "Block" &&
    current.statements.length === 0 &&
    !current.comments &&
    !(current.result as PatchedASTNode).comments
  ) {
    current = current.result;
  }
  return current;
}

function getInfixAssociativity(
  op: Extract<SquiggleNode, { kind: "InfixCall" }>["op"]
): Associativity {
  switch (op) {
    case "^":
    case ".^":
      return "right";
    case "==":
    case "!=":
    case "<=":
    case "<":
    case ">=":
    case ">":
      return "none";
    default:
      return "left";
  }
}

function getNodePrecedence(node: SquiggleNode): number {
  const unwrapped = unwrapNode(node);
  const infixPrecedence = {
    "||": 2,
    "&&": 3,
    "==": 4,
    "!=": 4,
    "<=": 5,
    "<": 5,
    ">=": 5,
    ">": 5,
    to: 6,
    "+": 7,
    "-": 7,
    ".+": 7,
    ".-": 7,
    "*": 8,
    "/": 8,
    ".*": 8,
    "./": 8,
    "^": 9,
    ".^": 9,
    "->": 10,
  };
  switch (unwrapped.kind) {
    case "Ternary":
      return 1;
    case "InfixCall": {
      const precedence = infixPrecedence[unwrapped.op];
      if (precedence === undefined) {
        throw new Error(`Unknown operator ${unwrapped.op}`);
      }
      return precedence;
    }
    case "Pipe":
      return 11;
    case "UnaryCall":
      return 12;
    case "DotLookup":
    case "BracketLookup":
    case "Call":
      return 13;
    default:
      return 100;
  }
}
export function createSquigglePrinter(
  util: PrettierUtil
): Printer<SquiggleNode> {
  return {
    print: (path, options, print): Doc => {
      const { node } = path;
      const typedPath = <T extends SquiggleNode>(_: T) => {
        return path as AstPath<T>;
      };

      const printChild = (
        doc: Doc,
        parentNode: SquiggleNode,
        childNode: SquiggleNode,
        rightSide: boolean = false
      ) => {
        const parentPrecedence = getNodePrecedence(parentNode);
        const childPrecedence = getNodePrecedence(childNode);
        let needParens: boolean;
        if (parentNode.kind === "InfixCall") {
          const associativity = getInfixAssociativity(parentNode.op);
          if (associativity === "none") {
            needParens = childPrecedence <= parentPrecedence;
          } else if (associativity === "right") {
            needParens = rightSide
              ? childPrecedence < parentPrecedence
              : childPrecedence <= parentPrecedence;
          } else {
            needParens = rightSide
              ? childPrecedence <= parentPrecedence // handles 4 / (5 / 6) case
              : childPrecedence < parentPrecedence;
          }
        } else {
          needParens = rightSide
            ? childPrecedence <= parentPrecedence
            : childPrecedence < parentPrecedence;
        }

        // TODO - indent
        return needParens ? ["(", doc, ")"] : doc;
      };

      switch (node.kind) {
        case "Program":
          return group([
            node.imports.map((imp, i) => [
              typedPath(node).call(print, "imports", i),
              hardline,
              util.isNextLineEmpty(
                options.originalText,
                imp.location.end.offset
              )
                ? hardline
                : "",
            ]),
            node.statements.map((statement, i) => [
              typedPath(node).call(print, "statements", i),
              hardline,
              // keep extra new lines
              util.isNextLineEmpty(
                options.originalText,
                statement.location.end.offset
              )
                ? hardline
                : "",
            ]),
            node.result
              ? typedPath(
                  node as typeof node & {
                    result: NonNullable<(typeof node)["result"]>;
                  }
                ).call(print, "result")
              : "",
          ]);
        case "Import":
          return [
            "import ",
            typedPath(node).call(print, "path"),
            " as ",
            typedPath(node).call(print, "variable"),
          ];
        case "Block": {
          if (
            node.statements.length === 0 &&
            !node.comments &&
            !(node.result as PatchedASTNode).comments
          ) {
            return typedPath(node).call(print, "result");
          }

          const content = [
            join(hardline, [
              ...node.statements.map((statement, i) => [
                typedPath(node).call(print, "statements", i),
                // keep extra new lines
                util.isNextLineEmpty(
                  options.originalText,
                  statement.location.end.offset
                )
                  ? hardline
                  : "",
              ]),
              typedPath(node).call(print, "result"),
            ]),
          ];

          return node.isLambdaBody
            ? content
            : group(["{", indent([line, content]), line, "}"]);
        }
        case "Decorator":
          return group([
            "@",
            typedPath(node).call(print, "name"),
            node.args.length
              ? [
                  "(",
                  indent([
                    softline,
                    join([",", line], typedPath(node).map(print, "args")),
                  ]),
                  softline,
                  ")",
                ]
              : [],
          ]);
        case "LetStatement":
          return group([
            node.decorators.map((_, i) => [
              typedPath(node).call(print, "decorators", i),
              hardline,
            ]),
            node.exported ? "export " : "",
            node.variable.value,
            node.unitTypeSignature
              ? // @ts-ignore
                [" :: ", typedPath(node).call(print, "unitTypeSignature")]
              : "",
            " = ",
            typedPath(node).call(print, "value"),
          ]);
        case "DefunStatement":
          return group([
            node.decorators.map((_, i) => [
              typedPath(node).call(print, "decorators", i),
              hardline,
            ]),
            node.exported ? "export " : "",
            node.variable.value,
            group([
              "(",
              indent([
                softline,
                join([",", line], typedPath(node).map(print, "value", "args")),
              ]),
              softline,
              ")",
            ]),
            node.value.returnUnitType
              ? // @ts-ignore
                [" :: ", typedPath(node).call(print, "value", "returnUnitType")]
              : "",
            " = ",
            typedPath(node).call(print, "value", "body"),
          ]);
        case "Boolean":
          return node.value ? "true" : "false";
        case "Float": {
          const fractional =
            node.fractional === null
              ? ""
              : "." + (node.fractional.replace(/0*$/, "") || "0"); // cut all trailing zeroes, but keep at least one

          const exponent = node.exponent === null ? "" : `e${node.exponent}`;

          return `${node.integer}${fractional}${exponent}`;
        }
        case "Array":
          return group([
            "[",
            node.elements.length
              ? [
                  indent([
                    softline,
                    join([",", line], path.map(print, "elements")),
                  ]),
                  ifBreak(",", ""), // trailing comma is there's at least one element
                  softline,
                ]
              : "",
            "]",
          ]);
        case "Call":
          return group([
            typedPath(node).call(print, "fn"), // parenthesize?..
            "(",
            indent([
              softline,
              join([",", line], typedPath(node).map(print, "args")),
            ]),
            softline,
            ")",
          ]);
        case "InfixCall":
          const args = ([0, 1] as const).map((i) =>
            printChild(
              typedPath(node).call(print, "args", i),
              node,
              node.args[i],
              i === 1
            )
          );

          return group([args[0], " ", node.op, indent([line, args[1]])]);
        case "UnaryCall":
          return group([
            node.op,
            printChild(typedPath(node).call(print, "arg"), node, node.arg),
          ]);
        case "Pipe": {
          const args = node.rightArgs.length
            ? [
                "(",
                indent([
                  softline,
                  join([",", line], typedPath(node).map(print, "rightArgs")),
                ]),
                softline,
                ")",
              ]
            : [];
          return group([
            printChild(
              typedPath(node).call(print, "leftArg"),
              node,
              node.leftArg
            ),
            indent([
              line,
              "-> ",
              printChild(typedPath(node).call(print, "fn"), node, node.fn),
              args,
            ]),
          ]);
        }
        case "DotLookup":
          return group([typedPath(node).call(print, "arg"), ".", node.key]);
        case "BracketLookup":
          return group([
            typedPath(node).call(print, "arg"),
            "[",
            typedPath(node).call(print, "key"),
            "]",
          ]);
        case "Identifier":
        case "UnitName":
          return node.value;
        case "LambdaParameter":
          return [
            typedPath(node).call(print, "variable"),
            node.annotation
              ? // @ts-ignore
                [": ", typedPath(node).call(print, "annotation")]
              : [],
            node.unitTypeSignature
              ? // @ts-ignore
                [" :: ", typedPath(node).call(print, "unitTypeSignature")]
              : [],
          ];
        case "KeyValue": {
          const key =
            node.key.kind === "String" &&
            node.key.value.match(/^[\$_a-z]+[\$_a-zA-Z0-9]*$/)
              ? node.key.value
              : typedPath(node).call(print, "key");

          return group([
            key,
            // it would be better to allow a break here, but it's hard to format well */
            ": ",
            typedPath(node).call(print, "value"),
          ]);
        }
        case "Lambda":
          if (node.body.kind === "Block") {
            (
              node.body as Extract<PatchedASTNode, { kind: "Block" }>
            ).isLambdaBody = true;
          }
          return group([
            "{",
            indent([
              softline,
              group([
                "|",
                indent([
                  softline,
                  join([",", line], typedPath(node).map(print, "args")),
                ]),
                softline,
                "| ",
              ]),
              softline,
              path.call(print, "body"),
            ]),
            softline,
            "}",
            node.returnUnitType
              ? // @ts-ignore
                [" :: ", typedPath(node).call(print, "returnUnitType")]
              : "",
          ]);
        case "Dict": {
          const isSingleKeyWithoutValue =
            node.elements.length === 1 &&
            node.elements[0].kind === "Identifier";
          return group([
            "{",
            node.elements.length
              ? [
                  indent([
                    line,
                    join([",", line], path.map(print, "elements")),
                  ]),
                  isSingleKeyWithoutValue ? "," : ifBreak(",", ""),
                  line,
                ]
              : [],
            "}",
          ]);
        }
        case "String":
          return [JSON.stringify(node.value).replaceAll("\\n", "\n")];
        case "Ternary": {
          const wrapIf = (doc: Doc, condition: boolean): Doc =>
            condition ? ["(", doc, ")"] : doc;
          const unwrappedCondition = unwrapNode(node.condition);
          const unwrappedTrue = unwrapNode(node.trueExpression);
          const unwrappedFalse = unwrapNode(node.falseExpression);
          const conditionDoc = wrapIf(
            path.call(print, "condition"),
            unwrappedCondition.kind === "Ternary"
          );
          const trueDoc = wrapIf(
            path.call(print, "trueExpression"),
            node.syntax === "C" && unwrappedTrue.kind === "Ternary"
          );
          const falseDoc = wrapIf(
            path.call(print, "falseExpression"),
            node.syntax === "C" &&
              unwrappedFalse.kind === "Ternary" &&
              unwrappedFalse.syntax === "IfThenElse"
          );
          return [
            node.syntax === "C" ? [] : "if ",
            conditionDoc,
            node.syntax === "C" ? " ? " : " then ",
            trueDoc,
            node.syntax === "C" ? " : " : " else ",
            falseDoc,
          ];
        }
        case "UnitTypeSignature":
          return typedPath(node).call(print, "body");
        case "InfixUnitType":
          return group([
            typedPath(node).call(print, "args", 0),
            node.op,
            typedPath(node).call(print, "args", 1),
          ]);
        case "ExponentialUnitType":
          return group([
            typedPath(node).call(print, "base"),
            "^",
            typedPath(node).call(print, "exponent"),
          ]);
        case "UnitValue":
          return [typedPath(node).call(print, "value"), node.unit];
        case "lineComment":
        case "blockComment":
          throw new Error("Didn't expect comment node in print()");
        default:
          throw new Error(`Unexpected node ${node satisfies never}`);
      }
    },
    printComment: (path) => {
      const commentNode = path.node;
      switch (commentNode.kind) {
        case "lineComment":
          return ["//", commentNode.value];
        case "blockComment":
          return ["/*", commentNode.value, "*/"];
        default:
          throw new Error("Unknown comment type");
      }
    },
    isBlockComment: (node) => {
      return node.kind === "blockComment";
    },
    getCommentChildNodes: (node) => {
      if (!node) {
        return [];
      }
      switch (node.kind) {
        case "Program":
          return [
            ...node.imports,
            ...node.statements,
            ...(node.result ? [node.result] : []),
          ];
        case "Decorator":
          return [node.name, ...node.args];
        case "Import":
          return [node.path, node.variable];
        case "Block":
          return [...node.statements, node.result];
        case "Array":
          return node.elements;
        case "LetStatement":
          return [...node.decorators, node.variable, node.value];
        case "DefunStatement":
          return [node.value];
        case "Call":
          return [...node.args, node.fn];
        case "Dict":
          return node.elements;
        case "Lambda":
          return [...node.args, node.body];
        case "KeyValue":
          return [node.key, node.value];
        default:
          return undefined;
      }
    },
    canAttachComment: (node) => {
      return Boolean(node && node.kind);
    },
  };
}
