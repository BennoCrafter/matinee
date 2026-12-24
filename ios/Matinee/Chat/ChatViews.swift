import SwiftUI

struct ChatButton: View {
    /// Free space pages leave at their end, so that the button never covers the last row.
    static let room: CGFloat = 88

    @Environment(Session.self) private var session
    @Namespace private var space
    @State private var open = false

    var body: some View {
        if session.meta?.llm == true, session.me?.settings.chat != false {
            Button { open = true } label: {
                Image(systemName: "bubble.left.and.text.bubble.right").font(.title3.weight(.semibold)).frame(width: 34, height: 34)
            }
            .buttonStyle(.glass).buttonBorderShape(.circle).controlSize(.large)
            .matchedTransitionSource(id: "chat", in: space)
            .padding(.trailing, 20).padding(.bottom, 12)
            .accessibilityLabel("Ask matinee")
            .onChange(of: open) { session.chat.isOpen = open }
            .sheet(isPresented: $open) { ChatSheet().navigationTransition(.zoom(sourceID: "chat", in: space)) }
        }
    }
}

private struct ChatSheet: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @FocusState private var typing: Bool

    private static let examples: [LocalizedStringResource] = [
        "Something funny under 100 minutes", "A show like the last one I loved", "What have I not finished yet?",
    ]

    var body: some View {
        let chat = session.chat
        TitleStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if chat.messages.isEmpty { welcome }
                    ForEach(chat.messages) { MessageView(message: $0) }
                    if chat.isAsking {
                        HStack(spacing: 10) {
                            ProgressView()
                            Group { if let status = chat.status { Text(status) } else { Text("Thinking") } }
                                .font(.subheadline).foregroundStyle(.muted).contentTransition(.opacity)
                        }
                        .accessibilityElement(children: .combine)
                    } else if chat.isUnanswered {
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
                .animation(.default, value: chat.status)
            }
            .defaultScrollAnchor(.bottom, for: .sizeChanges)
            .scrollDismissesKeyboard(.interactively)
            .background(palette.background.color, ignoresSafeAreaEdges: .all)
            .safeAreaBar(edge: .bottom) { input }
            .navigationTitle("Ask matinee")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("New chat", systemImage: "square.and.pencil") { withAnimation { chat.reset() } }.disabled(chat.messages.isEmpty)
                }
                ToolbarItem(placement: .confirmationAction) { Button("Done", systemImage: "checkmark", role: .confirm) { dismiss() } }
            }
        }
        .themed(palette)
        .entrySheet(active: true)
    }

    private var welcome: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("What are you in the mood for?").font(.title2.bold())
            Text("It can read your diary and looks things up by itself. An answer can take a minute.")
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
            }
        }
    }
}

private struct PickCard: View {
    var pick: Chat.Pick
    @Environment(\.palette) private var palette
    @Environment(\.zoom) private var zoom
    @Environment(\.locale) private var locale

    var body: some View {
        let card = pick.title, route = Route(card, from: "chat")
        HStack(alignment: .top, spacing: 14) {
            NavigationLink(value: route) {
                Poster(card: card, radius: 10).frame(width: 84).zoomSource(route, zoom, radius: 10)
            }
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                NavigationLink(value: route) {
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
}
