#!/usr/bin/env node
/**
 * Creates an independent project from the starter template.
 *
 *   pnpm run create ../my-app --name my-app
 *
 * The library packages are packed into `vendor/`, so the new project needs neither this
 * repository nor a private registry. Running it again with `--update` refreshes only the
 * library in an existing project and leaves the application's own code alone.
 *
 * To use parts of the library in an application of your own:
 *
 *   pnpm run create ../shop/apps/web --add grid,charts
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
const SCOPE = '@nasaq/';
/** Part of every build's name: raise it when the way packages are packed changes. */
const PACKING = '3';
const SKIPPED = new Set(['node_modules', 'dist', '.DS_Store']);

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const writeJson = (path, value) => writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
const exists = (path) =>
  stat(path).then(
    () => true,
    () => false,
  );

/**
 * Bundlers take a package in node_modules as unchanged while its version is, and would go on
 * serving the previous build from their cache. So each build gets a version of its own.
 */
async function stampVersion(source, target, version) {
  const folder = await mkdtemp(join(tmpdir(), 'nasaq-pack-'));
  try {
    await run('tar', ['-xzf', source, '-C', folder]);
    const manifest = join(folder, 'package', 'package.json');
    await writeJson(manifest, { ...(await readJson(manifest)), version });
    // The licence asks for its text to travel with every copy.
    for (const file of ['LICENSE', 'NOTICE']) {
      await cp(join(root, file), join(folder, 'package', file));
    }
    await run('tar', ['-czf', target, '-C', folder, 'package']);
    await rm(source);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** Builds every package and packs it into the project's `vendor` folder. */
async function vendorPackages(target, only) {
  await run('pnpm', ['run', 'build'], { cwd: root });
  const vendor = join(target, 'vendor');
  await mkdir(vendor, { recursive: true });
  const names = only ?? (await readdir(join(root, 'packages')));
  const packed = await Promise.all(
    names
      .filter((name) => !name.startsWith('.'))
      .map(async (name) => {
        const cwd = join(root, 'packages', name);
        const { version } = await readJson(join(cwd, 'package.json'));
        await run('pnpm', ['pack', '--pack-destination', vendor], { cwd });
        // pnpm caches archives by path, so a changed build needs a changed name to be installed.
        const packedPath = join(vendor, `nasaq-${name}-${version}.tgz`);
        const hash = createHash('sha256')
          .update(await readFile(packedPath))
          .update(PACKING)
          .digest('hex');
        const build = `${version}-${hash.slice(0, 8)}`;
        const file = `nasaq-${name}-${build}.tgz`;
        // A build that is already there stays byte for byte, or lockfiles would not match it.
        if (await exists(join(vendor, file))) await rm(packedPath);
        else await stampVersion(packedPath, join(vendor, file), build);
        return [`${SCOPE}${name}`, `file:vendor/${file}`];
      }),
  );
  // Only our own archives are replaced; anything else in the folder belongs to the project.
  const current = new Set(packed.map(([, path]) => basename(path)));
  for (const file of await readdir(vendor)) {
    if (/^nasaq-.*\.tgz$/.test(file) && !current.has(file)) await rm(join(vendor, file));
  }
  return Object.fromEntries(packed);
}

/** The names asked for and every library package they need. */
async function withDependencies(names) {
  const found = new Set();
  const visit = async (name) => {
    if (found.has(name)) return;
    const path = join(root, 'packages', name, 'package.json');
    if (!(await exists(path))) fail(`There is no package called "${name}".`);
    found.add(name);
    for (const dependency of Object.keys((await readJson(path)).dependencies ?? {})) {
      if (dependency.startsWith(SCOPE)) await visit(dependency.slice(SCOPE.length));
    }
  };
  for (const name of names) await visit(name);
  return [...found];
}

/** pnpm reads overrides at the workspace root, which may be above the application. */
async function workspaceRoot(target) {
  for (let folder = target; ; folder = dirname(folder)) {
    if (await exists(join(folder, 'pnpm-workspace.yaml'))) return folder;
    if (dirname(folder) === folder) return target;
  }
}

/** The packages depend on each other by version; overrides point those at `vendor` too. */
async function writeOverrides(target, archives) {
  const workspace = await workspaceRoot(target);
  const prefix = relative(workspace, target).split(sep).filter(Boolean).join('/');
  const lines = Object.entries(archives).map(([name, file]) => {
    const path = file.replace(/^file:/, '');
    return `  '${name}': file:${prefix ? `${prefix}/` : ''}${path}`;
  });
  const path = join(workspace, 'pnpm-workspace.yaml');
  const block = `# nasaq:start — managed by create-app\noverrides:\n${lines.join('\n')}\n# nasaq:end\n`;
  const current = (await exists(path)) ? await readFile(path, 'utf8') : '';
  const managed = /# nasaq:start[\s\S]*?# nasaq:end\n/;
  if (!managed.test(current) && /^overrides:/m.test(current)) {
    fail(`${path} already has overrides. Add these lines to them:\n\n${lines.join('\n')}`);
  }
  const separator = current && !current.endsWith('\n') ? '\n' : '';
  await writeFile(
    path,
    managed.test(current) ? current.replace(managed, block) : current + separator + block,
  );
}

async function pointAtVendor(target, archives, changes = {}) {
  const path = join(target, 'package.json');
  const manifest = { ...(await readJson(path)), ...changes };
  for (const name of Object.keys(manifest.dependencies)) {
    if (archives[name]) manifest.dependencies[name] = archives[name];
  }
  await writeJson(path, manifest);
  await writeOverrides(target, archives);
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: 'string' },
    update: { type: 'boolean', default: false },
    add: { type: 'string' },
    'no-install': { type: 'boolean', default: false },
  },
});
const [destination] = positionals.filter((value) => value !== '--');
if (!destination)
  fail(
    'Usage: pnpm run create <folder> [--name <name>] [--update | --add <packages>] [--no-install]',
  );

