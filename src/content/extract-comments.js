function normalizeWhitespace(value) {
  return (value || "").replace(/\s+/g, " ").trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const EXPAND_PATTERNS = [
  /view more replies/i,
  /view previous replies/i,
  /view \d+ replies/i,
  /view all \d+ replies/i,
  /\d+\s+repl(y|ies)/i,
  /see more replies/i,
  /see more comments/i,
  /show more comments/i,
  /show previous comments/i,
  /show previous replies/i,
  /show more/i,
  /visa fler svar/i,
  /visa \d+ svar/i,
  /visa alla \d+ svar/i,
  /\d+\s+svar/i,
  /visa tidigare svar/i,
  /visa fler kommentarer/i,
  /visa tidigare kommentarer/i,
  /visa alla svar/i,
  /visa mer/i
];

const IGNORE_TEXT_PATTERNS = [
  /^like$/i,
  /^gilla$/i,
  /^reply$/i,
  /^svara$/i,
  /^share$/i,
  /^dela$/i,
  /^follow$/i
];

const COMMENT_SIGNAL_PATTERNS = [/\bsvara\b/i, /\breply\b/i, /\bgilla\b/i, /\blike\b/i];

const SORT_TRIGGER_PATTERNS = [/most relevant/i, /mest relevant/i];
const SORT_ALL_PATTERNS = [/all comments/i, /alla kommentarer/i];

const COMMENT_ROOT_SELECTORS = [
  '[aria-label*="Comment" i]',
  '[aria-label*="Kommentar" i]',
  '[role="article"]'
];

function isVisible(element) {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function isLikelyInteractive(element) {
  if (!(element instanceof HTMLElement)) {
    return false;
  }

  const role = (element.getAttribute("role") || "").toLowerCase();
  if (role.includes("button") || role.includes("menuitem")) {
    return true;
  }

  if (element.tagName === "BUTTON" || element.tagName === "A") {
    return true;
  }

  if (element.tabIndex >= 0 || typeof element.onclick === "function") {
    return true;
  }

  const computed = window.getComputedStyle(element);
  return computed.cursor === "pointer";
}

function isScrollable(element) {
  if (!(element instanceof HTMLElement)) {
    return false;
  }

  const style = window.getComputedStyle(element);
  const overflowY = style.overflowY;
  const canScroll = overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay";

  return canScroll && element.scrollHeight - element.clientHeight > 120;
}

function findBestCommentsScroller() {
  const allElements = Array.from(document.querySelectorAll("*")).filter((node) => isScrollable(node));
  let best = null;
  let bestScore = -1;

  allElements.forEach((element) => {
    const score =
      element.querySelectorAll('[data-ad-comet-preview="message"], [aria-label*="Comment" i], [aria-label*="Kommentar" i]').length;

    if (score > bestScore) {
      best = element;
      bestScore = score;
    }
  });

  return best;
}

function hasCommentSignals(container) {
  const containerText = normalizeWhitespace(container.innerText || container.textContent || "");
  if (!containerText) {
    return false;
  }

  if (containerText.length > 4500) {
    return false;
  }

  const hasActionWords = COMMENT_SIGNAL_PATTERNS.some((pattern) => pattern.test(containerText));
  const hasAuthorLikeElement = Boolean(
    container.querySelector(
      'h3 a, h2 a, a[role="link"] span, a[role="link"][href*="facebook.com"], strong, strong span'
    )
  );
  const hasTimeLikeElement = Boolean(
    container.querySelector('a[href*="comment_id"], a[aria-label*="tim" i], a[aria-label*="hour" i], a[aria-label*="min" i]')
  );
  const hasReplyComposer = Boolean(
    container.querySelector('[aria-label*="reply" i], [aria-label*="svara" i], input[aria-label*="reply" i]')
  );

  // Some Facebook variants hide author/link wrappers until interaction,
  // so do not require author markers when other strong comment signals exist.
  if (hasAuthorLikeElement) {
    return hasTimeLikeElement || hasActionWords || hasReplyComposer;
  }

  return hasTimeLikeElement && (hasActionWords || hasReplyComposer);
}

function parseDisplayedCommentCount() {
  const sortNode = getVisibleClickableNodes().find((node) => {
    const text = normalizeWhitespace(node.innerText || node.textContent || "");
    return SORT_TRIGGER_PATTERNS.some((pattern) => pattern.test(text)) || SORT_ALL_PATTERNS.some((pattern) => pattern.test(text));
  });

  // Prefer a local counter near the current post's comment sorting control.
  if (sortNode instanceof HTMLElement) {
    let cursor = sortNode;
    for (let i = 0; i < 7 && cursor; i += 1) {
      const parent = cursor.parentElement;
      if (!parent) {
        break;
      }

      const siblingCandidates = [parent.previousElementSibling, parent, parent.parentElement?.previousElementSibling].filter(Boolean);

      for (const candidate of siblingCandidates) {
        if (!(candidate instanceof HTMLElement)) {
          continue;
        }

        const text = normalizeWhitespace(candidate.innerText || candidate.textContent || "");
        if (!text) {
          continue;
        }

        const simpleNumbers = Array.from(text.matchAll(/(?:^|\s)(\d{1,4})(?:\s|$)/g)).map((m) => Number(m[1]));

        const localCommentMatch = text.match(/(\d{1,4})\s*(?:comments|kommentarer|replies|svar)\b/i);
        if (localCommentMatch) {
          const parsed = Number(localCommentMatch[1]);
          if (Number.isFinite(parsed) && parsed >= 2) {
            return parsed;
          }
        }

        // Fallback: reaction bars often contain likes/comments/shares where comments is second number,
        // but ignore tiny values that are commonly false matches from nearby widgets.
        if (simpleNumbers.length >= 2) {
          const commentCount = simpleNumbers[1];
          if (Number.isFinite(commentCount) && commentCount >= 10) {
            return commentCount;
          }
        }
      }

      cursor = parent;
    }
  }

  const candidates = [];

  const text = normalizeWhitespace(document.body.innerText || "");
  if (text) {
    const match = text.match(/(?:\b|\s)(\d{1,4})\s+(?:comments|kommentarer)\b/i);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > 0) {
        candidates.push(parsed);
      }
    }
  }

  const labelNodes = Array.from(document.querySelectorAll("[aria-label], [title]"));
  labelNodes.forEach((node) => {
    if (!(node instanceof HTMLElement)) {
      return;
    }

    const label = normalizeWhitespace(node.getAttribute("aria-label") || node.getAttribute("title") || "");
    if (!label) {
      return;
    }

    const match = label.match(/(\d{1,4})\s+(?:comments|kommentarer)\b/i);
    if (!match) {
      return;
    }

    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) {
      candidates.push(parsed);
    }
  });

  if (candidates.length === 0) {
    return null;
  }

  const unique = Array.from(new Set(candidates)).filter((value) => value >= 10 && value <= 5000);
  if (unique.length === 0) {
    return null;
  }

  // Be conservative when only global page matches are available.
  return Math.min(...unique);
}

