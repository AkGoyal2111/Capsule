import type { LanguageId, LanguageSpec } from "../types/index.js";

/**
 * Registry of supported languages. `image` values correspond to the runner
 * images built from `docker/runners/*` via `npm run build:runners`.
 *
 * Programs read from stdin and write to stdout — the classic competitive-judge
 * I/O model — so `run` commands never take arguments.
 */
export const LANGUAGES: Record<LanguageId, LanguageSpec> = {
  python: {
    id: "python",
    label: "Python 3",
    image: "capsule-runner-python",
    sourceFile: "main.py",
    run: ["python3", "main.py"],
  },
  javascript: {
    id: "javascript",
    label: "JavaScript (Node.js)",
    image: "capsule-runner-node",
    sourceFile: "main.js",
    run: ["node", "main.js"],
  },
  cpp: {
    id: "cpp",
    label: "C++ 17",
    image: "capsule-runner-cpp",
    sourceFile: "main.cpp",
    // -O2 optimized build; binary emitted to the workspace as `main`.
    compile: ["g++", "-O2", "-std=c++17", "-o", "main", "main.cpp"],
    run: ["./main"],
  },
  java: {
    id: "java",
    label: "Java 21",
    image: "capsule-runner-java",
    // The public class must be named `Solution` to match this filename.
    sourceFile: "Solution.java",
    compile: ["javac", "Solution.java"],
    run: ["java", "-cp", ".", "Solution"],
  },
};

export function isSupportedLanguage(id: string): id is LanguageId {
  return Object.prototype.hasOwnProperty.call(LANGUAGES, id);
}

export function getLanguage(id: LanguageId): LanguageSpec {
  return LANGUAGES[id];
}

export const SUPPORTED_LANGUAGE_IDS = Object.keys(LANGUAGES) as LanguageId[];
