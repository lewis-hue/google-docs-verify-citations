# THE EYE Citation Verifier for Google Docs

A lightweight, MIT-licensed Google Apps Script add-on that adds a **THE EYE Citation Verifier** menu inside Google Docs. It extracts every DOI from your document body and footnotes, verifies each DOI live against the public Crossref and OpenAlex APIs, displays a structured sidebar report, and highlights broken or retracted DOIs directly inside the document.

- Zero API keys required
- Zero tracking or external backend servers
- Minimal OAuth scopes (`documents.currentonly`, `script.container.ui`, `script.external_request`)
- Document-level 1-hour response cache via `CacheService`
- Preserves balanced parentheses inside Elsevier and Lancet DOIs (such as `10.1016/S0140-6736(20)30183-5`)

For full manuscript citation audits, author/year mismatch checks, and PDF page-level receipts, visit the free [THE EYE Citation Verifier](https://app.anagumai.com/free-tools/citation-verifier).

## Quick Setup (2 minutes)

1. Open any Google Doc.
2. In the top menu, select **Extensions > Apps Script**.
3. Replace the default `Code.gs` with the contents of [`Code.gs`](./Code.gs).
4. Click **+** next to Files, choose **HTML**, name it `Sidebar`, and paste [`Sidebar.html`](./Sidebar.html).
5. In Project Settings, enable **Show `appsscript.json` manifest file in editor**, then replace `appsscript.json` with [`appsscript.json`](./appsscript.json).
6. Save, reload your Google Doc, and click **THE EYE Citation Verifier > Verify DOIs in document**.

## Deploy via clasp (optional CLI workflow)

```bash
npm install -g @google/clasp
clasp login
clasp create --type docs --title "THE EYE Citation Verifier"
clasp push
```

## Related open-source tools

- [obsidian-verify-citations](https://github.com/lewis-hue/obsidian-verify-citations): Obsidian community plugin for note-level DOI verification.
- [vscode-verify-citations](https://github.com/lewis-hue/vscode-verify-citations): VS Code extension with inline diagnostics and hover cards for Markdown, LaTeX, and BibTeX.
- [eye-verify-citations](https://github.com/lewis-hue/eye-verify-citations): Zero-dependency Python CLI for BibTeX, Markdown, and DOI verification.
- [THE EYE Free Citation Verifier](https://app.anagumai.com/free-tools/citation-verifier): Browser-based manuscript audit tool.

## License

[MIT](./LICENSE)
