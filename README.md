# ChatAssistant — Company Knowledge Chatbot Builder

A minimal, pure black / near-black enterprise AI chatbot builder built with Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui primitives, and client persistence (localStorage & IndexedDB), designed for a single deployment on Vercel.

## Design Philosophy

- **Dark Theme**: Pure black / near-black Hades aesthetic (`#000000`, `#0c0c0c`, `#121212`, `#1c1c1c`).
- **Light Theme**: Pure white and soft grey shades only (`#ffffff`, `#f9f9f9`, `#f4f4f4`, `#ececec`).
- **Monochrome & Zero Blue**: Complete removal of all saturated blue/indigo accents.
- **No Borders Anywhere**: Clean, frameless interface using subtle background contrast and soft shadows.
- **Square Edges**: Sharp, rectangular geometry throughout (`rounded-none`).
- **ChatGPT-Style Workspace**: Empty, spacious chat interface with a centered horizontal input focus, collapsible sidebar (closed by default), and no clutter.

## Features & RAG Pipeline

1. **Dedicated Landing Page**:
   - Single-screen hero with meaningful, high-resolution visible background representing connected company knowledge.
   - 3-step workflow: **01 Create Assistant → 02 Add Knowledge → 03 Ask & Cite**.
   - Working dark/light mode toggle.
   - Direct CTA to open workspace.

2. **ChatGPT-Style Spacious Workspace**:
   - Centered horizontal prompt input when opening a new chat.
   - Clean message stream with square citation markers `[1]`, `[2]`.
   - Clickable source citations opening the verbatim retrieved context passage and similarity score.
   - Collapsible sidebar containing Assistant Switcher, New Assistant, Knowledge Base, Configuration, Testing, and Conversations.

3. **Knowledge Ingestion**:
   - Upload and extract text from PDF (`unpdf`), DOCX (`mammoth`), and TXT.
   - Ingest approved website URLs (`cheerio`) with SSRF private-IP blocking.
   - Semantic chunking with overlap (`chunkText`).
   - Vector indexing in IndexedDB (`idb-keyval`).

4. **Strict Grounding & Unanswered Tracker**:
   - AI prioritizes internal knowledge.
   - Clearly flags insufficient context if documentation lacks the answer.
   - Automatically records unanswered questions in the review log.

5. **Supported Models**:
   - Google Gemini (2.0 Flash, 1.5 Flash, 1.5 Pro)
   - OpenAI (GPT-4o, GPT-4o-mini)
   - Project 2 Model Gateway / OpenAI-Compatible local runtime
   - Built-in 384d semantic vectorizer for zero-cost offline embedding.

## Quick Start

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build
```
