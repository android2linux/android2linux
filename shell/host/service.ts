export type ArgKind = "string" | "number" | "boolean" | "strings" | "value";

export class Args {
  values: unknown[];

  constructor(values: unknown[]) {
    this.values = values;
  }

  str(index: number): string {
    const value = this.values[index];
    return typeof value === "string" ? value : "";
  }

  num(index: number): number {
    const value = this.values[index];
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
  }

  bool(index: number): boolean {
    return this.values[index] === true;
  }

  strings(index: number): string[] {
    const value = this.values[index];
    if (!Array.isArray(value)) return [];
    const source = value as unknown[];
    const list: string[] = [];
    for (const item of source) if (typeof item === "string") list.push(item);
    return list;
  }

  value(index: number): unknown {
    return this.values[index];
  }
}

export class Method {
  name: string;
  kinds: ArgKind[];
  invoke: (args: Args) => Promise<unknown>;

  constructor(name: string, kinds: ArgKind[], invoke: (args: Args) => Promise<unknown>) {
    this.name = name;
    this.kinds = kinds;
    this.invoke = invoke;
  }
}

export interface ServiceInput {
  name: string;
  methods: Method[];
  events?: string[];
}

export class Service {
  name: string;
  methods: Method[];
  events: string[];

  constructor(name: string, methods: Method[], events: string[]) {
    this.name = name;
    this.methods = methods;
    this.events = events;
  }
}

export const defineService = (input: ServiceInput): Service =>
  new Service(input.name, input.methods, input.events ?? []);

export const method = (name: string, kinds: ArgKind[], fn: (args: Args) => unknown): Method =>
  new Method(name, kinds, async (args) => fn(args));

export const asyncMethod = (name: string, kinds: ArgKind[], fn: (args: Args) => Promise<unknown>): Method =>
  new Method(name, kinds, fn);

const kindName = (kind: ArgKind): string => {
  if (kind === "strings") return "an array of strings";
  if (kind === "boolean") return "a boolean";
  if (kind === "number") return "a number";
  if (kind === "string") return "a string";
  return "a value";
};

export const validate = (method: Method, args: unknown[]): string | null => {
  for (let index = 0; index < method.kinds.length; index += 1) {
    const kind = method.kinds[index];
    if (kind === "value") continue;
    const value = args[index];
    let fits = false;
    if (kind === "string") fits = typeof value === "string";
    else if (kind === "number") fits = typeof value === "number" && Number.isFinite(value);
    else if (kind === "boolean") fits = typeof value === "boolean";
    else if (kind === "strings") {
      if (Array.isArray(value)) {
        fits = true;
        const list = value as unknown[];
        for (const item of list) if (typeof item !== "string") fits = false;
      }
    }
    if (!fits) return method.name + ": argument " + String(index + 1) + " must be " + kindName(kind);
  }
  return null;
};
