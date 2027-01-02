// Prints the middle of the given words on the screen, in points.
import AppKit
import Vision
let image = NSImage(contentsOfFile: CommandLine.arguments[1])!.cgImage(forProposedRect: nil, context: nil, hints: nil)!
let size = NSScreen.main!.frame.size
let request = VNRecognizeTextRequest()
try VNImageRequestHandler(cgImage: image).perform([request])
let found = request.results!.compactMap { line in line.topCandidates(1).first.map { ($0.string, line.boundingBox) } }
guard let hit = found.first(where: { $0.0.contains(CommandLine.arguments[2]) }) else {
  FileHandle.standardError.write("not on the screen: \(CommandLine.arguments[2]) in \(found.map { $0.0 })\n".data(using: .utf8)!)
  exit(1)
}
print("\(Int(hit.1.midX * size.width)),\(Int((1 - hit.1.midY) * size.height))")
