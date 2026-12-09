import type { EditableElement } from '@/utils/types'
import { replaceEditableRange } from '@/utils/newlineRules'
import { t } from '@/utils/i18n'

const PROMPT_TRIGGER = '/p'
const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

type EditableDomElement = HTMLInputElement | HTMLTextAreaElement | HTMLElement

const isElementNode = (target: EventTarget | null): target is Element =>
  target instanceof Element

export const isTextInputElement = (
  target: EventTarget | null
): target is HTMLInputElement | HTMLTextAreaElement => {
  if (target instanceof HTMLTextAreaElement) {
    return true
  }

  if (!(target instanceof HTMLInputElement)) {
    return false
  }

  return !NON_TEXT_INPUT_TYPES.has(target.type)
}

export const isContentEditableTarget = (
  target: EventTarget | null
): target is HTMLElement => {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  const contentEditable = target.getAttribute('contenteditable')
  return Boolean(target.isContentEditable) || (
    contentEditable !== null &&
    contentEditable.toLowerCase() !== 'false'
  )
}

export const findEditableElement = (
  target: EventTarget | null
): EditableDomElement | null => {
  if (isTextInputElement(target) || isContentEditableTarget(target)) {
    return target
  }

  const startElement = isElementNode(target)
    ? target
    : target instanceof Node
      ? target.parentElement
      : null

  const editable = startElement?.closest('input, textarea, [contenteditable]') ?? null
  if (isTextInputElement(editable) || isContentEditableTarget(editable)) {
    return editable
  }

  return null
}

export const getActiveEditableElement = (): EditableDomElement | null => {
  let activeElement: Element | null = document.activeElement

  while (activeElement?.shadowRoot?.activeElement) {
    activeElement = activeElement.shadowRoot.activeElement
  }

  return findEditableElement(activeElement)
}

const setContentEditableValue = (element: HTMLElement, value: string): void => {
  element.textContent = value
  const inputEvent = new InputEvent('input', { bubbles: true })
  element.dispatchEvent(inputEvent)
}

const getTextOffset = (
  root: HTMLElement,
  container: Node,
  offset: number
): number => {
  const range = document.createRange()
  range.selectNodeContents(root)
  range.setEnd(container, offset)
  return range.toString().length
}

const getTextPosition = (
  root: HTMLElement,
  offset: number,
  preferNextNode = false
): { node: Node; offset: number } => {
  const normalizedOffset = Math.max(0, Math.min(offset, root.textContent?.length || 0))
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let currentOffset = 0
  let node = walker.nextNode()

  while (node) {
    const textLength = node.textContent?.length || 0
    const end = currentOffset + textLength
    if (end > normalizedOffset || (end === normalizedOffset && !preferNextNode)) {
      return {
        node,
        offset: normalizedOffset - currentOffset,
      }
    }
    currentOffset += textLength
    node = walker.nextNode()
  }

  const textNode = document.createTextNode('')
  root.appendChild(textNode)
  return { node: textNode, offset: 0 }
}

const setContentEditableSelection = (
  element: HTMLElement,
  start: number,
  end: number
): void => {
  const selection = window.getSelection()
  if (!selection) {
    return
  }

  const range = document.createRange()
  const startPosition = getTextPosition(element, start)
  const endPosition = getTextPosition(element, end)

  range.setStart(startPosition.node, startPosition.offset)
  range.setEnd(endPosition.node, endPosition.offset)
  selection.removeAllRanges()
  selection.addRange(range)
}

export const createEditableAdapter = (
  element: EditableDomElement
): EditableElement => {
  if (isTextInputElement(element)) {
    let currentSelectionStart = element.selectionStart ?? element.value.length
    let currentSelectionEnd = element.selectionEnd ?? currentSelectionStart

    return {
      get value(): string {
        return element.value
      },
      set value(newValue: string) {
        element.value = newValue
      },
      get selectionStart(): number {
        return currentSelectionStart
      },
      get selectionEnd(): number {
        return currentSelectionEnd
      },
      focus(): void {
        element.focus()
      },
      setSelectionRange(start: number, end: number): void {
        currentSelectionStart = start
        currentSelectionEnd = end
        element.setSelectionRange(start, end)
      },
      dispatchEvent(event: Event): boolean {
        return element.dispatchEvent(event)
      },
    }
  }

  const selection = window.getSelection()
  const selected = selection?.rangeCount ? selection.getRangeAt(0) : null
  const insertionRange = document.createRange()
  insertionRange.selectNodeContents(element)
  if (selected && element.contains(selected.startContainer)) {
    insertionRange.setEnd(selected.startContainer, selected.startOffset)
  }
  insertionRange.collapse(false)
  let currentSelectionStart = getTextOffset(element, insertionRange.startContainer, insertionRange.startOffset)
  let currentSelectionEnd = currentSelectionStart

  return {
    _element: element,
    insertionRange,
    get value(): string {
      return element.textContent || ''
    },
    set value(newValue: string) {
      setContentEditableValue(element, newValue)
    },
    get selectionStart(): number {
      return currentSelectionStart
    },
    get selectionEnd(): number {
      return currentSelectionEnd
    },
    focus(): void {
      element.focus()
    },
    setSelectionRange(start: number, end: number): void {
      currentSelectionStart = start
      currentSelectionEnd = end
      setContentEditableSelection(element, start, end)
    },
    dispatchEvent(event: Event): boolean {
      return element.dispatchEvent(event)
    },
  }
}

