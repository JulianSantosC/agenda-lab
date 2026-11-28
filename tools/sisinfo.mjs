import { createHash } from 'node:crypto';
import { access, readFile, readdir } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const corpus = resolve(root, 'docs', 'sisinfo');
const indexes = {
  HU: ['product-backlog.md', /^###\s+(HU-\d{2,})\b/],
  RNF: ['matriz-rnf.md', /^\|\s*(RNF-\d{2,})\b/],
  CP: ['matriz-casos-prueba.md', /^\|\s*(CP-\d{2,})\s*\|/],
};

function inside(base, name) {
  const target = resolve(base, name);
  const offset = relative(base, target);
  if (isAbsolute(name) || isAbsolute(offset) || offset === '..' || offset.startsWith(`..${sep}`)) {
    throw new Error(`Ruta fuera del directorio permitido: ${name}`);
  }
  return target;
}

async function readIndexes() {
  const entries = new Map();
  for (const [kind, [file, pattern]] of Object.entries(indexes)) {
    const lines = (await readFile(resolve(corpus, file), 'utf8')).split(/\r?\n/);
    let count = 0;
    for (const [start, line] of lines.entries()) {
      const id = line.match(pattern)?.[1];
      if (!id) continue;
      if (entries.has(id)) throw new Error(`Identificador duplicado: ${id}`);
      let end = start + 1;
      if (kind === 'HU') {
        while (end < lines.length && !/^(?:#{1,3}\s|---\s*$)/.test(lines[end])) end++;
      }
      const body = lines.slice(start, end).join('\n').trimEnd();
      entries.set(id, { id, kind, body, file, line: start + 1 });
      count++;
    }
    if (!count) throw new Error(`Sin entradas ${kind} en ${file}`);
  }
  return entries;
}

function search(entries, ids) {
  let missing = false;
  for (const query of ids) {
    const id = query.trim().toUpperCase();
    const entry = entries.get(id);
    if (!entry) {
      console.error(`${id}: sin ficha en SISINFO. Consulta docs/discrepancias.md.`);
      missing = true;
      continue;
    }
    console.log(`\ndocs/sisinfo/${entry.file}:${entry.line}\n\n${entry.body}`);
    if (entry.kind === 'RNF') {
      const cases = [...entries.values()].filter(
        (item) => item.kind === 'CP' && item.body.split('|')[2].match(/\bRNF-\d+\b/g)?.includes(id),
      );
      console.log(`Casos que citan ${id}: ${cases.map((item) => item.id).join(', ') || 'sin referencia explícita'}`);
    }
  }
  if (missing) process.exitCode = 1;
}

async function markdownFiles(directory) {
  const files = [];
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const target = resolve(directory, item.name);
    if (item.isDirectory()) files.push(...await markdownFiles(target));
    if (item.isFile() && item.name.endsWith('.md')) files.push(target);
  }
  return files;
}

async function verify(entries) {
  const inventory = JSON.parse(await readFile(resolve(corpus, 'inventario.json'), 'utf8'));
  const { fuentes, adjuntos } = inventory;
  if (inventory.espacio !== 'S' || !fuentes.length) throw new Error('Inventario de SISINFO inválido');

  const sourceIds = new Set(fuentes.map((entry) => entry.id));
  const ids = new Set();
  const paths = new Set();
  for (const item of [...fuentes, ...adjuntos]) {
    if (!/^\d+$/.test(item.id) || ids.has(item.id) || paths.has(item.path)) {
      throw new Error(`Identificador o ruta duplicados o inválidos: ${item.id} (${item.path})`);
    }
    ids.add(item.id);
    paths.add(item.path);
    if (item.owner && !sourceIds.has(item.owner)) {
      throw new Error(`El adjunto ${item.id} apunta a una página ausente: ${item.owner}`);
    }
    const bytes = await readFile(inside(corpus, item.path));
    const value = ['.md', '.svg'].includes(extname(item.path))
      ? bytes.toString('utf8').replace(/\r\n/g, '\n')
      : bytes;
    const sha256 = createHash('sha256').update(value).digest('hex');
    if (sha256 !== item.sha256) throw new Error(`Huella distinta en docs/sisinfo/${item.path}`);
  }

  for (const entry of entries.values()) {
    if (entry.kind !== 'CP') continue;
    const references = entry.body.split('|')[2].match(/\bRNF-\d+\b/g) ?? [];
    for (const id of references) {
      if (!entries.has(id)) throw new Error(`${entry.id} cita un RNF ausente: ${id}`);
    }
  }

  const files = [resolve(root, 'README.md'), resolve(root, 'AGENTS.md'), ...await markdownFiles(resolve(root, 'docs'))];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    for (const [, link] of text.matchAll(/\]\(<?([^\s)>]+)>?\)/g)) {
      if (/^(?:\w+:|\/\/|#)/.test(link)) continue;
      const path = decodeURIComponent(link.split('#')[0]);
      try {
        await access(inside(root, relative(root, resolve(dirname(file), path))));
      } catch {
        throw new Error(`Enlace local sin destino en ${relative(root, file)}: ${link}`);
      }
    }
  }

  const counts = {};
  for (const { kind } of entries.values()) counts[kind] = (counts[kind] ?? 0) + 1;
  console.log(`SISINFO verificado: ${fuentes.length} fuentes, ${adjuntos.length} adjuntos, ${counts.HU} HU, ${counts.RNF} RNF y ${counts.CP} CP.`);
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'buscar' && args.length) {
    search(await readIndexes(), args);
  } else if (command === 'verificar' && !args.length) {
    await verify(await readIndexes());
  } else {
    console.log('Uso: node tools/sisinfo.mjs verificar | buscar HU-15 RNF-04 CP-14');
    if (command && command !== '--help') process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
