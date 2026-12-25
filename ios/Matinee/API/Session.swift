import Foundation
import Observation
import SwiftUI

/// The connection to one matinee server and the person signed in there.
@Observable
final class Session {
    enum Phase {
        case starting, server, setup, signIn, ready
        case failed(any Error)
    }

    private(set) var phase = Phase.starting
    private(set) var server = UserDefaults.standard.string(forKey: "server").flatMap(serverURL(from:))
    var me: Me?
    private(set) var meta: Meta?
    /// Mine and those others show me, for every menu that offers them.
    private(set) var lists: [NamedList] = []
    var look: Look {
        guard let theme = me?.settings.theme else { return Look.stored ?? Look() }
        var look = Look(palette: Palette(hex: theme.color), mode: theme.mode)
        if let name = theme.name {
            // Until the themes have arrived, the last one stays.
            look.palette = meta?.themes.first { $0.name == name }.map(Palette.init) ?? Look.stored?.palette ?? .neutral
        }
        return look
    }

    var canChat: Bool { meta?.llm == true && me?.settings.chat == true }

    /// The last request didn't reach the server; pages then show what was loaded last.
    private(set) var offline = false
    let chat = Chat()
    /// Goes up with every write, so that all pages load again.
    var revision = 0
    /// The entry whose details are open.
    var editing: Entry?
    /// An episode logged a moment ago: its sheet may ask about the season, once.
    @ObservationIgnored var justLogged: Int?
    var tab = AppTab.start
    /// Goes up when the keyboard asks for the search field.
    var searches = 0
    /// A title to show on the page in front, asked for by a sheet that is closing.
    var opening: Card?
    /// Details that could not be saved after their sheet was closed.
    var unsaved: Unsaved?
    var settingsFailure: Failure?

    @ObservationIgnored private var token = Keychain.token
    @ObservationIgnored private var settingsSave = 0

    struct Unsaved: Identifiable {
        let id: Int
        let draft: EntryDraft
        let error: any Error
    }

    // MARK: Signing in

    func start() async {
        guard server != nil else { phase = .server; return }
        do {
            apply(try await get("status", cacheAs: "status"))
        } catch {
            guard !error.isCancellation else { return }
            if offline, token != nil, let status: Status = cached("status"), let me = status.me {
                self.me = me
                meta = cached("meta")
                phase = .ready
            } else {
                phase = .failed(error)
            }
        }
        if case .ready = phase { await loadMeta() }
    }

    private func apply(_ status: Status) {
        me = status.me
        phase = status.setup ? .setup : status.me == nil ? .signIn : .ready
    }

    func loadMeta() async {
        if let fresh: Meta = try? await get("meta", cacheAs: "meta") { meta = fresh }
    }

    func loadLists() async {
        if lists.isEmpty { lists = cached("lists") ?? [] }
        if let fresh: [NamedList] = try? await get("lists", cacheAs: "lists") { lists = fresh }
    }

    func connect(to url: URL) async throws {
        let old = (server, token)
        server = url
        // One server's token is nobody else's business.
        if url != old.0 { token = nil }
        do {
            let status: Status = try await get("status")
            if token == nil { forget() }
            UserDefaults.standard.set(url.absoluteString, forKey: "server")
            apply(status)
            if case .ready = phase { await loadMeta() }
        } catch {
            (server, token) = old
            throw error
        }
    }

    func signIn(name: String, password: String, creating: Bool) async throws {
        let login: Login = try await post(creating ? "setup" : "login", ["name": name, "password": password])
        token = login.token
        Keychain.token = login.token
        apply(try await get("status", cacheAs: "status"))
        await loadMeta()
    }

    func signOut(changeServer: Bool = false) async {
        try? await post("logout")
        forget()
        if changeServer { phase = .server }
    }

    private func forget() {
        token = nil
        Keychain.token = nil
        me = nil
        lists = []
        editing = nil
        opening = nil
        unsaved = nil
        chat.reset()
        Look.stored = nil
        DiskCache.clear()
        phase = .signIn
    }

    // MARK: Settings

    /// Shows the change at once and takes it back if the server refuses it.
    func change(_ edit: (inout Settings) -> Void) async throws {
        guard let before = me?.settings else { return }
        var after = before
        edit(&after)
        guard after != before else { return }
        me?.settings = after
        settingsSave += 1
        let save = settingsSave
        do {
            let saved: Me = try await post("me/settings", changedKeys(from: before, to: after))
            // An older answer must not undo a newer tap.
            if save == settingsSave { me = saved }
            revision += 1
        } catch {
            if save == settingsSave { me?.settings = before }
            throw error
        }
    }

    /// For the controls in the settings: the failure shows up as one alert there.
    func save(_ edit: @escaping (inout Settings) -> Void) {
        Task {
            do { try await change(edit) } catch {
                if !error.isCancellation { settingsFailure = Failure(error) { [self] in save(edit) } }
            }
        }
    }

    func setting<Value>(_ key: WritableKeyPath<Settings, Value>, or fallback: Value) -> Binding<Value> {
        Binding { self.me?.settings[keyPath: key] ?? fallback } set: { value in self.save { $0[keyPath: key] = value } }
    }

    // MARK: Requests

    func image(_ path: String?, _ size: ImageSize) -> URL? {
        guard let path, let server else { return nil }
        return URL(string: server.absoluteString + "/img/\(size.rawValue)\(path)")
    }

    func cached<T: Decodable>(_ key: String) -> T? {
        DiskCache.read(key).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
    }

