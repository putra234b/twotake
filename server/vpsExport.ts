import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const EXCLUDED_DIRS = new Set([
  'node_modules',
  'data',
  'uploads',
  'dist',
  'dev-dist',
  'exports',
  '.git',
  '.aistudio',
  '.cache',
  'tmp',
  'coverage',
]);

function isExcludedFile(fileName: string): boolean {
  if (fileName === '.DS_Store') return true;
  if (fileName.startsWith('.env') && fileName !== '.env.example') return true;
  if (
    fileName.endsWith('.db') ||
    fileName.endsWith('.db-wal') ||
    fileName.endsWith('.db-shm') ||
    fileName.endsWith('.sqlite') ||
    fileName.endsWith('.sqlite3') ||
    fileName.endsWith('.log') ||
    fileName.endsWith('.zip') ||
    fileName.endsWith('.tar.gz')
  ) {
    return true;
  }
  return false;
}

function collectProjectFiles(
  rootDir: string,
  currentDir: string,
  zip: JSZip
): void {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;

    const fullPath = path.resolve(currentDir, entry.name);
    if (!fullPath.startsWith(rootDir + path.sep)) continue;

    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      collectProjectFiles(rootDir, fullPath, zip);
      continue;
    }

    if (!entry.isFile() || isExcludedFile(entry.name)) continue;

    const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
    zip.file(relPath, fs.readFileSync(fullPath));
  }
}

export async function buildVpsArchiveBuffer(rootDir = process.cwd()): Promise<Buffer> {
  const resolvedRoot = path.resolve(rootDir);
  const zip = new JSZip();
  collectProjectFiles(resolvedRoot, resolvedRoot, zip);
  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
}
