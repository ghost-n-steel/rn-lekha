import type { EditorStats, LekhaDocumentFormat, LekhaDocumentPackage, LekhaExportPayload, LekhaImportFormat, MentionItem, WikiLinkItem } from './types';
export interface SerializerOptions {
    mentions?: MentionItem[];
    wikiLinks?: WikiLinkItem[];
}
export interface ParsedImportDocument {
    format: LekhaImportFormat;
    html: string;
    tiptapJson?: Record<string, any>;
    title?: string;
}
export declare const EXPORT_FORMAT_META: Record<LekhaDocumentFormat, {
    label: string;
    shortLabel: string;
    extension: string;
    mimeType: string;
}>;
export declare function sanitizeFilenameBase(title?: string): string;
export declare function getExportFilename(format: LekhaDocumentFormat, title?: string): string;
export declare function detectDocxBinary(input: ArrayBuffer | Uint8Array): boolean;
export declare function sanitizeLekhaHtml(html: string): string;
export declare function htmlToMarkdown(html: string): string;
export declare function htmlToPlainText(html: string): string;
export declare function plainTextToHtml(text: string): string;
export declare function markdownToHtml(markdown: string, options?: SerializerOptions): string;
export declare function docxToHtml(input: ArrayBuffer | Uint8Array | string, options?: SerializerOptions): Promise<{
    html: string;
    messages: string[];
}>;
export declare function htmlToPdfBytes(html: string, options?: {
    title?: string;
    isDark?: boolean;
}): Promise<Uint8Array>;
export declare function htmlToDocxBytes(html: string, options?: {
    title?: string;
}): Promise<Uint8Array>;
export declare function wrapHtmlDocument(bodyHtml: string, options?: {
    title?: string;
    isDark?: boolean;
}): string;
export declare function extractHtmlBody(rawHtml: string): {
    html: string;
    title?: string;
};
export declare function suggestExportFormat(html: string, tiptapJson?: Record<string, any>): LekhaDocumentFormat;
export declare function createExportPackage(params: {
    html: string;
    markdown?: string;
    text?: string;
    tiptapJson?: Record<string, any>;
    stats?: EditorStats;
    title?: string;
}): LekhaDocumentPackage;
export declare function buildExportPayload(params: {
    format: LekhaDocumentFormat;
    html: string;
    tiptapJson?: Record<string, any>;
    text?: string;
    stats: EditorStats;
    title?: string;
    isDark?: boolean;
    standaloneHtml?: boolean;
}): LekhaExportPayload;
export declare function buildExportPayloadAsync(params: {
    format: LekhaDocumentFormat;
    html: string;
    tiptapJson?: Record<string, any>;
    text?: string;
    stats: EditorStats;
    title?: string;
    isDark?: boolean;
    standaloneHtml?: boolean;
}): Promise<LekhaExportPayload>;
export declare function detectDocumentFormat(raw: string): LekhaDocumentFormat;
export declare function parseImportedDocument(input: string | Record<string, any>, format?: LekhaImportFormat | 'auto', options?: SerializerOptions): ParsedImportDocument;
export declare function parseImportedDocumentAsync(input: string | ArrayBuffer | Uint8Array | Record<string, any>, format?: LekhaImportFormat | 'auto', options?: SerializerOptions): Promise<ParsedImportDocument>;
