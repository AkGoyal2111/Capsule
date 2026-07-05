import type { LanguageId } from "./types";

export const LANGUAGE_LABELS: Record<LanguageId, string> = {
  python: "Python 3",
  javascript: "JavaScript (Node.js)",
  cpp: "C++ 17",
  java: "Java 21",
};

/** Minimal stdin→stdout scaffolds so users can start immediately. */
export const STARTERS: Record<LanguageId, string> = {
  python: `import sys

def main():
    data = sys.stdin.read().split()
    # TODO: solve using \`data\`
    print()

main()
`,
  javascript: `const data = require("fs").readFileSync(0, "utf8").split(/\\s+/);
// TODO: solve using \`data\`
console.log();
`,
  cpp: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    // TODO: read from cin, write to cout
    return 0;
}
`,
  // The public class MUST be named \`Solution\` (source is saved as Solution.java).
  java: `import java.util.*;
import java.io.*;

public class Solution {
    public static void main(String[] args) throws IOException {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        // TODO: read from br, write with System.out
    }
}
`,
};