function getVisibleClickableNodes() {
  return Array.from(
    document.querySelectorAll("button, [role='button'], [role='menuitem'], a[role='button'], a")
  ).filter((node) => node instanceof HTMLElement && isVisible(node));
}

async function switchToAllCommentsIfPossible() {
  const clickableNodes = getVisibleClickableNodes();
  const sortTrigger = clickableNodes.find((node) => {
    const text = normalizeWhitespace(node.innerText || node.textContent || "");
    return SORT_TRIGGER_PATTERNS.some((pattern) => pattern.test(text));
  });

  if (!sortTrigger) {
    return false;
  }

  sortTrigger.click();
  await sleep(250);

  const menuNodes = getVisibleClickableNodes();
  const allCommentsOption = menuNodes.find((node) => {
    const text = normalizeWhitespace(node.innerText || node.textContent || "");
    return SORT_ALL_PATTERNS.some((pattern) => pattern.test(text));
  });

  if (!allCommentsOption) {
    return false;
  }

  allCommentsOption.click();
  await sleep(450);
  return true;
}

function scrollCommentsArea(scroller, delta) {
  if (scroller && typeof scroller.scrollBy === "function") {
    scroller.scrollBy({ top: delta, behavior: "auto" });
    return;
  }

  window.scrollBy({ top: delta, behavior: "auto" });
}

async function primeCommentLoading(scroller) {
  // Prime lazy-loaded threads so first extraction pass includes more comments.
  scrollCommentsArea(scroller, 900);
  await sleep(450);
  scrollCommentsArea(scroller, 1200);
  await sleep(550);
  scrollCommentsArea(scroller, -400);
  await sleep(250);
}

