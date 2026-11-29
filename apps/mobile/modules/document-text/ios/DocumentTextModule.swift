import ExpoModulesCore

/// The words of a document the user picked, read on the phone (K-1283, ADR-099): a PDF's text, or Vision's reading of a photo,
/// a screenshot or a scanned page (DocumentTextReader). The file is read where it is and nothing leaves the phone. Compiled by
/// the EAS build only; an older build without it answers null in modules/document-text/index.ts.
public class DocumentTextModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DocumentText")

    // The pages of the file at `uri` (a file:// URL), each with its size and its words; throws when the file is neither a
    // PDF nor an image.
    AsyncFunction("read") { (uri: String, maxPages: Int, languages: [String], scanScale: Double) throws -> [String: Any] in
      guard let url = URL(string: uri), url.isFileURL else { throw DocumentTextReader.Failure.unreadable }
      let reader = DocumentTextReader(maxPages: maxPages, languages: languages, scanScale: CGFloat(scanScale))
      return ["pages": try reader.read(url)]
    }
  }
}
