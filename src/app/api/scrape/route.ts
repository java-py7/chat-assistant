import { NextRequest, NextResponse } from "next/server";
import * as cheerio from "cheerio";


// Reject private and localhost IPs for SSRF protection
function isSafeUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "0.0.0.0" ||
      hostname.startsWith("10.") ||
      hostname.startsWith("192.168.") ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname) ||
      hostname.startsWith("169.254.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json();

    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "A valid URL is required" }, { status: 400 });
    }

    const trimmedUrl = url.trim();

    if (!isSafeUrl(trimmedUrl)) {
      return NextResponse.json(
        {
          error:
            "Invalid or disallowed URL. Must be an approved public HTTP or HTTPS web address.",
        },
        { status: 400 }
      );
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    const response = await fetch(trimmedUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 ChatAssistant-Crawler/1.0",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    }).finally(() => clearTimeout(timeoutId));

    if (!response.ok) {
      return NextResponse.json(
        {
          error: `Failed to fetch URL. Server responded with status ${response.status} (${response.statusText}).`,
        },
        { status: 400 }
      );
    }

    const contentType = response.headers.get("content-type") || "";
    if (
      !contentType.includes("text/html") &&
      !contentType.includes("text/plain") &&
      !contentType.includes("application/xhtml+xml")
    ) {
      return NextResponse.json(
        {
          error: `URL returned unsupported content type: ${contentType}. Please provide an accessible HTML webpage.`,
        },
        { status: 400 }
      );
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    // Strip scripts, styles, navigation, footer, ads, hidden elements
    $(
      "script, style, noscript, svg, nav, footer, iframe, header, form, aside, [aria-hidden='true']"
    ).remove();

    const title =
      $("title").first().text().trim() ||
      $("h1").first().text().trim() ||
      new URL(trimmedUrl).hostname;

    // Prioritize main content elements if available
    let mainText = "";
    const mainEl = $("main, article, #content, .content, #main, .main").first();
    if (mainEl.length > 0) {
      mainText = mainEl.text();
    } else {
      mainText = $("body").text();
    }

    // Clean whitespace and normalize
    const cleaned = mainText
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/\t/g, " ")
      .replace(/[ \u00A0]+/g, " ")
      .replace(/\n\s*\n/g, "\n\n")
      .trim();

    if (!cleaned || cleaned.length < 50) {
      return NextResponse.json(
        {
          error:
            "Could not extract meaningful text from this webpage. It may require JavaScript rendering, login authentication, or has blocked automated requests.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      url: trimmedUrl,
      title,
      text: cleaned,
      charCount: cleaned.length,
    });
  } catch (err: unknown) {
    console.error("Web scrape error:", err);
    const message = err instanceof Error ? err.message : "Error scraping webpage";
    return NextResponse.json(
      {
        error:
          message.includes("aborted") || message.includes("timeout")
            ? "Request timed out while trying to reach the webpage."
            : message,
      },
      { status: 500 }
    );
  }
}
