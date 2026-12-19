import { defineConfig, type UserConfig } from 'tsdown';

/** Every library package is built the same way: ESM, types, and one optional stylesheet. */
export function definePackage({ css = false }: { css?: boolean } = {}): UserConfig {
  return defineConfig({
    entry: ['src/index.ts'],
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    dts: true,
    sourcemap: true,
    // Lets server components (Next.js) import the React packages directly.
    ...(css ? { banner: { js: "'use client';" } } : {}),
    fixedExtension: false,
    copy: css ? ['src/*.css'] : [],
  }) as UserConfig;
}
