const DOC_MODULES = import.meta.glob("../../../../docs/**/*.md", {
  eager: true,
  query: "?raw",
  import: "default"
});

export const DOCS = Object.entries(DOC_MODULES)
  .map(([sourcePath, content]) => {
    const path = sourcePath.replace(/^(?:\.\.\/)+/, "");
    const fileName = path.split("/").pop() || path;
    const text = String(content ?? "");
    const titleLine = text.split(/\r?\n/).find(line => /^#\s+/.test(line.trim()));
    const title = titleLine ? titleLine.replace(/^#\s+/, "").trim() : fileName.replace(/\.md$/i, "");
    return { path, fileName, title, text };
  })
  .sort((a, b) => a.path.localeCompare(b.path, "ja"));
