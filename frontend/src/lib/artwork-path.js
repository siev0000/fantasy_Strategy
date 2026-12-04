export function text(value) {
  return String(value ?? "").trim();
}

export function normalizedPath(value) {
  return text(value).replace(/\\/g, "/");
}

export function pathFileName(value) {
  const path = normalizedPath(value);
  return path.split("/").pop() || "";
}

export function pathStem(value) {
  const fileName = pathFileName(value);
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

export function lookupKey(value) {
  return text(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s　_\-・=./\\]+/g, "");
}
