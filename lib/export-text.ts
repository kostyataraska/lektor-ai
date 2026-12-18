import type { ExplainResult } from "./explain";
import type { SummaryResult } from "./summarize";

export function summaryToText(result: SummaryResult, title: string): string {
  const parts = result.blocks.map((block) => {
    const lines = [block.heading];
    if (block.keywords.length > 0) {
      lines.push(`Ключевые слова: ${block.keywords.join(", ")}`);
    }
    block.points.forEach((p) => lines.push(`• ${p.text}`));
    return lines.join("\n");
  });
  return [title, ...parts].join("\n\n");
}

export function explainToText(result: ExplainResult, title: string): string {
  const parts = result.blocks.map((block) => {
    const lines = [block.badge ? `${block.heading} (${block.badge})` : block.heading];
    if (block.warning) lines.push(block.warning);
    block.groups.forEach((group) => {
      lines.push(`${group.label}:`);
      group.points.forEach((p, i) => {
        const term = p.term && p.fromText ? `${p.term}: ` : "";
        lines.push(`${group.ordered ? `${i + 1}.` : "•"} ${term}${p.text}`);
      });
    });
    return lines.join("\n");
  });
  return [title, ...parts].join("\n\n");
}
