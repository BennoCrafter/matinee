import SwiftUI

struct ChatButton: View {
    /// Free space pages leave at their end, so that the button never covers the last row.
    static let room: CGFloat = 88

    @Environment(Session.self) private var session

    var body: some View {
        if session.canChat, !session.chat.isOpen {
            Button { session.chat.isOpen = true } label: {
                Image(systemName: "bubble.left.and.text.bubble.right").font(.title3.weight(.semibold)).frame(width: 34, height: 34)
            }
            .buttonStyle(.glass).buttonBorderShape(.circle).controlSize(.large)
            .padding(.trailing, 20).padding(.bottom, 12)
            .accessibilityLabel("Ask matinee")
        }
    }
}

struct ChatPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var text = ""
    @State private var settings = false
    @FocusState private var typing: Bool

    private static let examples: [LocalizedStringResource] = [
        "Something funny under 100 minutes", "A show like the last one I loved", "What have I not finished yet?",
    ]

    var body: some View {
        let chat = session.chat
        TitleStack(inChat: true) {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if chat.messages.isEmpty { welcome }
                    ForEach(chat.messages) { MessageView(message: $0) }
                    if chat.isAsking {
                        if chat.steps.isEmpty {
                            HStack(spacing: 10) {
                                ProgressView()
                                Text("Thinking").font(.subheadline).foregroundStyle(.muted)
                            }
                            .accessibilityElement(children: .combine)
                        } else {
                            StepList(steps: chat.steps)
                        }
                    } else if chat.isUnanswered {
                        if !chat.steps.isEmpty { FoldedSteps(steps: chat.steps) }
                        VStack(alignment: .leading, spacing: 10) {
                            if let failure = chat.failure { failure.text } else { Text("Stopped.") }
                            Button("Try again", systemImage: "arrow.clockwise") { chat.askAgain(in: session) }.buttonStyle(.glass)
                        }
                        .font(.subheadline)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(20)
                .animation(.default, value: chat.isAsking)
                .animation(.default, value: chat.steps)
            }
            .defaultScrollAnchor(.bottom, for: .sizeChanges)
            .scrollDismissesKeyboard(.interactively)
            .background(palette.background.color, ignoresSafeAreaEdges: .all)
            .safeAreaBar(edge: .bottom) { input }
            .navigationTitle("Ask matinee")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .topBarLeading) {
                    Button("New chat", systemImage: "square.and.pencil") { withAnimation { chat.reset() } }.disabled(chat.messages.isEmpty)
                    Button("Chat settings", systemImage: "slider.horizontal.3") { settings = true }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done", systemImage: "checkmark", role: .confirm) { chat.isOpen = false }
                }
            }
        }
        .themed(palette)
        .sheet(isPresented: $settings) {
            NavigationStack {
                ChatSettingsPage().toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done", systemImage: "checkmark", role: .confirm) { settings = false }
                    }
                }
            }
        }
    }

    private var welcome: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("What are you in the mood for?").font(.title2.bold())
            Group {
                if session.me?.settings.chat_diary == false {
                    Text("It looks things up by itself. An answer can take a minute.")
                } else {
                    Text("It can read your diary and looks things up by itself. An answer can take a minute.")
                }
            }
            .font(.subheadline).foregroundStyle(.muted)
            ForEach(Self.examples, id: \.key) { example in
                Button { send(localized(example.key, session.locale)) } label: {
                    Text(LocalizedStringKey(example.key)).multilineTextAlignment(.leading)
                }
                .buttonStyle(.glass)
            }
        }
    }

    private var input: some View {
        HStack(alignment: .bottom, spacing: 10) {
            TextField("Your question", text: $text, axis: .vertical)
                .lineLimit(1 ... 5)
                .focused($typing)
                .padding(.horizontal, 16).padding(.vertical, 11)
                .glassEffect(.regular.interactive(), in: .rect(cornerRadius: 22))
            if session.chat.isAsking {
                Button("Stop", systemImage: "stop.fill") { session.chat.stop() }.buttonStyle(.glass)
            } else {
                Button { send(text) } label: { Label("Send", systemImage: "arrow.up").foregroundStyle(palette.onAccent.color) }
                    .buttonStyle(.glassProminent).disabled(trimmed(text).isEmpty)
                    .keyboardShortcut(.return)
            }
        }
        .labelStyle(.iconOnly).buttonBorderShape(.circle).controlSize(.large)
        .padding(.horizontal, 16).padding(.vertical, 8)
    }

    private func trimmed(_ text: String) -> String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    private func send(_ question: String) {
        guard !trimmed(question).isEmpty, !session.chat.isAsking else { return }
        withAnimation { session.chat.ask(trimmed(question), in: session) }
        text = ""
        typing = false
    }
}

