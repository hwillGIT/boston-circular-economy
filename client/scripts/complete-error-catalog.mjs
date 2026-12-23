/**
 * @fileoverview complete-error-catalog.mjs
 *
 * What is this for? Every message about an error belongs in `errorCatalog.ts`, where the product team
 * can find it. People forget. Many projects then stop everything until someone fixes it. Think of this
 * file as a helpful editor instead: it fixes the mistake, leaves a note, and lets the work go on.
 *
 * How this file works:
 *
 * 1. `Catalog` reads the catalog, and completes entries that miss a part.
 * 2. `Page` reads one page of the site. When a developer wrote "Pick a date first." straight into it,
 *    the sentence moves into the catalog as a draft, and the page uses it from there.
 * 3. `completeCatalog` does this for every page, and lists what it changed.
 *
 * It runs on GitHub before every check and every deployment. You can run it yourself with
 * `npm run errors:complete -w client`. `server/scripts/complete_refusals.py` does the same for the
 * server.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

/** The group at the end of the catalog where new entries wait for the product team. */
const DRAFTS = '  // New. These words come from a developer, and the product team has not seen them yet.';
/** What we show when nobody wrote a sentence. */
const NO_WORDS = 'Something went wrong. Try again.';
/** The setters whose words a visitor reads, such as `setSendError`. */
const SETTER = /^set\w*(Error|Problem)$/;
/** Words in these are labels, not messages. */
const CONTROLS = new Set(['button', 'a', 'Link', 'label', 'option']);

/** Puts text on one line, the way a browser shows it. */
const oneLine = (text) => text.replace(/\s+/g, ' ').trim();
/** Writes text the way it goes between quotes in the catalog. */
const quoted = (text) => (text.includes("'") ? JSON.stringify(text) : `'${text}'`);
/** Tells a sentence from a short code word, such as `'failed'`. */
const isSentence = (text) => /[A-Za-z]{2,}\s+\S|[A-Za-z]{2,}[.!?]$/.test(text);

/** Reads a file into a tree. */
const parse = (file, code) =>
  ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

/** Calls `visit` for every part of a tree, until `visit` returns `false` for a branch. */
function walk(node, visit) {
  if (visit(node) !== false) node.forEachChild((child) => walk(child, visit));
}

/** Makes changes to a text. They go in from the end, so the earlier positions stay right. */
const apply = (code, edits) =>
  [...edits]
    .sort((a, b) => b.start - a.start)
    .reduce((text, { start, end, text: replacement }) => text.slice(0, start) + replacement + text.slice(end), code);

/** The catalog, and everything this run adds to it. */
class Catalog {
  /** Reads the catalog. */
  constructor(file) {
    this.file = file;
    this.code = fs.readFileSync(file, 'utf8');
    this.added = [];
    this.edits = [];
    this.entries = new Map();
    const tree = parse(file, this.code);
    walk(tree, (node) => {
      if (!ts.isVariableDeclaration(node) || node.name.getText() !== 'ERROR_CATALOG') return true;
      let list = node.initializer;
      while (!ts.isObjectLiteralExpression(list)) list = list.expression;
      this.end = list.getEnd() - 1;
      for (const entry of list.properties) this.read(entry);
      return false;
    });
  }