export const getSelectedText = (): string => {
  const editableElement = getActiveEditableElement()

  if (isTextInputElement(editableElement)) {
    const start = editableElement.selectionStart ?? 0
    const end = editableElement.selectionEnd ?? start
    return editableElement.value.slice(start, end)
  }

  return window.getSelection()?.toString() || ''
}

const findTriggerIndex = (value: string, cursor: number): number =>
  value.slice(0, cursor).toLowerCase().endsWith(PROMPT_TRIGGER)
    ? cursor - PROMPT_TRIGGER.length
    : value.toLowerCase().lastIndexOf(PROMPT_TRIGGER)

export const buildPromptInsertion = (
  value: string,
  cursorPosition: number,
  content: string,
  options: { removePromptTrigger?: boolean } = {}
): { value: string; cursorPosition: number } => {
  const normalizedCursor = Math.max(0, Math.min(cursorPosition, value.length))
  const textBeforeCursor = value.slice(0, normalizedCursor)
  const textAfterCursor = value.slice(normalizedCursor)

  if (options.removePromptTrigger) {
    const triggerIndex = findTriggerIndex(value, normalizedCursor)

    if (triggerIndex >= 0) {
      const textBeforeTrigger = value.slice(0, triggerIndex)
      const textAfterTrigger = value.slice(triggerIndex + PROMPT_TRIGGER.length)

      return {
        value: textBeforeTrigger + content + textAfterTrigger,
        cursorPosition: textBeforeTrigger.length + content.length,
      }
    }
  }

  return {
    value: textBeforeCursor + content + textAfterCursor,
    cursorPosition: textBeforeCursor.length + content.length,
  }
}

/**
 * 将处理后的内容插入到目标可编辑元素中。
 * 同时支持标准 input/textarea 与 contenteditable，供选择器与侧边栏插入共用。
 */
export const insertContentIntoEditable = (
  targetElement: EditableElement,
  content: string,
  options: { removePromptTrigger?: boolean } = {}
): void => {
  const { removePromptTrigger = false } = options

  // 检查是否为自定义适配器（contenteditable 元素）
  const editableElement = targetElement._element

  if (editableElement) {
    try {
      const range = targetElement.insertionRange?.cloneRange() ?? document.createRange()
      if (!editableElement.contains(range.startContainer)) {
        range.selectNodeContents(editableElement)
        range.collapse(false)
      }
      if (removePromptTrigger) {
        const value = editableElement.textContent || ''
        const cursor = getTextOffset(editableElement, range.startContainer, range.startOffset)
        const index = findTriggerIndex(value, cursor)
        if (index >= 0) {
          const start = getTextPosition(editableElement, index, true)
          const end = getTextPosition(editableElement, index + PROMPT_TRIGGER.length)
          range.setStart(start.node, start.offset)
          range.setEnd(end.node, end.offset)
        }
      }
      replaceEditableRange(editableElement, range, content)
    } catch (error) {
      console.error(t('errorProcessingContentEditable'), error)
    }
    return
  }

  // 标准输入框处理逻辑
  const cursorPosition = targetElement.selectionStart ?? targetElement.value.length
  const insertion = buildPromptInsertion(targetElement.value, cursorPosition, content, {
    removePromptTrigger,
  })
  targetElement.value = insertion.value

  // 设置光标位置
  if (targetElement.setSelectionRange) {
    targetElement.setSelectionRange(insertion.cursorPosition, insertion.cursorPosition)
  }
  targetElement.focus()

  // 触发 input 事件
  try {
    const inputEvent = new InputEvent('input', {
      bubbles: true,
      inputType: 'insertFromPaste',
      data: content,
    })
    targetElement.dispatchEvent(inputEvent)
  } catch (error) {
    console.warn(t('cannotTriggerInputEvent'), error)
  }
}

export type ContentApplyMode = 'overwrite' | 'append'

export const buildAppliedContent = (
  currentValue: string,
  content: string,
  mode: ContentApplyMode
): string => {
  if (mode === 'overwrite' || !currentValue) {
    return content
  }

  const separator = currentValue.endsWith('\n') ? '' : '\n'
  return `${currentValue}${separator}${content}`
}

/**
 * 按覆盖/追加模式将内容写入可编辑元素（供快捷注入使用）。
 */
export const applyContentToEditable = (
  targetElement: EditableElement,
  content: string,
  mode: ContentApplyMode = 'overwrite'
): void => {
  const editableElement = targetElement._element

  if (editableElement) {
    try {
      const range = document.createRange()
      range.selectNodeContents(editableElement)
      let insertion = content
      if (mode === 'append') {
        const existing = editableElement.innerText ?? targetElement.value
        range.collapse(false)
        // Place the caret before a trailing placeholder in the last paragraph.
        let last = editableElement.lastChild
        while (last?.lastChild) last = last.lastChild
        if (last instanceof HTMLBRElement) range.setStartBefore(last)
        range.collapse(true)
        if (existing.trimEnd() || targetElement.value) {
          insertion = existing.endsWith('\n') ? content : '\n' + content
        }
      }
      replaceEditableRange(editableElement, range, insertion)
    } catch (error) {
      console.error(t('errorProcessingContentEditable'), error)
    }
    return
  }

  const nextValue = buildAppliedContent(targetElement.value, content, mode)
  targetElement.value = nextValue

  if (targetElement.setSelectionRange) {
    targetElement.setSelectionRange(nextValue.length, nextValue.length)
  }
  targetElement.focus()

  try {
    const inputEvent = new InputEvent('input', {
      bubbles: true,
      inputType: 'insertFromPaste',
      data: content,
    })
    targetElement.dispatchEvent(inputEvent)
  } catch (error) {
    console.warn(t('cannotTriggerInputEvent'), error)
  }
}
