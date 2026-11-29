/**
 * The words of a document the user picked, each with its box, read on the phone (K-1283, ADR-099): PDFKit for a PDF with
 * text, Vision for a photo, a screenshot or a scanned page (ios/DocumentTextReader.swift). Our own local module (ADR-047's
 * way: a thin Expo module, no package). Only in our own build; Expo Go and an older build do not carry it, and there this
 * is null.
 */
import { requireOptionalNativeModule } from 'expo';

import type { DocumentText as Read } from '@/import/documentText';

export type DocumentText = {
  /** The file's pages; rejects when it is neither a PDF nor an image. */
  read(uri: string, maxPages: number, languages: string[], scanScale: number): Promise<Read>;
};

export const documentTextModule = (): DocumentText | null => requireOptionalNativeModule<DocumentText>('DocumentText');