  /** Remembers one entry, and completes it when a part is missing. */
  read(entry) {
    const fields = Object.fromEntries(
      entry.initializer.properties.map((field) => [field.name.getText(), field.initializer.text ?? field.initializer.getText()]),
    );
    const name = entry.name.getText();
    const note = (ts.getLeadingCommentRanges(this.code, entry.getFullStart()) ?? []).at(-1);
    const says = note ? this.code.slice(note.pos, note.end) : '';
    const missing = [];
    if (!fields.code) missing.push(`    code: '${this.nextCode(fields)}',`);
    if (!fields.message) missing.push(`    message: ${quoted(fields.title ?? NO_WORDS)},`);
    if (!fields.nextStep) missing.push("    nextStep: 'fix',");
    if (!fields.httpStatus) missing.push('    httpStatus: 0,');
    if (missing.length) {
      const at = entry.initializer.getStart() + 1;
      this.edits.push({ start: at, end: at, text: `\n${missing.join('\n')}` });
      this.added.push(`completed ${name}`);
    }
    if (!says.startsWith('/** When: ')) {
      const at = entry.getStart();
      this.edits.push({ start: at, end: at, text: '/** When: nobody has described this yet. Words: draft. */\n  ' });
      this.added.push(`asked when ${name} happens`);
    }
    this.entries.set(name, { ...fields, message: fields.message ?? NO_WORDS });
  }

  /** Gives the next free code for an error that was found in a page. */
  nextCode(fields = {}) {
    const used = [...this.entries.values(), ...(this.fresh ?? []), fields].map((entry) => /^PAGE_(\d+)$/.exec(entry.code ?? '')?.[1] ?? 0);
    const code = `PAGE_${String(Math.max(0, ...used.map(Number)) + 1).padStart(3, '0')}`;
    (this.fresh ??= []).push({ code });
    return code;
  }

  /**
   * Gives the name of the entry with these words. When there is none, it adds one as a draft.
   *
   * - `page`: the file the words come from, so the product team can find the place.
   * - `name`: the name to use, when a page already uses one.
   */
  entryFor({ title, message, page, name }) {
    for (const [known, entry] of this.entries)
      if (!name && entry.message === message && (title === undefined || entry.title === title)) return known;
    const words = `${path.basename(page).split('.')[0]} ${title ?? message}`.toUpperCase().match(/[A-Z0-9]+/g) ?? [];
    let key = name ?? words.slice(0, 6).join('_').replace(/^\d/, 'N$&');
    for (let count = 2; this.entries.has(key); count += 1) key = `${words.slice(0, 6).join('_')}_${count}`;
    const entry = { code: this.nextCode(), title, message };
    this.entries.set(key, entry);
    const text = [
      `  /** When: this shows on ${page}. Words: draft. */`,
      `  ${key}: {`,
      `    code: '${entry.code}',`,
      ...(title === undefined ? [] : [`    title: ${quoted(title)},`]),
      `    message: ${quoted(message)},`,
      "    nextStep: 'fix',",
      '    httpStatus: 0,',
      '  },',
    ].join('\n');
    this.drafts = [...(this.drafts ?? []), text];
    this.added.push(`drafted ${key} for ${page}: “${title ?? message}”`);
    return key;
  }

  /** Writes the catalog, with the drafts in a group of their own at the end. */
  save() {
    if (this.drafts) {
      const heading = this.code.includes(DRAFTS) ? '' : `\n${DRAFTS}\n\n`;
      this.edits.push({ start: this.end, end: this.end, text: `${heading}${this.drafts.join('\n')}\n` });
    }
    if (this.edits.length) fs.writeFileSync(this.file, apply(this.code, this.edits));
  }
}

/** Moves the loose words of one page into the catalog. */
class Page {
  /** Reads the page. */
  constructor(file, name, catalog) {
    Object.assign(this, { file, name, catalog, edits: [], needs: new Set() });
    this.code = fs.readFileSync(file, 'utf8');
    this.tree = parse(file, this.code);
  }

  /** Says whether a value keeps a whole entry. If not, it is a plain sentence. */
  keepsEntry(value) {
    const kept = new RegExp(`(?:\\b${value}\\b[^=;]*=\\s*useState<|\\b${value}: )[^;=(]*\\b(ErrorDefinition|TitledError)\\b`);
    return kept.exec(this.code)?.[1];
  }

