# OmniKnow — Company Knowledge Chatbot Builder

A complete, production-ready enterprise chatbot builder built with Next.js (App Router), TypeScript, Tailwind CSS, and local & IndexedDB persistence, designed for single-deployment on Vercel without requiring external databases or secondary backend servers.

## Key Features

1. **Dedicated Landing Page**:
   - Single-screen, non-scrollable hero layout with connected neural knowledge background.
   - Clean 3-step workflow: **Create Assistant → Add Knowledge → Ask Questions**.
   - Direct CTA to launch the workspace with Dark/Light mode toggle.

2. **Assistant Management**:
   - Create, edit, and delete dedicated assistants.
   - Define custom name, description, intended use case (HR Onboarding, Tech Docs, Customer Support, Compliance), and persona instructions.
   - Complete tenant-level isolation: knowledge sources, vector chunks, and conversation histories are strictly partitioned by assistant ID.

3. **Knowledge Ingestion Pipeline**:
   - **Supported File Uploads**: PDF (`.pdf`), Word Documents (`.docx`), and Text (`.txt`, `.md`, `.csv`, `.json`).
   - **Approved Website URLs**: Real website content scraping with SSRF private-IP blocking, HTML content cleaning, and title extraction.
   - **Pipeline**: Text extraction → Cleaning & Normalization → Semantic Chunking with overlap → Vector Embedding → IndexedDB & Local Storage Indexing.
   - Live status tracking: `processing`, `completed`, `failed`.
   - Complete deletion lifecycle: Removing a source purges all its chunks and vector embeddings immediately.

4. **Retrieval-Augmented Generation (RAG) & Chat**:
   - Vector similarity search (Cosine similarity over embeddings).
   - Top-K chunk retrieval with configurable similarity thresholds.
   - Context-augmented prompt construction with strict grounding instructions.
   - **Clickable Citations**: In-text bracket citations `[1]`, `[2]` and source trays open a detailed source viewer showing the exact matched passage, file name, and match score.
   - **Grounding Guardrails**: If knowledge sources lack the answer, the assistant explicitly states that the sources do not contain sufficient information rather than hallucinating facts.
   - **Unanswered Questions Tracker**: Automatically logs unanswered or insufficiently grounded questions for administrative review.
   - **Feedback Mechanism**: Thumbs up and thumbs down ratings with notes.

5. **Model Integration Layer**:
   - Server-side Next.js route handlers (`/api/chat`, `/api/embed`, `/api/scrape`, `/api/parse-doc`).
   - Supported AI Models: Google Gemini (2.0 Flash, 1.5 Flash, 1.5 Pro), OpenAI (GPT-4o, GPT-4o-mini), and Project 2 Model Gateway / OpenAI-Compatible local runtimes.
   - Built-in 384-dimension semantic vector engine fallback for instant offline vector search.
   - Safe API key management: Keys are stored in the client session and forwarded exclusively via server-side route handlers.

6. **Testing, Publishing & Real Analytics**:
   - Interactive RAG Inspector: Test queries live and inspect matched chunks, cosine scores, and response latency.
   - Publishing toggle: Draft vs. Published states with shareable link generator.
   - Visibility settings: Private, Workspace Internal, or Public Share.
   - Real metrics (no fabricated data): total sources, chunks, conversations, messages, positive feedback count, and unanswered queries.

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Document Extractors**: `unpdf` (PDF parsing), `mammoth` (DOCX parsing), `cheerio` (Web scraping)
- **Storage**: `localStorage` (application state) & `idb-keyval` (IndexedDB for chunk vector storage)
- **Icons**: `lucide-react`

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```

2. Run development server:
   ```bash
   npm run dev
   ```

3. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Deployment to Vercel

Deploy as a single unified Next.js project on Vercel:

```bash
vercel
```
No external database or additional backend service is required.
