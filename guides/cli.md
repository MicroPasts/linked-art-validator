# CLI & CI Integration

## Usage

```bash
npx @micropasts/linked-art-validator <file-or-dir-or-url...> [options]
```

## Options

| Flag | Default | Description |
| --- | --- | --- |
| `-f, --format <stylish\|json\|sarif>` | `stylish` | Output format for terminal, scripts, or GitHub Code Scanning. |
| `--strict` | `false` | Treat warnings as non-zero exit codes (`exit 1`). |
| `-w, --widget <viewer\|timeline\|geotrail\|analytics>` | — | Fail (`exit 1`) if the target widget readiness is not `Ready`. |
| `--resolve-external` | `false` | Opt-in HTTP `HEAD` verification for external URIs & IIIF access points. |
| `-h, --help` | — | Display usage information. |

## Exit Codes

- `0`: All validated records passed (no errors, and no warnings in `--strict` mode, and target `--widget` is `Ready`).
- `1`: One or more validation errors, strict warnings, or unmet widget readiness requirements.
- `2`: Invalid CLI arguments or unreadable file/URL.

## GitHub Actions SARIF Integration

Upload validation diagnostics directly to GitHub Code Scanning:

```yaml
- name: Validate Linked Art records
  run: npx @micropasts/linked-art-validator ./records --format sarif > linked-art.sarif
  continue-on-error: true

- name: Upload SARIF report
  uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: linked-art.sarif
```
