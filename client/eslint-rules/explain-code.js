/**
 * @fileoverview explain-code.js
 *
 * Think of this file as a friendly proofreader. It reads each TypeScript file and points at any part
 * that has no explanation above it, so nobody has to guess what a piece of code is for. It checks that
 * a comment is there. Whether the comment is any good is still up to the people who review it.
 */

/** What the proofreader says for each kind of missing comment. */
const MESSAGES = {
  file: 'Start the file with a comment that has `@fileoverview`, the file name, and what the file is for.',
  part: 'Explain `{{name}}` in a comment above it: what it does, and why it is here.',
  effect: 'Explain this effect in a comment above it: when it runs, and why.',
};

/** Names the hooks that run code on their own schedule, which a reader cannot guess from the call. */
const EFFECTS = new Set(['useEffect', 'useLayoutEffect']);

/**
 * Finds the function inside a variable, if there is one.
 *
 * Handlers are often wrapped, as in `const save = useCallback(() => { ... })`, so this looks one level
 * into a call as well.
 */
function functionIn(value) {
  if (!value) return undefined;
  if (/Function/.test(value.type)) return value;
  if (value.type === 'CallExpression') return value.arguments.find((part) => /Function/.test(part.type));
  return undefined;
}

/** ESLint reads this object: `meta` describes the rule, and `create` does the checking. */
export default {
  meta: {
    type: 'suggestion',
    docs: { description: 'require a self-explanatory comment on every file, declaration, and effect' },
    messages: MESSAGES,
    schema: [],
  },

  create(context) {
    const source = context.sourceCode;

    /** Says whether a comment sits directly above a piece of code, with no blank line between them. */
    const isExplained = (node) => {
      const above = source.getCommentsBefore(node).at(-1);
      return Boolean(above) && node.loc.start.line - above.loc.end.line <= 1;
    };

    /** Reports a part that has no comment. An exported part carries its comment above the `export`. */
    const check = (node, name) => {
      const start = /^Export/.test(node.parent.type) ? node.parent : node;
      if (!isExplained(start)) context.report({ node: start, messageId: 'part', data: { name } });
    };

    return {
      /** The first comment of the file has to be the overview. */
      Program(node) {
        const overview = source.getAllComments().find((comment) => comment.value.includes('@fileoverview'));
        if (!overview) context.report({ node, loc: { line: 1, column: 0 }, messageId: 'file' });
      },

      FunctionDeclaration: (node) => check(node, node.id?.name ?? 'this function'),
      ClassDeclaration: (node) => check(node, node.id?.name ?? 'this class'),
      TSInterfaceDeclaration: (node) => check(node, node.id.name),
      TSTypeAliasDeclaration: (node) => check(node, node.id.name),
      MethodDefinition: (node) => check(node, source.getText(node.key)),
      PropertyDefinition: (node) => check(node, source.getText(node.key)),

      /**
       * At the top of a file every variable needs a comment. Inside a function only the helpers do, when
       * they are longer than one line: a short one is as clear as its name.
       */
      VariableDeclaration(node) {
        const [first] = node.declarations;
        const atTop = node.parent.type === 'Program' || /^Export/.test(node.parent.type);
        const helper = functionIn(first.init);
        const isLongHelper = helper?.body.type === 'BlockStatement' && first.id.type === 'Identifier';
        if (atTop || isLongHelper) check(node, first.id.name ?? source.getText(first.id));
      },

      /** An effect runs when React decides, so its reason has to be written down. */
      ExpressionStatement(node) {
        const call = node.expression;
        if (call.type !== 'CallExpression' || !EFFECTS.has(call.callee.name)) return;
        if (!isExplained(node)) context.report({ node, messageId: 'effect' });
      },
    };
  },
};