  /** Puts an entry where a sentence was. `kind` is the type the value keeps, if it keeps an entry. */
  replace(node, kind) {
    // A sentence with values in it, such as `ZIP ${zip} is unknown.`, gets `{zip}` in the catalog.
    const values = [];
    let message = node.text;
    if (ts.isTemplateExpression(node)) {
      message = node.head.text;
      for (const span of node.templateSpans) {
        const word = (/(\w+)\W*$/.exec(span.expression.getText())?.[1] ?? 'value').toLowerCase();
        values.push(`${word}: ${span.expression.getText()}`);
        message += `{${word}}${span.literal.text}`;
      }
    }
    if (!isSentence(message)) return;
    const title = kind === 'TitledError' ? 'Something went wrong' : undefined;
    const key = this.catalog.entryFor({ title, message: oneLine(message), page: this.name });
    this.needs.add('ERROR_CATALOG');
    let text = `ERROR_CATALOG.${key}`;
    if (values.length) {
      this.needs.add('fillIn');
      text = `fillIn(${text}, { ${values.join(', ')} })`;
    }
    this.edits.push({ start: node.getStart(), end: node.getEnd(), text: kind ? text : `${text}.message` });
  }

  /** Looks for sentences in a value, also in both halves of `a ? 'x' : 'y'` and `a ?? 'x'`. */
  sentencesIn(node, kind) {
    if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) this.replace(node, kind);
    else if (ts.isParenthesizedExpression(node)) this.sentencesIn(node.expression, kind);
    else if (ts.isConditionalExpression(node)) {
      this.sentencesIn(node.whenTrue, kind);
      this.sentencesIn(node.whenFalse, kind);
    } else if (ts.isBinaryExpression(node)) {
      this.sentencesIn(node.left, kind);
      this.sentencesIn(node.right, kind);
    }
  }

  /** Replaces words that stand straight in a page, and keeps the spaces around them. */
  textIn(node, key, part) {
    const [, before, after] = /^(\s*)[\s\S]*?(\s*)$/.exec(node.getFullText());
    this.needs.add('ERROR_CATALOG');
    this.edits.push({ start: node.getFullStart(), end: node.getEnd(), text: `${before}{ERROR_CATALOG.${key}.${part}}${after}` });
  }

  /** Looks for words in a box that a screen reader announces. Buttons in it keep their labels. */
  announcement(box) {
    walk(box, (node) => {
      if (ts.isJsxElement(node) && CONTROLS.has(node.openingElement.tagName.getText())) return false;
      if (ts.isJsxText(node) && isSentence(oneLine(node.text)))
        this.textIn(node, this.catalog.entryFor({ message: oneLine(node.text), page: this.name }), 'message');
      if (ts.isJsxExpression(node) && node.expression && ts.isJsxElement(node.parent)) this.sentencesIn(node.expression);
      return true;
    });
  }

  /** Moves the headline of a message that takes the place of a page, and the paragraph below it. */
  headline(attribute) {
    const text = attribute.initializer;
    const value = text && (ts.isJsxExpression(text) ? text.expression : text);
    if (!value || !ts.isStringLiteralLike(value)) return;
    const element = attribute.parent.parent.parent;
    const paragraph = (element.children ?? []).find(
      (child) => ts.isJsxElement(child) && child.openingElement.tagName.getText() === 'p' && child.children.length === 1 && ts.isJsxText(child.children[0]),
    );
    const message = paragraph ? oneLine(paragraph.children[0].text) : value.text;
    const key = this.catalog.entryFor({ title: value.text, message, page: this.name });
    this.needs.add('ERROR_CATALOG');
    this.edits.push({ start: text.getStart(), end: text.getEnd(), text: `{ERROR_CATALOG.${key}.title}` });
    if (paragraph) this.textIn(paragraph.children[0], key, 'message');
  }

  /** Adds the entries that the page uses and nobody wrote. */
  unknownEntries() {
    walk(this.tree, (node) => {
      if (!ts.isPropertyAccessExpression(node) || node.expression.getText() !== 'ERROR_CATALOG') return;
      const name = node.name.text;
      if (!this.catalog.entries.has(name))
        this.catalog.entryFor({ name, title: 'Something went wrong', message: NO_WORDS, page: this.name });
    });
  }

  /** Goes through the page and moves everything it finds. */
  complete() {
    this.unknownEntries();
    walk(this.tree, (node) => {
      if (ts.isCallExpression(node)) {
        const called = node.expression.getText();
        if (SETTER.test(called) && node.arguments.length) this.sentencesIn(node.arguments[0], this.keepsEntry(called));
        if (called === 'problems.push') for (const value of node.arguments) this.sentencesIn(value, this.keepsEntry('problems'));
      } else if (ts.isBinaryExpression(node) && /^errors\.\w+$/.test(node.left.getText()) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        this.sentencesIn(node.right, this.keepsEntry(`${node.left.name.text}\\?`));
      } else if (ts.isJsxElement(node) && /\brole="alert"/.test(node.openingElement.getText())) {
        this.announcement(node);
        return false;
      } else if (ts.isJsxAttribute(node) && node.name.getText() === 'title' && node.parent.parent.tagName.getText() === 'DecisionEmptyState') {
        this.headline(node);
      }
      return true;
    });
    if (this.edits.length) fs.writeFileSync(this.file, this.withImports(apply(this.code, this.edits)));
  }

  /** Makes sure the page imports what it uses now. */
  withImports(code) {
    let text = code;
    for (const [name, file] of [['fillIn', 'explainError'], ['ERROR_CATALOG', 'errorCatalog']]) {
      if (!this.needs.has(name) || new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from`).test(text)) continue;
      const known = new RegExp(`import (type )?\\{([^}]*)\\} from '([^']*/errors/${file})';`);
      if (known.test(text)) {
        // Something else already comes from that file, so the name joins it.
        text = text.replace(known, (_, onlyTypes, names, from) => `import { ${name}, ${onlyTypes ? names.trim().replace(/(\w+)/g, 'type $1') : names.trim()} } from '${from}';`);
        continue;
      }
      const errors = path.join(path.dirname(this.catalog.file), file);
      const from = path.relative(path.dirname(this.file), errors).split(path.sep).join('/');
      const imports = parse(this.file, text).statements.filter((part) => ts.isImportDeclaration(part));
      const at = imports.length ? imports.at(-1).getEnd() : 0;
      text = `${text.slice(0, at)}\nimport { ${name} } from '${from.startsWith('.') ? from : `./${from}`}';${text.slice(at)}`;
    }
    return text;
  }
}

