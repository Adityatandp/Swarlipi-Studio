/**
 * Safe DOM & SVG builder helpers.
 * Strictly avoids innerHTML / outerHTML / insertAdjacentHTML / document.write.
 */

export type DomChild = Node | string | number | false | null | undefined;

export type EventHandlerMap = {
  [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void;
};

export interface ElOptions<K extends keyof HTMLElementTagNameMap> {
  className?: string;
  id?: string;
  text?: string;
  title?: string;
  type?: string;
  role?: string;
  tabIndex?: number;
  disabled?: boolean;
  hidden?: boolean;
  value?: string;
  placeholder?: string;
  checked?: boolean;
  htmlFor?: string;
  lang?: string;
  attrs?: Readonly<Record<string, string | number | boolean | null | undefined>>;
  dataset?: Readonly<Record<string, string | undefined>>;
  style?: Partial<CSSStyleDeclaration>;
  on?: Partial<Record<string, EventListener>>;
  children?: readonly DomChild[];
  ref?: (element: HTMLElementTagNameMap[K]) => void;
}

export const SVG_NS = 'http://www.w3.org/2000/svg';

/** Create a plain text node safely. */
export function text(content: string | number): Text {
  return document.createTextNode(String(content));
}

/** Append mixed DOM nodes and primitive strings while skipping falsy placeholders. */
export function appendChildren(parent: Node, children: readonly DomChild[] | undefined): void {
  if (!children) {
    return;
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    if (typeof child === 'string' || typeof child === 'number') {
      parent.appendChild(document.createTextNode(String(child)));
    } else {
      parent.appendChild(child);
    }
  }
}

/** Remove all child nodes safely. */
export function clearNode(node: Node): void {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

/** Create an HTML element with typed attributes, dataset, listeners, and safe children. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElOptions<K> = {},
  ...restChildren: DomChild[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);

  if (options.className !== undefined) {
    node.className = options.className;
  }
  if (options.id !== undefined) {
    node.id = options.id;
  }
  if (options.title !== undefined) {
    node.title = options.title;
  }
  if (options.role !== undefined) {
    node.setAttribute('role', options.role);
  }
  if (options.tabIndex !== undefined) {
    node.tabIndex = options.tabIndex;
  }
  if (options.hidden !== undefined) {
    node.hidden = options.hidden;
  }
  if (options.lang !== undefined) {
    node.lang = options.lang;
  }
  if (options.type !== undefined && 'type' in node) {
    (node as HTMLButtonElement | HTMLInputElement).type = options.type;
  }
  if (options.attrs) {
    for (const [key, val] of Object.entries(options.attrs)) {
      if (val === null || val === undefined || val === false) {
        continue;
      }
      node.setAttribute(key, val === true ? '' : String(val));
    }
  }
  if (options.disabled !== undefined && 'disabled' in node) {
    (node as HTMLButtonElement | HTMLInputElement | HTMLSelectElement).disabled = options.disabled;
  }
  if (options.value !== undefined && 'value' in node) {
    (node as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value = options.value;
  }
  if (options.placeholder !== undefined && 'placeholder' in node) {
    (node as HTMLInputElement | HTMLTextAreaElement).placeholder = options.placeholder;
  }
  if (options.checked !== undefined && 'checked' in node) {
    (node as HTMLInputElement).checked = options.checked;
  }
  if (options.htmlFor !== undefined && node instanceof HTMLLabelElement) {
    node.htmlFor = options.htmlFor;
  }

  if (options.dataset) {
    for (const [key, val] of Object.entries(options.dataset)) {
      if (val !== undefined) {
        node.dataset[key] = val;
      }
    }
  }

  if (options.style) {
    Object.assign(node.style, options.style);
  }

  if (options.on) {
    for (const [eventName, handler] of Object.entries(options.on)) {
      if (handler) {
        node.addEventListener(eventName, handler);
      }
    }
  }

  if (options.text !== undefined) {
    node.textContent = options.text;
  }

  appendChildren(node, options.children);
  if (restChildren.length > 0) {
    appendChildren(node, restChildren);
  }

  options.ref?.(node);
  return node;
}

/** Create an SVG element safely using `document.createElementNS`. */
export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Readonly<Record<string, string | number | undefined>> = {},
  children: readonly (SVGElement | Text | false | null | undefined)[] = [],
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val !== undefined) {
      node.setAttribute(key, String(val));
    }
  }
  for (const child of children) {
    if (child) {
      node.appendChild(child);
    }
  }
  return node;
}
