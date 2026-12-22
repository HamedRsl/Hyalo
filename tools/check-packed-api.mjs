import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';
import { format } from 'prettier';

const dist = resolve('dist/hyalo');
const snapshot = resolve('docs/packed-api.json');
const preview = new Set(['./chat', './notification-center', './keypad']);
const pkg = JSON.parse(readFileSync(join(dist, 'package.json'), 'utf8'));
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run npm run docs:packed-api or npm run check:packed-api.');

const [{ files }] = JSON.parse(
  execFileSync(process.execPath, [npm, 'pack', '--dry-run', '--json', '--ignore-scripts', dist], {
    encoding: 'utf8',
  }),
);
const paths = new Set(files.map(({ path }) => path));
const exports = Object.entries(pkg.exports).sort(([a], [b]) => (a < b ? -1 : a === b ? 0 : 1));
const declarations = exports.flatMap(([, targets]) =>
  targets.types ? [resolve(dist, targets.types)] : [],
);
const compiler = ts.createProgram(declarations, {
  module: ts.ModuleKind.Preserve,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  noEmit: true,
  skipLibCheck: true,
});
const checker = compiler.getTypeChecker();
const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed, removeComments: true });

function resolvePackedTarget(entry, target) {
  const path = target.replace(/^\.\//u, '');
  if (!path.includes('*')) {
    if (paths.has(path)) return;
  } else {
    // All stars in an exports target substitute the same public subpath.
    const fragments = path.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'));
    const pattern = new RegExp(`^${fragments[0]}(.+)${fragments.slice(1).join('(?:\\1)')}$`, 'u');
    const matches = [...paths].filter((file) => pattern.test(file)).sort();
    if (matches.length) return matches;
  }
  throw new Error(`${entry} points to ${target}, which is missing from the package.`);
}

// Angular emits the input and output maps in positions 4 and 5 of both
// declaration types. Their keys are class member names, not template aliases.
function angularBindingKeys(node) {
  const keys = new Set();
  for (const member of node.members) {
    if (member.name?.text !== 'ɵcmp' && member.name?.text !== 'ɵdir') continue;
    for (const map of member.type?.typeArguments?.slice(3, 5) ?? []) {
      if (!ts.isTypeLiteralNode(map)) continue;
      for (const field of map.members) {
        if (field.name?.text) keys.add(field.name.text);
      }
    }
  }
  return keys;
}

function declarationHashes(source) {
  const result = ts.transform(source, [
    (context) => {
      const visit = (node) => {
        if (ts.isClassDeclaration(node)) {
          const bindings = angularBindingKeys(node);
          const members = node.members.flatMap((member) => {
            const privateMember =
              (member.name && ts.isPrivateIdentifier(member.name)) ||
              member.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.PrivateKeyword);
            const protectedMember = member.modifiers?.some(
              ({ kind }) => kind === ts.SyntaxKind.ProtectedKeyword,
            );
            if (ts.isConstructorDeclaration(member)) {
              // Access to construction remains part of the contract. Keep protected
              // constructor parameters because subclass constructors can call super().
              return privateMember
                ? [ts.factory.updateConstructorDeclaration(member, member.modifiers, [], undefined)]
                : [member];
            }
            const abstractMember = member.modifiers?.some(
              ({ kind }) => kind === ts.SyntaxKind.AbstractKeyword,
            );
            // Subclasses must implement abstract members. Template bindings also
            // carry types not repeated by ɵcmp or ɵdir.
            const implementationDetail =
              protectedMember && !abstractMember && !bindings.has(member.name?.text);
            return privateMember || implementationDetail ? [] : [member];
          });
          return ts.factory.updateClassDeclaration(
            node,
            node.modifiers,
            node.name,
            node.typeParameters,
            node.heritageClauses,
            members,
          );
        }
        return ts.visitEachChild(node, visit, context);
      };
      return (root) => ts.visitNode(root, visit);
    },
  ]);
  try {
    const declarations = new Map();
    const record = (name, statement) => {
      const printed = printer.printNode(ts.EmitHint.Unspecified, statement, source);
      declarations.set(name, [...(declarations.get(name) ?? []), printed]);
    };
    for (const statement of result.transformed[0].statements) {
      // Keep each public name together with its target, source module and
      // type-only status so a retargeted alias can be identified precisely.
      if (
        ts.isExportDeclaration(statement) &&
        statement.exportClause &&
        ts.isNamedExports(statement.exportClause) &&
        statement.exportClause.elements.length
      ) {
        for (const specifier of statement.exportClause.elements) {
          record(
            `export ${specifier.name.text}`,
            ts.factory.updateExportDeclaration(
              statement,
              statement.modifiers,
              statement.isTypeOnly,
              ts.factory.createNamedExports([specifier]),
              statement.moduleSpecifier,
              statement.attributes,
            ),
          );
        }
        continue;
      }
      const name = ts.isVariableStatement(statement)
        ? statement.declarationList.declarations.map(({ name }) => name.getText(source)).join(', ')
        : (statement.name?.getText(source) ?? ts.SyntaxKind[statement.kind]);
      record(name, statement);
    }
    return Object.fromEntries(
      [...declarations].map(([name, statements]) => [
        name,
        createHash('sha256').update(statements.join('\n')).digest('hex'),
      ]),
    );
  } finally {
    result.dispose();
  }
}

