import { NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";
import mammoth from "mammoth";


export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const filename = file.name.toLowerCase();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let extractedText = "";
    let pageCount: number | undefined = undefined;

    if (filename.endsWith(".pdf")) {
      const pdfData = await extractText(new Uint8Array(arrayBuffer));
      // unpdf returns text as string or array of page strings
      if (Array.isArray(pdfData.text)) {
        extractedText = pdfData.text.join("\n\n");
        pageCount = pdfData.text.length;
      } else {
        extractedText = pdfData.text || "";
        pageCount = pdfData.totalPages || 1;
      }
    } else if (filename.endsWith(".docx")) {
      const result = await mammoth.extractRawText({ buffer });
      extractedText = result.value || "";
    } else if (
      filename.endsWith(".txt") ||
      filename.endsWith(".md") ||
      filename.endsWith(".csv") ||
      filename.endsWith(".json")
    ) {
      extractedText = buffer.toString("utf-8");
    } else {
      return NextResponse.json(
        { error: "Unsupported file type. Supported formats are PDF, DOCX, TXT, and Markdown (.md)." },
        { status: 400 }
      );
    }

    const cleanedText = extractedText.trim();
    if (!cleanedText) {
      return NextResponse.json(
        {
          error:
            "Could not extract any readable text from this file. The document may be empty, image-only (scanned), or password-protected.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      text: cleanedText,
      charCount: cleanedText.length,
      pageCount,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Document extraction failed";
    console.error("Document parsing error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