    func get<T: Decodable>(_ path: String, _ query: [String: String] = [:], cacheAs key: String? = nil) async throws -> T {
        let data = try await call("GET", path, query)
        let value = try JSONDecoder().decode(T.self, from: data)
        if let key { DiskCache.write(data, key) }
        return value
    }

    func data(_ path: String) async throws -> Data { try await call("GET", path) }

    func post<T: Decodable>(_ path: String, _ body: [String: Any] = [:], timeout: TimeInterval = 20) async throws -> T {
        try JSONDecoder().decode(T.self, from: await call("POST", path, body: JSONSerialization.data(withJSONObject: body), timeout: timeout))
    }

    func post(_ path: String, _ body: [String: Any] = [:]) async throws {
        _ = try await call("POST", path, body: JSONSerialization.data(withJSONObject: body))
    }

    func delete(_ path: String) async throws {
        _ = try await call("DELETE", path)
    }

    func remove<T: Decodable>(_ path: String) async throws -> T {
        try JSONDecoder().decode(T.self, from: await call("DELETE", path))
    }

    func upload<T: Decodable>(_ path: String, _ data: Data, type: String) async throws -> T {
        try JSONDecoder().decode(T.self, from: await call("POST", path, body: data, type: type))
    }

    private func call(
        _ method: String, _ path: String, _ query: [String: String] = [:], body: Data? = nil, type: String = "application/json", timeout: TimeInterval = 20
    ) async throws -> Data {
        let request = try request(method, path, query, body: body, type: type, timeout: timeout)
        let data: Data, response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch {
            if !error.isCancellation { offline = true }
            throw error
        }
        offline = false
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200 ..< 300).contains(status) else { throw refused(status, path, data) }
        return data
    }

    /// An answer that arrives line by line. Cancelling the task closes the connection.
    func lines(_ path: String, _ body: [String: Any]) async throws -> AsyncLineSequence<URLSession.AsyncBytes> {
        let request = try request(
            "POST", path, [:], body: JSONSerialization.data(withJSONObject: body), type: "application/json", timeout: 150)
        let (bytes, response) = try await URLSession.shared.bytes(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200 ..< 300).contains(status) else {
            var data = Data()
            for try await byte in bytes { data.append(byte) }
            throw refused(status, path, data)
        }
        return bytes.lines
    }

    private func refused(_ status: Int, _ path: String, _ data: Data) -> APIError {
        if status == 401, path != "me/password", case .ready = phase { forget() }
        return APIError(status: status, data: data)
    }

    private func request(
        _ method: String, _ path: String, _ query: [String: String], body: Data?, type: String, timeout: TimeInterval = 20
    ) throws -> URLRequest {
        guard let server else { throw URLError(.badURL) }
        var url = server.appending(path: "api/" + path)
        if !query.isEmpty { url.append(queryItems: query.map { URLQueryItem(name: $0.key, value: $0.value) }) }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        request.httpMethod = method
        request.httpBody = body
        // The token is the only way in: a leftover session cookie would survive signing out.
        request.httpShouldHandleCookies = false
        if body != nil { request.setValue(type, forHTTPHeaderField: "Content-Type") }
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        return request
    }
}

nonisolated enum ImageSize: String {
    case w185, w500, w1280
}

nonisolated struct APIError: Error {
    var status: Int
    var message: String
    var loses: Int?

    init(status: Int, message: String) {
        self.status = status
        self.message = message
    }

    init(status: Int, data: Data) {
        struct Body: Decodable {
            var error: String
            var loses: Int?
        }
        let body = try? JSONDecoder().decode(Body.self, from: data)
        self.init(status: status, message: body?.error ?? "The server answered with an error (\(status))")
        loses = body?.loses
    }
}

extension Error {
    var isCancellation: Bool {
        self is CancellationError || (self as? URLError)?.code == .cancelled
    }
}

/// `minibob:8017` and `http://minibob:8017/` both mean the same server.
nonisolated func serverURL(from text: String) -> URL? {
    var text = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if !text.contains("://") { text = "http://" + text }
    while text.hasSuffix("/") { text.removeLast() }
    guard let url = URL(string: text), ["http", "https"].contains(url.scheme?.lowercased()), url.host()?.isEmpty == false else { return nil }
    return url
}

/// Where a typed address may lead: without a port matinee's own is tried first, then a proxy in front of it.
nonisolated func serverURLs(from text: String) -> [URL] {
    guard let url = serverURL(from: text) else { return [] }
    if text.contains("://") || url.port != nil { return [url] }
    let host = url.absoluteString.dropFirst("http://".count)
    return ["http://\(host):8017", "https://\(host)", "http://\(host)"].compactMap(URL.init(string:))
}

extension URL {
    /// "minibob:8017", as people say it.
    nonisolated var shortAddress: String { (host() ?? absoluteString) + (port.map { ":\($0)" } ?? "") }
}

/// Only what changed, so that a phone and a browser don't overwrite each other's settings.
func changedKeys(from old: Settings, to new: Settings) throws -> [String: Any] {
    func json(_ settings: Settings) throws -> [String: Any] {
        try JSONSerialization.jsonObject(with: JSONEncoder().encode(settings)) as? [String: Any] ?? [:]
    }
    let before = try json(old), after = try json(new)
    var changed = after.filter { !($0.value as AnyObject).isEqual(before[$0.key]) }
    // Swift leaves nil out, the server wants to read null.
    for key in before.keys where after[key] == nil { changed[key] = NSNull() }
    return changed
}