function getNodePath(node, maxDepth = 5) {
  const parts = [];
  let current = node;
  let depth = 0;

  while (current instanceof HTMLElement && depth < maxDepth) {
    const tag = current.tagName.toLowerCase();
    let index = 1;
    let sibling = current;

    while ((sibling = sibling.previousElementSibling)) {
      if (sibling.tagName === current.tagName) {
        index += 1;
      }
    }

    parts.unshift(`${tag}:${index}`);
    current = current.parentElement;
    depth += 1;
  }

  return parts.join(">");
}

function getContainerFingerprint(container, authorName, publishedAt, permalink) {
  if (permalink) {
    return `permalink:${permalink}`;
  }

  return [
    "container",
    getNodePath(container, 6),
    (authorName || "").toLowerCase(),
    (publishedAt || "").toLowerCase()
  ].join("|");
}

function getExpandableCandidates() {
  const selector = "button, a, div, span";
  const nodes = Array.from(document.querySelectorAll(selector));
  const candidates = new Set();

  nodes.forEach((node) => {
    if (!(node instanceof HTMLElement) || !isVisible(node)) {
      return;
    }

    const text = normalizeWhitespace(
      node.innerText || node.textContent || node.getAttribute("aria-label") || ""
    );

    if (!text || text.length > 120) {
      return;
    }

    if (IGNORE_TEXT_PATTERNS.some((pattern) => pattern.test(text))) {
      return;
    }

    if (!EXPAND_PATTERNS.some((pattern) => pattern.test(text))) {
      return;
    }

    const clickable =
      node.closest("button, a[role='button'], div[role='button'], span[role='button'], [role='menuitem']") ||
      node.closest("a") ||
      node;

    if (!(clickable instanceof HTMLElement) || !isVisible(clickable)) {
      return;
    }

    if (clickable.getAttribute("aria-disabled") === "true") {
      return;
    }

    candidates.add(clickable);
  });

  return Array.from(candidates);
}

function clickElementRobust(element) {
  element.click();

  const eventInit = { bubbles: true, cancelable: true, view: window };
  element.dispatchEvent(new MouseEvent("mousedown", eventInit));
  element.dispatchEvent(new MouseEvent("mouseup", eventInit));
  element.dispatchEvent(new MouseEvent("click", eventInit));
}

async function expandVisibleThreads(maxRounds = 10, maxClicksPerRound = 60) {
  let totalClicks = 0;
  const clickedNodes = new WeakSet();

  for (let round = 0; round < maxRounds; round += 1) {
    const candidates = getExpandableCandidates();
    let clickedThisRound = 0;

    for (const node of candidates) {
      if (clickedThisRound >= maxClicksPerRound) {
        break;
      }

      if (clickedNodes.has(node)) {
        continue;
      }

      const clickChain = [node, node.parentElement, node.parentElement?.parentElement].filter(Boolean);
      let wasClicked = false;

      for (const candidate of clickChain) {
        if (!(candidate instanceof HTMLElement) || !isVisible(candidate)) {
          continue;
        }

        clickElementRobust(candidate);
        wasClicked = true;
        break;
      }

      if (!wasClicked) {
        continue;
      }

      clickedNodes.add(node);
      clickedThisRound += 1;
      totalClicks += 1;
      await sleep(140);
    }

    if (clickedThisRound === 0) {
      break;
    }

    window.scrollBy({ top: 900, behavior: "auto" });
    await sleep(700);
  }

  return totalClicks;
}

async function deepenLoadedComments(maxPasses = 20) {
  let expandedTotal = 0;
  let bestCount = 0;
  let stablePasses = 0;
  const scroller = findBestCommentsScroller();
  const targetCount = parseDisplayedCommentCount();

  await primeCommentLoading(scroller);

  for (let pass = 0; pass < maxPasses; pass += 1) {
    expandedTotal += await expandVisibleThreads(6, 70);

    scrollCommentsArea(scroller, 1200);
    await sleep(700);

    // Small reverse scroll helps hydrate comment blocks around viewport boundaries.
    scrollCommentsArea(scroller, -300);
    await sleep(220);

    const currentCount = extractComments().length;
    if (currentCount <= bestCount) {
      stablePasses += 1;
    } else {
      bestCount = currentCount;
      stablePasses = 0;
    }

    // Only trust targetCount as an early-stop signal when it looks reasonably sized.
    // Small/stale counters are common and can stop loading too early.
    if (targetCount && targetCount >= 80 && bestCount >= Math.floor(targetCount * 0.95)) {
      break;
    }

    if (stablePasses >= 8) {
      break;
    }
  }

  return expandedTotal;
}

