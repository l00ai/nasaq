#!/usr/bin/env node
/**
 * Type-checks every TypeScript example in the documentation and follows every relative link,
 * so that neither can fall behind the code. Part of `pnpm check`.
 */
import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
// Inside the repository, so that examples resolve the packages as the code does.
const work = join(root, 'node_modules', '.docs-check');

async function markdownFiles(folder) {
  const entries = await readdir(folder, { withFileTypes: true });
  const found = await Promise.all(
    entries.map((entry) => {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) return markdownFiles(path);
      return entry.name.endsWith('.md') ? [path] : [];
    }),
  );
  return found.flat();
}

const files = [
  ...(await readdir(root)).filter((name) => name.endsWith('.md')).map((name) => join(root, name)),
  ...(await markdownFiles(join(root, 'docs'))),
];
const problems = [];
const examples = [];

for (const file of files) {
  const text = await readFile(file, 'utf8');
  for (const match of text.matchAll(/^```(tsx?)\n([\s\S]*?)^```/gm)) {
    const line = text.slice(0, match.index).split('\n').length + 1;
    examples.push({ file, line, code: match[2] });
  }
  const prose = text.replace(/^```[\s\S]*?^```/gm, '');
  for (const [, target] of prose.matchAll(/(?:\]\(|src=")([^)"#\s]+)/g)) {
    if (/^[a-z]+:/.test(target)) continue;
    const exists = await stat(resolve(dirname(file), target)).catch(() => null);
    if (!exists) problems.push(`${relative(root, file)}: broken link ${target}`);
  }
}

await rm(work, { recursive: true, force: true });
await mkdir(work, { recursive: true });
await Promise.all(
  examples.map(({ code }, index) =>
    // `export {}` keeps the names of one example out of the next.
    writeFile(join(work, `example-${index}.tsx`), `${code}\nexport {};\n`),
  ),
);
await writeFile(
  join(work, 'tsconfig.json'),
  JSON.stringify({
    extends: '../../tsconfig.json',
    compilerOptions: { noEmit: true, noUnusedLocals: false, rootDir: '../..' },
    include: ['*.tsx', '../../tooling/docs-prelude.d.ts'],
    exclude: [],
  }),
);
try {
  await run('pnpm', ['exec', 'tsc', '-p', work], { cwd: root });
} catch (error) {
  for (const [, index, line, message] of `${error.stdout}`.matchAll(
    /example-(\d+)\.tsx\((\d+),\d+\): (.*)/g,
  )) {
    const { file, line: start } = examples[Number(index)];
    problems.push(`${relative(root, file)}:${start + Number(line) - 1}: ${message}`);
  }
  if (problems.length === 0) problems.push(`${error.stdout || error.message}`);
}
await rm(work, { recursive: true, force: true });

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${examples.length} examples in ${files.length} documents are sound.`);
