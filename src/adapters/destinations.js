const SCHEMA_VERSION = "1.0.0";
const MAX_KAMPANJPULS_COMMENT_CHARS = 20000;

function buildBoundedPlainText(comments, maxChars = MAX_KAMPANJPULS_COMMENT_CHARS) {
  const lines = [];
  let currentLength = 0;
  let includedCount = 0;

  comments.forEach((comment) => {
    const line = `${comment.authorName || "Unknown"}: ${comment.text || ""}`.trim();
    if (!line) {
      return;
    }

    const separatorLength = lines.length > 0 ? 1 : 0;
    const nextLength = currentLength + separatorLength + line.length;

    if (nextLength > maxChars) {
      return;
    }

    lines.push(line);
    currentLength = nextLength;
    includedCount += 1;
  });

  return {
    text: lines.join("\n"),
    includedCount,
    excludedCount: Math.max(0, comments.length - includedCount),
    characterCount: currentLength,
    truncated: includedCount < comments.length
  };
}

export function toPayload({ sourceUrl, comments, platform = "facebook" }) {
  return {
    schemaVersion: SCHEMA_VERSION,
    source: {
      platform,
      postUrl: sourceUrl,
      collectedAt: new Date().toISOString()
    },
    comments: comments.map((comment, index) => ({
      id: comment.id || `local-${index + 1}`,
      authorName: comment.authorName || "Unknown",
      text: comment.text || "",
      publishedAt: comment.publishedAt || null,
      likeCount: typeof comment.likeCount === "number" ? comment.likeCount : null,
      replyToCommentId: comment.replyToCommentId || null,
      permalink: comment.permalink || null,
      metadata: comment.metadata || {}
    })),
    metadata: {
      extractor: "commentbridge-content-script",
      extractedCount: comments.length
    }
  };
}

export function buildClipboardText(payload) {
  return buildBoundedPlainText(payload.comments).text;
}
