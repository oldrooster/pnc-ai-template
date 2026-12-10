// Tiny argument parser shared by the CLIs: positionals, --name value, --flag, repeated --name.
export function parseArgs(argv: string[]) {
  const pos: string[] = [];
  const values: Record<string, string[]> = {};
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const name = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) flags.add(name);
    else { (values[name] ??= []).push(next); i++; }
  }
  return {
    pos,
    opt: (name: string, def?: string) => values[name]?.at(-1) ?? def,
    all: (name: string) => values[name] ?? [],
    has: (name: string) => flags.has(name) || name in values,
  };
}