const api = {};
for (const [entry, targets] of exports) {
  const wildcardPaths = Object.fromEntries(
    Object.entries(targets).flatMap(([condition, target]) => {
      const matches = resolvePackedTarget(entry, target);
      return matches ? [[condition, matches]] : [];
    }),
  );
  const targetSnapshot = {
    targets,
    ...(Object.keys(wildcardPaths).length && { wildcardPaths }),
  };
  if (!targets.types) {
    api[entry] = {
      status: entry === './package.json' ? 'compatibility' : 'stable',
      ...targetSnapshot,
    };
    continue;
  }
  const source = compiler.getSourceFile(resolve(dist, targets.types));
  const symbol = source && checker.getSymbolAtLocation(source);
  if (!symbol) throw new Error(`Missing declaration module for ${entry}.`);
  const symbols = checker
    .getExportsOfModule(symbol)
    .map(({ name }) => name)
    .filter((name) => !name.startsWith('ɵ'))
    .sort();
  const status = entry === '.' ? 'compatibility' : preview.has(entry) ? 'preview' : 'stable';
  api[entry] = { status, ...targetSnapshot, symbols, declarations: declarationHashes(source) };
}
for (const entry of preview)
  if (!api[entry]?.symbols) throw new Error(`Preview entry ${entry} is missing from the package.`);

const serialized = JSON.stringify(api, null, 2) + '\n';
if (process.argv.includes('--write')) {
  writeFileSync(snapshot, await format(serialized, { parser: 'json', printWidth: 100 }));
  console.log(`Recorded packed public API for ${exports.length} package exports.`);
} else {
  const baseline = JSON.parse(readFileSync(snapshot, 'utf8'));
  if (JSON.stringify(baseline) !== JSON.stringify(api)) {
    for (const entry of new Set([...Object.keys(baseline), ...Object.keys(api)])) {
      if (JSON.stringify(baseline[entry]) === JSON.stringify(api[entry])) continue;
      console.error(`Packed API changed: ${entry}`);
      const beforeSymbols = new Set(baseline[entry]?.symbols ?? []);
      const afterSymbols = new Set(api[entry]?.symbols ?? []);
      for (const name of beforeSymbols) {
        if (!afterSymbols.has(name)) console.error(`  removed export: ${name}`);
      }
      for (const name of afterSymbols) {
        if (!beforeSymbols.has(name)) console.error(`  added export: ${name}`);
      }
      const before = baseline[entry]?.declarations ?? {};
      const after = api[entry]?.declarations ?? {};
      for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (before[name] === after[name]) continue;
        const change = !before[name] ? 'added' : !after[name] ? 'removed' : 'changed';
        console.error(`  ${change} declaration: ${name}`);
      }
    }
    throw new Error(
      'For intentional changes, run npm run docs:packed-api and update migration notes.',
    );
  }
  console.log(`Verified packed public API for ${exports.length} package exports.`);
}
