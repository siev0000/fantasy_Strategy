import {escapeHtml} from "../../lib/escape-html.js";
import "./v39-monster-catalog.css";

export function renderV39CatalogCard({name, subtitle, picture, band, tier=0, tone="teal", wrap=false, footer=""}) {
  return `<span class="catalog-card" data-tier="${escapeHtml(String(tier))}" data-tone="${escapeHtml(tone)}"${wrap?' data-wrap="true"':""}>
    <span class="catalog-heading"><strong>${escapeHtml(name)}</strong>${subtitle?`<small>${escapeHtml(subtitle)}</small>`:""}</span>
    <span class="catalog-picture">${picture}</span>
    ${footer}<span class="catalog-family">${escapeHtml(band)}</span>
  </span>`;
}