/** Lists the files a visitor can see: no tests, no experiments, and nothing a tool writes. */
function pagesIn(folder) {
  return fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile() && /\.tsx?$/.test(item.name))
    .map((item) => path.join(item.parentPath, item.name))
    .filter((file) => !/\.test\.|\.gen\.|\.d\.ts$|[\\/]pages[\\/]dev[\\/]|[\\/]lib[\\/]errors[\\/]|[\\/]src[\\/]api[\\/]/.test(file))
    .sort();
}

/** Completes the catalog for a copy of the website, and tells what it did. */
export function completeCatalog(client) {
  const catalog = new Catalog(path.join(client, 'src/lib/errors/errorCatalog.ts'));
  for (const file of pagesIn(path.join(client, 'src')))
    new Page(file, path.relative(client, file).split(path.sep).join('/').replace(/^src\//, ''), catalog).complete();
  catalog.save();
  return catalog.added;
}

// Runs when someone starts this file, and not when a test imports it.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const done = completeCatalog(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  // On GitHub, a line like this shows up as a note in the pull request.
  for (const line of done) console.log(process.env.GITHUB_ACTIONS ? `::notice title=Error catalog::${line}` : line);
  console.log(done.length ? `${done.length} changes in the error catalog.` : 'The error catalog is complete.');
}
