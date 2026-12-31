/** 通用基础组件的共享类型（单文件组件 `<script setup>` 不做类型导出） */
export interface RowItem {
  label: string;
  value: string;
  tone?: 'default' | 'dim' | 'green' | 'amber' | 'red';
  icon?: string;
}

export interface SheetSegOption {
  value: string;
  label: string;
}

export interface SheetField {
  id: string;
  label: string;
  value: string;
  inputmode?: 'decimal' | 'numeric' | 'text';
  placeholder?: string;
  /** 提供 options 时渲染为 BaseSeg 选择器（值为 option.value 字符串），否则渲染为文本输入框 */
  options?: ReadonlyArray<SheetSegOption>;
}
