import Foundation
import Security

enum Keychain {
    private static let query: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword, kSecAttrService: "bennowo.matinee", kSecAttrAccount: "token",
    ]

    static var token: String? {
        get {
            var result: CFTypeRef?
            SecItemCopyMatching(query.merging([kSecReturnData: true]) { $1 } as CFDictionary, &result)
            return (result as? Data).flatMap { String(data: $0, encoding: .utf8) }
        }
        set {
            SecItemDelete(query as CFDictionary)
            guard let newValue else { return }
            let item: [CFString: Any] = [
                kSecValueData: Data(newValue.utf8), kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
            ]
            SecItemAdd(query.merging(item) { $1 } as CFDictionary, nil)
        }
    }
}

/// The last answers of the server, readable without it.
enum DiskCache {
    private static let folder = URL.applicationSupportDirectory.appending(path: "last", directoryHint: .isDirectory)

    static func read(_ key: String) -> Data? {
        try? Data(contentsOf: folder.appending(path: key + ".json"))
    }

    static func write(_ data: Data, _ key: String) {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try? data.write(to: folder.appending(path: key + ".json"), options: .atomic)
    }

    static func clear() {
        try? FileManager.default.removeItem(at: folder)
    }
}
