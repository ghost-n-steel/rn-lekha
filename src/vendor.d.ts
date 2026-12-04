declare module 'turndown-plugin-gfm' {
  import type TurndownService from 'turndown';
  export const gfm: TurndownService.Plugin;
  export const tables: TurndownService.Plugin;
  export const strikethrough: TurndownService.Plugin;
  export const taskListItems: TurndownService.Plugin;
  export const highlightedCodeBlock: TurndownService.Plugin;
}

declare module 'front-matter' {
  export interface FrontMatterResult<T = Record<string, any>> {
    attributes: T;
    body: string;
    bodyBegin: number;
    frontmatter?: string;
  }
  function frontMatter<T = Record<string, any>>(file: string): FrontMatterResult<T>;
  namespace frontMatter {
    function test(file: string): boolean;
  }
  export = frontMatter;
}

declare module 'html-to-text' {
  export interface HtmlToTextOptions {
    wordwrap?: number | false | null;
    preserveNewlines?: boolean;
    selectors?: Array<{
      selector: string;
      format?: string;
      options?: Record<string, any>;
    }>;
    formatters?: Record<
      string,
      (elem: any, walk: (nodes: any[], builder: any) => void, builder: any, formatOptions: any) => void
    >;
  }
  export function convert(html: string, options?: HtmlToTextOptions): string;
}

declare module 'mammoth' {
  export interface MammothInput {
    path?: string;
    buffer?: Uint8Array;
    arrayBuffer?: ArrayBuffer;
  }
  export interface MammothResult {
    value: string;
    messages: Array<{ type: string; message: string }>;
  }
  export function convertToHtml(
    input: MammothInput,
    options?: Record<string, any>
  ): Promise<MammothResult>;
  export function convertToMarkdown(
    input: MammothInput,
    options?: Record<string, any>
  ): Promise<MammothResult>;
  export function extractRawText(input: MammothInput): Promise<MammothResult>;
}
