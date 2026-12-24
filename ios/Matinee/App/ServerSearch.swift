import Darwin
import Foundation
import Network
import Observation
import UIKit

/// The answer of a matinee server that nobody is signed in to yet.
nonisolated struct FoundServer: Identifiable, Sendable {
    var url: URL
    var name: String?
    var version: String
    var setup: Bool
    var id: URL { url }

    struct NotMatinee: Error {}

    private static let web: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForResource = 10
        return URLSession(configuration: configuration)
    }()

    static func ask(_ url: URL, timeout: TimeInterval) async throws -> FoundServer {
        let (data, response) = try await web.data(for: URLRequest(url: url.appending(path: "api/status"), timeoutInterval: timeout))
        guard (response as? HTTPURLResponse)?.statusCode == 200, let server = FoundServer(url: url, status: data) else { throw NotMatinee() }
        return server
    }

    /// Nil when it's something else that happens to answer there.
    init?(url: URL, status: Data) {
        guard let json = try? JSONSerialization.jsonObject(with: status) as? [String: Any],
              let version = json["version"] as? String, let setup = json["setup"] as? Bool, json.keys.contains("me")
        else { return nil }
        (self.url, self.version, self.setup) = (url, version, setup)
    }
}

/// Asks every address of the home network for matinee. The server runs in a container and can't announce itself.
@Observable
final class ServerSearch {
    enum State { case idle, asking, denied, noNetwork, searching, done }

    private(set) var state = State.idle
    private(set) var found: [FoundServer] = []
    private(set) var progress = 0.0
    @ObservationIgnored private var running = false

    /// iOS asks only once, so the page before its question is needed only once too.
    private(set) var wasAllowed: Bool {
        get { UserDefaults.standard.bool(forKey: "localNetworkAllowed") }
        set { UserDefaults.standard.set(newValue, forKey: "localNetworkAllowed") }
    }

    func run() async {
        guard !running else { return }
        running = true
        defer { running = false }
        found = []
        progress = 0
        guard let network = homeNetwork() else { state = .noNetwork; return }
        // Coming back from Settings, "off" stays until it's clear that it isn't.
        if state != .denied { state = wasAllowed ? .searching : .asking }
        let hosts = hostsToAsk(address: network.address, mask: network.mask)
        let allowed = await localNetworkAllowed(asking: hosts.first)
        wasAllowed = allowed
        guard allowed else { state = .denied; return }
        state = .searching
        await withTaskGroup(of: FoundServer?.self) { group in
            var rest = hosts.makeIterator()
            for host in (0 ..< 32).compactMap({ _ in rest.next() }) { group.addTask { await Self.ask(host) } }
            for await server in group {
                progress += 1 / Double(hosts.count)
                if let host = rest.next() { group.addTask { await Self.ask(host) } }
                guard let server else { continue }
                found.append(server)
                Task {
                    guard let name = await hostName(server.url.host() ?? "") else { return }
                    if let i = found.firstIndex(where: { $0.id == server.id }) { found[i].name = name }
                }
            }
        }
        state = .done
    }

    nonisolated private static func ask(_ host: String) async -> FoundServer? {
        guard let url = URL(string: "http://\(host):8017") else { return nil }
        return try? await FoundServer.ask(url, timeout: 1)
    }
}

/// iOS has no call for this permission. The path of a connection knows it, but it also says "denied" while the question
/// is still on the screen, which makes the app inactive.
func localNetworkAllowed(asking host: String?) async -> Bool {
    guard let host else { return true }
    let connection = NWConnection(host: NWEndpoint.Host(host), port: 8017, using: .udp)
    connection.start(queue: .main)
    defer { connection.cancel() }
    var denied = 0, waited = 0
    while waited < 20, !Task.isCancelled {
        if case .ready = connection.state { return true }
        if UIApplication.shared.applicationState == .active {
            waited += 1
            denied = connection.currentPath?.unsatisfiedReason == .localNetworkDenied ? denied + 1 : 0
            if denied >= 8 { return false }
        } else {
            denied = 0
        }
        try? await Task.sleep(for: .milliseconds(200))
    }
    return true
}

/// The usable addresses of a network, at most the 254 around one's own.
nonisolated func hostsToAsk(address: UInt32, mask: UInt32) -> [String] {
    let mask = max(mask, 0xFFFF_FF00)
    let first = address & mask, last = first | ~mask
    guard last - first > 1 else { return [] }
    return (first + 1 ..< last).map { ip in [24, 16, 8, 0].map { String(ip >> $0 & 255) }.joined(separator: ".") }
}

/// The device's own IPv4 address in the Wi-Fi.
nonisolated func homeNetwork() -> (address: UInt32, mask: UInt32)? {
    var list: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&list) == 0 else { return nil }
    defer { freeifaddrs(list) }
    func ip(_ pointer: UnsafeMutablePointer<sockaddr>) -> UInt32 {
        pointer.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { UInt32(bigEndian: $0.pointee.sin_addr.s_addr) }
    }
    var next = list
    while let entry = next?.pointee {
        next = entry.ifa_next
        guard String(cString: entry.ifa_name) == "en0", let address = entry.ifa_addr,
              address.pointee.sa_family == UInt8(AF_INET), let mask = entry.ifa_netmask
        else { continue }
        return (ip(address), ip(mask))
    }
    return nil
}

/// What the router calls this address, like "minibob.fritz.box".
@concurrent nonisolated private func hostName(_ ip: String) async -> String? {
    var address = sockaddr_in()
    address.sin_family = sa_family_t(AF_INET)
    address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    guard inet_pton(AF_INET, ip, &address.sin_addr) == 1 else { return nil }
    var name = [CChar](repeating: 0, count: Int(NI_MAXHOST))
    let result = withUnsafePointer(to: &address) {
        $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            getnameinfo($0, socklen_t(MemoryLayout<sockaddr_in>.size), &name, socklen_t(name.count), nil, 0, NI_NAMEREQD)
        }
    }
    return result == 0 ? String(decoding: name.prefix { $0 != 0 }.map(UInt8.init(bitPattern:)), as: UTF8.self) : nil
}
