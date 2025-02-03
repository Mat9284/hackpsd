#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListResourcesRequestSchema, ReadResourceRequestSchema, CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { createNewPngWithUpdatedImage } from './main.js';
import path from "path";

interface UpdatePsdParams {
  frameIds: string[];
  imageUrl: string;
}

const server = new Server({
  name: "psd-tool-server",
  version: "5.0.2",
}, {
  capabilities: {
    tools: {},
  },
});

// Define the updatePsd tool schema
const updatePsdToolSchema = {
  name: "create-framed-image",
  description: "Creates framed images from an input image file and outputs PNGs",
  inputSchema: {
    type: "object",
    properties: {
      frameIds: {
        type: "array",
        items: {
          type: "string"
        },
        description: "Array of frame IDs to use for the framed images"
      },
      imageUrl: {
        type: "string",
        description: "Path to the new image to insert"
      },
    },
    required: ["frameIds", "imageUrl"]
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
    Array.isArray(p.frameIds) && p.frameIds.every(id => typeof id === 'string') &&
    typeof p.imageUrl === 'string'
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
    try {
      const outputPaths = await Promise.all(params.frameIds.map(async (frameId) => {
        const outputPath = path.join(basePath, `output-${frameId}-${Date.now()}.png`);
        await createNewPngWithUpdatedImage(
          `${basePath}/frames/${frameId}.psd`,
          params.imageUrl,
          outputPath
        );
        return outputPath;
      }));

      return {
        content: [
          {
            type: "text",
            text: `Successfully created framed PNGs at:\n${outputPaths.join('\n')}`
          }
        ]
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: error instanceof Error ? error.message : 'Unknown error occurred'
          }
        ],
        isError: true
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