function pickBestText(node) {
  const candidates = Array.from(
    node.querySelectorAll('[data-ad-comet-preview="message"], div[dir="auto"], span[dir="auto"]')
  )
    .map((el) => normalizeWhitespace(el.textContent))
    .filter(Boolean)
    .filter((value) => value.length >= 1)
    .filter((value) => value.length <= 1500)
    .filter((value) => !/^\d+[smhdw]$/i.test(value));

  if (candidates.length === 0) {
    return normalizeWhitespace(node.textContent);
  }

  return candidates.sort((a, b) => b.length - a.length)[0];
}

function getPossibleCommentNodes() {
  const selectors = [...COMMENT_ROOT_SELECTORS, '[aria-label="Comment"]'];

  const nodes = new Set();

  selectors.forEach((selector) => {
    document.querySelectorAll(selector).forEach((node) => {
      if (node instanceof HTMLElement) {
        nodes.add(node);
      }
    });
  });

  return Array.from(nodes);
}

function extractFromNode(node, index) {
  if (!hasCommentSignals(node)) {
    return null;
  }

  const textNode = pickBestText(node);
  const authorNode = node.querySelector('a[role="link"] span, h3 span');
  const permalinkNode = node.querySelector('a[href*="/posts/"], a[href*="/permalink/"]');
  const timeNode = node.querySelector('a[aria-label][href*="comment_id"], a[href*="comment_id"]');

  const text = normalizeWhitespace(textNode);
  const authorName = normalizeWhitespace(authorNode ? authorNode.textContent : "");
  const permalink = permalinkNode ? permalinkNode.href : null;
  const publishedAt = timeNode ? timeNode.getAttribute("aria-label") : null;
  const containerFingerprint = getContainerFingerprint(node, authorName, publishedAt, permalink);

  if (!text || text.length < 1 || text.length > 1200) {
    return null;
  }

  return {
    id: `fb-${index + 1}`,
    authorName: authorName || "Unknown",
    text,
    publishedAt,
    permalink,
    metadata: {
      containerFingerprint
    }
  };
}

function getLikelyMessageNodes() {
  const nodes = new Set();
  const selectors = ['[data-ad-comet-preview="message"]', 'div[dir="auto"]', 'span[dir="auto"]'];

  selectors.forEach((selector) => {
    document.querySelectorAll(selector).forEach((node) => {
      if (!(node instanceof HTMLElement)) {
        return;
      }

      const container =
        node.closest('[aria-label*="Comment" i]') ||
        node.closest('[aria-label*="Kommentar" i]') ||
        node.closest("li") ||
        node.parentElement;

      if (!(container instanceof HTMLElement)) {
        return;
      }

      if (!hasCommentSignals(container)) {
        return;
      }

      const text = normalizeWhitespace(node.textContent);
      if (!text || text.length < 1 || text.length > 1200) {
        return;
      }

      nodes.add(node);
    });
  });

  return Array.from(nodes);
}

function extractFromMessageNode(node, index) {
  const text = normalizeWhitespace(node.textContent);

  if (!text || text.length < 1 || text.length > 1200) {
    return null;
  }

  const container =
    node.closest('[aria-label*="Comment" i]') ||
    node.closest('[aria-label*="Kommentar" i]') ||
    node.closest("li") ||
    node.parentElement;

  if (!container) {
    return null;
  }

  if (!hasCommentSignals(container)) {
    return null;
  }

  const authorNode = container.querySelector('h3 a[role="link"] span, a[role="link"] span, strong span');
  const permalinkNode = container.querySelector('a[href*="comment_id"], a[href*="/posts/"], a[href*="/permalink/"]');
  const timeNode = container.querySelector('a[aria-label][href*="comment_id"], a[href*="comment_id"], a[aria-label*="tim" i]');

  const authorName = normalizeWhitespace(authorNode ? authorNode.textContent : "");
  const permalink = permalinkNode ? permalinkNode.href : null;
  const publishedAt = timeNode ? timeNode.getAttribute("aria-label") : null;
  const containerFingerprint = getContainerFingerprint(container, authorName, publishedAt, permalink);

  const textHasConversationSignal = COMMENT_SIGNAL_PATTERNS.some((pattern) => pattern.test(text));

  if (!authorName && !permalink && !publishedAt && !textHasConversationSignal) {
    return null;
  }

  return {
    id: permalink ? `fb-${permalink}` : `fb-msg-${index + 1}`,
    authorName: authorName || "Unknown",
    text,
    publishedAt,
    permalink,
    metadata: {
      containerFingerprint
    }
  };
}

