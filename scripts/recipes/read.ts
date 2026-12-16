export function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function field(source: object, key: string): unknown {
  return Object.hasOwn(source, key) ? Reflect.get(source, key) : undefined;
}

export function isMember<T extends string>(vocabulary: readonly T[], value: unknown): value is T {
  return vocabulary.some((item) => item === value);
}

export function unknownKeys(source: object, allowed: ReadonlySet<string>): string[] {
  return Object.keys(source).filter((key) => !allowed.has(key));
}

export class Problems {
  readonly list: string[] = [];

  add(message: string): void {
    this.list.push(message);
  }

  string(source: object, key: string, where: string): string {
    const value = field(source, key);
    if (typeof value !== "string" || value.trim().length === 0) {
      this.add(`${where}: "${key}" must be a non-empty string`);
      return "";
    }
    return value;
  }

  optionalString(source: object, key: string, where: string): string | null {
    const value = field(source, key);
    if (value === undefined || value === null) {
      return null;
    }
    return this.string(source, key, where);
  }

  number(
    source: object,
    key: string,
    where: string,
    check: (value: number) => boolean,
    rule: string,
  ): number {
    const value = field(source, key);
    if (typeof value !== "number" || !Number.isFinite(value) || !check(value)) {
      this.add(`${where}: "${key}" must be a number ${rule}`);
      return 0;
    }
    return value;
  }

  stringArray(source: object, key: string, where: string): string[] {
    const value = field(source, key);
    if (!Array.isArray(value)) {
      this.add(`${where}: "${key}" must be an array of strings`);
      return [];
    }
    const out: string[] = [];
    value.forEach((item: unknown, index) => {
      if (typeof item === "string" && item.trim().length > 0) {
        out.push(item);
      } else {
        this.add(`${where}: "${key}[${index}]" must be a non-empty string`);
      }
    });
    return out;
  }

  members<T extends string>(source: object, key: string, where: string, vocabulary: readonly T[]): T[] {
    const out: T[] = [];
    for (const item of this.stringArray(source, key, where)) {
      if (!isMember(vocabulary, item)) {
        this.add(`${where}: "${key}" value "${item}" is not in [${vocabulary.join(", ")}]`);
      } else if (out.includes(item)) {
        this.add(`${where}: "${key}" repeats "${item}"`);
      } else {
        out.push(item);
      }
    }
    return out;
  }

  member<T extends string>(source: object, key: string, where: string, vocabulary: readonly T[]): T | null {
    const value = field(source, key);
    if (!isMember(vocabulary, value)) {
      this.add(`${where}: "${key}" value ${JSON.stringify(value)} is not in [${vocabulary.join(", ")}]`);
      return null;
    }
    return value;
  }
}
