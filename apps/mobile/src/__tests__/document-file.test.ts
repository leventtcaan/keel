/**
 * Picking and reading a program document on the phone (K-1283, ADR-099 #1): a PDF or an image from Files, a screenshot or
 * a photo from the photo library, read by our local module; the Files picker's copy deleted once read; nothing sent.
 */
import { pickDocument } from '@/import/documentFile';
import type { DocumentText } from '@/import/documentText';
import { importParams } from '@/import/params';

import rules from '../../../../data/import/document-rules.json';

const mockDelete = jest.fn();
const mockPickFile = jest.fn();
const mockLibrary = jest.fn();
jest.mock('expo-file-system', () => ({ File: { pickFileAsync: (options: unknown) => mockPickFile(options) } }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: (options: unknown) => mockLibrary(options) }));
jest.mock('../../modules/document-text', () => ({ documentTextModule: () => null }));

const READ: DocumentText = { pages: [{ width: 600, height: 800, words: [{ text: 'Squat', x: 1, y: 2, width: 3, height: 4 }] }] };
const reader = () => ({ read: jest.fn(async () => READ) });

beforeEach(() => {
  jest.clearAllMocks();
  mockPickFile.mockResolvedValue({ canceled: false, result: { uri: 'file:///inbox/program.pdf', delete: mockDelete } });
  mockLibrary.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///photos/shot.png' }] });
});

test('a build without the reader: unavailable, and no picker opens', async () => {
  expect(await pickDocument('file')).toBe('unavailable');
  expect(mockPickFile).not.toHaveBeenCalled();
});

test('from Files: a PDF or an image, read with the pages and languages of the rules, then the copy deleted', async () => {
  const module = reader();
  expect(await pickDocument('file', module)).toBe(READ);
  expect(mockPickFile).toHaveBeenCalledWith({ mimeTypes: rules.pickTypes });
  expect(module.read).toHaveBeenCalledWith('file:///inbox/program.pdf', importParams.document.pagesMax, rules.ocrLanguages, importParams.document.scanScale);
  expect(mockDelete).toHaveBeenCalled();
});

test('from the photo library: an image, read where it is', async () => {
  const module = reader();
  expect(await pickDocument('photo', module)).toBe(READ);
  expect(mockLibrary).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ['images'], base64: false, exif: false }));
  expect(module.read).toHaveBeenCalledWith('file:///photos/shot.png', expect.any(Number), expect.any(Array), expect.any(Number));
});

test('nothing chosen: null, nothing read', async () => {
  const module = reader();
  mockPickFile.mockResolvedValue({ canceled: true, result: null });
  expect(await pickDocument('file', module)).toBeNull();
  mockLibrary.mockResolvedValue({ canceled: true, assets: null });
  expect(await pickDocument('photo', module)).toBeNull();
  expect(module.read).not.toHaveBeenCalled();
});

test('a file the reader cannot open: unreadable, and the copy deleted all the same', async () => {
  const module = { read: jest.fn(async () => Promise.reject(new Error('unreadable'))) };
  expect(await pickDocument('file', module)).toBe('unreadable');
  expect(mockDelete).toHaveBeenCalled();
});

test('a development build with a preview file set reads it, and no picker opens', async () => {
  const module = reader();
  process.env.EXPO_PUBLIC_DOCUMENT_PREVIEW = 'file:///sample/program.pdf';
  try {
    expect(await pickDocument('photo', module)).toBe(READ);
  } finally {
    delete process.env.EXPO_PUBLIC_DOCUMENT_PREVIEW;
  }
  expect(module.read).toHaveBeenCalledWith('file:///sample/program.pdf', expect.any(Number), expect.any(Array), expect.any(Number));
  expect(mockLibrary).not.toHaveBeenCalled();
  expect(mockPickFile).not.toHaveBeenCalled();
});
