import type { ParseResult, SourceLocation } from './types.js';

/**
 * Escapes a single JSON Pointer token per RFC 6901.
 */
export function escapeJsonPointer(token: string | number): string {
  return String(token).replace(/~/g, '~0').replace(/\//g, '~1');
}

/**
 * Joins a parent JSON Pointer with a child token.
 */
export function joinPointer(parent: string, token: string | number): string {
  const escaped = escapeJsonPointer(token);
  return parent === '' || parent === '/' ? `/${escaped}` : `${parent}/${escaped}`;
}

interface LineIndex {
  lineStarts: number[];
}

function buildLineIndex(text: string): LineIndex {
  const lineStarts: number[] = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      lineStarts.push(i + 1);
    }
  }
  return { lineStarts };
}

function offsetToLineCol(index: LineIndex, offset: number): { line: number; column: number } {
  const { lineStarts } = index;
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    const start = lineStarts[mid] ?? 0;
    if (start <= offset) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  const lineIdx = Math.max(0, high);
  const lineStart = lineStarts[lineIdx] ?? 0;
  return {
    line: lineIdx + 1,
    column: offset - lineStart + 1,
  };
}

function makeLocation(index: LineIndex, startOffset: number, endOffset: number): SourceLocation {
  const start = offsetToLineCol(index, startOffset);
  const end = offsetToLineCol(index, Math.max(startOffset, endOffset));
  return {
    line: start.line,
    column: start.column,
    offset: startOffset,
    endLine: end.line,
    endColumn: end.column,
    endOffset: Math.max(startOffset, endOffset),
  };
}

/**
 * Lightweight zero-dependency recursive-descent JSON parser that produces
 * both the parsed JavaScript value and a map of RFC 6901 JSON Pointers to
 * exact 1-based line/column source locations.
 */
class JsonAstParser {
  private readonly text: string;
  private readonly len: number;
  private pos = 0;
  private readonly lineIndex: LineIndex;
  public readonly sourceMap: Record<string, SourceLocation> = {};

  constructor(text: string) {
    this.text = text;
    this.len = text.length;
    this.lineIndex = buildLineIndex(text);
  }

  public parse(): unknown {
    this.skipWhitespace();
    const value = this.parseValue('');
    this.skipWhitespace();
    if (this.pos < this.len) {
      this.fail(`Unexpected trailing token '${this.text[this.pos]}'`);
    }
    return value;
  }

  private skipWhitespace(): void {
    while (this.pos < this.len) {
      const ch = this.text.charCodeAt(this.pos);
      if (ch === 32 || ch === 9 || ch === 10 || ch === 13) {
        this.pos++;
      } else {
        break;
      }
    }
  }

  private parseValue(pointer: string): unknown {
    this.skipWhitespace();
    if (this.pos >= this.len) {
      this.fail('Unexpected end of JSON input');
    }
    const start = this.pos;
    const ch = this.text[this.pos];
    let result: unknown;

    if (ch === '{') {
      result = this.parseObject(pointer);
    } else if (ch === '[') {
      result = this.parseArray(pointer);
    } else if (ch === '"') {
      result = this.parseString();
    } else if (ch === 't') {
      this.expectLiteral('true');
      result = true;
    } else if (ch === 'f') {
      this.expectLiteral('false');
      result = false;
    } else if (ch === 'n') {
      this.expectLiteral('null');
      result = null;
    } else if (ch === '-' || (ch !== undefined && ch >= '0' && ch <= '9')) {
      result = this.parseNumber();
    } else {
      this.fail(`Unexpected character '${ch}'`);
    }

    const end = this.pos;
    this.sourceMap[pointer === '' ? '/' : pointer] = makeLocation(this.lineIndex, start, end);
    return result;
  }

  private parseObject(pointer: string): Record<string, unknown> {
    this.pos++; // skip '{'
    const obj: Record<string, unknown> = {};
    this.skipWhitespace();
    if (this.text[this.pos] === '}') {
      this.pos++;
      return obj;
    }

    while (true) {
      this.skipWhitespace();
      if (this.text[this.pos] !== '"') {
        this.fail('Expected string property key in object');
      }
      const keyStart = this.pos;
      const key = this.parseString();
      this.skipWhitespace();
      if (this.text[this.pos] !== ':') {
        this.fail(`Expected ':' after property key "${key}"`);
      }
      this.pos++; // skip ':'
      const childPointer = joinPointer(pointer, key);
      const val = this.parseValue(childPointer);
      // Record key-inclusive span if helpful, keeping value span accurate
      const existingLoc = this.sourceMap[childPointer];
      if (existingLoc) {
        const keyLoc = makeLocation(this.lineIndex, keyStart, existingLoc.endOffset);
        this.sourceMap[childPointer] = keyLoc;
      }
      obj[key] = val;

      this.skipWhitespace();
      const next = this.text[this.pos];
      if (next === ',') {
        this.pos++;
      } else if (next === '}') {
        this.pos++;
        break;
      } else {
        this.fail(`Expected ',' or '}' in object, found '${next ?? 'EOF'}'`);
      }
    }

    return obj;
  }

