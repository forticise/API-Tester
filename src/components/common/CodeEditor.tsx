import { useEffect, useRef } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  syntaxHighlighting,
  HighlightStyle,
  foldGutter,
  foldKeymap,
  bracketMatching,
  indentOnInput,
} from '@codemirror/language';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { json } from '@codemirror/lang-json';
import { html } from '@codemirror/lang-html';
import { xml } from '@codemirror/lang-xml';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { tags } from '@lezer/highlight';

export type EditorLanguage = 'json' | 'html' | 'xml' | 'javascript' | 'python' | 'text' | 'bash';

interface CodeEditorProps {
  value: string;
  onChange?: (value: string) => void;
  language?: EditorLanguage;
  readOnly?: boolean;
  darkMode?: boolean;
  fontSize?: number;
  wordWrap?: boolean;
  className?: string;
  placeholder?: string;
  ariaLabel?: string;
}

const darkHighlight = HighlightStyle.define([
  { tag: [tags.propertyName, tags.attributeName], color: '#7dd3fc' },
  { tag: [tags.string, tags.special(tags.string)], color: '#86efac' },
  { tag: [tags.number, tags.float, tags.integer], color: '#fcd34d' },
  { tag: [tags.bool, tags.atom], color: '#f9a8d4' },
  { tag: tags.null, color: '#94a3b8' },
  { tag: [tags.keyword, tags.operatorKeyword], color: '#60a5fa' },
  { tag: [tags.tagName], color: '#38bdf8' },
  { tag: [tags.comment], color: '#64748b', fontStyle: 'italic' },
  { tag: [tags.punctuation, tags.bracket], color: '#94a3b8' },
  { tag: [tags.function(tags.variableName)], color: '#c4b5fd' },
]);

const lightHighlight = HighlightStyle.define([
  { tag: [tags.propertyName, tags.attributeName], color: '#0369a1' },
  { tag: [tags.string, tags.special(tags.string)], color: '#15803d' },
  { tag: [tags.number, tags.float, tags.integer], color: '#b45309' },
  { tag: [tags.bool, tags.atom], color: '#be185d' },
  { tag: tags.null, color: '#64748b' },
  { tag: [tags.keyword, tags.operatorKeyword], color: '#1d4ed8' },
  { tag: [tags.tagName], color: '#0284c7' },
  { tag: [tags.comment], color: '#64748b', fontStyle: 'italic' },
  { tag: [tags.punctuation, tags.bracket], color: '#475569' },
  { tag: [tags.function(tags.variableName)], color: '#6d28d9' },
]);

function getLanguageExtension(lang: EditorLanguage) {
  switch (lang) {
    case 'json':
      return json();
    case 'html':
      return html();
    case 'xml':
      return xml();
    case 'javascript':
      return javascript();
    case 'python':
      return python();
    default:
      return [];
  }
}

