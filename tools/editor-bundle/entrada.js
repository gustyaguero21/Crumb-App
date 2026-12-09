// Todo lo que usa el editor de Crumb, en un solo archivo (vendor/editor.js).
export { Editor, generateHTML } from '@tiptap/core';
export { default as StarterKit } from '@tiptap/starter-kit';
export { default as Collaboration } from '@tiptap/extension-collaboration';
export { default as Placeholder } from '@tiptap/extension-placeholder';
export { default as TextAlign } from '@tiptap/extension-text-align';
export { default as Underline } from '@tiptap/extension-underline';
export { default as Highlight } from '@tiptap/extension-highlight';
export { yXmlFragmentToProsemirrorJSON } from 'y-prosemirror';
import * as Y from 'yjs';
export { Y };
