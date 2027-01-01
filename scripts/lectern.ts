import { rm } from 'node:fs/promises';

const version = '26.4.1';
const release = `https://github.com/kafinskicc/lectern/releases/download/${version}`;
const directory = 'src/assets/lectern';
const source = Bun.argv[2];
const packs = [
  [
    'Lectern.zip',
    'lectern.css',
    '5734e0775b977fe4124b87b05f786a34d1a9324affb2c42132825fa1ee076dcc',
  ],
  [
    'Lectern-Uniform.zip',
    'uniform.css',
    '6c965fc9bee862519e8ee961a1b8570a15eacab51c53e37fef7ab7868df4d096',
  ],
] as const;

async function download(name: string) {
  const response = await fetch(`${release}/${name}`);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response.arrayBuffer();
}

const output = new Map<string, Blob | string>();
for (const [name, stylesheet, digest] of packs) {
  const bytes = source ? await Bun.file(`${source}/${name}`).arrayBuffer() : await download(name);
  if (new Bun.CryptoHasher('sha256').update(bytes).digest('hex') !== digest) {
    throw new Error(`Invalid checksum: ${name}`);
  }
  const files = await new Bun.Archive(bytes).files('webfonts/*');
  const css = await files.get(`webfonts/${stylesheet}`)?.text();
  if (!css) throw new Error(`Missing ${stylesheet}`);
  const faces = css
    .trim()
    .split(/\n\s*\n/)
    .filter((face) => !face.includes('Uniform JP') && !face.includes('Uniform PUA'));
  const rules = faces.join('\n\n').replaceAll('  src:', '  font-display: swap;\n  src:');
  output.set(
    stylesheet,
    rules.replace(/\.\/(Lectern[\w-]+\.woff2)/g, (_, file: string) => {
      const font = files.get(`webfonts/${file}`);
      if (!font) throw new Error(`Missing ${file}`);
      output.set(file, font);
      return `./${file}?no-inline`;
    }) + '\n',
  );
}

for (const [name, file] of output) await Bun.write(`${directory}/${name}`, file);
for (const name of new Bun.Glob('Lectern*.woff2').scanSync(directory)) {
  if (!output.has(name)) await rm(`${directory}/${name}`);
}