function extractComments() {
  const nodes = getPossibleCommentNodes();
  const fromContainers = nodes
    .map((node, index) => extractFromNode(node, index))
    .filter(Boolean);

  const messageNodes = getLikelyMessageNodes();
  const fromMessages = messageNodes
    .map((node, index) => extractFromMessageNode(node, index))
    .filter(Boolean);

  const rawComments = [...fromContainers, ...fromMessages];

  const seen = new Set();
  const deduped = [];

  rawComments.forEach((comment) => {
    const permalinkKey = (comment.permalink || "").trim();
    const containerFingerprint = comment.metadata?.containerFingerprint || "";
    const normalizedAuthor = (comment.authorName || "Unknown").toLowerCase();
    const normalizedText = (comment.text || "").toLowerCase();
    const normalizedTime = (comment.publishedAt || "").toLowerCase();

    let key = "";

    if (permalinkKey) {
      key = `permalink:${permalinkKey}`;
    } else if (normalizedTime) {
      key = ["time", normalizedAuthor, normalizedText, normalizedTime].join("|");
    } else if (containerFingerprint) {
      // Prefer structural identity when permalink/time are missing.
      // This avoids collapsing many legitimate short/similar comments into one.
      key = `container:${containerFingerprint}`;
    } else {
      key = ["text", normalizedAuthor, normalizedText].join("|");
    }

    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    deduped.push(comment);
  });

  return deduped;
}

function scoreComment(comment) {
  let score = 0;

  if (comment.permalink) {
    score += 5;
  }

  if (comment.publishedAt) {
    score += 3;
  }

  if (comment.authorName && comment.authorName !== "Unknown") {
    score += 2;
  }

  if (comment.metadata?.containerFingerprint) {
    score += 1;
  }

  const length = (comment.text || "").length;
  if (length >= 1 && length <= 500) {
    score += 1;
  }

  return score;
}

function alignWithDisplayedCount(comments) {
  const displayed = parseDisplayedCommentCount();

  // Tiny parsed counters are often unrelated page snippets, so avoid clipping to them.
  if (displayed && displayed < 10) {
    return comments;
  }

  if (!displayed || comments.length <= displayed) {
    return comments;
  }

  // If the visible counter is much lower than extracted raw comments,
  // it is often stale (e.g. collapsed or partially loaded thread count).
  // In that case, apply a much looser safety cap instead of clipping aggressively.
  if (displayed < 80 && comments.length >= displayed * 3) {
    const looseAllowed = Math.min(comments.length, Math.max(140, displayed * 8));
    const looseRanked = [...comments].sort((a, b) => scoreComment(b) - scoreComment(a));
    return looseRanked.slice(0, looseAllowed);
  }

  // Facebook counters can lag behind expanded threads.
  // Keep a cap, but allow adaptive headroom to avoid overly tight clipping.
  const headroom =
    displayed < 40
      ? Math.max(10, Math.round(displayed * 0.9))
      : Math.max(12, Math.round(displayed * 0.3));
  const allowed = displayed + headroom;

  if (comments.length <= allowed) {
    return comments;
  }

  const ranked = [...comments].sort((a, b) => scoreComment(b) - scoreComment(a));
  return ranked.slice(0, allowed);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "COMMENTBRIDGE_EXTRACT") {
    return;
  }

  (async () => {
    try {
      await switchToAllCommentsIfPossible();

      let expandedCount = 0;
      if (message.expandBeforeExtract) {
        try {
          expandedCount = await deepenLoadedComments();
        } catch (error) {
          console.error("CommentBridge: deepenLoadedComments failed", error);
          throw new Error(
            `deepenLoadedComments failed: ${error instanceof Error ? error.message : "Unknown error"}`
          );
        }
      }

      let comments;
      try {
        comments = alignWithDisplayedCount(extractComments());
      } catch (error) {
        console.error("CommentBridge: extractComments/align failed", error);
        throw new Error(
          `extractComments failed: ${error instanceof Error ? error.message : "Unknown error"}`
        );
      }

      sendResponse({
        ok: true,
        sourceUrl: window.location.href,
        comments,
        expandedCount
      });
    } catch (error) {
      const messageText = error instanceof Error ? error.message : "Unknown extraction error";
      const stackText = error instanceof Error && error.stack ? String(error.stack) : null;

      console.error("CommentBridge: extraction failed", error);
      sendResponse({
        ok: false,
        error: messageText,
        stack: stackText
      });
    }
  })();

  return true;
});
