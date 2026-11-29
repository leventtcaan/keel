/**
 * The program document the user picks, read on this phone (K-1283, ADR-099 #1): a PDF or an image from Files, or a
 * screenshot or photo from the photo library, its words with their boxes from our local module (modules/document-text:
 * PDFKit, Vision). The file is not sent anywhere; the copy the Files picker hands over is deleted once read. A build
 * without the module answers 'unavailable' (the screen says a newer version reads documents); a file that is neither a PDF
 * nor an image the phone can read answers 'unreadable'. Nothing chosen is null.
 */
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { type DocumentText as Reader, documentTextModule } from '../../modules/document-text';
import rules from '../../../../data/import/document-rules.json';

import type { DocumentText } from './documentText';
import { importParams } from './params';

export type DocumentSource = 'file' | 'photo';
export type PickedDocument = DocumentText | null | 'unavailable' | 'unreadable';

/**
 * The Files picker's PDF or image, or the photo library's image: its file URI and how to drop the copy afterwards. In a
 * development build `EXPO_PUBLIC_DOCUMENT_PREVIEW` (a file:// URI in apps/mobile/.env) is read instead of opening a picker:
 * on the simulator the pickers show the Mac's own files, which no check should open.
 */
async function pickUri(from: DocumentSource): Promise<{ uri: string; done: () => void } | null> {
  const preview = process.env.EXPO_PUBLIC_DOCUMENT_PREVIEW;
  if (__DEV__ && preview !== undefined && preview !== '') return { uri: preview, done: () => undefined };
  if (from === 'file') {
    const picked = await File.pickFileAsync({ mimeTypes: [...rules.pickTypes] });
    if (picked.canceled) return null;
    const file = picked.result;
    return {
      uri: file.uri,
      done: () => {
        try {
          file.delete();
        } catch {
          // Already gone: the system clears its inbox copies too.
        }
      },
    };
  }
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: false, base64: false, allowsEditing: false });
  if (result.canceled || result.assets.length === 0) return null;
  return { uri: result.assets[0].uri, done: () => undefined };
}

export async function pickDocument(from: DocumentSource, reader: Reader | null = documentTextModule()): Promise<PickedDocument> {
  if (reader === null) return 'unavailable';
  const picked = await pickUri(from);
  if (picked === null) return null;
  try {
    const p = importParams.document;
    return await reader.read(picked.uri, p.pagesMax, [...rules.ocrLanguages], p.scanScale);
  } catch {
    return 'unreadable';
  } finally {
    picked.done();
  }
}
