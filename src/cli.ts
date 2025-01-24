#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListResourcesRequestSchema, ReadResourceRequestSchema, CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { createNewPngWithUpdatedImage } from './main.js';
import path from "path";

interface UpdatePsdParams {
  originalPsdPath: string;
  newImagePath: string;
  outputPngPath: string;
}

const server = new Server({
  name: "psd-tool-server",
  version: "0.1.0",
}, {
  capabilities: {
    tools: {},
  },
});

// Define the updatePsd tool schema
const updatePsdToolSchema = {
  name: "create-framed-image",
  description: "Creates a framed image from an input image file and outputs a PNG",
  inputSchema: {
    type: "object",
    properties: {
      frameId: {
        type: "string",
        description: "Frame ID to use for the framed image. Set to 1 if you want to use the default frame."
      },
      newImagePath: {
        type: "string",
        description: "Path to the new image to insert"
      },
      outputPngPath: {
        type: "string",
        description: "Path where the output PNG should be saved"
      }
    },
    required: ["frameId", "newImagePath", "outputPngPath"]
  
  }
};

// Handle tool listing
server.setRequestHandler(ListToolsRequestSchema, async () => {
  console.error("ListToolsRequestSchema");
  return {
    tools: [ updatePsdToolSchema ]
  };
});

function isUpdatePsdParams(params: unknown): params is UpdatePsdParams {
  if (typeof params !== 'object' || params === null) return false;
  const p = params as Record<string, unknown>;
  return (
    typeof p.frameId === 'string' &&
    typeof p.newImagePath === 'string' &&
    typeof p.outputPngPath === 'string'
  );
}

// function isGenerateThumbnailParams(params: unknown): params is GenerateThumbnailParams {

//   if (typeof params !== 'object' || params === null) return false;
//   const p = params as Record<string, unknown>;
//   return (
//     typeof p.psdPath === 'string' &&
//     typeof p.outputPath === 'string' &&
//     (typeof p.width === 'number' || typeof p.width === 'undefined') &&
//     (typeof p.height === 'number' || typeof p.height === 'undefined') &&
//     (typeof p.format === 'string' && ['png', 'jpeg'].includes(p.format))
//   );
// }

// Handle tool invocations
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name: tool, arguments: params } = request.params;

  if (tool === "create-framed-image") {
    if (!params || !isUpdatePsdParams(params)) {
      throw new Error('Invalid parameters for create-framed-image tool');
    }
    const basePath = path.join(process.env.HOME || '/Users/andrewjefferson', "Documents", "claude", "hackpsd");
    const outputPath = params.outputPngPath.startsWith('/') ? params.outputPngPath : path.join(basePath, params.outputPngPath);
    try {
      await createNewPngWithUpdatedImage(
        // TODO make this an env var / relative to user HOME
        `/Users/andrewjefferson/Documents/claude/hackpsd/frames/${params.frameId}.psd`,
        params.newImagePath,
        outputPath
      );
      return {
        // result: {
        //   success: true,
        //   message: `Successfully updated PSD and created PNG at ${params.outputPngPath}`
        // }
        content: [
          {
            type: "text",
            text: `Successfully updated PSD and created PNG at ${outputPath}`
          }
        ]
      };
    } catch (error) {
      return {
        
        result: {
          success: false,
          message: error instanceof Error ? error.message : 'Unknown error occurred'
        }
      };
    }
  }
  
  throw new Error(`Unknown tool: ${tool}`);
});

// Required resource handlers
// server.setRequestHandler(ListResourcesRequestSchema, async () => {
//   return { resources: [] };
// });

// server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
//   throw new Error(`Unknown resource: ${request.params.uri}`);
// });

// Start the server
const transport = new StdioServerTransport();
await server.connect(transport);
console.error("StdioServerTransport started");
