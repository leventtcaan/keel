import CoreGraphics
import Foundation
import ImageIO
import PDFKit
import Vision

/// The words of a document, each with its box (K-1283, ADR-099 Ek 1): a PDF's text from PDFKit, page by page; a page with no
/// text (a scan), a photo or a screenshot read by Vision on the phone. Boxes have their origin at the page's top left, y down,
/// in the page's units (PDF points, image pixels). Nothing is sent anywhere. UIKit-free, so the same file runs in a macOS check.
struct DocumentTextReader {
  /// The most pages read, and the languages Vision reads in: both given by the app (data/parameters, K2).
  let maxPages: Int
  let languages: [String]
  /// A scanned page is drawn this many times its size before Vision reads it.
  let scanScale: CGFloat

  enum Failure: Error { case unreadable }

  func read(_ url: URL) throws -> [[String: Any]] {
    if let pdf = PDFDocument(url: url) {
      return try (0..<min(pdf.pageCount, maxPages)).compactMap { pdf.page(at: $0) }.map(readPage)
    }
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { throw Failure.unreadable }
    let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
    let raw = (properties?[kCGImagePropertyOrientation] as? UInt32) ?? 1
    return [try recognise(image, orientation: CGImagePropertyOrientation(rawValue: raw) ?? .up)]
  }

  /// A page's words from its text; none (a scanned page), from Vision on the page drawn as an image, in the page's points.
  private func readPage(_ page: PDFPage) throws -> [String: Any] {
    let box = page.bounds(for: .mediaBox)
    let words = textWords(page, box: box)
    if !words.isEmpty { return ["width": box.width, "height": box.height, "words": words] }
    let size = CGSize(width: box.width * scanScale, height: box.height * scanScale)
    guard let image = drawn(page, box: box, size: size) else { return ["width": box.width, "height": box.height, "words": []] }
    var scanned = try recognise(image, orientation: .up)
    scanned["width"] = box.width
    scanned["height"] = box.height
    scanned["words"] = (scanned["words"] as? [[String: Any]] ?? []).map { word in
      word.mapValues { value in (value as? CGFloat).map { $0 / scanScale } ?? value }
    }
    return scanned
  }

  /// Each line's words, each word's box from its own selection: `characterBounds(at:)` drifts from the text's order in a PDF a
  /// design tool drew with layers (a heading and its shadow), while a selection's bounds do not.
  private func textWords(_ page: PDFPage, box: CGRect) -> [[String: Any]] {
    guard let all = page.selection(for: box) else { return [] }
    var words: [[String: Any]] = []
    for line in all.selectionsByLine() {
      for index in 0..<line.numberOfTextRanges(on: page) {
        let range = line.range(at: index, on: page)
        guard range.location != NSNotFound, let text = page.selection(for: range)?.string as NSString? else { continue }
        var start: Int? = nil
        for offset in 0...text.length {
          let blank = offset == text.length || text.substring(with: NSRange(location: offset, length: 1)).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
          if blank, let from = start {
            if let word = page.selection(for: NSRange(location: range.location + from, length: offset - from)),
               let string = word.string?.trimmingCharacters(in: .whitespacesAndNewlines), !string.isEmpty {
              let r = word.bounds(for: page)
              words.append(["text": string, "x": r.minX - box.minX, "y": box.maxY - r.maxY, "width": r.width, "height": r.height])
            }
            start = nil
          } else if !blank && start == nil {
            start = offset
          }
        }
      }
    }
    return words
  }

  private func drawn(_ page: PDFPage, box: CGRect, size: CGSize) -> CGImage? {
    guard let context = CGContext(data: nil, width: Int(size.width), height: Int(size.height), bitsPerComponent: 8, bytesPerRow: 0,
                                  space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
    context.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    context.fill(CGRect(origin: .zero, size: size))
    context.scaleBy(x: scanScale, y: scanScale)
    context.translateBy(x: -box.minX, y: -box.minY)
    page.draw(with: .mediaBox, to: context)
    return context.makeImage()
  }

  /// Vision's lines, split into words, each word's box from the line's own text: pixels of the image as it is shown (its
  /// orientation applied), top left origin. Language correction is off: it would "correct" 3x6-8 and Rir1.
  private func recognise(_ image: CGImage, orientation: CGImagePropertyOrientation) throws -> [String: Any] {
    let turned = [.left, .right, .leftMirrored, .rightMirrored].contains(orientation)
    let width = CGFloat(turned ? image.height : image.width)
    let height = CGFloat(turned ? image.width : image.height)
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    let supported = (try? request.supportedRecognitionLanguages()) ?? []
    let wanted = languages.filter { supported.contains($0) }
    if !wanted.isEmpty { request.recognitionLanguages = wanted }
    try VNImageRequestHandler(cgImage: image, orientation: orientation, options: [:]).perform([request])
    var words: [[String: Any]] = []
    for observation in request.results ?? [] {
      guard let candidate = observation.topCandidates(1).first else { continue }
      let text = candidate.string
      var from: String.Index? = nil
      var index = text.startIndex
      while true {
        let atEnd = index == text.endIndex
        let blank = atEnd || text[index].isWhitespace
        if blank, let start = from {
          let range = start..<index
          let normalised = (try? candidate.boundingBox(for: range))?.boundingBox ?? observation.boundingBox
          words.append([
            "text": String(text[range]),
            "x": normalised.minX * width,
            "y": (1 - normalised.maxY) * height,
            "width": normalised.width * width,
            "height": normalised.height * height,
          ])
          from = nil
        } else if !blank && from == nil {
          from = index
        }
        if atEnd { break }
        index = text.index(after: index)
      }
    }
    return ["width": width, "height": height, "words": words]
  }
}