private struct MessageView: View {
    var message: Chat.Message
    @Environment(\.palette) private var palette

    var body: some View {
        if message.mine {
            Text(message.text)
                .padding(.horizontal, 16).padding(.vertical, 10)
                .foregroundStyle(palette.onAccent.color)
                .background(palette.accent.color, in: .rect(cornerRadius: 20))
                .padding(.leading, 48)
                .frame(maxWidth: .infinity, alignment: .trailing)
        } else {
            VStack(alignment: .leading, spacing: 14) {
                if !message.text.isEmpty { Text(message.text).textSelection(.enabled) }
                ForEach(message.picks) { PickCard(pick: $0) }
                if !message.steps.isEmpty { FoldedSteps(steps: message.steps, model: message.model, seconds: message.seconds) }
            }
        }
    }
}

private struct FoldedSteps: View {
    var steps: [Chat.Step]
    var model: String?
    var seconds: Double?
    @State private var open = false

    var body: some View {
        DisclosureGroup(isExpanded: $open) {
            VStack(alignment: .leading, spacing: 12) {
                StepList(steps: steps)
                if let model, !model.isEmpty { Text("Answered by \(model)").font(.footnote).foregroundStyle(.muted) }
            }
            .padding(.top, 10)
        } label: {
            HStack {
                Text("How I searched")
                if let seconds { Text(Duration.seconds(seconds), format: .units(allowed: [.minutes, .seconds], width: .narrow)).foregroundStyle(.muted) }
            }
            .font(.subheadline.weight(.semibold))
        }
    }
}

private struct StepList: View {
    var steps: [Chat.Step]

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            ForEach(steps) { StepRow(step: $0) }
        }
    }
}

private struct StepRow: View {
    var step: Chat.Step
    @ScaledMetric private var icon = 20

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Group {
                switch step.state {
                case "running": ProgressView().controlSize(.small)
                case "failed": Image(systemName: "exclamationmark.triangle").foregroundStyle(.muted)
                default: Image(systemName: "checkmark.circle.fill").foregroundStyle(.tint)
                }
            }
            .frame(width: icon, height: icon)
            VStack(alignment: .leading, spacing: 3) {
                Text(step.text).font(.subheadline.weight(.medium))
                if let detail = step.detail, !detail.isEmpty { Text(detail).font(.footnote).foregroundStyle(.muted) }
                if let found = step.found { Text("\(found) found").font(.footnote).foregroundStyle(.muted) }
                if let titles = step.titles, !titles.isEmpty {
                    ScrollView(.horizontal) {
                        HStack(spacing: 6) {
                            ForEach(titles) { Poster(path: $0.poster, title: $0.title, radius: 5).frame(width: 34) }
                        }
                    }
                    .scrollIndicators(.hidden).padding(.top, 3)
                }
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
        .accessibilityValue(Text(verbatim: (step.titles ?? []).map(\.title).formatted()))
    }
}

private struct PickCard: View {
    var pick: Chat.Pick
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.zoom) private var zoom
    @Environment(\.locale) private var locale

    var body: some View {
        let card = pick.title, route = Route(card, from: "chat")
        HStack(alignment: .top, spacing: 14) {
            link(route) { Poster(card: card, radius: 10).frame(width: 84).zoomSource(route, zoom, radius: 10) }
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                link(route) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(card.title).font(.headline)
                        Text(card.facts(locale, genres: 1)).font(.footnote).foregroundStyle(.muted)
                        Text(pick.reason).font(.subheadline)
                    }
                    .multilineTextAlignment(.leading).contentShape(.rect)
                    .accessibilityElement(children: .combine)
                }
                HStack(spacing: 4) {
                    BookmarkButton(card: card)
                    QuickLogButton(card: card)
                    Spacer(minLength: 0)
                    if let watch = card.watch, watch.mine { OfferLine(offer: watch).font(.footnote).foregroundStyle(.muted) }
                }
                .padding(.leading, -10)
            }
        }
        .buttonStyle(.plain)
        .padding(12).cardBackground(palette)
    }

    /// Beside the page there is a better place for a title than the narrow chat.
    @ViewBuilder private func link(_ route: Route, @ViewBuilder label: () -> some View) -> some View {
        if session.chat.isPanel {
            Button { session.opening = route.card } label: { label() }
        } else {
            NavigationLink(value: route) { label() }
        }
    }
}
