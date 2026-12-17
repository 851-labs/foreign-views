# Siri Demo

Siri Demo is an offline conversation browser built with React and SwiftUI. It uses scripted replies and sample attachments. It never records audio, contacts an AI service or changes your calendar.

![Siri Demo with Directions to Meadow Dr selected in the sidebar and a travel event in the conversation](../../docs/media/siri-window.jpg)

## Run

After [setup](../../README.md#open-a-native-window), run this from the repository root.

```sh
bun run start siri
```

For live edits, run `bun run dev siri`. Edit the **New Conversation** label in [App.tsx](src/App.tsx) and save.

## Try it

- Press **⌘F** and search for `picnic blanket`. The sidebar finds **Directions to Meadow Dr** through a match inside a reply.
- Click **Maps** in that conversation to reveal a sample transit route to Mothers Meadow.
- Press **⌘N**, then click the microphone. A weather question appears in the composer. Press Return to see the sample forecast.

## Source

- [App.tsx](src/App.tsx) keeps a separate draft for each conversation.
- [model.ts](src/model.ts) searches history and matches prompts to local replies.
- [Transcript.tsx](src/Transcript.tsx) renders messages, event cards and route previews.
- [artwork.json](src/artwork.json) contains the bundled map and thumbnails.