export function CodeEditor({
  value,
  onChange,
  language = 'text',
  readOnly = false,
  darkMode = true,
  fontSize = 13,
  wordWrap = false,
  className = '',
  ariaLabel = 'Code editor',
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const compartmentsRef = useRef({
    lang: new Compartment(),
    theme: new Compartment(),
    wrap: new Compartment(),
    readOnly: new Compartment(),
  });

  useEffect(() => {
    if (!hostRef.current) return;
    const comps = compartmentsRef.current;

    const buildTheme = (dark: boolean, size: number) =>
      EditorView.theme(
        {
          '&': {
            fontSize: `${size}px`,
            color: dark ? '#e2e8f0' : '#0f172a',
            height: '100%',
          },
          '.cm-content': {
            caretColor: dark ? '#22d3ee' : '#2563eb',
            padding: '10px 0',
          },
          '.cm-gutters': {
            color: dark ? '#475569' : '#94a3b8',
            fontSize: `${Math.max(11, size - 1)}px`,
            minWidth: '38px',
          },
          '.cm-lineNumbers .cm-gutterElement': {
            padding: '0 8px 0 6px',
          },
          '.cm-foldGutter .cm-gutterElement': {
            padding: '0 4px',
          },
          '.cm-activeLine': {
            backgroundColor: dark ? 'rgba(30, 41, 59, 0.42)' : 'rgba(226, 232, 240, 0.45)',
          },
          '.cm-activeLineGutter': {
            backgroundColor: dark ? 'rgba(30, 41, 59, 0.55)' : 'rgba(226, 232, 240, 0.6)',
            color: dark ? '#94a3b8' : '#334155',
          },
          '.cm-matchingBracket': {
            backgroundColor: dark ? 'rgba(56, 189, 248, 0.25)' : 'rgba(37, 99, 235, 0.16)',
            color: dark ? '#e0f2fe' : '#1e3a8a',
          },
          '.cm-scroller': {
            overflow: 'auto',
          },
        },
        { dark }
      );

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        foldGutter(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        bracketMatching(),
        indentOnInput(),
        highlightSelectionMatches(),
        keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, ...searchKeymap, indentWithTab]),
        EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && onChangeRef.current) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        comps.lang.of(getLanguageExtension(language)),
        comps.theme.of([
          buildTheme(darkMode, fontSize),
          syntaxHighlighting(darkMode ? darkHighlight : lightHighlight),
        ]),
        comps.wrap.of(wordWrap ? EditorView.lineWrapping : []),
        comps.readOnly.of([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Intentionally initialize once and reconfigure via compartments
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external value changes without clobbering cursor when unchanged
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  // Reconfigure language
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: compartmentsRef.current.lang.reconfigure(getLanguageExtension(language)),
    });
  }, [language]);

  // Reconfigure wrap
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: compartmentsRef.current.wrap.reconfigure(wordWrap ? EditorView.lineWrapping : []),
    });
  }, [wordWrap]);

  // Reconfigure readOnly
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: compartmentsRef.current.readOnly.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [readOnly]);

  // Reconfigure theme & fontSize
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const themeExt = EditorView.theme(
      {
        '&': {
          fontSize: `${fontSize}px`,
          color: darkMode ? '#e2e8f0' : '#0f172a',
          height: '100%',
        },
        '.cm-content': {
          caretColor: darkMode ? '#22d3ee' : '#2563eb',
          padding: '10px 0',
        },
        '.cm-gutters': {
          color: darkMode ? '#475569' : '#94a3b8',
          fontSize: `${Math.max(11, fontSize - 1)}px`,
          minWidth: '38px',
        },
        '.cm-lineNumbers .cm-gutterElement': {
          padding: '0 8px 0 6px',
        },
        '.cm-foldGutter .cm-gutterElement': {
          padding: '0 4px',
        },
        '.cm-activeLine': {
          backgroundColor: darkMode ? 'rgba(30, 41, 59, 0.42)' : 'rgba(226, 232, 240, 0.45)',
        },
        '.cm-activeLineGutter': {
          backgroundColor: darkMode ? 'rgba(30, 41, 59, 0.55)' : 'rgba(226, 232, 240, 0.6)',
          color: darkMode ? '#94a3b8' : '#334155',
        },
        '.cm-matchingBracket': {
          backgroundColor: darkMode ? 'rgba(56, 189, 248, 0.25)' : 'rgba(37, 99, 235, 0.16)',
          color: darkMode ? '#e0f2fe' : '#1e3a8a',
        },
        '.cm-scroller': {
          overflow: 'auto',
        },
      },
      { dark: darkMode }
    );
    view.dispatch({
      effects: compartmentsRef.current.theme.reconfigure([
        themeExt,
        syntaxHighlighting(darkMode ? darkHighlight : lightHighlight),
      ]),
    });
  }, [darkMode, fontSize]);

  return (
    <div
      ref={hostRef}
      className={`h-full w-full overflow-hidden ${className}`}
    />
  );
}
