# hackpsd

A tool for manipulating PSD files, exposing functionality through the Model Context Protocol (MCP).

## Installation

```bash
npm install -g hackpsd
```

## Usage

The tool can be used in two ways:

1. As a command-line tool:
```bash
npx hackpsd
```

2. As an MCP server that exposes the following tools:

### updatePsd

Updates a PSD file with a new image and outputs a PNG.

Parameters:
- `originalPsdPath`: Path to the original PSD file
- `newImagePath`: Path to the new image to insert
- `outputPngPath`: Path where the output PNG should be saved

Example:
```typescript
const result = await client.callTool("updatePsd", {
  originalPsdPath: "path/to/template.psd",
  newImagePath: "path/to/new-image.png",
  outputPngPath: "path/to/output.png"
});
```

## Development

1. Clone the repository
2. Install dependencies:
```bash
npm install
```

3. Build the project:
```bash
npm run build
```

4. Run the MCP server:
```bash
npm run mcp-server
```

## License

ISC 