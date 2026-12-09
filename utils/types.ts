/**
 * 分类数据结构
 */
export interface Category {
  id: string;
  name: string;
  description?: string;
  color?: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Prompt 附件元数据
 */
export interface PromptAttachment {
  id: string;
  name: string;
  type: string;
  size: number;
  relativePath: string;
  createdAt: string;
  thumbnailDataUrl?: string;
}

/**
 * Prompt 数据结构
 */
export interface PromptItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  enabled: boolean;
  categoryId: string;
  pinned?: boolean; // 置顶字段
  notionPageId?: string;
  notes?: string; // 备注字段
  createdAt?: string; // 创建时间（ISO 字符串）
  lastModified?: string; // 最后修改时间（ISO 字符串）
  sortOrder?: number; // 排序字段，用于拖拽排序
  promptSourceUrl?: string; // 提示词来源 URL
  promptSourcePreviewDataUrl?: string; // 提示词来源 URL 预览图 data URL
  attachments?: PromptAttachment[];
}

export interface PromptItemWithVariables extends PromptItem {
  /**
   * 解析出的变量，不持久化保存
   */
  _variables?: string[];
}

// 自定义接口，用于统一处理不同类型的文本输入元素
export interface EditableElement {
  _element?: HTMLElement;
  insertionRange?: Range;
  value: string;
  selectionStart?: number | null;
  selectionEnd?: number | null;
  focus(): void;
  setSelectionRange?(start: number, end: number): void;
  dispatchEvent(event: Event): boolean;
}
