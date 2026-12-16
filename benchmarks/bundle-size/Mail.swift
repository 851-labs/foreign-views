import SwiftUI

/// A native comparison for the Mail demo. One local message list, no runtime
/// list switching, pending sync model or developer tools.
private struct Message: Identifiable {
    let id = UUID()
    var sender = "Me", to = "", subject = "", body = "", date = "Now"
    var folder = "Inbox"
    var unread = false, flagged = false

    static let examples = [
        Message(sender: "no-reply@example.com", to: "work@example.com",
                subject: "Action Required to Keep Your Design Group Account Active",
                body: "Hello,\n\nYour studio workspace reservation expires on Friday. If you’ve already checked in this week, you’re all set.\n\nThank you,\nStudio Operations",
                date: "8:01 PM", unread: true),
        Message(sender: "Robin Miller", to: "work@example.com", subject: "Shoreline Platform - Resources for Designers",
                body: "Hi there,\n\nGreat meeting you yesterday. I’ve put the starter files, the sample library and the type specimens in the shared project folder.\n\nLet me know when you’re ready to review the first pass.\n\nRobin",
                date: "2:27 PM"),
        Message(sender: "Nina Park", subject: "A new reading list", body: "Any favorites?",
                date: "Yesterday", folder: "Archive", flagged: true),
    ]

    func belongs(to box: String?) -> Bool {
        box == "Flagged" ? flagged && folder != "Trash" : folder == box
    }
}

struct Mail: View {
    private let folders = [("Inbox", "tray.2"), ("Flagged", "flag"), ("Drafts", "doc"),
                           ("Sent", "paperplane"), ("Junk", "xmark.bin"), ("Archive", "archivebox"), ("Trash", "trash")]
    @State private var messages = Message.examples
    @State private var folder: String? = "Inbox"
    @State private var selected: Message.ID?
    @State private var query = ""
    @State private var unreadOnly = false
    @State private var draft = Message()
    @State private var editing = false

    private var rows: [Message] {
        messages.filter {
            $0.belongs(to: folder) && (!unreadOnly || $0.unread || $0.id == selected) &&
            (query.isEmpty || [$0.sender, $0.to, $0.subject, $0.body].contains { $0.localizedCaseInsensitiveContains(query) })
        }
    }

    private func update(_ message: Message, _ change: (inout Message) -> Void) {
        if let i = messages.firstIndex(where: { $0.id == message.id }) { change(&messages[i]) }
    }

    private func save(_ destination: String) {
        draft.folder = destination
        messages.removeAll { $0.id == draft.id }
        messages.insert(draft, at: 0)
        editing = false
    }

    @ViewBuilder private func actions(_ message: Message) -> some View {
        Button("Reply", systemImage: "arrowshape.turn.up.left") {
            draft = Message(to: message.sender, subject: "Re: " + message.subject, body: "\n\n> " + message.body)
            editing = true
        }
        Button("Archive", systemImage: "archivebox") { update(message) { $0.folder = "Archive" } }
        Button("Trash", systemImage: "trash") { update(message) { $0.folder = "Trash" } }
        Button(message.flagged ? "Unflag" : "Flag", systemImage: "flag") { update(message) { $0.flagged.toggle() } }
        Button(message.unread ? "Mark Read" : "Mark Unread", systemImage: "envelope") { update(message) { $0.unread.toggle() } }
    }

    private var inbox: some View {
        List(rows, selection: $selected) { message in
            HStack(alignment: .top) {
                Circle().fill(message.unread ? Color.accentColor : .clear).frame(width: 8, height: 8).padding(.top, 5)
                VStack(alignment: .leading) {
                    HStack {
                        Text(message.sender).bold()
                        Spacer()
                        if message.flagged { Image(systemName: "flag.fill").foregroundStyle(.orange) }
                        Text(message.date).foregroundStyle(.secondary)
                    }
                    Text(message.subject).font(.callout)
                    Text(message.body).lineLimit(2).foregroundStyle(.secondary)
                }
            }
            .padding(.vertical, 6)
            .contextMenu { actions(message) }
        }
        .onChange(of: selected) {
            if let message = rows.first(where: { $0.id == selected }) {
                if message.folder == "Drafts" { draft = message; editing = true }
                else { update(message) { $0.unread = false } }
            }
        }
        .navigationTitle(folder == "Inbox" ? "All Inboxes" : folder ?? "Mail")
        .navigationSubtitle("\(rows.count) messages, \(rows.filter(\.unread).count) unread")
        .toolbar {
            Button("Unread", systemImage: "line.3.horizontal.decrease") { unreadOnly.toggle() }
            Button("Compose", systemImage: "square.and.pencil") { draft = Message(); editing = true }
        }
    }

    var body: some View {
        NavigationSplitView {
            List(selection: $folder) {
                Section("Favorites") {
                    ForEach(folders, id: \.0) { box, icon in
                        Label(box == "Inbox" ? "All Inboxes" : box, systemImage: icon)
                            .badge(messages.filter { $0.belongs(to: box) && ($0.unread || box == "Flagged") }.count)
                    }
                }
            }.navigationSplitViewColumnWidth(212)
        } content: {
            inbox.navigationSplitViewColumnWidth(min: 280, ideal: 400, max: 560)
        } detail: {
            if let message = rows.first(where: { $0.id == selected }) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        Text(message.sender).font(.headline)
                        Text(message.subject).bold()
                        Text("To: " + message.to).foregroundStyle(.secondary)
                        Divider()
                        Text(message.body).textSelection(.enabled)
                    }.padding(28).frame(maxWidth: .infinity, alignment: .leading)
                }.toolbar { actions(message) }
            } else {
                Text("No Message Selected").font(.largeTitle).foregroundStyle(.tertiary)
            }
        }
        .searchable(text: $query)
        .sheet(isPresented: $editing) {
            VStack {
                TextField("To", text: $draft.to)
                TextField("Subject", text: $draft.subject)
                TextEditor(text: $draft.body)
                HStack {
                    Button("Cancel") { editing = false }
                    Spacer()
                    Button("Save Draft") { save("Drafts") }
                    Button("Send") { save("Sent") }.disabled(draft.to.isEmpty)
                }
            }.frame(width: 480, height: 320).padding()
        }
    }
}
