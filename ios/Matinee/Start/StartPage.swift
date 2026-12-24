import SwiftUI

struct StartPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.horizontalSizeClass) private var width
    @State private var home: Home?
    @State private var failure: Failure?
    @State private var settings = false
    @State private var wide = false
    @State private var choosing = false
    @State private var chooseFailure: Failure?
    @State private var recap: RecapYear?

    var body: some View {
        TitleStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 32) {
                    StaleNote(failure: home == nil ? nil : failure).padding(.horizontal, 20)
                    if let home, let year = lookBack(home) { recapCard(year).padding(.horizontal, 20) }
                    if let home { sections(home) } else { LoadingOrFailed(failure: failure) }
                }
                .padding(.bottom, ChatButton.room)
            }
            .onWide(820) { wide = $0 }
            .background { palette.background.color.ignoresSafeArea() }
            .navigationTitle(width == .regular ? "Start" : "Up next")
            .toolbarTitleDisplayMode(.inlineLarge)
            .toolbar {
                Button("Settings", systemImage: "person.crop.circle") { settings = true }
            }
            .refreshable { await load() }
            .overlay(alignment: .bottomTrailing) { ChatButton() }
            .ignoresSafeArea(.keyboard)
            .task(id: session.revision) { await load() }
        }
        .sheet(isPresented: $settings) { SettingsPage() }
        .fullScreenCover(item: $recap) { RecapPage(year: $0.id) }
    }

    /// This year's recap, in December.
    private func lookBack(_ home: Home) -> Int? {
        let now = Month()
        return now.month == 12 && home.recent.contains { $0.date?.hasPrefix("\(now.year)-") == true } ? now.year : nil
    }

    private func recapCard(_ year: Int) -> some View {
        Button { recap = RecapYear(id: year) } label: {
            HStack(spacing: 14) {
                Image(systemName: "play.fill")
                VStack(alignment: .leading, spacing: 2) {
                    Text("Your \(String(year))").font(.headline)
                    Text("A look back at what you've watched.").font(.subheadline)
                }
                Spacer(minLength: 0)
            }
            .foregroundStyle(Slide.Tone.mustard.text)
            .padding(16).background(Slide.Tone.mustard.ground, in: .rect(cornerRadius: 20))
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder private func sections(_ home: Home) -> some View {
        if home.next.isEmpty, home.tonight.isEmpty, home.recent.isEmpty {
            ContentUnavailableView(
                "Nothing here yet", systemImage: "popcorn",
                description: Text("Search for something you have seen. One tap puts it into your diary."))
        } else if wide {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                VStack(alignment: .leading, spacing: 32) { ahead(home) }.frame(maxWidth: .infinity, alignment: .leading)
                if !home.recent.isEmpty { lately(home).frame(width: 340) }
            }
        } else {
            ahead(home)
            if !home.recent.isEmpty { lately(home) }
        }
    }

    @ViewBuilder private func ahead(_ home: Home) -> some View {
        if !home.next.isEmpty {
            // A wide window has more than this on the page, or the tabs in place of its title.
            if width == .regular { SectionTitle("Up next").padding(.horizontal, 20).padding(.bottom, -18) }
            ScrollView(.horizontal) {
                LazyHStack(alignment: .top, spacing: 16) {
                    ForEach(home.next) { UpNextCard(next: $0) }
                }
                .scrollTargetLayout()
            }
            .contentMargins(.horizontal, 20, for: .scrollContent)
            .scrollTargetBehavior(.viewAligned)
            .scrollIndicators(.hidden)
            .scrollClipDisabled(!wide)
        }
        if !home.tonight.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 4) {
                    SectionTitle("For you")
                    if home.can_choose { chooseAgain }
                }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 280), spacing: 20, alignment: .top)], alignment: .leading, spacing: 14) {
                    ForEach(home.tonight) { TonightRow(pick: $0) }
                }
                .opacity(choosing ? 0.45 : 1)
                HowChosen(byModel: home.tonight.contains { $0.reason.type == "text" })
            }
            .padding(.horizontal, 20)
        }
    }

    private var chooseAgain: some View {
        Button {
            withAnimation { choosing = true }
            Task {
                do {
                    let fresh: Home = try await session.post("home/tonight", timeout: 240)
                    withAnimation { home = fresh }
                } catch { if !error.isCancellation { chooseFailure = Failure(error) } }
                withAnimation { choosing = false }
            }
        } label: {
            ZStack {
                Image(systemName: "arrow.clockwise").fontWeight(.semibold).opacity(choosing ? 0 : 1)
                if choosing { ProgressView() }
            }
            .frame(width: 44, height: 44).contentShape(.rect)
        }
        .buttonStyle(.plain).foregroundStyle(.tint).disabled(choosing)
        .accessibilityLabel(choosing ? Text("Looking for others, this can take a minute") : Text("Suggest others"))
        .failureAlert($chooseFailure)
    }

    private func lately(_ home: Home) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            SectionTitle("Lately")
            ForEach(home.recent) { entry in
                Button { session.editing = entry } label: { EntryLine(entry: entry, showsDate: true) }
                    .buttonStyle(.plain)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 20)
    }

    private func load() async {
        if home == nil { home = session.cached("home") }
        do {
            let fresh: Home = try await session.get("home", cacheAs: "home")
            withAnimation { home = fresh }
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }
}

private struct HowChosen: View {
    var byModel: Bool
    @State private var open = false

    var body: some View {
        DisclosureGroup(isExpanded: $open) {
            VStack(alignment: .leading, spacing: 8) {
                Text("They come from your watchlists and from titles like the ones you rated highly. Anything you've already seen or started is left out. What you can watch right away usually comes first.")
                if byModel {
                    Text("A language model then picked from these, going by your ratings and moods. It never sees your notes or anyone's name.")
                } else {
                    Text("The mix changes a little every day.")
                }
            }
            .font(.footnote).foregroundStyle(.muted)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 10)
        } label: {
            Text("How these are chosen").font(.subheadline.weight(.semibold)).foregroundStyle(.muted)
        }
    }
}

private struct UpNextCard: View {
    var next: Home.Next
    @Environment(Session.self) private var session
    @Environment(\.zoom) private var zoom
    @State private var flow = LogFlow()

    var body: some View {
        let route = Route(next.title, from: "next")
        VStack(alignment: .leading, spacing: 10) {
            NavigationLink(value: route) {
                Poster(card: next.title, radius: 18).zoomSource(route, zoom, radius: 18)
                    .shadow(color: .black.opacity(0.22), radius: 12, y: 8)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(next.title.title)
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(next.title.title).font(.headline).lineLimit(2)
                    episodeLine(next.season, next.episode, next.episode_title).font(.subheadline).foregroundStyle(.muted).lineLimit(2)
                    if next.left > 1 {
                        Text("\(next.left) episodes left").font(.footnote).foregroundStyle(.muted)
                    }
                }
                Spacer(minLength: 0)
                LogButton(label: Text("Log S\(next.season) E\(next.episode) of \(next.title.title)"), flow: flow) {
                    flow.save(.init(card: next.title, season: next.season, episode: next.episode), in: session)
                }
            }
        }
        .containerRelativeFrame(.horizontal) { width, _ in min(width * 0.68, 300) }
        .padding(.vertical, 8)
    }
}