const target = resolve(process.env.INIT_CWD ?? process.cwd(), destination);
const name = values.name ?? basename(target).toLowerCase();

if (values.add) {
  const path = join(target, 'package.json');
  if (!(await exists(path))) fail(`No package.json in ${target}`);
  const names = await withDependencies(values.add.split(',').map((item) => item.trim()));
  console.log(`Building and packing: ${names.join(', ')}…`);
  const archives = await vendorPackages(target, names);
  const manifest = await readJson(path);
  manifest.dependencies = Object.fromEntries(
    Object.entries({ ...manifest.dependencies, ...archives }).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  await writeJson(path, manifest);
  await writeOverrides(target, archives);
} else if (values.update) {
  const manifest = join(target, 'package.json');
  if (!(await exists(manifest))) fail(`No project found in ${target}`);
  console.log('Building and packing the library…');
  await pointAtVendor(target, await vendorPackages(target));
} else {
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) {
    fail(`"${name}" is not a valid package name. Pass one with --name.`);
  }
  if ((await exists(target)) && (await readdir(target)).length > 0) {
    fail(`${target} is not empty. Use --update to refresh the library in an existing project.`);
  }
  if (!relative(root, target).startsWith('..')) {
    fail('Choose a folder outside this repository.');
  }
  console.log('Copying the starter…');
  await cp(join(root, 'templates/starter'), target, {
    recursive: true,
    filter: (source) => !SKIPPED.has(basename(source)) && !basename(source).startsWith('._'),
  });
  await writeFile(join(target, '.gitignore'), 'node_modules\ndist\n*.log\n.DS_Store\n._*\n.env\n');
  console.log('Building and packing the library…');
  await pointAtVendor(target, await vendorPackages(target), { name });
}

if (!values['no-install']) {
  console.log('Installing…');
  await run('pnpm', ['install', '--no-frozen-lockfile'], { cwd: target });
}
console.log(`\nDone: ${target}\n\n  cd ${JSON.stringify(target)}\n  pnpm dev\n`);
