import { copyFile, cp, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const file = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));
await build({
  entryPoints: [file("../web/src/main.tsx")],
  outfile: file("../web/dist/assets/main.js"),
  tsconfig: file("../web/tsconfig.json"),
  bundle: true,
  minify: true,
  external: ["/concierto.webp"],
  loader: { ".woff2": "file", ".woff": "file" },
  define: { "process.env.NODE_ENV": '"production"' },
});
await copyFile(file("../web/index.html"), file("../web/dist/index.html"));

await cp(file("../web/public/"), file("../web/dist/"), { recursive: true });
const revision = process.env.SOURCE_REVISION ?? 'local';
if (revision !== 'local' && !/^[a-f0-9]{40}$/.test(revision)) throw new Error('SOURCE_REVISION invalida.');
await mkdir(file('../web/dist/.well-known/'), { recursive: true });
await writeFile(file('../web/dist/.well-known/entradasya-revision.json'), JSON.stringify({ revision }) + '\n');
