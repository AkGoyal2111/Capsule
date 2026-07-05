import Editor from "@monaco-editor/react";
import type { LanguageId } from "../types";

const MONACO_LANG: Record<LanguageId, string> = {
  python: "python",
  javascript: "javascript",
  cpp: "cpp",
  java: "java",
};

export function CodeEditor({
  language,
  value,
  onChange,
}: {
  language: LanguageId;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="h-full overflow-hidden rounded-lg border border-edge">
      <Editor
        height="100%"
        theme="vs-dark"
        language={MONACO_LANG[language]}
        value={value}
        onChange={(v) => onChange(v ?? "")}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 4,
        }}
      />
    </div>
  );
}
