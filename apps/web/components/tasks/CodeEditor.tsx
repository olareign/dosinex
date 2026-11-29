"use client";

import { indentWithTab } from "@codemirror/commands";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { useEffect, useRef } from "react";

/*
 * The code editor (CodeMirror 6): line numbers, brackets, indent with Tab, search, undo. Colours come from the theme
 * tokens, so it follows light and dark. Paste can be refused (the assessment's paste rule) and is reported instead.
 */

export type EditorLang = "javascript" | "typescript" | "python" | "html" | "css";

const langExt = (l: EditorLang) =>
  l === "python"
    ? python()
    : l === "html"
      ? html()
      : l === "css"
        ? css()
        : javascript({ typescript: l === "typescript" });

const theme = EditorView.theme({
  "&": {
    backgroundColor: "var(--code-bg)",
    color: "var(--code-ink)",
    fontSize: "14px",
    height: "100%",
    borderRadius: "12px",
  },
  ".cm-scroller": { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", lineHeight: "1.55" },
  ".cm-gutters": { backgroundColor: "var(--code-gutter)", color: "var(--code-dim)", border: "none" },
  ".cm-activeLine": { backgroundColor: "var(--code-line)" },
  ".cm-activeLineGutter": { backgroundColor: "var(--code-line)" },
  "&.cm-focused": { outline: "2px solid var(--focus-ring)", outlineOffset: "-2px" },
  ".cm-cursor": { borderLeftColor: "var(--code-ink)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
    backgroundColor: "var(--code-select) !important",
  },
});

/** Syntax colours from theme tokens, so code stays readable in light and dark. */
const colours = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.modifier, t.definitionKeyword], color: "var(--code-kw)" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "var(--code-str)" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "var(--code-num)" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "var(--code-dim)", fontStyle: "italic" },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.variableName)],
    color: "var(--code-fn)",
  },
  { tag: [t.typeName, t.className, t.tagName], color: "var(--code-type)" },
  { tag: [t.propertyName, t.attributeName], color: "var(--code-prop)" },
]);

export function CodeEditor({
  value,
  lang,
  onChange,
  onPasteBlocked,
  readOnly = false,
  label,
  minHeight = 280,
}: {
  value: string;
  lang: EditorLang;
  onChange?: (v: string) => void;
  /** When set, paste is refused and this is called instead. */
  onPasteBlocked?: () => void;
  readOnly?: boolean;
  label: string;
  minHeight?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const language = useRef(new Compartment());
  const change = useRef(onChange);
  const paste = useRef(onPasteBlocked);
  useEffect(() => {
    change.current = onChange;
    paste.current = onPasteBlocked;
  }, [onChange, onPasteBlocked]);

  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          syntaxHighlighting(colours),
          keymap.of([indentWithTab]),
          indentUnit.of(lang === "python" ? "    " : "  "),
          language.current.of(langExt(lang)),
          theme,
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
          EditorView.contentAttributes.of({ "aria-label": label }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) change.current?.(u.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            paste: (e) => {
              if (!paste.current) return false;
              e.preventDefault();
              paste.current();
              return true;
            },
            drop: (e) => {
              if (!paste.current) return false;
              e.preventDefault();
              return true;
            },
          }),
        ],
      }),
    });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
    // The editor is made once; value and language changes are applied below without losing the cursor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, label]);

  useEffect(() => {
    view.current?.dispatch({ effects: language.current.reconfigure(langExt(lang)) });
  }, [lang]);

  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value)
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return <div ref={host} className="tk-editor" style={{ minHeight }} />;
}
