import Foundation

// Only the containing app registers a scheme. Keep the original Debug links
// working beside TestFlight, which uses its app bundle ID as the scheme.
enum WidgetLink {
    static let club = url("club")
    static let match = url("match")

    private static func url(_ host: String) -> URL? {
        guard let id = Bundle.main.bundleIdentifier,
              let scheme = Bundle.main.object(forInfoDictionaryKey: "BigCoachURLScheme") as? String
        else { return nil }
        // Never fall back to the other install on an incorrectly packaged build.
        if id.hasSuffix(".dev.widgets") {
            guard scheme == "bigcoach" else { return nil }
        } else {
            guard id == "\(scheme).widgets" else { return nil }
        }
        return URL(string: "\(scheme)://\(host)")
    }
}
