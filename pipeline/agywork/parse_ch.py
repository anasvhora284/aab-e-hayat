import json

# Let's inspect each dialogue and narration carefully.
# Rules:
# 1. Preserve every story sentence exactly once, in order. Do not paraphrase, translate, summarize, shorten, or invent anything.
# 2. Remove only non-story artifacts: '#CHAPTER N#', 'AAB - E - HAYAT', 'To Be Continue', decorative emoji. (None present in CHAPTER TEXT, but keep an eye out).
# 3. A block is "dialogue" when a character speaks aloud. Do not include surrounding quotation marks in dialogue text. Infer correct dialogue boundary if missing closing quote.
# 4. Everything else is "narration". Inline quoted words used as titles or emphasis stay inside narration.
# 5. Split into readable paragraphs of roughly 250-650 characters at natural boundaries (scene shift, new speaker, before/after a speech). Never split a single sentence. If a single sentence is longer than 650 characters, split it only at a natural clause boundary.
# 6. "speaker" is optional. Use a character name only when the text clearly identifies the speaker (e.g. Salar, Imama, Furqan, Saeeda Amma, Aamna, Jibreel). Otherwise omit the key entirely. Never guess.
# 7. Output only the JSON object. No markdown fences, no notes.
