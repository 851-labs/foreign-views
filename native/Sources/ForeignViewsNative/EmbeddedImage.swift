#if !FV_OMIT_IMAGE
import ImageIO
import SwiftUI

struct EmbeddedImage: View {
    let source: String
    let fill: Bool
    let label: String?

    // The wire carries local image data. Never interpret a source as a path
    // or URL. Cache the decoded first frame across lazy row remounts.
    private static let images: NSCache<NSString, CGImage> = {
        let cache = NSCache<NSString, CGImage>()
        cache.countLimit = 64
        cache.totalCostLimit = 32 * 1024 * 1024
        return cache
    }()

    static func decode(_ source: String) -> CGImage? {
        guard !source.isEmpty, source.utf8.count <= 8 * 1024 * 1024 else { return nil }
        let key = source as NSString
        if let image = images.object(forKey: key) { return image }
        var payload = source
        if source.hasPrefix("data:") {
            guard source.hasPrefix("data:image/"), let comma = source.firstIndex(of: ","),
                  source[..<comma].hasSuffix(";base64") else { return nil }
            payload = String(source[source.index(after: comma)...])
        }
        guard let data = Data(base64Encoded: payload),
              let provider = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 4096,
        ]
        guard let image = CGImageSourceCreateThumbnailAtIndex(provider, 0, options as CFDictionary) else { return nil }
        images.setObject(image, forKey: key, cost: image.bytesPerRow * image.height + source.utf8.count)
        return image
    }

    var body: some View {
        if let image = Self.decode(source) {
            let picture = label.map { Image(image, scale: 1, label: Text(verbatim: $0)) }
                ?? Image(decorative: image, scale: 1)
            picture.resizable().aspectRatio(contentMode: fill ? .fill : .fit)
        } else {
            Image(systemName: "photo").foregroundStyle(.secondary)
        }
    }
}
#endif