  private parseArray(pointer: string): unknown[] {
    this.pos++; // skip '['
    const arr: unknown[] = [];
    this.skipWhitespace();
    if (this.text[this.pos] === ']') {
      this.pos++;
      return arr;
    }

    let idx = 0;
    while (true) {
      const childPointer = joinPointer(pointer, idx);
      arr.push(this.parseValue(childPointer));
      idx++;

      this.skipWhitespace();
      const next = this.text[this.pos];
      if (next === ',') {
        this.pos++;
      } else if (next === ']') {
        this.pos++;
        break;
      } else {
        this.fail(`Expected ',' or ']' in array, found '${next ?? 'EOF'}'`);
      }
    }

    return arr;
  }

  private parseString(): string {
    const start = this.pos;
    this.pos++; // skip opening '"'
    while (this.pos < this.len) {
      const ch = this.text.charCodeAt(this.pos);
      if (ch === 34) {
        // '"'
        this.pos++;
        const raw = this.text.slice(start, this.pos);
        try {
          return JSON.parse(raw) as string;
        } catch (err) {
          this.fail(`Invalid string escape: ${(err as Error).message}`);
        }
      } else if (ch === 92) {
        // '\'
        this.pos += 2;
      } else if (ch < 0x20) {
        this.fail('Unescaped control character in string');
      } else {
        this.pos++;
      }
    }
    this.fail('Unterminated string literal');
  }

  private parseNumber(): number {
    const start = this.pos;
    if (this.text[this.pos] === '-') this.pos++;
    if (this.text[this.pos] === '0') {
      this.pos++;
    } else if (this.pos < this.len && this.text[this.pos]! >= '1' && this.text[this.pos]! <= '9') {
      while (this.pos < this.len && this.text[this.pos]! >= '0' && this.text[this.pos]! <= '9') {
        this.pos++;
      }
    } else {
      this.fail('Invalid number');
    }

    if (this.text[this.pos] === '.') {
      this.pos++;
      if (this.pos >= this.len || this.text[this.pos]! < '0' || this.text[this.pos]! > '9') {
        this.fail('Invalid fractional number');
      }
      while (this.pos < this.len && this.text[this.pos]! >= '0' && this.text[this.pos]! <= '9') {
        this.pos++;
      }
    }

    if (this.text[this.pos] === 'e' || this.text[this.pos] === 'E') {
      this.pos++;
      if (this.text[this.pos] === '+' || this.text[this.pos] === '-') this.pos++;
      if (this.pos >= this.len || this.text[this.pos]! < '0' || this.text[this.pos]! > '9') {
        this.fail('Invalid exponent in number');
      }
      while (this.pos < this.len && this.text[this.pos]! >= '0' && this.text[this.pos]! <= '9') {
        this.pos++;
      }
    }

    const raw = this.text.slice(start, this.pos);
    const num = Number(raw);
    if (!Number.isFinite(num)) {
      this.fail(`Invalid number: ${raw}`);
    }
    return num;
  }

  private expectLiteral(lit: string): void {
    if (this.text.slice(this.pos, this.pos + lit.length) !== lit) {
      this.fail(`Expected '${lit}'`);
    }
    this.pos += lit.length;
  }

  private fail(message: string): never {
    const loc = makeLocation(this.lineIndex, this.pos, Math.min(this.pos + 1, this.len));
    const err = new Error(message) as Error & { location?: SourceLocation };
    err.location = loc;
    throw err;
  }
}

/**
 * Parses a raw JSON-LD string with full JSONPointer -> SourceLocation tracking.
 */
export function parseJsonWithLocations(rawText: string): ParseResult {
  const parser = new JsonAstParser(rawText);
  try {
    const data = parser.parse();
    return {
      data,
      sourceMap: parser.sourceMap,
    };
  } catch (err) {
    const typedErr = err as Error & { location?: SourceLocation };
    return {
      data: undefined,
      sourceMap: parser.sourceMap,
      error: {
        message: typedErr.message,
        location: typedErr.location,
      },
    };
  }
}
