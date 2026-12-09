export type NewlineStrategy = "text" | "br" | "lexical";

type Rule = { pattern: RegExp; strategy: NewlineStrategy };

/**
 * 对于 ChatGPT 网页使用 br 换行
 * 对于 Kimi 网页使用 lexical 策略
 *
 * fix: https://github.com/wenyuanw/quick-prompt/issues/42
 */
const RULES: Rule[] = [
  { pattern: /chatgpt\.com/i, strategy: "br" },
  { pattern: /kimi\.com/i, strategy: "lexical" },
];

export function getNewlineStrategy(url: string): NewlineStrategy {
  const rule = RULES.find((r) => r.pattern.test(url));
  return rule ? rule.strategy : "text";
}

/**
 * 检测是否为富文本编辑器（需要特殊处理的编辑器）
 * 包括：Lexical、ProseMirror、Slate 等
 */
export function isRichTextEditor(el: HTMLElement): boolean {
  // 检测 Lexical 编辑器
  if (el.getAttribute('data-lexical-editor') === 'true') {
    return true;
  }

  // 检测 ProseMirror 编辑器
  if (el.classList.contains('ProseMirror')) {
    return true;
  }

  // 检测 Slate 编辑器
  if (el.getAttribute('data-slate-editor') === 'true') {
    return true;
  }

  // 检测其他可能的富文本编辑器特征
  // 如果元素有 role="textbox" 且包含复杂的 DOM 结构，可能是富文本编辑器
  if (el.getAttribute('role') === 'textbox' && el.children.length > 0) {
    return true;
  }

  return false;
}

// Keep the browser's insertion point. Reconstructing it from textContent
// loses line breaks represented by <br> or editor-managed paragraphs.
export function replaceEditableRange(el: HTMLElement, range: Range, text: string): void {
  el.focus();
  const selection = window.getSelection();
  if (!selection) return;
  selection.removeAllRanges();
  selection.addRange(range);

  const input = { bubbles: true, inputType: "insertFromPaste", data: text };
  if (!el.dispatchEvent(new InputEvent("beforeinput", { ...input, cancelable: true }))) return;

  const strategy = getNewlineStrategy(window.location.href);
  if (strategy !== "br" || isRichTextEditor(el)) {
    // Native editing also updates the document model of rich text editors.
    if (document.execCommand?.("insertText", false, text)) return;
  }

  range.deleteContents();
  const fragment = document.createDocumentFragment();
  for (const [index, line] of text.split("\n").entries()) {
    if (index > 0) fragment.append(document.createElement("br"));
    if (line) fragment.append(document.createTextNode(line));
  }
  const lastNode = fragment.lastChild;
  if (lastNode) {
    range.insertNode(fragment);
    range.setStartAfter(lastNode);
    range.collapse(true);
    if (lastNode instanceof HTMLBRElement) {
      const tail = range.cloneRange();
      tail.setEnd(el, el.childNodes.length);
      // A terminal <br> needs an empty line for the caret to sit on.
      const rest = tail.cloneContents();
      if (!rest.textContent && !rest.querySelector("br, img")) {
        lastNode.after(document.createElement("br"));
      }
    }
  }
  selection.removeAllRanges();
  selection.addRange(range);
  el.dispatchEvent(new InputEvent("input", input));
}
