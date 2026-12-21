export function splitDescription(description: string) {
  const match = description.match(
    /^(.*?)\n(SRD 5\.2\.1 · p\. (\d+))\s*\n(This work includes material from the System Reference Document 5\.2\.1[\s\S]*)$/s,
  );
  if (!match) return { summary: description };
  return {
    summary: match[1],
    page: Number(match[3]),
    attribution: match[4],
  };
}
